# syntax=docker/dockerfile:1

# 1) Build the Angular app
FROM node:24-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# 2) Runtime: Express API serving the API and the Angular build
FROM node:24-slim
ENV NODE_ENV=production \
    PORT=3000 \
    WEB_DIR=/app/web \
    DB_FILE=/data/opo-planner.db \
    BACKUP_DIR=/data/backups
WORKDIR /app/api
COPY api/package.json api/package-lock.json ./
RUN npm ci --omit=dev
COPY api/src ./src
COPY --from=web /web/dist/web/browser /app/web
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.ts"]
