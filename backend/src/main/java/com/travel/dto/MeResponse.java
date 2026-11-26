package com.travel.dto;

public class MeResponse {

    private final Long userId;
    private final String email;

    public MeResponse(Long userId, String email) {
        this.userId = userId;
        this.email = email;
    }

    public Long getUserId() {
        return userId;
    }

    public String getEmail() {
        return email;
    }
}
