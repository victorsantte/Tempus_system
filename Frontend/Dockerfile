# ── Frontend (produção): build do CRA servido por Nginx ──────────────────────
# Build a partir da raiz do repositório:
#   docker build -f Frontend/Dockerfile -t tempus-frontend .
#
# O Nginx usa Frontend/nginx.conf, que faz o fallback de SPA (try_files) para
# que rotas profundas como /dashboard respondam 200 quando abertas direto.

FROM node:18-slim AS build

WORKDIR /app

COPY Frontend/package*.json ./
RUN npm ci

COPY Frontend/ .

# URL da API embutida no bundle em tempo de build
ARG REACT_APP_API_URL=http://localhost:3333
ENV REACT_APP_API_URL=$REACT_APP_API_URL

RUN CI=false npm run build

FROM nginx:1.27-alpine

COPY Frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
