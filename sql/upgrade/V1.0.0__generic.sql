-- ===========================================================
-- 灵动档案系统 v1.0.0 升级脚本（MySQL 8.0，可重复执行）
--
-- 适用：已有 MySQL 库、由旧版本（莱矿定制版）升级的环境。全新安装请直接用 sql/init.sql。
-- 用法：mysql -h<host> -u<user> -p <库名> < sql/upgrade/V1.0.0__generic.sql
-- 执行前务必备份：deploy/backup.sh 或 mysqldump --single-transaction。
--
-- 内容：
--   1. sys_dict_item 增加 parent_value 列（类目三级树形联动）
--   2. 补齐 category_l3（三级类目）字典主表记录
--   3. 档号案卷号三位 → 两位（001 → 01），同步卷内文件与借阅记录中的档号
-- 本脚本只补结构和必要的字典主表，不改业务分类数据；类目树请在「系统管理 → 数据字典」维护。
-- ===========================================================

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS `upgrade_v1_0_0`;
DELIMITER $$
CREATE PROCEDURE `upgrade_v1_0_0`()
BEGIN
  DECLARE v_conflicts INT DEFAULT 0;
  DECLARE v_rows INT DEFAULT 0;

  -- ── 1. parent_value 列 ────────────────────────────────────
  IF NOT EXISTS (SELECT 1 FROM information_schema.COLUMNS
                 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sys_dict_item'
                   AND COLUMN_NAME = 'parent_value') THEN
    ALTER TABLE `sys_dict_item`
      ADD COLUMN `parent_value` VARCHAR(50) DEFAULT NULL
      COMMENT '父级字典项值（树形关联用，NULL=顶级）' AFTER `sort_order`;
    SELECT '1. 已新增 sys_dict_item.parent_value' AS step;
  ELSE
    SELECT '1. parent_value 已存在，跳过' AS step;
  END IF;

  -- ── 2. 三级类目字典主表 ───────────────────────────────────
  INSERT IGNORE INTO `sys_dict` (`dict_code`, `dict_name`) VALUES ('category_l3', '三级类目');
  INSERT IGNORE INTO `sys_dict` (`dict_code`, `dict_name`) VALUES ('equipment_code', '设备代号');
  SELECT '2. 字典主表 category_l3 / equipment_code 已就绪' AS step;

  -- ── 3. 案卷号两位化 ───────────────────────────────────────
  -- 仅处理 "0NN" 形式（< 100）且档号尾段与案卷号一致的记录；100 及以上保持三位。
  DROP TEMPORARY TABLE IF EXISTS `tmp_vol_map`;
  CREATE TEMPORARY TABLE `tmp_vol_map` AS
    SELECT `record_id`, `year`,
           `archive_no` AS old_no,
           CONCAT(LEFT(`archive_no`, CHAR_LENGTH(`archive_no`) - 3), RIGHT(`volume_no`, 2)) AS new_no,
           RIGHT(`volume_no`, 2) AS new_vol
    FROM `archive_volume`
    WHERE `volume_no` REGEXP '^0[0-9]{2}$'
      AND `archive_no` LIKE CONCAT('%.', `volume_no`);

  SELECT COUNT(*) INTO v_rows FROM `tmp_vol_map`;

  -- 冲突检查：新档号在同一年度已存在则中止，避免破坏唯一索引 uk_archive_no_year
  SELECT COUNT(*) INTO v_conflicts
    FROM `archive_volume` v JOIN `tmp_vol_map` m
      ON v.`archive_no` = m.new_no AND v.`year` = m.`year`;
  IF v_conflicts > 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '案卷号两位化中止：存在新旧档号冲突，请先人工处理（见 tmp_vol_map 逻辑）';
  END IF;

  IF v_rows > 0 THEN
    START TRANSACTION;
      UPDATE `archive_volume` v JOIN `tmp_vol_map` m
         ON v.`record_id` = m.`record_id` AND v.`year` = m.`year`
        SET v.`archive_no` = m.new_no, v.`volume_no` = m.new_vol;

      UPDATE `archive_file` f JOIN `tmp_vol_map` m
         ON f.`archive_no` = m.old_no AND f.`year` = m.`year`
        SET f.`archive_no` = m.new_no, f.`volume_no` = m.new_vol;

      -- 借阅表无年度列；新档号由旧档号唯一推导，按 DISTINCT 映射更新
      DROP TEMPORARY TABLE IF EXISTS `tmp_no_map`;
      CREATE TEMPORARY TABLE `tmp_no_map` AS SELECT DISTINCT old_no, new_no FROM `tmp_vol_map`;
      UPDATE `archive_borrow` b JOIN `tmp_no_map` n ON b.`archive_no` = n.old_no
        SET b.`archive_no` = n.new_no;
    COMMIT;
    SELECT CONCAT('3. 案卷号两位化完成，更新案卷 ', v_rows, ' 条') AS step;
  ELSE
    SELECT '3. 无三位案卷号需要处理，跳过' AS step;
  END IF;

  DROP TEMPORARY TABLE IF EXISTS `tmp_vol_map`;
  DROP TEMPORARY TABLE IF EXISTS `tmp_no_map`;
END$$
DELIMITER ;

CALL `upgrade_v1_0_0`();
DROP PROCEDURE IF EXISTS `upgrade_v1_0_0`;
