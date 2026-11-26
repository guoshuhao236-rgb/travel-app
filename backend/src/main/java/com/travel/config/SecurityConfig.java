package com.travel.config;

import com.travel.security.JwtAuthFilter;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.DefaultCorsProcessor;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.CorsFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Value("${app.cors.allowed-origins}")
    private String allowedOrigins;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, JwtAuthFilter jwtAuthFilter) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                // CORS 由下面的 CorsFilter（Servlet 级、最高优先级）统一处理，
                // 这样跨域被拒时也能返回 JSON 而不是空响应体
                .cors(cors -> cors.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        // /auth/** 全部放行，token 校验由 JwtAuthFilter 负责，受保护接口在控制器内自查
                        .requestMatchers("/auth/**").permitAll()
                        // 同步接口必须带有效 JWT，user_id 由令牌解析得出
                        .requestMatchers("/sync/**").authenticated()
                        .anyRequest().authenticated())
                // 未带/带了无效 token 时返回 401（默认是 403 空响应体），与 /auth/me 的错误结构保持一致
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint((request, response, authException) ->
                                writeJson(response, HttpStatus.UNAUTHORIZED, "未登录或登录已过期"))
                        .accessDeniedHandler((request, response, deniedException) ->
                                writeJson(response, HttpStatus.FORBIDDEN, "无权访问")))
                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    private void writeJson(HttpServletResponse response, HttpStatus status, String message) throws IOException {
        response.setStatus(status.value());
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write("{\"code\":" + status.value() + ",\"message\":\"" + message + "\"}");
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        // 使用 origin patterns：既支持精确来源，也支持本机任意端口的开发场景（如 5173/5174 同时跑）
        configuration.setAllowedOriginPatterns(originPatterns());
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        // X-Content-Sha256：素材上传时声明的内容哈希；ETag 供网页端做缓存校验
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Content-Sha256"));
        configuration.setExposedHeaders(List.of("ETag"));
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    /**
     * 以 Servlet Filter 形式注册，保证在安全过滤链之前处理预检请求；
     * 自定义 CorsProcessor 让被拒绝的来源返回和业务接口一致的 JSON 错误。
     */
    @Bean
    public FilterRegistrationBean<CorsFilter> corsFilterRegistration(CorsConfigurationSource corsConfigurationSource) {
        CorsFilter filter = new CorsFilter(corsConfigurationSource);
        filter.setCorsProcessor(new JsonCorsProcessor());
        FilterRegistrationBean<CorsFilter> registration = new FilterRegistrationBean<>(filter);
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
        return registration;
    }

    private List<String> originPatterns() {
        // 配置值可能带空格（如 "a, b"），必须 trim 并过滤空项，否则整条来源会失配
        LinkedHashSet<String> patterns = new LinkedHashSet<>();
        for (String origin : allowedOrigins.split(",")) {
            String value = origin.trim();
            if (!value.isEmpty()) {
                patterns.add(value);
            }
        }
        // 本机开发端口不固定（5173/5174/…），按模式放行；生产来源仍由 CORS_ORIGINS 精确配置
        patterns.add("http://localhost:*");
        patterns.add("http://127.0.0.1:*");
        return new ArrayList<>(patterns);
    }

    private static final class JsonCorsProcessor extends DefaultCorsProcessor {
        @Override
        protected void rejectRequest(ServerHttpResponse response) throws IOException {
            response.setStatusCode(HttpStatus.FORBIDDEN);
            response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
            response.getBody().write(
                    "{\"code\":403,\"message\":\"跨域来源不被允许，请把来源加入 CORS_ORIGINS\"}"
                            .getBytes(StandardCharsets.UTF_8));
        }
    }
}
