FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
COPY apps/api/package.json apps/api/
COPY packages/domain/package.json packages/domain/
COPY packages/config/package.json packages/config/
RUN npm install --workspace=@aarogyaone/api --include-workspace-root

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build -w @aarogyaone/domain && npm run build -w @aarogyaone/config \
  && npm run prisma:generate -w @aarogyaone/api \
  && npm run build -w @aarogyaone/api

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app /app
EXPOSE 3100
CMD ["node", "apps/api/dist/main.js"]
