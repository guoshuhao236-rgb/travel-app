package com.travel.exception;

import org.springframework.http.ResponseEntity;

public class ApiError {

    private final int code;
    private final String message;

    public ApiError(int code, String message) {
        this.code = code;
        this.message = message;
    }

    public int getCode() {
        return code;
    }

    public String getMessage() {
        return message;
    }

    public static ResponseEntity<ApiError> of(ApiException e) {
        return ResponseEntity.status(e.getStatus())
                .body(new ApiError(e.getStatus(), e.getMessage()));
    }
}
