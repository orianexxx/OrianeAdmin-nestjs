FROM oven/bun:1 AS base

WORKDIR /usr/src/app
FROM base AS install

USER root 
RUN apt-get update && \
  apt-get install -y --no-install-recommends python3 make g++ build-essential redis-server && \
  rm -rf /var/lib/apt/lists/*

# Install production dependencies first (changes less frequently)
COPY package.json bun.lockb ./
RUN bun install --frozen-lockfile --production && \
  cp -R node_modules /tmp/prod_modules

# Install all dependencies for build
RUN bun install --frozen-lockfile

FROM base AS prerelease
COPY --from=install /usr/src/app/node_modules ./node_modules
COPY . .
ENV NODE_ENV=production
RUN bun run build

FROM base AS release
WORKDIR /usr/src/app

USER root
RUN apt-get update && \
  apt-get install -y --no-install-recommends redis-server && \
  rm -rf /var/lib/apt/lists/*

COPY --from=install /tmp/prod_modules ./node_modules
COPY --from=prerelease /usr/src/app/dist ./dist
COPY package.json .env ./

# Create startup script
RUN echo '#!/bin/bash\n\
redis-server --daemonize yes --bind 0.0.0.0 --port 6379\n\
echo "Redis started in background"\n\
bun dist/main.js' > /usr/src/app/start.sh && chmod +x /usr/src/app/start.sh

USER bun
EXPOSE 3000/tcp
ENTRYPOINT ["bash /usr/src/app/start.sh"]
