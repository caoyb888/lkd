package com.laikuang.archive.approve.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.laikuang.archive.approve.domain.dto.ApproveHistoryQuery;
import com.laikuang.archive.approve.domain.entity.ArchiveApproveLog;
import com.laikuang.archive.approve.domain.vo.ArchiveApproveLogVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

@Mapper
public interface ArchiveApproveLogMapper extends BaseMapper<ArchiveApproveLog> {

    /**
     * 审批历史分页（关联审批人姓名与目标档号，筛选在分页前完成）。
     */
    IPage<ArchiveApproveLogVO> selectHistoryPage(IPage<ArchiveApproveLogVO> page,
                                                 @Param("q") ApproveHistoryQuery q);
}
