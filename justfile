set dotenv-load
set shell := ["sh", "-c"]
set windows-shell := ["powershell.exe", "-c"]

[doc('Build the Vue frontend')]
build:
    bun run build

[doc('Type-check the frontend and vet the Go server')]
check:
    docker compose exec app bun run type-check
    go -C server vet ./...

[doc('Run the continuous integration pipeline')]
ci:
    docker compose exec app bun x oxfmt --check src/
    docker compose exec app bun run lint
    docker compose exec app bun run type-check
    docker compose exec app bun run test
    go -C server vet ./...

[doc('Remove all Docker containers and rebuild from scratch')]
[group('docker')]
docker-reset:
    docker compose down -v
    docker compose up --build

[doc('Stop all Docker services')]
[group('docker')]
down:
    docker compose down

[doc('Lint and auto-fix the frontend')]
fix:
    docker compose exec app bun run lint:fix

[doc('Generate deploy token for GitHub Actions auto-deploy')]
[group('fly')]
fly-ci:
    bash deploy.sh ci

[doc('Deploy to Fly.io')]
[group('fly')]
fly-deploy:
    bash deploy.sh deploy

[doc('Destroy the Fly.io app')]
[group('fly')]
fly-destroy:
    bash deploy.sh destroy

[doc('Allocate IPs, set Cloudflare DNS, and add Fly certs')]
[group('fly')]
fly-domain:
    bash deploy.sh domain

[doc('Set Fly.io secrets from .env')]
[group('fly')]
fly-secrets:
    bash deploy.sh secrets

[doc('Full first-time setup: app + secrets + deploy')]
[group('fly')]
fly-setup:
    bash deploy.sh setup

[doc('Show Fly.io app status')]
[group('fly')]
fly-status:
    bash deploy.sh status

[doc('Format the frontend source files')]
fmt:
    docker compose exec app bun run format

[doc('Lint the frontend and the Go server with tigerstyle-lsp, and the frontend with eslint')]
lint:
    tigerstyle-lsp check server src --format concise
    docker compose exec app bun run lint

[default]
[doc('List every recipe')]
list:
    @just --list

[doc('Tail logs for all Docker services')]
[group('docker')]
logs:
    docker compose logs -f

[doc('Tail logs for a specific Docker service: just logs-service <service>')]
[group('docker')]
logs-service service:
    docker compose logs -f {{ service }}

[doc('Start the Go server locally')]
run:
    go -C server run .

[doc('Install all dependencies')]
setup:
    bun install
    go -C server mod download

[doc('Run the frontend tests')]
test:
    docker compose exec app bun run test

[doc('Start the Vue development server')]
ui-run:
    bun run dev

[doc('Start all services for local development')]
[group('docker')]
up:
    docker compose up --build
