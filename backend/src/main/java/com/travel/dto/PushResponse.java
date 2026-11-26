package com.travel.dto;

import java.util.List;

public record PushResponse(List<PushResult> results, long serverSeq) {
}
