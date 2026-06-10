FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY pyproject.toml ./
RUN pip install --upgrade pip && pip install -e .

COPY . .

EXPOSE 8000

# Dev image: adds the dev extras (pytest, ruff, mypy, aiosqlite) so the test
# suite and linters can run inside the container. Source is mounted over /app
# at runtime by docker-compose.dev.yml; the installed package stays importable.
FROM base AS dev
RUN pip install -e ".[dev]"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]

# Production image — the default build target (last stage), so the prod
# docker-compose.yml (which sets no `target`) keeps shipping a lean image.
FROM base AS runtime
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
