# One image for every process: the compose services only change the command.
FROM node:26-slim AS base
WORKDIR /app
COPY package.json ./
# Installs the exact pnpm version pinned in package.json ("packageManager").
RUN npm install --global "$(node -p 'require("./package.json").packageManager')"
COPY pnpm-lock.yaml pnpm-workspace.yaml ./

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM base AS runtime
ENV NODE_ENV=production
RUN pnpm install --frozen-lockfile --prod
COPY --from=build /app/.next ./.next
COPY next.config.ts ./
COPY drizzle ./drizzle
COPY src ./src
EXPOSE 3000
CMD ["node_modules/.bin/next", "start"]
