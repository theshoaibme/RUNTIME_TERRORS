.PHONY: install dev dev-core dev-worker dev-web build test test-arch lint typecheck seed docker-up docker-down docker-logs docker-ps clean

install:
	bun install

dev:
	bun run dev

dev-core:
	bun run --cwd apps/core dev

dev-worker:
	bun run --cwd apps/core worker

dev-web:
	bun run --cwd apps/web dev

build:
	bun run build

test:
	bun run test

test-arch:
	bun run test:arch

lint:
	bun run lint

typecheck:
	bun run typecheck

seed:
	bun run seed

docker-up:
	docker compose up --build -d

docker-down:
	docker compose down

docker-logs:
	docker compose logs -f

docker-ps:
	docker compose ps

clean:
	rm -rf node_modules apps/*/node_modules packages/*/node_modules apps/*/dist packages/*/dist .turbo data/
