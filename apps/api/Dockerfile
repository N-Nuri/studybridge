# Build context là thư mục gốc của repo (monorepo dùng chung package-lock.json):
#   docker build -f apps/api/Dockerfile -t studybridge-api .
FROM node:22-slim AS build
WORKDIR /app
# Prisma cần OpenSSL để tìm đúng query engine
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

# Chép riêng các file package trước để lớp `npm ci` được cache khi code thay đổi
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci -w apps/api

COPY apps/api apps/api
RUN npx prisma generate --schema apps/api/prisma/schema.prisma \
 && npm run build -w apps/api

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

# Giữ nguyên node_modules (có cả prisma CLI) để chạy `migrate deploy` lúc khởi động
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/prisma ./apps/api/prisma
# seed.ts import code từ src/ (lib/prisma) nên phải có src trong image
COPY --from=build /app/apps/api/src ./apps/api/src

USER node
WORKDIR /app/apps/api
EXPOSE 4000
# Áp migration + seed (môn học, tài khoản admin; seed chạy lại an toàn nhờ upsert) rồi mới mở cổng.
# Nếu migration lỗi thì container dừng, không chạy với DB sai schema.
CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed && node dist/index.js"]
