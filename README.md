# Pathway Job Board

A small production-minded backend for employers to post jobs and candidates to apply with PDF resumes. It uses Express and TypeScript, PostgreSQL for durable data, Redis for cache/rate limits, persistent local file storage for Compose development, an S3 adapter for deployment, and BullMQ for asynchronous work.

## Frontend

Pathway provides job discovery, applicant tracking, and a recruiter workspace. The React frontend uses TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, and React Hook Form with Zod.

Open [Pathway](http://localhost:5173) after starting Compose. The development seed creates six fictional jobs and a recruiter account. Sign in with `recruiter@pathway.local` and `PathwayDemo2026!` to manage the sample jobs. Register an applicant account to upload a PDF and track an application. The seed runs only when `NODE_ENV=development` and should never be used for a production database.

The Compose frontend serves static assets through Nginx and proxies `/api/` to the API. Browser sign-in uses an HTTP-only, SameSite refresh cookie and keeps the access token in memory. HTTPS is required for secure cookies in production. Non-browser clients can continue using the token response flow.

### Frontend development

Start the API with `npm run dev` from the repository root. In another terminal run the following commands.

```sh
npm install --prefix frontend
npm run dev --prefix frontend
```

Vite serves the UI at [localhost:5173](http://localhost:5173) and proxies API requests to port 3000. Run `npm run seed` after migrations to add sample data. Run `npm run dev:worker` in another terminal for background email delivery. Build the frontend with `npm run build --prefix frontend`.

## Run locally

Requirements: Docker Desktop with Compose. From the project directory:

```sh
docker compose up --build
```

This starts the frontend, PostgreSQL, Redis, Mailpit, the API, and a separate worker. Migrations and local demo seeding run automatically. Resume files persist in a Docker volume. The API is at [localhost:3000](http://localhost:3000), and captured confirmation email is at [localhost:8025](http://localhost:8025). Stop with `Ctrl+C` or run `docker compose down`. The command `docker compose down -v` also deletes local database and resume volumes.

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
  Client[React frontend] --> Proxy[Nginx or Vite proxy]
  Proxy --> API[Express API]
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

### Applicant submission flow

This diagram follows a resume from the job details page through submission and confirmation.

```mermaid
flowchart TD
  A["Applicant selects a job and PDF"] --> B["React frontend<br/>POST application with access token"]
  B --> C["Express API<br/>Check JWT, applicant role and rate limit"]
  C --> D{"Request and PDF valid?"}
  D -->|No| E["Return error to applicant"]
  E --> B
  D -->|Yes| F["Store resume<br/>Local volume or S3"]
  F --> G["PostgreSQL transaction<br/>Insert application and outbox event"]
  G --> H{"Transaction succeeds?"}
  H -->|No| I["Attempt resume cleanup<br/>Return error, such as 409 for a duplicate"]
  I --> B
  H -->|Yes| J["Return 201 Created"]
  J --> K["Applicant sees confirmation<br/>and can track the application"]

  H -->|Committed event| L["Worker polls outbox"]
  L --> M["BullMQ on Redis<br/>Queue confirmation job"]
  M --> N["Worker reads application details"]
  N --> O["SMTP sends confirmation email"]
  O --> P["Applicant receives email"]
```

Recruiters can later update the application status. The applicant sees the latest status in **My applications**, which reads from the API and PostgreSQL. Email delivery happens after submission and may be delayed while the worker retries.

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

The `frontend/src` directory contains the API client, authentication state, shared components, layout, route guards, and pages for job discovery, applications, and recruiter management.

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
| `GET` | `/api/v1/jobs` | Public | Search open jobs with keyword, location and cursor filters |
| `GET` | `/api/v1/jobs/mine` | Recruiter/admin | List managed jobs, including drafts and closed roles |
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
