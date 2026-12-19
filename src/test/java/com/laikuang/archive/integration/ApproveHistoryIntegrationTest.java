package com.laikuang.archive.integration;

import cn.dev33.satoken.SaManager;
import cn.dev33.satoken.spring.SaTokenContextForSpringInJakartaServlet;
import cn.dev33.satoken.stp.StpUtil;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.laikuang.archive.approve.domain.entity.ArchiveApproveLog;
import com.laikuang.archive.approve.domain.vo.ArchiveApproveLogVO;
import com.laikuang.archive.approve.mapper.ArchiveApproveLogMapper;
import com.laikuang.archive.approve.service.ArchiveApproveService;
import com.laikuang.archive.borrow.domain.entity.ArchiveBorrow;
import com.laikuang.archive.borrow.mapper.ArchiveBorrowMapper;
import com.laikuang.archive.common.constant.ApproveAction;
import com.laikuang.archive.common.constant.ApproveBusinessType;
import com.laikuang.archive.common.domain.PageQuery;
import com.laikuang.archive.common.util.PasswordUtil;
import com.laikuang.archive.system.domain.dto.LoginDTO;
import com.laikuang.archive.system.domain.entity.SysUser;
import com.laikuang.archive.system.mapper.SysUserMapper;
import com.laikuang.archive.system.service.AuthService;
import com.laikuang.archive.volume.domain.dto.ArchiveVolumeSaveDTO;
import com.laikuang.archive.volume.domain.vo.ArchiveVolumeVO;
import com.laikuang.archive.volume.service.ArchiveVolumeService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;

/**
 * 审批历史分页：按审批人、档号、动作筛选必须在分页前完成，total 与筛选结果一致。
 */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class ApproveHistoryIntegrationTest {

    @Autowired private ArchiveApproveService approveService;
    @Autowired private ArchiveApproveLogMapper approveLogMapper;
    @Autowired private ArchiveVolumeService volumeService;
    @Autowired private ArchiveBorrowMapper borrowMapper;
    @Autowired private SysUserMapper userMapper;
    @Autowired private AuthService authService;

    private SysUser approver;
    private ArchiveVolumeVO volume;
    private ArchiveBorrow borrow;

    @BeforeEach
    void setUp() {
        if (!(SaManager.getSaTokenContext() instanceof SaTokenContextForSpringInJakartaServlet)) {
            SaManager.setSaTokenContext(new SaTokenContextForSpringInJakartaServlet());
        }
        StpUtil.logout();
        LoginDTO login = new LoginDTO();
        login.setUsername("admin");
        login.setPassword("Admin@123");
        authService.login(login);

        String suffix = String.valueOf(System.nanoTime());
        approver = new SysUser();
        approver.setUsername("hist_" + suffix);
        approver.setPassword(PasswordUtil.encode("Pass@123"));
        approver.setNickname("历史审批员" + suffix);
        approver.setDeptId(1L);
        approver.setRole("archive_admin");
        approver.setStatus(1);
        userMapper.insert(approver);

        ArchiveVolumeSaveDTO dto = new ArchiveVolumeSaveDTO();
        dto.setYear("2026");
        dto.setFondsNo("01");
        dto.setCategoryL1("8");
        dto.setCategoryL2("01");
        dto.setCategoryL3("0101");
        dto.setDeviceCode("01");
        dto.setVolumeTitle("审批历史测试-" + suffix);
        dto.setCopies(1);
        volume = volumeService.createVolume(dto);

        borrow = new ArchiveBorrow();
        borrow.setBorrowerId(approver.getUserId());
        borrow.setBorrowerDept("测试部门");
        borrow.setArchiveNo("HIST-" + suffix);
        borrow.setApplyCount(1);
        borrow.setStatus(1);
        borrowMapper.insert(borrow);

        // 该审批人 3 条案卷审批 + 1 条借阅审批
        insertLog(ApproveBusinessType.ARCHIVE_REVIEW, volume.getRecordId(), ApproveAction.PASS);
        insertLog(ApproveBusinessType.ARCHIVE_CONFIRM, volume.getRecordId(), ApproveAction.BACK);
        insertLog(ApproveBusinessType.ARCHIVE_REVIEW, volume.getRecordId(), ApproveAction.REJECT);
        insertLog(ApproveBusinessType.BORROW_APPROVE, borrow.getBorrowId(), ApproveAction.PASS);
    }

    @Test
    @DisplayName("按审批人姓名筛选：total 准确，姓名已填充")
    void filterByApproverName() {
        IPage<ArchiveApproveLogVO> page = history(null, null, approver.getNickname(), null, 10);
        assertEquals(4, page.getTotal());
        assertEquals(4, page.getRecords().size());
        assertTrue(page.getRecords().stream().allMatch(r -> approver.getNickname().equals(r.getApproverName())));
    }

    @Test
    @DisplayName("按审批人筛选时分页：每页 2 条，total 仍为 4")
    void filterByApproverNameIsPagedAfterFiltering() {
        IPage<ArchiveApproveLogVO> page = history(null, null, approver.getNickname(), null, 2);
        assertEquals(4, page.getTotal());
        assertEquals(2, page.getRecords().size());
    }

    @Test
    @DisplayName("按登录名也能筛到审批人")
    void filterByApproverUsername() {
        assertEquals(4, history(null, null, approver.getUsername(), null, 10).getTotal());
    }

    @Test
    @DisplayName("keyword 按案卷档号筛选，档号已填充")
    void keywordMatchesVolumeArchiveNo() {
        IPage<ArchiveApproveLogVO> page = history(null, null, approver.getNickname(), volume.getArchiveNo(), 10);
        assertEquals(3, page.getTotal());
        assertTrue(page.getRecords().stream().allMatch(r -> volume.getArchiveNo().equals(r.getTargetArchiveNo())));
    }

    @Test
    @DisplayName("keyword 按借阅单档号筛选借阅审批")
    void keywordMatchesBorrowArchiveNo() {
        IPage<ArchiveApproveLogVO> page = history(null, null, null, borrow.getArchiveNo(), 10);
        assertEquals(1, page.getTotal());
        ArchiveApproveLogVO vo = page.getRecords().get(0);
        assertEquals(ApproveBusinessType.BORROW_APPROVE, vo.getBusinessType());
        assertEquals(borrow.getArchiveNo(), vo.getTargetArchiveNo());
        assertEquals("借阅审批", vo.getBusinessTypeLabel());
    }

    @Test
    @DisplayName("keyword 也匹配审批人（前端搜索框为「档号 / 审批人」）")
    void keywordMatchesApprover() {
        assertEquals(4, history(null, null, null, approver.getNickname(), 10).getTotal());
    }

    @Test
    @DisplayName("业务类型 + 动作筛选")
    void filterByBusinessTypeAndAction() {
        IPage<ArchiveApproveLogVO> page = history(ApproveBusinessType.ARCHIVE_REVIEW, ApproveAction.REJECT,
                approver.getNickname(), null, 10);
        assertEquals(1, page.getTotal());
        assertEquals("驳回", page.getRecords().get(0).getActionName());
        assertEquals("归档审核", page.getRecords().get(0).getBusinessTypeLabel());
    }

    @Test
    @DisplayName("LIKE 通配符被转义：搜 % 不会匹配全部")
    void likeWildcardsAreEscaped() {
        assertEquals(0, history(null, null, approver.getNickname(), "%", 10).getTotal());
        assertEquals(0, history(null, null, "%", null, 10).getTotal());
    }

    private IPage<ArchiveApproveLogVO> history(Integer businessType, String action,
                                               String approverName, String keyword, long size) {
        PageQuery pq = new PageQuery();
        pq.setSize(size);
        return approveService.historyPage(pq, businessType, action, approverName, keyword, null, null);
    }

    private void insertLog(int businessType, Long targetId, String action) {
        ArchiveApproveLog log = new ArchiveApproveLog();
        log.setBusinessType(businessType);
        log.setTargetId(targetId);
        log.setApproverId(approver.getUserId());
        log.setAction(action);
        log.setOpinion("测试");
        approveLogMapper.insert(log);
    }
}
