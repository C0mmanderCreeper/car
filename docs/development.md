# Development

> TODO: Flesh out the development workflow guide.

## Running locally

```bash
cp .env.example .env
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

The dev compose file mounts your local source into the containers and enables hot reload for both backend (uvicorn `--reload`) and frontend (`next dev`).

## Backend

```bash
cd backend
pip install -e .
alembic upgrade head
uvicorn app.main:app --reload
```

## Frontend

```bash
cd frontend
npm install
npm run dev
```

## Migrations

```bash
cd backend
alembic revision --autogenerate -m "describe change"
alembic upgrade head
```
