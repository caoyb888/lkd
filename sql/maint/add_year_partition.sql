-- ===========================================================
-- 年度分区扩容（MySQL 8.0，可重复执行）
--
-- archive_volume / archive_file 按 year RANGE COLUMNS 分区，预置到 p_2027 + p_future。
-- 每年年底（或新年度数据录入前）为下一年切出独立分区，保证分区裁剪生效。
--
-- 用法：先修改下面的 @target_year，再执行
--   mysql -h<host> -u<user> -p <库名> < sql/maint/add_year_partition.sql
-- 一次只加一个年度；如需补多年，按年份从小到大依次执行。
-- ===========================================================

SET @target_year := '2028';

DROP PROCEDURE IF EXISTS `add_year_partition`;
DELIMITER $$
CREATE PROCEDURE `add_year_partition`(IN p_table VARCHAR(64), IN p_year CHAR(4))
BEGIN
  DECLARE v_next CHAR(4);
  SET v_next = CAST(CAST(p_year AS UNSIGNED) + 1 AS CHAR);

  IF EXISTS (SELECT 1 FROM information_schema.PARTITIONS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table
               AND PARTITION_NAME = CONCAT('p_', p_year)) THEN
    SELECT CONCAT(p_table, '.p_', p_year, ' 已存在，跳过') AS result;
  ELSE
    SET @ddl = CONCAT('ALTER TABLE `', p_table, '` REORGANIZE PARTITION p_future INTO (',
                      'PARTITION p_', p_year, ' VALUES LESS THAN (''', v_next, '''), ',
                      'PARTITION p_future VALUES LESS THAN (MAXVALUE))');
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
    SELECT CONCAT(p_table, '.p_', p_year, ' 已创建') AS result;
  END IF;
END$$
DELIMITER ;

CALL `add_year_partition`('archive_volume', @target_year);
CALL `add_year_partition`('archive_file',   @target_year);
DROP PROCEDURE IF EXISTS `add_year_partition`;
