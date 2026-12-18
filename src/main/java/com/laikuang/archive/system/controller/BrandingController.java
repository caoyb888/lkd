package com.laikuang.archive.system.controller;

import com.laikuang.archive.common.config.BrandProperties;
import com.laikuang.archive.common.result.Result;
import com.laikuang.archive.system.domain.vo.BrandingVO;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 品牌信息接口。
 *   GET /api/system/branding — 匿名可访问（已在 WebMvcConfig 放行），供登录页与全站标题使用
 */
@RestController
@RequestMapping("/system")
@RequiredArgsConstructor
public class BrandingController {

    private final BrandProperties brand;

    @GetMapping("/branding")
    public Result<BrandingVO> branding() {
        return Result.success(new BrandingVO(
                brand.getAppName(), brand.getOrgName(), brand.getCoverShort(), brand.getArchiveRoom()));
    }
}
