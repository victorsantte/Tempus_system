# syntax=docker/dockerfile:1
# Calculadora RTC — Simples Nacional (Receita Federal do Brasil)
# Uso:
#   docker build -t calculadora-simples-nacional .
#   docker run --rm -p 8082:8082 -p 9103:9103 calculadora-simples-nacional

# ── Stage 1: build + geração do banco SQLite (Flyway) ───────────────────────
FROM eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec AS build

WORKDIR /build

# O Maven Wrapper 3.2.0 baixa o Maven 3.9.5 com curl e extrai com unzip;
# a imagem base não traz nenhum dos dois.
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl unzip ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
COPY src/ src/
# A pasta flyway/ é a cópia vendorizada do repositório regime-regular, exigida
# pelo README deste projeto (passo 3) para gerar o banco compartilhado.
COPY flyway/ flyway/

# O perfil `offline` só inicia com ./calculadora/db/calculadora-pro.db gerado.
# O Flyway NÃO roda no start da aplicação (README, passo 3): a migração é
# manual, feita aqui no build com flyway-pro.conf.
RUN chmod +x mvnw \
    && ./mvnw -B clean package -DskipTests \
    && mkdir -p ./calculadora/db \
    && ./mvnw -B flyway:migrate -Dflyway.configFiles=./flyway/flyway-pro.conf --errors

# ── Stage 2: runtime ────────────────────────────────────────────────────────
FROM eclipse-temurin:25-jre@sha256:9d77fb5aea608a432ba5d27f56955e785b8f7f2f646672f702d1c662d4de556c AS runtime

RUN groupadd --system --gid 10001 app \
    && useradd --system --uid 10001 --gid app --home-dir /app --shell /usr/sbin/nologin app

WORKDIR /app

COPY --from=build --chown=app:app /build/target/api-simples-nacional.jar ./app.jar
COPY --from=build --chown=app:app /build/calculadora ./calculadora

USER app

# 8082 = API (context-path /api) | 9103 = actuator (/health, /metrics)
EXPOSE 8082 9103

# Perfil lido do banco SQLite embarcado (application-offline.yml)
ENV SPRING_PROFILES_ACTIVE=offline

# Healthcheck no porto de gestão sem depender de curl na imagem
HEALTHCHECK --interval=30s --timeout=3s --start-period=90s --retries=3 \
    CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/9103"]

ENTRYPOINT ["java", "-jar", "app.jar"]
