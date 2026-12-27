FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit
COPY index.html tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY src/server ./src/server
COPY src/shared ./src/shared
RUN mkdir /data && chown node /data
ENV HOST=0.0.0.0 PORT=4173 DATA_DIR=/data
USER node
VOLUME /data
EXPOSE 4173
CMD ["node","src/server/index.ts"]
