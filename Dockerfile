# syntax=docker/dockerfile:1

# Build stage: the static single-page app in /src/build.
FROM node:24.15-alpine AS build
WORKDIR /src
# pnpm in the version pinned by package.json "packageManager".
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Own layer, so dependency downloads stay cached while only code changes.
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# Final stage: nginx as non-root (uid 101) on port 8080. It serves the dashboard and forwards
# /api (including the voice WebSocket) to alfred-server, so both share one origin.
FROM nginxinc/nginx-unprivileged:1.29-alpine
ARG VERSION=dev
LABEL org.opencontainers.image.source="https://github.com/platteXDlol/alfred-web" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.licenses="MPL-2.0"
COPY --from=build /src/build /usr/share/nginx/html
# The nginx image fills ${ALFRED_SERVER_URL} into this template at start.
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
ENV ALFRED_SERVER_URL=http://alfred-server:8080
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO /dev/null http://127.0.0.1:8080/ || exit 1
