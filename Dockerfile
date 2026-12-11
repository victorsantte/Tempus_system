# ── Stage 1: deps ────────────────────────────────────────────────────────────
FROM node:24-slim AS deps

RUN apt-get update -y && apt-get install -y openssl

WORKDIR /app

# Copy only the manifest files first so Docker can cache this layer
COPY Backend/package*.json ./
RUN npm ci --omit=dev

# Copy Prisma schema and generate the client
COPY Backend/prisma ./prisma
RUN npx prisma generate

# ── Stage 2: runtime ─────────────────────────────────────────────────────────
FROM node:24-slim AS runner

RUN apt-get update -y && apt-get install -y openssl

WORKDIR /app

# Non-root user for security
RUN addgroup --system tempus && adduser --system --ingroup tempus tempus

# Copy installed modules + generated Prisma client from deps stage
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/prisma ./prisma

# Copy application source
COPY Backend/ .

# Ownership
RUN chown -R tempus:tempus /app
USER tempus

# The API listens on port 3000 (set via PORT env var, defaults to 3000)
EXPOSE 3000

# Environment — override DATABASE_URL, JWT_SECRET, etc. at runtime via --env-file or -e
ENV NODE_ENV=production

# Calculadoras da Reforma Tributária (CBS/IBS/IS). Nomes de serviço do
# docker-compose.yml: só resolvem dentro da rede do Compose. Fora dela,
# sobrescreva com http://localhost:8080 e http://localhost:8082.
ENV CALCULADORA_REGIME_REGULAR_URL=http://calculadora-regime-regular:8080 \
    CALCULADORA_SIMPLES_NACIONAL_URL=http://calculadora-simples-nacional:8082

# Start the production server (not nodemon)
CMD ["node", "server.js"]
