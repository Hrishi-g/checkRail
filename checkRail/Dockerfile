# --- Stage 1: Build stage ---
FROM maven:3.9.6-eclipse-temurin-21-alpine AS builder
WORKDIR /app

# Cache Maven dependencies before copying source code
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn -B dependency:go-offline

COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -B clean package -DskipTests

# Extract Spring Boot layers using Spring Boot 4+ tools mode
RUN set -eux; \
    JAR_FILE=$(ls target/*.jar | grep -v '\.original$' | head -n 1); \
    java -Djarmode=tools -jar "$JAR_FILE" extract --layers --launcher --destination /app/extracted

# --- Stage 2: Lightweight Production run stage ---
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

# Set timezone
RUN apk add --no-cache tzdata
ENV TZ=Asia/Kolkata

# Create non-root user
RUN addgroup -S spring && adduser -S spring -G spring

# Copy extracted layers in order from least-frequently to most-frequently changed
COPY --from=builder --chown=spring:spring /app/extracted/dependencies/ ./
COPY --from=builder --chown=spring:spring /app/extracted/spring-boot-loader/ ./
COPY --from=builder --chown=spring:spring /app/extracted/snapshot-dependencies/ ./
COPY --from=builder --chown=spring:spring /app/extracted/application/ ./

USER spring:spring

EXPOSE 8080

# Tune JVM for 512 MB RAM container
ENV JAVA_OPTS="-XX:MaxRAMPercentage=60.0 -XX:MaxMetaspaceSize=112m -XX:+UseSerialGC -XX:+ExitOnOutOfMemoryError"

# Use exec so Java receives SIGTERM directly for clean shutdowns
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS org.springframework.boot.loader.launch.JarLauncher"]