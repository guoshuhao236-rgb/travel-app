package com.travel.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * 素材存储配置。默认值都相对项目内数据目录，避免写死绝对路径；
 * 需要时用环境变量 ASSETS_DIR / ASSETS_MAX_BYTES 覆盖。
 */
@Component
@ConfigurationProperties(prefix = "app.assets")
public class AssetsProperties {

    /** 素材根目录，相对路径按进程工作目录解析 */
    private String dir = "data/assets";

    /** 单文件大小上限（字节），默认 25MB */
    private long maxBytes = 25L * 1024 * 1024;

    public String getDir() {
        return dir;
    }

    public void setDir(String dir) {
        this.dir = dir;
    }

    public long getMaxBytes() {
        return maxBytes;
    }

    public void setMaxBytes(long maxBytes) {
        this.maxBytes = maxBytes;
    }
}
