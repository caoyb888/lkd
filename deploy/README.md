# 灵动档案系统 · 部署手册

两种方式任选其一：

- **方式一 · systemd + Nginx + MySQL**：直接装在服务器上，适合已有运维体系、需要精细调优的环境。见下文「方式一」。
- **方式二 · Docker Compose**：一条命令起数据库、后端、前端三个容器，适合快速部署和内网离线环境。见文末「方式二」。

发布包（`scripts/release.sh` 生成的 `lingdong-archive-v<版本>.tar.gz`）两种方式都能用：

```
app/archive.jar   web/   sql/   deploy/   docker/   docker-compose.yml   .env.example
images/（带 --with-images 生成时才有）   README-部署.md（即本文）   VERSION
```

---

# 方式一：systemd + Nginx + MySQL

架构（单节点）：

```
浏览器 / 手机 ──443/TLS──> Nginx ──/        React 静态 dist
                             └──/api/──> 127.0.0.1:8080  Spring Boot jar（systemd，prod profile）
                                               ├──> MySQL 8.0（3306，同机或独立）
                                               └──> /data/lingdong/uploads（电子原文，仅经后端鉴权下载）
```

支持系统：Ubuntu 22.04/24.04、Debian 12、openEuler 22.03/24.03、RHEL/Rocky 9。

## 物料清单

| 文件 | 作用 |
|---|---|
| `provision.sh` | 一次性装环境：JDK17、Nginx、MySQL 客户端（可选服务端）、中文字体、Certbot，建用户和目录，SELinux/防火墙 |
| `../sql/init.sql` | **全新安装**建库脚本（表、分区、基础字典、管理员） |
| `../sql/upgrade/` | **旧版本升级**脚本（可重复执行） |
| `../sql/maint/add_year_partition.sql` | 年度分区扩容 |
| `lingdong.env.example` | 运行环境变量模板（数据库账号、品牌、目录），部署为 `/opt/lingdong/lingdong.env`（0600） |
| `lingdong-archive.service` | 后端 systemd 单元（G1GC、崩溃自启、sandbox 加固） |
| `nginx-lingdong.conf` | Nginx 站点：TLS + `/api` 反代 + SPA 回退 + 100M 上传 + gzip + 安全头 |
| `setup-tls.sh` | Let's Encrypt 证书签发（有域名时使用） |
| `backup.sh` | `mysqldump` 一致性备份 + 上传件打包 + 30 天轮转 |
| `deploy.sh` | 构建 / 推送 / 目标机就位重启（保留上一版用于回滚） |

目录约定：

| 路径 | 内容 |
|---|---|
| `/opt/lingdong/archive.jar` | 后端 jar |
| `/opt/lingdong/lingdong.env` | 环境变量（机密，0600） |
| `/opt/lingdong/logs/` | 后端日志 |
| `/var/www/lingdong/` | 前端 dist |
| `/data/lingdong/uploads/` | 电子原文 |
| `/var/backups/lingdong/` | 备份 |

---

## 全新安装

**1. 初始化环境**

```bash
sudo bash deploy/provision.sh                 # 数据库在别处
sudo bash deploy/provision.sh --with-mysql    # 同机安装 MySQL 8.0
```

**2. 建库、建应用账号、导入初始化脚本**

```sql
-- 以 MySQL root 登录执行
CREATE DATABASE lingdong_archive DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'lingdong_app'@'localhost' IDENTIFIED BY '强密码';   -- 跨机访问把 localhost 换成应用机 IP
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES,
      CREATE TEMPORARY TABLES, LOCK TABLES, EXECUTE, CREATE ROUTINE, ALTER ROUTINE,
      SHOW VIEW, TRIGGER ON lingdong_archive.* TO 'lingdong_app'@'localhost';
GRANT PROCESS ON *.* TO 'lingdong_app'@'localhost';                  -- mysqldump 备份需要
FLUSH PRIVILEGES;
```

```bash
mysql -uroot -p lingdong_archive < sql/init.sql
```

> ⚠ `init.sql` 含 `DROP TABLE IF EXISTS`，**只能用于全新库**。已有数据的库请走下文「旧版本升级」。
> `init.sql` 固定使用库名 `lingdong_archive`；如需别的库名，先改脚本开头的 `CREATE DATABASE` / `USE`。

**3. 发布产物**

有发布包时，拷到目标机解压后在包目录里执行（把 jar、dist、deploy、sql 放到约定目录）：

```bash
tar xzf lingdong-archive-v1.0.0.tar.gz && cd lingdong-archive-v1.0.0
sudo install -d /opt/lingdong && sudo cp -a deploy sql /opt/lingdong/
sudo cp app/archive.jar /opt/lingdong/archive.jar.new && sudo rm -rf /var/www/lingdong.new && sudo cp -a web /var/www/lingdong.new
```

> 第 5 步之后的升级可以直接 `sudo bash deploy/deploy.sh release`（一步完成拷贝、替换、重启）。

没有发布包时，在有 JDK17、Maven、Node 22 的构建机上从源码构建并推送：

```bash
NPM_REGISTRY=https://registry.npmmirror.com bash deploy/deploy.sh push root@<目标机>
```

**4. 配置环境变量**

```bash
sudo cp /opt/lingdong/deploy/lingdong.env.example /opt/lingdong/lingdong.env
sudo vi /opt/lingdong/lingdong.env      # 数据库密码、单位名称 ORG_NAME 等
sudo chown lingdong:lingdong /opt/lingdong/lingdong.env && sudo chmod 600 /opt/lingdong/lingdong.env
```

**5. 注册后端服务并发布**

```bash
sudo cp /opt/lingdong/deploy/lingdong-archive.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable lingdong-archive
sudo bash /opt/lingdong/deploy/deploy.sh local
journalctl -u lingdong-archive -f
```

**6. 启用 Nginx 站点**

有域名：先申请证书，再启用含 443 的配置。

```bash
sudo bash /opt/lingdong/deploy/setup-tls.sh your.domain.com you@example.com
sudo sed -i 's/your.domain.com/真实域名/g' /opt/lingdong/deploy/nginx-lingdong.conf
# Ubuntu/Debian
sudo cp /opt/lingdong/deploy/nginx-lingdong.conf /etc/nginx/sites-available/lingdong
sudo ln -sf /etc/nginx/sites-available/lingdong /etc/nginx/sites-enabled/lingdong
sudo rm -f /etc/nginx/sites-enabled/default
# openEuler/RHEL
sudo cp /opt/lingdong/deploy/nginx-lingdong.conf /etc/nginx/conf.d/lingdong.conf
sudo nginx -t && sudo systemctl reload nginx
```

内网无域名：删除配置中的 80→443 跳转和整个 443 server 里的 `ssl_*` 行，把 `listen 443 ssl` 改为 `listen 80`。

**7. 首次登录**：`admin` / `Admin@123`（应用启动时写入 Argon2id 哈希），**登录后立即修改密码**。

**8. 每日备份**

```bash
sudo crontab -e
0 2 * * *  /opt/lingdong/deploy/backup.sh >> /var/log/lingdong-backup.log 2>&1
```

把 `/var/backups/lingdong` 同步到**异地/对象存储**，并**演练一次恢复**（命令见 `backup.sh` 头部注释）。

---

## 旧版本升级（已有 MySQL 数据）

```bash
sudo bash /opt/lingdong/deploy/backup.sh                         # 1. 先备份
mysql -h<host> -u<user> -p <库名> < sql/upgrade/V1.0.0__generic.sql  # 2. 升级结构（可重复执行）
```

旧版本库名为 `laikuang_archive` 的，可在 env 中保留 `DB_NAME=laikuang_archive`，无需改库名。

升级脚本做了什么：

1. `sys_dict_item` 增加 `parent_value` 列（类目三级联动）。
2. 补齐 `category_l3`、`equipment_code` 字典主表。
3. 案卷号三位改两位（`001` → `01`），同步卷内文件和借阅记录中的档号；如果发现新旧档号冲突，会中止并且不做任何修改。

> 本版本只支持 MySQL 8.0，不再支持 SQL Server。

---

## 年度分区扩容

`archive_volume` / `archive_file` 按年度分区，预置到 2027 年。每年年底为下一年切出分区：

```bash
# 修改脚本中的 @target_year 后执行（可重复执行）
mysql -h<host> -u<user> -p <库名> < sql/maint/add_year_partition.sql
```

---

## 日常运维

```bash
systemctl status lingdong-archive         # 后端状态
journalctl -u lingdong-archive -f         # 后端日志（亦见 /opt/lingdong/logs/archive.log）
systemctl restart lingdong-archive        # 重启后端（改 env 后需要）
```

**发版**：发布包解压后 `sudo bash deploy/deploy.sh release`；或构建机 `deploy.sh push` → 目标机 `deploy.sh local`（替换 jar 和 dist、重启、reload Nginx）。
**回滚**：`/opt/lingdong/archive.jar.prev`、`/var/www/lingdong.prev` 为上一版，换回后重启即可。

## 常见问题

| 现象 | 处理 |
|---|---|
| 打印 PDF 中文空白 | 安装 wqy-zenhei 字体（provision.sh 已装），或在 env 设置 `PDF_FONT_PATH` |
| 上传大文件返回 413 | Nginx `client_max_body_size` 与 env `UPLOAD_MAX_SIZE` 保持一致 |
| openEuler 上 Nginx 502 | SELinux 未放行反代：`setsebool -P httpd_can_network_connect 1` |
| 换单位名称 | 改 env 中 `ORG_NAME` / `COVER_SHORT` 等后 `systemctl restart lingdong-archive`，前端无需重新构建 |

---

# 方式二：Docker Compose

```
浏览器 / 手机 ──HTTP_PORT──> web（nginx:1.27，React dist，/api 反代）
                               └──> app（temurin 17 JRE + 中文字体，prod profile）
                                       ├──> db（mysql:8.0，首次启动自动执行 init.sql）
                                       └──> uploads 数据卷（电子原文，仅经后端鉴权下载）
```

需要 Docker 24+ 与 Compose v2。数据卷 `mysql-data`、`uploads`、`app-logs` 与容器分离，升级或重建镜像不丢数据。

**1. 配置**

```bash
cp .env.example .env
vi .env          # 必改 DB_ROOT_PASSWORD、DB_PASSWORD；按需改 ORG_NAME、HTTP_PORT、UPLOAD_MAX_MB
chmod 600 .env
```

> 两个数据库密码在**首次启动**时写入数据卷，之后再改 `.env` 不会改库里的密码。

**2. 启动**

能联网、有源码（仓库目录）：

```bash
docker compose up -d --build
# 国内网络可在 .env 里设置 MAVEN_MIRROR / NPM_REGISTRY / APT_MIRROR 加速构建
```

内网离线（发布包带 `images/`）：

```bash
for f in images/*.tar.gz; do docker load -i "$f"; done
docker compose up -d          # 不要加 --build，发布包里没有源码
```

首次启动要等 MySQL 执行完 `init.sql`（约 1 分钟），`docker compose ps` 三个服务都显示 `healthy` 即可访问 `http://服务器IP:HTTP_PORT`，用 `admin` / `Admin@123` 登录，**登录后立即修改密码**。

**3. 日常运维**

```bash
docker compose ps                      # 状态
docker compose logs -f app             # 后端日志
docker compose up -d                   # 改 .env（品牌、JVM 参数等）后重建容器
docker compose down                    # 停止（数据卷保留；加 -v 会删除全部数据，慎用）
```

**升级**：拉新代码后 `docker compose up -d --build`，或在发布包里 `docker load` 新镜像后 `docker compose up -d`。数据库结构有变化时，先备份再执行 `sql/upgrade/` 下的新脚本：

```bash
docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" lingdong_archive' < sql/upgrade/V1.0.0__generic.sql
```

**备份与恢复**

```bash
# 数据库
docker compose exec -T db sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers lingdong_archive' | gzip > db-$(date +%F).sql.gz
# 电子原文
docker run --rm -v lingdong_uploads:/data -v "$PWD":/backup alpine tar czf /backup/uploads-$(date +%F).tar.gz -C /data .
# 恢复数据库
gunzip -c db-2026-01-01.sql.gz | docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" lingdong_archive'
```

数据卷名的前缀是 `.env` 里的 `COMPOSE_PROJECT_NAME`（默认 `lingdong`），`docker volume ls` 可以查看。备份同样要同步到异地，并演练一次恢复。

**年度分区扩容**：

```bash
docker compose exec -T db sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" lingdong_archive' < sql/maint/add_year_partition.sql
```

**HTTPS**：web 容器只提供 HTTP。两种做法任选：

- 宿主机 Nginx / Caddy 终结 TLS 后转发到 `127.0.0.1:HTTP_PORT`（`.env` 设 `HTTP_BIND=127.0.0.1`，只让反代访问）。宿主机 Nginx 可参考 `deploy/nginx-lingdong.conf`，把 `/` 和 `/api/` 都 `proxy_pass` 到 web 容器，`client_max_body_size` 与 `UPLOAD_MAX_MB` 一致。
- 把证书挂进 web 容器：另写一个 443 的 server 配置挂到 `/etc/nginx/conf.d/`，并映射 443 端口。

**常见问题**

| 现象 | 处理 |
|---|---|
| app 一直不 healthy | `docker compose logs app`；多为数据库密码与首次初始化时不一致（删卷重建前先备份） |
| 页面能开但接口 502 | app 还没启动完，等 `healthy`；或看 app 日志 |
| 上传大文件返回 413 | 改 `.env` 的 `UPLOAD_MAX_MB` 后 `docker compose up -d --build`（前端提示需重新构建） |
| 换单位名称 | 改 `.env` 的 `ORG_NAME` 等后 `docker compose up -d`，无需重新构建 |
