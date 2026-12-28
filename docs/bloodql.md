# BloodQL (Local & Staging Postgres)

[BloodQL](https://bloodql.com) ([`UrosNikolic/bloodql`](https://github.com/UrosNikolic/bloodql), MIT) is an optional local desktop GUI + approval-gated MCP server for inspecting Tallyline's PostgreSQL schema, comparing diffs, and checking `EXPLAIN ANALYZE` query plans.

## Install

Supported on macOS 15+ (Apple Silicon) and Linux x86-64:

```sh
curl -fsSL https://bloodql.com/install.sh | sh
```

## Connect to Local Tallyline Postgres

1. Start the local Postgres container from the repo root:
   ```sh
   docker compose up -d postgres
   ```
   Then start the API (`pnpm dev` from the repo root, or follow the [development quick start](../README.md#quick-start-development)). The API applies Drizzle migrations at startup, so the Tallyline tables exist once it is listening.
2. Add a local connection in BloodQL using the defaults from [`docker-compose.yml`](../docker-compose.yml):
   - **Host:** `localhost`
   - **Port:** `5432`
   - **Database:** `tallyline`
   - **User:** `postgres`
   - **Password:** `postgres`
   - **URI:** `postgresql://postgres:postgres@localhost:5432/tallyline`

## Guardrails

- **Local or staging only.** Never connect BloodQL to production Postgres.
- **Drizzle owns schema changes.** Use BloodQL for schema inspection, comparisons, and query plans — never bypass Drizzle migrations or CI.
- **Keep agent MCP approval-gated.** When connecting an AI agent through BloodQL's MCP server, keep write/DDL approval prompts enabled.
