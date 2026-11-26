package com.travel.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.travel.dto.ChangeItem;
import com.travel.dto.ChangesResponse;
import com.travel.dto.PushChange;
import com.travel.dto.PushRequest;
import com.travel.dto.PushResponse;
import com.travel.dto.PushResult;
import com.travel.exception.ApiException;
import com.travel.sync.SyncEntityType;
import com.travel.sync.SyncEntityType.Column;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 同步服务：批量推送（单事务、LWW、clientChangeId 幂等）与增量拉取。
 *
 * 时间约定：库里 created_at / updated_at / server_updated_at 一律存 UTC 的 DATETIME(3)，
 * 对外用 ISO-8601（Z 结尾）字符串，避免服务器时区与客户端时区互相污染。
 */
@Service
public class SyncService {

    private static final int MAX_PULL_LIMIT = 500;
    private static final int DEFAULT_PULL_LIMIT = 200;

    private static final String UPSERT = "upsert";
    private static final String DELETE = "delete";

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;

    public SyncService(JdbcTemplate jdbc, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }

    // ---------------------------------------------------------------- push

    @Transactional
    public PushResponse push(long userId, PushRequest request) {
        List<PushResult> results = new ArrayList<>(request.changes().size());
        for (PushChange change : request.changes()) {
            results.add(applyOne(userId, request.deviceId(), change));
        }
        return new PushResponse(results, currentSeq(userId));
    }

    private PushResult applyOne(long userId, String deviceId, PushChange change) {
        SyncEntityType type = SyncEntityType.fromKey(change.entity());
        if (type == null) {
            throw new ApiException(400, "未知的 entity：" + change.entity());
        }
        String op = normalizeOp(change.op());
        Instant clientUpdatedAt = parseInstant(change.updatedAt(), "updatedAt");
        if (UPSERT.equals(op) && (change.data() == null || change.data().isNull())) {
            throw new ApiException(400, "upsert 必须携带 data");
        }

        // 幂等：同一个 clientChangeId 只生效一次
        Long appliedSeq = findAppliedSeq(userId, change.clientChangeId());
        if (appliedSeq != null) {
            return new PushResult(change.clientChangeId(), "duplicate", appliedSeq);
        }

        Existing existing = findExisting(type, userId, change.id());
        // LWW：客户端时间不晚于服务端已有版本时不覆盖（服务端优先，保证收敛）
        if (existing != null && !clientUpdatedAt.isAfter(existing.updatedAt())) {
            recordApplied(userId, change, type, "stale", existing.changeSeq());
            return new PushResult(change.clientChangeId(), "stale", existing.changeSeq());
        }

        long seq = nextSeq(userId);
        LocalDateTime updatedAt = toDb(clientUpdatedAt);
        LocalDateTime serverUpdatedAt = toDb(Instant.now());
        LocalDateTime createdAt = (change.createdAt() == null || change.createdAt().isBlank())
                ? null : toDb(parseInstant(change.createdAt(), "createdAt"));

        if (DELETE.equals(op)) {
            if (existing == null) {
                // 本地没有这条记录也要落墓碑，否则其它设备永远拉不到删除事件
                insertRow(type, userId, change.id(), true, createdAt, updatedAt,
                        serverUpdatedAt, deviceId, emptyValues(type), seq);
            } else {
                markDeleted(type, userId, change.id(), updatedAt, serverUpdatedAt, deviceId, seq);
            }
        } else {
            List<Object> values = toColumnValues(type, change.data());
            if (existing == null) {
                insertRow(type, userId, change.id(), false, createdAt, updatedAt,
                        serverUpdatedAt, deviceId, values, seq);
            } else {
                updateRow(type, userId, change.id(), createdAt, updatedAt,
                        serverUpdatedAt, deviceId, values, seq);
            }
        }

        recordApplied(userId, change, type, "applied", seq);
        return new PushResult(change.clientChangeId(), "applied", seq);
    }

    private String normalizeOp(String op) {
        if (op == null || op.isBlank()) {
            return UPSERT;
        }
        String normalized = op.trim().toLowerCase();
        if (!UPSERT.equals(normalized) && !DELETE.equals(normalized)) {
            throw new ApiException(400, "op 只能是 upsert 或 delete");
        }
        return normalized;
    }

    // --------------------------------------------------------------- pull

    public ChangesResponse changes(long userId, long since, int limit) {
        int size = limit <= 0 ? DEFAULT_PULL_LIMIT : Math.min(limit, MAX_PULL_LIMIT);
        long cursor = Math.max(since, 0L);

        // 每张表各取 size+1 条，合并后取全局前 size 条：等价于跨表 UNION 的有序分页
        List<ChangeItem> merged = new ArrayList<>();
        for (SyncEntityType type : SyncEntityType.values()) {
            merged.addAll(queryChanges(type, userId, cursor, size + 1));
        }
        merged.sort(Comparator.comparingLong(ChangeItem::seq));

        boolean hasMore = merged.size() > size;
        List<ChangeItem> page = hasMore ? new ArrayList<>(merged.subList(0, size)) : merged;
        long nextSince = page.isEmpty() ? cursor : page.get(page.size() - 1).seq();
        return new ChangesResponse(page, nextSince, hasMore, currentSeq(userId));
    }

    private List<ChangeItem> queryChanges(SyncEntityType type, long userId, long since, int maxRows) {
        StringBuilder sql = new StringBuilder("SELECT `change_seq`, `id`, `deleted`, `created_at`, `updated_at`, `device_id`");
        for (Column column : type.columns()) {
            sql.append(", `").append(column.name()).append('`');
        }
        sql.append(" FROM `").append(type.table())
                .append("` WHERE `user_id` = ? AND `change_seq` > ?")
                .append(" ORDER BY `change_seq` ASC LIMIT ?");

        List<ChangeItem> items = new ArrayList<>();
        RowCallbackHandler handler = rs -> {
            boolean deleted = rs.getBoolean("deleted");
            items.add(new ChangeItem(
                    type.key(),
                    rs.getString("id"),
                    rs.getLong("change_seq"),
                    deleted,
                    toIso(rs.getObject("created_at", LocalDateTime.class)),
                    toIso(rs.getObject("updated_at", LocalDateTime.class)),
                    rs.getString("device_id"),
                    deleted ? null : readData(type, rs)
            ));
        };
        jdbc.query(sql.toString(), handler, userId, since, maxRows);
        return items;
    }

    private Map<String, Object> readData(SyncEntityType type, ResultSet rs) throws SQLException {
        Map<String, Object> data = new LinkedHashMap<>();
        for (Column column : type.columns()) {
            switch (column.type()) {
                case DATE -> {
                    LocalDate value = rs.getObject(column.name(), LocalDate.class);
                    data.put(column.jsonKey(), value == null ? null : value.toString());
                }
                case JSON -> {
                    String raw = rs.getString(column.name());
                    data.put(column.jsonKey(), raw == null ? null : readJson(raw));
                }
                case DECIMAL -> data.put(column.jsonKey(), rs.getBigDecimal(column.name()));
                case INT -> {
                    long value = rs.getLong(column.name());
                    data.put(column.jsonKey(), rs.wasNull() ? null : value);
                }
                default -> data.put(column.jsonKey(), rs.getString(column.name()));
            }
        }
        return data;
    }

    private JsonNode readJson(String raw) {
        try {
            return objectMapper.readTree(raw);
        } catch (JsonProcessingException e) {
            // 历史脏数据不应让整次拉取失败，原样当字符串回传
            return objectMapper.getNodeFactory().textNode(raw);
        }
    }

    // ---------------------------------------------------------- db helpers

    private record Existing(long changeSeq, Instant updatedAt) {
    }

    private Existing findExisting(SyncEntityType type, long userId, String id) {
        String sql = "SELECT `change_seq`, `updated_at` FROM `" + type.table()
                + "` WHERE `user_id` = ? AND `id` = ?";
        List<Existing> rows = jdbc.query(sql, (rs, rowNum) -> new Existing(
                rs.getLong("change_seq"),
                rs.getObject("updated_at", LocalDateTime.class).toInstant(ZoneOffset.UTC)
        ), userId, id);
        return rows.isEmpty() ? null : rows.get(0);
    }

    private Long findAppliedSeq(long userId, String clientChangeId) {
        List<Long> rows = jdbc.query(
                "SELECT `result_seq` FROM `sync_applied` WHERE `user_id` = ? AND `client_change_id` = ?",
                (rs, rowNum) -> rs.getLong("result_seq"), userId, clientChangeId);
        return rows.isEmpty() ? null : rows.get(0);
    }

    private void recordApplied(long userId, PushChange change, SyncEntityType type, String status, long seq) {
        jdbc.update("INSERT INTO `sync_applied` (`user_id`, `client_change_id`, `entity`, `entity_id`,"
                        + " `result_seq`, `status`, `applied_at`) VALUES (?, ?, ?, ?, ?, ?, ?)",
                userId, change.clientChangeId(), type.key(), change.id(), seq, status, toDb(Instant.now()));
    }

    /** 分配该用户下一个 change_seq（同一事务内持有 sync_counter 行的锁，保证单调） */
    public long nextSeq(long userId) {
        jdbc.update("INSERT INTO `sync_counter` (`user_id`, `last_seq`) VALUES (?, 0)"
                + " ON DUPLICATE KEY UPDATE `user_id` = `user_id`", userId);
        jdbc.update("UPDATE `sync_counter` SET `last_seq` = `last_seq` + 1 WHERE `user_id` = ?", userId);
        return currentSeq(userId);
    }

    private long currentSeq(long userId) {
        List<Long> rows = jdbc.queryForList(
                "SELECT `last_seq` FROM `sync_counter` WHERE `user_id` = ?", Long.class, userId);
        return rows.isEmpty() ? 0L : rows.get(0);
    }

    private void insertRow(SyncEntityType type, long userId, String id, boolean deleted,
                           LocalDateTime createdAt, LocalDateTime updatedAt, LocalDateTime serverUpdatedAt,
                           String deviceId, List<Object> businessValues, long seq) {
        StringBuilder columns = new StringBuilder("`user_id`, `id`, `change_seq`, `deleted`,"
                + " `created_at`, `updated_at`, `server_updated_at`, `device_id`");
        StringBuilder marks = new StringBuilder("?, ?, ?, ?, ?, ?, ?, ?");
        List<Object> args = new ArrayList<>();
        args.add(userId);
        args.add(id);
        args.add(seq);
        args.add(deleted ? 1 : 0);
        args.add(createdAt);
        args.add(updatedAt);
        args.add(serverUpdatedAt);
        args.add(deviceId);
        for (Column column : type.columns()) {
            columns.append(", `").append(column.name()).append('`');
            marks.append(", ?");
        }
        args.addAll(businessValues);
        jdbc.update("INSERT INTO `" + type.table() + "` (" + columns + ") VALUES (" + marks + ")",
                args.toArray());
    }

    private void updateRow(SyncEntityType type, long userId, String id, LocalDateTime createdAt,
                           LocalDateTime updatedAt, LocalDateTime serverUpdatedAt, String deviceId,
                           List<Object> businessValues, long seq) {
        StringBuilder sql = new StringBuilder("UPDATE `").append(type.table()).append("` SET")
                .append(" `change_seq` = ?, `deleted` = 0,")
                .append(" `created_at` = COALESCE(?, `created_at`),")
                .append(" `updated_at` = ?, `server_updated_at` = ?, `device_id` = ?");
        List<Object> args = new ArrayList<>();
        args.add(seq);
        args.add(createdAt);
        args.add(updatedAt);
        args.add(serverUpdatedAt);
        args.add(deviceId);
        for (Column column : type.columns()) {
            sql.append(", `").append(column.name()).append("` = ?");
        }
        args.addAll(businessValues);
        sql.append(" WHERE `user_id` = ? AND `id` = ?");
        args.add(userId);
        args.add(id);
        jdbc.update(sql.toString(), args.toArray());
    }

    private void markDeleted(SyncEntityType type, long userId, String id, LocalDateTime updatedAt,
                             LocalDateTime serverUpdatedAt, String deviceId, long seq) {
        jdbc.update("UPDATE `" + type.table() + "` SET `change_seq` = ?, `deleted` = 1,"
                        + " `updated_at` = ?, `server_updated_at` = ?, `device_id` = ?"
                        + " WHERE `user_id` = ? AND `id` = ?",
                seq, updatedAt, serverUpdatedAt, deviceId, userId, id);
    }

    private List<Object> toColumnValues(SyncEntityType type, JsonNode data) {
        List<Object> values = new ArrayList<>(type.columns().size());
        for (Column column : type.columns()) {
            values.add(toColumnValue(column, data));
        }
        return values;
    }

    private List<Object> emptyValues(SyncEntityType type) {
        return new ArrayList<>(Collections.nCopies(type.columns().size(), null));
    }

    private Object toColumnValue(Column column, JsonNode data) {
        JsonNode node = data.get(column.jsonKey());
        if (node == null || node.isNull()) {
            return null;
        }
        try {
            return switch (column.type()) {
                case STRING, TEXT -> node.asText();
                case DECIMAL -> node.isNumber() ? node.decimalValue() : new BigDecimal(node.asText().trim());
                case INT -> node.isNumber() ? node.longValue() : Long.parseLong(node.asText().trim());
                case DATE -> {
                    String raw = node.asText().trim();
                    yield raw.isEmpty() ? null : LocalDate.parse(raw);
                }
                case JSON -> objectMapper.writeValueAsString(node);
            };
        } catch (JsonProcessingException | NumberFormatException | DateTimeParseException e) {
            throw new ApiException(400, "字段 " + column.jsonKey() + " 格式不正确");
        }
    }

    // ------------------------------------------------------------- time

    private Instant parseInstant(String raw, String field) {
        String value = raw == null ? "" : raw.trim();
        if (value.isEmpty()) {
            throw new ApiException(400, field + " 不能为空");
        }
        try {
            return Instant.parse(value);
        } catch (DateTimeParseException ignored) {
            try {
                return OffsetDateTime.parse(value).toInstant();
            } catch (DateTimeParseException e) {
                throw new ApiException(400, field + " 需为 ISO-8601 时间，例如 2026-11-24T13:23:08.488Z");
            }
        }
    }

    private LocalDateTime toDb(Instant instant) {
        return LocalDateTime.ofInstant(instant, ZoneOffset.UTC).truncatedTo(ChronoUnit.MILLIS);
    }

    private String toIso(LocalDateTime value) {
        return value == null ? null : value.toInstant(ZoneOffset.UTC).toString();
    }
}
