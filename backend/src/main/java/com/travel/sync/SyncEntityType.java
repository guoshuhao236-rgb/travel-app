package com.travel.sync;

import java.util.Arrays;
import java.util.List;

/**
 * 同步实体元数据：客户端 entity 标识 -> MySQL 表 / 业务列。
 * 只集中在这里维护，新增字段时改这一处（迁移脚本另加）。
 */
public enum SyncEntityType {

    VISIT("visit", "visits", List.of(
            Column.string("place_name"),
            Column.string("city"),
            Column.decimal("lat"),
            Column.decimal("lng"),
            Column.date("start_date"),
            Column.date("end_date"),
            Column.string("status"),
            Column.string("type"),
            Column.json("tags_json", "tags"),
            Column.text("notes"),
            Column.decimal("cost"),
            Column.string("trip_id")
    )),

    TRIP("trip", "trips", List.of(
            Column.string("name"),
            Column.string("city"),
            Column.string("status")
    )),

    TRIP_ITEM("trip_item", "trip_items", List.of(
            Column.string("trip_id"),
            Column.date("day"),
            Column.string("time"),
            Column.string("place"),
            Column.string("activity"),
            Column.string("city"),
            Column.decimal("lat"),
            Column.decimal("lng"),
            Column.string("transport"),
            Column.decimal("manual_km"),
            Column.string("status")
    )),

    JOURNAL("journal", "journals", List.of(
            Column.string("title"),
            Column.string("canvas_ratio"),
            Column.text("elements_json")
    )),

    ASSET("asset", "assets", List.of(
            Column.string("owner_entity"),
            Column.string("owner_id"),
            Column.string("mime"),
            Column.integer("byte_size"),
            Column.string("sha256"),
            Column.string("storage_key")
    ));

    public enum ColumnType { STRING, TEXT, DECIMAL, INT, DATE, JSON }

    /**
     * @param name    MySQL 列名
     * @param jsonKey 客户端 payload 里的字段名（多数与列名一致，tags_json 对应 tags）
     * @param type    写库/回传时的转换方式
     */
    public record Column(String name, String jsonKey, ColumnType type) {
        static Column string(String name) {
            return new Column(name, name, ColumnType.STRING);
        }

        static Column text(String name) {
            return new Column(name, name, ColumnType.TEXT);
        }

        static Column decimal(String name) {
            return new Column(name, name, ColumnType.DECIMAL);
        }

        static Column integer(String name) {
            return new Column(name, name, ColumnType.INT);
        }

        static Column date(String name) {
            return new Column(name, name, ColumnType.DATE);
        }

        static Column json(String name, String jsonKey) {
            return new Column(name, jsonKey, ColumnType.JSON);
        }
    }

    private final String key;
    private final String table;
    private final List<Column> columns;

    SyncEntityType(String key, String table, List<Column> columns) {
        this.key = key;
        this.table = table;
        this.columns = columns;
    }

    public String key() {
        return key;
    }

    public String table() {
        return table;
    }

    public List<Column> columns() {
        return columns;
    }

    /** 未识别的 entity 返回 null，由调用方转成 400 */
    public static SyncEntityType fromKey(String key) {
        if (key == null) {
            return null;
        }
        String normalized = key.trim().toLowerCase();
        return Arrays.stream(values())
                .filter(type -> type.key.equals(normalized))
                .findFirst()
                .orElse(null);
    }
}
