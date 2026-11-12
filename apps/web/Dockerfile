# Build context là thư mục gốc của repo:
#   docker build -f apps/web/Dockerfile --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t studybridge-web .
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci -w apps/web

COPY apps/web apps/web
# NEXT_PUBLIC_* được Next.js nhúng thẳng vào JS của trình duyệt lúc build,
# nên phải truyền lúc build chứ đặt biến môi trường khi chạy là không đủ.
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN npm run build -w apps/web

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/apps/web/package.json ./apps/web/package.json
COPY --from=build /app/apps/web/.next ./apps/web/.next
COPY --from=build /app/apps/web/next.config.js ./apps/web/next.config.js

USER node
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["sh", "-c", "npx next start -p ${PORT:-3000}"]
