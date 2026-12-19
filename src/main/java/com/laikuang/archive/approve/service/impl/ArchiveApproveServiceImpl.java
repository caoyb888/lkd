package com.laikuang.archive.approve.service.impl;

import cn.dev33.satoken.stp.StpUtil;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.laikuang.archive.approve.domain.converter.ArchiveApproveConverter;
import com.laikuang.archive.approve.domain.dto.ApproveHistoryQuery;
import com.laikuang.archive.approve.domain.entity.ArchiveApproveLog;
import com.laikuang.archive.approve.domain.vo.ArchiveApproveLogVO;
import com.laikuang.archive.approve.mapper.ArchiveApproveLogMapper;
import com.laikuang.archive.approve.service.ArchiveApproveService;
import com.laikuang.archive.common.constant.ApproveAction;
import com.laikuang.archive.common.constant.ApproveBusinessType;
import com.laikuang.archive.common.domain.PageQuery;
import com.laikuang.archive.system.mapper.SysUserMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.List;

/**
 * 审批日志服务实现。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ArchiveApproveServiceImpl implements ArchiveApproveService {

    private final ArchiveApproveLogMapper approveLogMapper;
    private final ArchiveApproveConverter converter;
    private final SysUserMapper sysUserMapper;

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void saveLog(Integer businessType, Long targetId, String action, String opinion) {
        Long currentUserId = StpUtil.getLoginIdAsLong();

        ArchiveApproveLog entity = new ArchiveApproveLog();
        entity.setBusinessType(businessType);
        entity.setTargetId(targetId);
        entity.setApproverId(currentUserId);
        entity.setAction(action);
        entity.setOpinion(opinion);
        approveLogMapper.insert(entity);
    }

    @Override
    public List<ArchiveApproveLogVO> listLogsByTarget(Long targetId, Integer... businessTypes) {
        LambdaQueryWrapper<ArchiveApproveLog> wrapper = new LambdaQueryWrapper<ArchiveApproveLog>()
                .eq(ArchiveApproveLog::getTargetId, targetId);

        if (businessTypes != null && businessTypes.length > 0) {
            wrapper.in(ArchiveApproveLog::getBusinessType, Arrays.asList(businessTypes));
        }

        wrapper.orderByDesc(ArchiveApproveLog::getCreatedAt);

        List<ArchiveApproveLog> list = approveLogMapper.selectList(wrapper);
        List<ArchiveApproveLogVO> voList = converter.toVO(list);

        // 补充审批人姓名
        for (ArchiveApproveLogVO vo : voList) {
            var user = sysUserMapper.selectById(vo.getApproverId());
            if (user != null) {
                vo.setApproverName(user.getNickname());
            }
            vo.setActionName(resolveActionName(vo.getAction()));
        }
        return voList;
    }

    @Override
    public IPage<ArchiveApproveLogVO> historyPage(PageQuery pageQuery, Integer businessType, String action,
                                                  String approverName, String keyword,
                                                  String dateFrom, String dateTo) {
        // 审批人、档号的筛选都放进 SQL，在分页之前完成：
        // 之前先分页再在内存里过滤，审批人姓名还没填就比较，导致按审批人永远查不到、total 也不准。
        ApproveHistoryQuery q = new ApproveHistoryQuery();
        q.setBusinessType(businessType);
        q.setAction(StringUtils.hasText(action) ? action.trim() : null);
        if (StringUtils.hasText(dateFrom)) {
            q.setDateFrom(LocalDateTime.of(LocalDate.parse(dateFrom), LocalTime.MIN));
        }
        if (StringUtils.hasText(dateTo)) {
            q.setDateTo(LocalDateTime.of(LocalDate.parse(dateTo), LocalTime.MAX));
        }
        q.setApproverLike(toLike(approverName));
        q.setKeywordLike(toLike(keyword));

        Page<ArchiveApproveLogVO> page = new Page<>(pageQuery.getCurrent(), pageQuery.getPageSize());
        IPage<ArchiveApproveLogVO> result = approveLogMapper.selectHistoryPage(page, q);
        for (ArchiveApproveLogVO vo : result.getRecords()) {
            vo.setActionName(resolveActionName(vo.getAction()));
            vo.setBusinessTypeLabel(resolveBusinessTypeLabel(vo.getBusinessType()));
        }
        return result;
    }

    /** 转义 LIKE 通配符（MySQL 默认转义符为 \）并包成 %xxx%；空值返回 null 表示不筛选。 */
    static String toLike(String text) {
        if (!StringUtils.hasText(text)) {
            return null;
        }
        String escaped = text.trim()
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
        return "%" + escaped + "%";
    }

    private String resolveBusinessTypeLabel(Integer businessType) {
        if (businessType == null) {
            return "审批";
        }
        return switch (businessType) {
            case ApproveBusinessType.ARCHIVE_REVIEW -> "归档审核";
            case ApproveBusinessType.ARCHIVE_CONFIRM -> "归档确认";
            case ApproveBusinessType.DESTROY_APPROVE -> "销毁审批";
            case ApproveBusinessType.BORROW_APPROVE -> "借阅审批";
            default -> "审批";
        };
    }

    private String resolveActionName(String action) {
        return switch (action) {
            case ApproveAction.PASS -> "通过";
            case ApproveAction.REJECT -> "驳回";
            case ApproveAction.BACK -> "退回";
            case ApproveAction.APPLY -> "申请";
            default -> action;
        };
    }
}
