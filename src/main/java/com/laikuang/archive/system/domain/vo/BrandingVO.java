package com.laikuang.archive.system.domain.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * 品牌信息（匿名可读，登录页渲染前加载）。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class BrandingVO {
    private String appName;
    private String orgName;
    private String coverShort;
    private String archiveRoom;
}
