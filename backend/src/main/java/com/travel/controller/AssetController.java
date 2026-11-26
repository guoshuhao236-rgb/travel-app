package com.travel.controller;

import com.travel.exception.ApiException;
import com.travel.security.AuthPrincipal;
import com.travel.service.AssetService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;

/**
 * 素材上传/下载。user_id 只从 JWT 取；查询与落盘都限定在该用户目录内。
 */
@RestController
@RequestMapping("/sync/assets")
public class AssetController {

    private final AssetService assetService;

    public AssetController(AssetService assetService) {
        this.assetService = assetService;
    }

    /**
     * 原始二进制上传。请求头：
     * Content-Type 必须是 image/jpeg|png|webp|gif；X-Content-Sha256 为内容的 64 位十六进制 sha256。
     */
    @PutMapping("/{id}")
    public AssetService.StoredAsset upload(
            @PathVariable String id,
            @RequestHeader(name = HttpHeaders.CONTENT_TYPE, required = false) String contentType,
            @RequestHeader(name = "X-Content-Sha256", required = false) String sha256,
            @RequestHeader(name = HttpHeaders.CONTENT_LENGTH, required = false) Long contentLength,
            HttpServletRequest request) throws IOException {
        return assetService.store(currentUserId(), id, contentType, sha256, contentLength,
                request.getInputStream());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Resource> download(
            @PathVariable String id,
            @RequestHeader(name = HttpHeaders.IF_NONE_MATCH, required = false) String ifNoneMatch) {
        AssetService.AssetFile file = assetService.load(currentUserId(), id);
        if (etagMatches(ifNoneMatch, file.sha256())) {
            return ResponseEntity.status(HttpStatus.NOT_MODIFIED).eTag(file.sha256()).build();
        }
        ResponseEntity.BodyBuilder builder = ResponseEntity.ok()
                .contentType(mediaType(file.mime()))
                .contentLength(file.byteSize());
        if (file.sha256() != null) {
            builder.eTag(file.sha256());
        }
        return builder.body(new FileSystemResource(file.path()));
    }

    /** 客户端可通过 /sync/push 写入任意 mime，解析失败时退回二进制流而不是 500 */
    private MediaType mediaType(String mime) {
        if (mime == null || mime.isBlank()) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
        try {
            return MediaType.parseMediaType(mime);
        } catch (InvalidMediaTypeException e) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
    }

    private boolean etagMatches(String ifNoneMatch, String sha256) {
        if (ifNoneMatch == null || sha256 == null) {
            return false;
        }
        String quoted = '"' + sha256 + '"';
        for (String part : ifNoneMatch.split(",")) {
            String value = part.trim();
            if (value.startsWith("W/")) {
                value = value.substring(2).trim();
            }
            if (value.equals("*") || value.equals(quoted) || value.equals(sha256)) {
                return true;
            }
        }
        return false;
    }

    private long currentUserId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof AuthPrincipal principal)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED.value(), "未登录或登录已过期");
        }
        return principal.userId();
    }
}
