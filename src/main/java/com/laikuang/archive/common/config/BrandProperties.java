package com.laikuang.archive.common.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * 品牌信息配置（application.yml → archive.brand.*）。
 * 单位换名只需改环境变量后重启，无需重新构建前端。
 */
@Data
@Component
@ConfigurationProperties(prefix = "archive.brand")
public class BrandProperties {

    /** 系统名称：登录页、浏览器标题、顶栏 */
    private String appName = "灵动档案系统";

    /** 单位名称：登录页副标题、导入模板示例、演示数据 */
    private String orgName = "灵动档案系统";

    /** 打印封皮"全宗名称"栏简称（竖排，建议 2–4 字） */
    private String coverShort = "灵动";

    /** 打印封皮落款 */
    private String archiveRoom = "档案室";
}
