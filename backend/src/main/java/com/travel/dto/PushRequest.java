package com.travel.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

public record PushRequest(
        @JsonAlias("device_id")
        @Size(max = 64, message = "deviceId 最长 64 字符")
        String deviceId,

        @NotEmpty(message = "changes 不能为空")
        @Size(max = 500, message = "单次最多推送 500 条变更")
        @Valid
        List<PushChange> changes
) {
}
