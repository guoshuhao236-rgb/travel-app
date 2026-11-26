package com.travel.service;

import com.travel.config.AssetsProperties;
import com.travel.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 素材（图片）存取。
 *
 * 落盘结构：{root}/{userId}/{sha256}{ext}，按内容寻址，同 sha256 天然复用；
 * 数据库 assets 行只存相对 root 的 storage_key，删除仅打墓碑，不删物理文件。
 */
@Service
public class AssetService {

    private static final Pattern ID_PATTERN = Pattern.compile("^[A-Za-z0-9_-]{1,64}$");
    private static final Pattern SHA256_PATTERN = Pattern.compile("^[0-9a-fA-F]{64}$");
    private static final Map<String, String> MIME_EXTENSIONS = Map.of(
            "image/jpeg", ".jpg",
            "image/png", ".png",
            "image/webp", ".webp",
            "image/gif", ".gif");
    private static final int BUFFER_SIZE = 8192;

    private final JdbcTemplate jdbc;
    private final SyncService syncService;
    private final TransactionTemplate transactionTemplate;
    private final Path root;
    private final long maxBytes;

    public AssetService(JdbcTemplate jdbc, SyncService syncService, AssetsProperties properties,
                        PlatformTransactionManager transactionManager) {
        this.jdbc = jdbc;
        this.syncService = syncService;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.root = Paths.get(properties.getDir()).toAbsolutePath().normalize();
        this.maxBytes = properties.getMaxBytes();
    }

    /** 上传结果（直接作为 PUT 的 JSON 响应体） */
    public record StoredAsset(String id, String sha256, long byteSize, String mime) {
    }

    /** 下载所需的文件信息 */
    public record AssetFile(Path path, String mime, long byteSize, String sha256) {
    }

    /**
     * 写入素材：先流式落临时文件并算 SHA-256，校验通过后按内容寻址移动到最终位置，再写 assets 表。
     * 同一 id + 同一内容重复上传不推进 change_seq，保证幂等。
     */
    public StoredAsset store(long userId, String id, String contentType, String declaredSha,
                             Long contentLength, InputStream body) throws IOException {
        if (id == null || !ID_PATTERN.matcher(id).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST.value(),
                    "素材 id 只能是 1-64 位字母、数字、下划线或短横线");
        }
        String mime = normalizeMime(contentType);
        if (mime == null) {
            throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE.value(),
                    "仅支持 image/jpeg、image/png、image/webp、image/gif");
        }
        String expectedSha = normalizeSha(declaredSha);
        if (contentLength != null && contentLength > maxBytes) {
            throw tooLarge();
        }

        Path userDir = root.resolve(Long.toString(userId)).normalize();
        Path tempDir = root.resolve(".tmp");
        Files.createDirectories(userDir);
        Files.createDirectories(tempDir);
        Path temp = Files.createTempFile(tempDir, "upload-", ".part");
        try {
            long byteSize = 0L;
            MessageDigest digest = newSha256();
            try (OutputStream out = Files.newOutputStream(temp, StandardOpenOption.WRITE);
                 InputStream in = body) {
                byte[] buffer = new byte[BUFFER_SIZE];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    byteSize += read;
                    if (byteSize > maxBytes) {
                        throw tooLarge();
                    }
                    digest.update(buffer, 0, read);
                    out.write(buffer, 0, read);
                }
            }
            String actualSha = HexFormat.of().formatHex(digest.digest());
            if (!actualSha.equalsIgnoreCase(expectedSha)) {
                throw new ApiException(HttpStatus.BAD_REQUEST.value(), "sha256 与声明的值不一致");
            }

            Path target = userDir.resolve(actualSha + MIME_EXTENSIONS.get(mime)).normalize();
            if (!target.startsWith(userDir)) {
                // 文件名由 sha256 + 白名单后缀拼成，理论上不会越界，这里只做兜底
                throw new ApiException(HttpStatus.BAD_REQUEST.value(), "素材路径不合法");
            }
            if (!Files.exists(target)) {
                moveTempFile(temp, target);
            }
            return persist(userId, id, mime, actualSha, byteSize, userId + "/" + target.getFileName());
        } finally {
            // 校验失败、超限、异常时清掉临时文件；成功移动后临时文件已不存在，调用无害
            Files.deleteIfExists(temp);
        }
    }

    /** 读取素材；不存在、已删除、文件缺失、非本人素材一律 404 */
    public AssetFile load(long userId, String id) {
        if (id == null || !ID_PATTERN.matcher(id).matches()) {
            throw notFound();
        }
        List<AssetFile> rows = jdbc.query(
                "SELECT `storage_key`, `mime`, `sha256`, `byte_size` FROM `assets`"
                        + " WHERE `user_id` = ? AND `id` = ? AND `deleted` = 0",
                (rs, rowNum) -> {
                    Long size = rs.getObject("byte_size", Long.class);
                    return new AssetFile(
                            resolveStorageKey(userId, rs.getString("storage_key")),
                            rs.getString("mime"),
                            size == null ? 0L : size,
                            rs.getString("sha256"));
                },
                userId, id);
        if (rows.isEmpty()) {
            throw notFound();
        }
        AssetFile file = rows.get(0);
        if (file.path() == null || !Files.isRegularFile(file.path())) {
            throw notFound();
        }
        return file;
    }

    // ---------------------------------------------------------------- 内部

    private StoredAsset persist(long userId, String id, String mime, String sha256,
                                long byteSize, String storageKey) {
        return transactionTemplate.execute(status -> {
            List<ExistingAsset> rows = jdbc.query(
                    "SELECT `sha256`, `deleted` FROM `assets` WHERE `user_id` = ? AND `id` = ?",
                    (rs, rowNum) -> new ExistingAsset(rs.getString("sha256"), rs.getBoolean("deleted")),
                    userId, id);
            if (!rows.isEmpty()) {
                ExistingAsset existing = rows.get(0);
                if (!existing.deleted() && sha256.equalsIgnoreCase(existing.sha256())) {
                    // 同 id 同内容：幂等返回，不分配新的 change_seq
                    return new StoredAsset(id, sha256, byteSize, mime);
                }
            }
            long seq = syncService.nextSeq(userId);
            LocalDateTime now = now();
            if (rows.isEmpty()) {
                jdbc.update("INSERT INTO `assets` (`user_id`, `id`, `change_seq`, `deleted`, `created_at`,"
                                + " `updated_at`, `server_updated_at`, `device_id`, `owner_entity`, `owner_id`,"
                                + " `mime`, `byte_size`, `sha256`, `storage_key`)"
                                + " VALUES (?, ?, ?, 0, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?)",
                        userId, id, seq, now, now, now, mime, byteSize, sha256, storageKey);
            } else {
                jdbc.update("UPDATE `assets` SET `change_seq` = ?, `deleted` = 0, `mime` = ?, `byte_size` = ?,"
                                + " `sha256` = ?, `storage_key` = ?, `updated_at` = ?, `server_updated_at` = ?"
                                + " WHERE `user_id` = ? AND `id` = ?",
                        seq, mime, byteSize, sha256, storageKey, now, now, userId, id);
            }
            return new StoredAsset(id, sha256, byteSize, mime);
        });
    }

    private record ExistingAsset(String sha256, boolean deleted) {
    }

    private void moveTempFile(Path temp, Path target) throws IOException {
        try {
            Files.move(temp, target, StandardCopyOption.ATOMIC_MOVE);
        } catch (AtomicMoveNotSupportedException e) {
            Files.move(temp, target, StandardCopyOption.REPLACE_EXISTING);
        } catch (FileAlreadyExistsException e) {
            // 并发上传同一内容，另一个请求已落盘，直接复用
        }
    }

    /**
     * storage_key 只允许落在当前用户目录下。
     * assets 行也可能由 /sync/push 写入（客户端可传 storage_key），这里必须防跨用户读取。
     */
    private Path resolveStorageKey(long userId, String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            return null;
        }
        Path userDir = root.resolve(Long.toString(userId)).normalize();
        Path path = root.resolve(storageKey).normalize();
        return path.startsWith(userDir) ? path : null;
    }

    private String normalizeMime(String contentType) {
        if (contentType == null) {
            return null;
        }
        String value = contentType.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
        return MIME_EXTENSIONS.containsKey(value) ? value : null;
    }

    private String normalizeSha(String declaredSha) {
        String value = declaredSha == null ? "" : declaredSha.trim();
        if (!SHA256_PATTERN.matcher(value).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST.value(),
                    "需要 X-Content-Sha256 请求头，值为 64 位十六进制 sha256");
        }
        return value.toLowerCase(Locale.ROOT);
    }

    private MessageDigest newSha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("JVM 不支持 SHA-256", e);
        }
    }

    private LocalDateTime now() {
        return LocalDateTime.ofInstant(Instant.now(), ZoneOffset.UTC).truncatedTo(ChronoUnit.MILLIS);
    }

    private ApiException tooLarge() {
        return new ApiException(HttpStatus.PAYLOAD_TOO_LARGE.value(),
                "素材超过大小上限（" + maxBytes + " 字节）");
    }

    private ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND.value(), "素材不存在");
    }
}
