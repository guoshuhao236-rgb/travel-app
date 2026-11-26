package com.travel.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 单条推送变更。
 * 时间字段要求 ISO-8601（如 2026-11-24T13:23:08.488Z）；updatedAt 是 LWW 判定依据。
 */
public record PushChange(
        @NotBlank(message = "clientChangeId 不能为空")
        @Size(max = 64, message = "clientChangeId 最长 64 字符")
        @JsonAlias("client_change_id")
        String clientChangeId,

        @NotBlank(message = "entity 不能为空")
        @Size(max = 32, message = "entity 最长 32 字符")
        String entity,

        @NotBlank(message = "id 不能为空")
        @Size(max = 64, message = "id 最长 64 字符")
        String id,

        /** upsert（默认）或 delete */
        String op,

        @NotBlank(message = "updatedAt 不能为空")
        @JsonAlias("updated_at")
        String updatedAt,

        @JsonAlias({"created_at", "createdAt"})
        String createdAt,

        /** upsert 必填；delete 可省略 */
        JsonNode data
) {
}
