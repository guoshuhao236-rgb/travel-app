package com.travel.dto;

import java.util.List;

/**
 * @param nextSince 下次拉取的 since 游标（本次最后一条的 change_seq，没有变更时原样返回）
 * @param hasMore   是否还有更多（true 时继续用 nextSince 拉）
 * @param serverSeq 服务端当前最大 change_seq
 */
public record ChangesResponse(List<ChangeItem> changes, long nextSince, boolean hasMore, long serverSeq) {
}
