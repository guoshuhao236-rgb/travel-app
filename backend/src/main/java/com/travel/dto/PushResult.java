package com.travel.dto;

/**
 * @param status applied（已写入）/ stale（服务端有更新版本，按 LWW 丢弃）/ duplicate（clientChangeId 重复推送）
 */
public record PushResult(String clientChangeId, String status, Long seq) {
}
