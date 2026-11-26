-- V1-07 数据同步：业务表 + 同步元数据表
--
-- 设计要点：
-- 1) 业务主键统一为 (user_id, id)，id 用 VARCHAR(64) 承载客户端生成的字符串 id
--    （现有 IndexedDB 自增数字可直接 toString；多设备离线新增改用 UUID 也不会撞号）
-- 2) 每行都带 change_seq：由 sync_counter 按 user_id 单调递增分配，作为增量拉取游标
-- 3) deleted = 1 为墓碑行，删除不物理删，保证其它设备能拉到删除事件
-- 4) updated_at 存客户端 LWW 时间（UTC），server_updated_at 为服务端落库时间（UTC）
-- 5) created_at / updated_at / server_updated_at 均为 UTC 的 DATETIME(3)

-- 足迹
CREATE TABLE IF NOT EXISTS `visits` (
    `user_id`           BIGINT       NOT NULL,
    `id`                VARCHAR(64)  NOT NULL,
    `change_seq`        BIGINT       NOT NULL DEFAULT 0,
    `deleted`           TINYINT(1)   NOT NULL DEFAULT 0,
    `created_at`        DATETIME(3)  NULL,
    `updated_at`        DATETIME(3)  NOT NULL,
    `server_updated_at` DATETIME(3)  NOT NULL,
    `device_id`         VARCHAR(64)  NULL,
    `place_name`        VARCHAR(255) NULL,
    `city`              VARCHAR(128) NULL,
    `lat`               DECIMAL(10, 6) NULL,
    `lng`               DECIMAL(10, 6) NULL,
    `start_date`        DATE         NULL,
    `end_date`          DATE         NULL,
    `status`            VARCHAR(32)  NULL,
    `type`              VARCHAR(32)  NULL,
    `tags_json`         TEXT         NULL,
    `notes`             TEXT         NULL,
    `cost`              DECIMAL(12, 2) NULL,
    `trip_id`           VARCHAR(64)  NULL,
    PRIMARY KEY (`user_id`, `id`),
    KEY `idx_visits_user_seq` (`user_id`, `change_seq`),
    KEY `idx_visits_user_trip` (`user_id`, `trip_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- 行程
CREATE TABLE IF NOT EXISTS `trips` (
    `user_id`           BIGINT       NOT NULL,
    `id`                VARCHAR(64)  NOT NULL,
    `change_seq`        BIGINT       NOT NULL DEFAULT 0,
    `deleted`           TINYINT(1)   NOT NULL DEFAULT 0,
    `created_at`        DATETIME(3)  NULL,
    `updated_at`        DATETIME(3)  NOT NULL,
    `server_updated_at` DATETIME(3)  NOT NULL,
    `device_id`         VARCHAR(64)  NULL,
    `name`              VARCHAR(255) NULL,
    `city`              VARCHAR(128) NULL,
    `status`            VARCHAR(32)  NULL,
    PRIMARY KEY (`user_id`, `id`),
    KEY `idx_trips_user_seq` (`user_id`, `change_seq`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- 行程日程
CREATE TABLE IF NOT EXISTS `trip_items` (
    `user_id`           BIGINT       NOT NULL,
    `id`                VARCHAR(64)  NOT NULL,
    `change_seq`        BIGINT       NOT NULL DEFAULT 0,
    `deleted`           TINYINT(1)   NOT NULL DEFAULT 0,
    `created_at`        DATETIME(3)  NULL,
    `updated_at`        DATETIME(3)  NOT NULL,
    `server_updated_at` DATETIME(3)  NOT NULL,
    `device_id`         VARCHAR(64)  NULL,
    `trip_id`           VARCHAR(64)  NULL,
    `day`               DATE         NULL,
    `time`              VARCHAR(16)  NULL,
    `place`             VARCHAR(255) NULL,
    `activity`          VARCHAR(255) NULL,
    `city`              VARCHAR(128) NULL,
    `lat`               DECIMAL(10, 6) NULL,
    `lng`               DECIMAL(10, 6) NULL,
    `transport`         VARCHAR(32)  NULL,
    `manual_km`         DECIMAL(10, 2) NULL,
    `status`            VARCHAR(32)  NULL,
    PRIMARY KEY (`user_id`, `id`),
    KEY `idx_trip_items_user_seq` (`user_id`, `change_seq`),
    KEY `idx_trip_items_user_trip` (`user_id`, `trip_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- 手账
CREATE TABLE IF NOT EXISTS `journals` (
    `user_id`           BIGINT       NOT NULL,
    `id`                VARCHAR(64)  NOT NULL,
    `change_seq`        BIGINT       NOT NULL DEFAULT 0,
    `deleted`           TINYINT(1)   NOT NULL DEFAULT 0,
    `created_at`        DATETIME(3)  NULL,
    `updated_at`        DATETIME(3)  NOT NULL,
    `server_updated_at` DATETIME(3)  NOT NULL,
    `device_id`         VARCHAR(64)  NULL,
    `title`             VARCHAR(255) NULL,
    `canvas_ratio`      VARCHAR(16)  NULL,
    `elements_json`     MEDIUMTEXT   NULL,
    PRIMARY KEY (`user_id`, `id`),
    KEY `idx_journals_user_seq` (`user_id`, `change_seq`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- 图片/手账附件（第 1 步只建表，不接上传接口）
CREATE TABLE IF NOT EXISTS `assets` (
    `user_id`           BIGINT       NOT NULL,
    `id`                VARCHAR(64)  NOT NULL,
    `change_seq`        BIGINT       NOT NULL DEFAULT 0,
    `deleted`           TINYINT(1)   NOT NULL DEFAULT 0,
    `created_at`        DATETIME(3)  NULL,
    `updated_at`        DATETIME(3)  NOT NULL,
    `server_updated_at` DATETIME(3)  NOT NULL,
    `device_id`         VARCHAR(64)  NULL,
    `owner_entity`      VARCHAR(32)  NULL,
    `owner_id`          VARCHAR(64)  NULL,
    `mime`              VARCHAR(128) NULL,
    `byte_size`         BIGINT       NULL,
    `sha256`            CHAR(64)     NULL,
    `storage_key`       VARCHAR(255) NULL,
    PRIMARY KEY (`user_id`, `id`),
    KEY `idx_assets_user_seq` (`user_id`, `change_seq`),
    KEY `idx_assets_owner` (`user_id`, `owner_entity`, `owner_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- 每个用户的 change_seq 计数器
CREATE TABLE IF NOT EXISTS `sync_counter` (
    `user_id`  BIGINT NOT NULL,
    `last_seq` BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (`user_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- 推送幂等台账：同一 client_change_id 只生效一次
CREATE TABLE IF NOT EXISTS `sync_applied` (
    `user_id`          BIGINT      NOT NULL,
    `client_change_id` VARCHAR(64) NOT NULL,
    `entity`           VARCHAR(32) NOT NULL,
    `entity_id`        VARCHAR(64) NOT NULL,
    `result_seq`       BIGINT      NULL,
    `status`           VARCHAR(16) NOT NULL,
    `applied_at`       DATETIME(3) NOT NULL,
    PRIMARY KEY (`user_id`, `client_change_id`),
    KEY `idx_sync_applied_time` (`user_id`, `applied_at`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
