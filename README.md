# Async Job Board API

A small production-minded backend for employers to post jobs and candidates to apply with PDF resumes. It uses Express and TypeScript, PostgreSQL for durable data, Redis for cache/rate limits, persistent local file storage for Compose development, an S3 adapter for deployment, and BullMQ for asynchronous work.

## Run locally

Requirements: Docker Desktop with Compose. From the project directory:

```sh
docker compose up --build
```

This starts PostgreSQL, Redis, Mailpit, the API, and a separate worker. Migrations run automatically; resume files persist in a Docker volume. The API is at `http://localhost:3000`, and captured confirmation email is at `http://localhost:8025`. Stop with `Ctrl+C`; remove persisted local data with `docker compose down -v`.

Check status:

```sh
curl http://localhost:3000/
curl http://localhost:3000/health/live
curl http://localhost:3000/health/ready
```

`/` returns the API links as JSON. `/health/live` checks that the process can answer. `/health/ready` checks PostgreSQL and Redis. Requests are logged as JSON with a request ID, also returned in the `x-request-id` response header.

## Architecture

```mermaid
flowchart LR
  Client[Client] --> API[Express API]
  API --> Auth[JWT auth, RBAC, validation, rate limits]
  Auth --> Modules[Auth, jobs, applications modules]
  Modules --> PG[(PostgreSQL)]
  Modules --> Redis[(Redis cache)]
  Modules --> Storage[(Local files in Compose; S3 adapter for deployment)]
  Modules --> Outbox[(Transactional outbox)]
  Outbox --> Dispatcher[Worker outbox dispatcher]
  Dispatcher --> Queue[BullMQ on Redis]
  Queue --> Worker[Background worker]
  Worker --> PG
  Worker --> Mail[Email adapter]
```

The API and worker are separate processes in one codebase. HTTP handlers do validation and authentication, controllers/routes delegate to feature services, and repositories own SQL. The worker polls the outbox, adds events to BullMQ using the outbox ID as an idempotent job ID, and sends confirmation email through SMTP outside the request lifecycle. Compose routes mail to Mailpit so email can be inspected locally; direct deployment can configure SMTP credentials or an email-provider relay.

## Code map

```text
src/
├── app.ts                         Express app and health endpoints
├── server.ts                      API entry point and graceful shutdown
├── worker.ts                      BullMQ worker and outbox dispatcher
├── config/env.ts                  Runtime configuration validation
├── http/middleware.ts             Auth, role checks, rate limits, errors
├── infrastructure/                PostgreSQL, Redis, logging, file/S3 and SMTP adapters
├── modules/
│   ├── auth/                      Routes → controller → service → repository
│   ├── jobs/                      Routes → controller → service → repository
│   └── applications/              Routes → controller → service → repository
└── db/migrate.ts                  Ordered SQL migration runner
migrations/                        Versioned schema
tests/                             Vitest and Supertest automated checks
docs/openapi.yaml                  OpenAPI description at /openapi.yaml
```

## Schema decisions

- PostgreSQL is the relational source of truth. Users, companies, memberships, jobs, and applications are separate tables with foreign keys.
- `company_members` models recruiter access, so job writes and application review are scoped to a company membership.
- `applications` has a unique `(applicant_id, job_id)` constraint. Concurrent duplicate submissions resolve to HTTP `409 Conflict`.
- Jobs use a stable `(created_at, id)` cursor and indexes for public status/location filtering. Application indexes support recruiter job views and applicant history.
- Refresh tokens are stored as SHA-256 hashes and rotated on refresh. Passwords use bcrypt hashes.
- Resume bytes live in the configured filesystem or S3-compatible storage; the application row stores the object key and bounded metadata. Compose uses a persistent volume. Uploads are limited to 3 MB and checked for both PDF MIME type and `%PDF-` signature.
- Application submission and its outbox event are inserted in one PostgreSQL transaction. If Redis is temporarily unavailable, the worker can dispatch the unpublished event later.
- `audit_logs` records job and application changes. `outbox_events` records asynchronous work that must survive process restarts.

## API outline

| Method | Path | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | Register applicant or recruiter; recruiter creates a company |
| `POST` | `/api/v1/auth/login` | Public | Get access and refresh tokens |
| `POST` | `/api/v1/auth/refresh` | Public | Rotate refresh token |
| `POST` | `/api/v1/auth/logout` | Public | Revoke refresh token |
| `GET` | `/api/v1/jobs` | Public | Search open jobs with location and cursor filters |
| `GET` | `/api/v1/jobs/:jobId` | Public | Read a job |
| `POST` | `/api/v1/jobs` | Recruiter/admin | Create a company job |
| `PATCH` | `/api/v1/jobs/:jobId` | Recruiter/admin | Update or close an owned company job |
| `POST` | `/api/v1/applications` | Applicant | Submit `jobId` and a `resume` PDF as multipart form data |
| `GET` | `/api/v1/applications/mine` | Applicant | Read own applications |
| `GET` | `/api/v1/applications/job/:jobId` | Recruiter/admin | Read applications for a managed job |
| `GET` | `/api/v1/applications/:applicationId/resume` | Applicant owner or company recruiter | Download the private resume PDF |
| `PATCH` | `/api/v1/applications/:applicationId` | Recruiter/admin | Set status to `reviewing`, `rejected`, or `accepted` |

The full OpenAPI file is served at `http://localhost:3000/openapi.yaml`.

## Automated checks

```sh
npm install
npm test
npm run typecheck
```

Tests cover request health/readiness behavior, request IDs, auth guards, job input and cursor validation, application ID validation, and PDF signature checks. The Compose health check verifies the running API against PostgreSQL and Redis.

## Run the API on the host

If you want `tsx watch` and hot reload while the dependencies run in Docker, copy `.env.example` to `.env` and run:

```sh
npm install
npm run dev
```

`npm run dev` starts PostgreSQL, Redis, and Mailpit with Compose, waits for them to become ready, applies migrations, then starts the API. In a second terminal run `npm run dev:worker` for the background worker. You can stop the dependency containers with `docker compose down`.

For a full containerized stack, use `docker compose up --build` instead of `npm run dev`. Set `STORAGE_DRIVER=s3` and provide the S3 endpoint and credentials to use an S3-compatible service. Change the JWT secret and storage credentials before using this setup outside local development.
