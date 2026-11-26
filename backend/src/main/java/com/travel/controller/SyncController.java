package com.travel.controller;

import com.travel.dto.ChangesResponse;
import com.travel.dto.PushRequest;
import com.travel.dto.PushResponse;
import com.travel.exception.ApiException;
import com.travel.security.AuthPrincipal;
import com.travel.service.SyncService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 数据同步接口。user_id 只从 JWT 解析结果里取，绝不接受请求体传入。
 */
@RestController
@RequestMapping("/sync")
public class SyncController {

    private final SyncService syncService;

    public SyncController(SyncService syncService) {
        this.syncService = syncService;
    }

    @PostMapping("/push")
    public PushResponse push(@Valid @RequestBody PushRequest request) {
        return syncService.push(currentUserId(), request);
    }

    @GetMapping("/changes")
    public ChangesResponse changes(@RequestParam(defaultValue = "0") long since,
                                   @RequestParam(defaultValue = "200") int limit) {
        return syncService.changes(currentUserId(), since, limit);
    }

    private long currentUserId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof AuthPrincipal principal)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED.value(), "未登录或登录已过期");
        }
        return principal.userId();
    }
}
