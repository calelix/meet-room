FROM node:26-bookworm-slim

WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN npm install --global pnpm@12.28.0 && pnpm install --frozen-lockfile

COPY tsconfig.json ./
COPY src ./src
COPY test ./test
RUN pnpm build

ENV HOST=0.0.0.0
ENV PORT=3001
EXPOSE 3001
CMD ["node", "dist/src/server.js"]
