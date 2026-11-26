package com.travel.dto;

import java.util.Map;

/**
 * 增量变更条目。
 * 墓碑（deleted=true）不返回 data，客户端只按 id 做本地删除。
 * data 里是业务字段（不含 id / created_at / updated_at，这三项在条目上）。
 */
public record ChangeItem(
        String entity,
        String id,
        long seq,
        boolean deleted,
        String createdAt,
        String updatedAt,
        String deviceId,
        Map<String, Object> data
) {
}
