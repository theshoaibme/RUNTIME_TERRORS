.PHONY: install dev dev-core dev-worker dev-web build build-local test test-arch lint typecheck seed docker-up docker-down docker-logs docker-ps up up-otel up-local down update clean emulate emulate-once test-apis incidence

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
	docker compose build

build-local:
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

up:
	docker compose up --build -d

up-otel:
	docker compose --profile observability up --build -d

up-local: build-local
	bun run dev

down:
	docker compose down

update:
	@DEFAULT_BRANCH=$$(git symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null | sed 's|^origin/||'); \
	if [ -z "$$DEFAULT_BRANCH" ]; then DEFAULT_BRANCH=$$(git remote show origin 2>/dev/null | awk '/HEAD branch/ {print $$NF}'); fi; \
	if [ -z "$$DEFAULT_BRANCH" ]; then DEFAULT_BRANCH=$$(git branch --show-current); fi; \
	echo "Pulling latest from origin/$$DEFAULT_BRANCH..."; \
	git pull origin "$$DEFAULT_BRANCH"
	$(MAKE) up

docker-up: up

docker-down: down

docker-logs:
	docker compose logs -f

docker-ps:
	docker compose ps

emulate:
	./scripts/live-traffic-sim.sh

emulate-once:
	./scripts/live-traffic-sim.sh --once

test-apis:
	./scripts/hit-all-apis.sh

smoke:
	bun run scripts/run-full-smoke.ts

incidence:
	./scripts/incidence.sh $(ARGS)

clean:
	rm -rf node_modules apps/*/node_modules packages/*/node_modules apps/*/dist packages/*/dist .turbo data/
