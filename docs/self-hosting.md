# Self-Hosting C.A.R

> TODO: Write the self-hosting guide.

## Quick start

```bash
cp .env.example .env
# edit .env (set JWT_SECRET, MinIO credentials)
docker compose up -d
```

Services exposed:

- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- MinIO console: http://localhost:9001

## Configuration

See `.env.example` for the full list of environment variables.

## Backups

> TODO: Document Postgres + MinIO backup strategy.
