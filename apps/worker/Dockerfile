FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
COPY apps/worker/package.json apps/worker/
RUN npm install --workspace=@aarogyaone/worker --include-workspace-root
COPY apps/worker apps/worker
RUN npm run build -w @aarogyaone/worker
ENV NODE_ENV=production
CMD ["node", "apps/worker/dist/index.js"]
