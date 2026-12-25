# syntax=docker/dockerfile:1

FROM --platform=$BUILDPLATFORM python:3.12-slim-bookworm AS openapi
COPY --from=ghcr.io/astral-sh/uv:0.12 /uv /bin/uv
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /build/apps/api

COPY apps/api/pyproject.toml apps/api/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY apps/api/README.md ./
COPY apps/api/aptum_api ./aptum_api
RUN uv sync --frozen --no-dev \
    && .venv/bin/python -m aptum_api.openapi > /openapi.json


FROM --platform=$BUILDPLATFORM node:24-bookworm-slim AS web
WORKDIR /build/apps/web
ENV NEXT_TELEMETRY_DISABLED=1 BUILD_STANDALONE=true

COPY apps/web/package.json apps/web/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY VERSION /build/VERSION
COPY apps/web ./
COPY --from=openapi /openapi.json ./
RUN npm run api:client \
    && npm run build \
    && rm -rf .next/standalone/node_modules/sharp .next/standalone/node_modules/@img


FROM python:3.12-slim-bookworm AS api
COPY --from=ghcr.io/astral-sh/uv:0.12 /uv /bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app/api

COPY apps/api/pyproject.toml apps/api/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY apps/api/README.md ./
COPY apps/api/aptum_api ./aptum_api
RUN uv sync --frozen --no-dev


FROM node:24-bookworm-slim AS node


FROM python:3.12-slim-bookworm
ENV PATH="/app/api/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 \
    ENVIRONMENT=production NODE_ENV=production NEXT_TELEMETRY_DISABLED=1

RUN useradd --system --uid 1001 --no-create-home aptum \
    && install -d -o aptum -m 700 /data

COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=api /app/api /app/api
COPY --from=web /build/apps/web/.next/standalone /app/web
COPY --from=web /build/apps/web/.next/static /app/web/.next/static
COPY --from=web /build/apps/web/public /app/web/public
COPY docker/ /app/docker/
COPY LICENSE /app/

WORKDIR /app/api
USER aptum
VOLUME /data
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=120s --start-interval=2s \
    CMD ["python", "/app/docker/healthcheck.py"]

CMD ["/app/docker/start.sh"]
