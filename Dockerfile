# ── 1) deps: install all deps ────────────────────────────────────────────────
FROM oven/bun:1 AS deps
WORKDIR /usr/src/app

# copy manifest & lockfile
COPY package.json bun.lockb ./

# install everything (dev + prod)
RUN bun install --frozen-lockfile

# ── 2) build: compile Nest (TS → JS) ────────────────────────────────────────
FROM deps AS build
WORKDIR /usr/src/app

# copy source & build
COPY . .
RUN bun run build

# ── 3) release: runtime image ───────────────────────────────────────────────
FROM oven/bun:1 AS release
WORKDIR /usr/src/app

# install only prod deps
COPY package.json bun.lockb ./
RUN bun install --production --frozen-lockfile

# copy the compiled output
COPY --from=build /usr/src/app/dist ./dist

# set env & expose port
ENV NODE_ENV=production
EXPOSE 3000

# start the NestJS server (assumes "start:prod" in package.json)
CMD ["bun", "run", "start:prod"]
