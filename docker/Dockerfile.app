# ───────────────────────────────────────────────────────────────
# 灵动档案系统 · 后端镜像
# 多阶段：maven + temurin 17 构建 → temurin 17 JRE 运行（含中文字体，供 PDF 打印）
# 构建上下文为仓库根目录：docker compose build app
#
# 可选构建参数（国内网络推荐）：
#   MAVEN_MIRROR  如 https://maven.aliyun.com/repository/public
#   APT_MIRROR    如 mirrors.aliyun.com（替换 Ubuntu 软件源主机名）
# ───────────────────────────────────────────────────────────────
FROM maven:3.9-eclipse-temurin-17 AS build
ARG MAVEN_MIRROR=
WORKDIR /src
RUN if [ -n "$MAVEN_MIRROR" ]; then \
      mkdir -p /root/.m2 && printf '<settings><mirrors><mirror><id>m</id><mirrorOf>*</mirrorOf><url>%s</url></mirror></mirrors></settings>' "$MAVEN_MIRROR" > /root/.m2/settings.xml; \
    fi
# 先只拷 pom 拉依赖，源码改动时可复用这一层缓存
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -q package -DskipTests && cp target/archive-*.jar /src/archive.jar

FROM eclipse-temurin:17-jre
ARG APT_MIRROR=
ENV TZ=Asia/Shanghai LANG=C.UTF-8
RUN if [ -n "$APT_MIRROR" ]; then \
      sed -i "s#//[a-z.]*ubuntu.com#//$APT_MIRROR#g" /etc/apt/sources.list.d/ubuntu.sources 2>/dev/null || sed -i "s#//[a-z.]*ubuntu.com#//$APT_MIRROR#g" /etc/apt/sources.list; \
    fi \
 && apt-get update \
 && apt-get install -y --no-install-recommends fonts-wqy-zenhei curl tzdata \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd -r lingdong && useradd -r -g lingdong -d /app lingdong \
 && mkdir -p /app/logs /data/uploads && chown -R lingdong:lingdong /app /data/uploads
WORKDIR /app
COPY --from=build /src/archive.jar /app/archive.jar
USER lingdong
ENV SPRING_PROFILES_ACTIVE=prod \
    UPLOAD_DIR=/data/uploads \
    LOG_DIR=/app/logs \
    JAVA_OPTS="-XX:MaxRAMPercentage=70 -XX:+UseG1GC -Dfile.encoding=UTF-8"
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=90s --retries=5 \
  CMD curl -fs http://127.0.0.1:8080/api/system/branding >/dev/null || exit 1
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/archive.jar"]
