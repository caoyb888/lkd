package com.laikuang.archive.approve.domain.dto;

import lombok.Data;

import java.time.LocalDateTime;

/**
 * 审批历史分页查询条件（Service → Mapper）。
 *
 * <p>*Like 字段是已转义并带 % 的 LIKE 参数，为 null 表示不按该项筛选。
 */
@Data
public class ApproveHistoryQuery {

    private Integer businessType;

    private String action;

    private LocalDateTime dateFrom;

    private LocalDateTime dateTo;

    /** 审批人姓名或登录名 */
    private String approverLike;

    /** 档号或审批人（前端搜索框「档号 / 审批人」） */
    private String keywordLike;
}
