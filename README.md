# CAS ERP — Centre for Advanced Studies, AKTU, Lucknow

Full-stack **College / Educational ERP** built strictly from [docs/SRS.md](docs/SRS.md) (`CAS-ERP-SRS-001`, v1.0) for the **CAI 351 — Software Engineering Lab** mini-project.

> **Zero Demo Data Policy**: No sample students, faculty, courses, notices, invoices, or hardcoded credentials are seeded. On first launch with an empty database, the app automatically opens the **First-Run Setup Wizard** to create the initial `SUPER_ADMIN` account.

## Architecture (Monorepo)

- **`packages/shared`** — All 12 RBAC role templates, permission verbs, Zod schemas, and pure calculation helpers (attendance %, weighted marks, double-entry ledger balance, timetable overlap checks, canonical JSON).
- **`apps/api`** — Express 5 + TypeScript modular monolith REST API with Mongoose ODM, JWT access/refresh sessions, 15-min inactivity expiry, RBAC/ABAC middleware, HMAC-SHA256 QR signing/verification, audit logging, and CSV/PDF report exports.
- **`apps/web`** — React 18 + Vite + TypeScript + Tailwind CSS frontend with a **Heritage Academic Editorial** theme, bilingual **English / हिन्दी** toggle, and WCAG 2.2 AA accessibility baseline.
- **`scripts/`** — Operational backup, restore, and disaster-recovery verification scripts (`backup.mjs`, `restore.mjs`, `verify-dr.mjs`).

## Prerequisites

- **Node.js** `>= 22.0.0` and **npm** `>= 10.0.0`
- **Database**: Connects to `MONGODB_URI` (`mongodb://127.0.0.1:27017/cas_erp` by default). If no local `mongod` is running, the API automatically starts a **persistent embedded local MongoDB server** stored under `./data/db`.

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Configure environment (optional — defaults work locally)
cp .env.example .env

# 3. Build shared package
npm run build --workspace=packages/shared

# 4. Run API + Web in development
npm run dev
```

- **Web Portal**: `http://localhost:5173`
- **API Server**: `http://localhost:4000` (`GET /api/health`)

## Commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Runs `apps/api` and `apps/web` concurrently |
| `npm run typecheck` | Strict TypeScript check across all workspaces |
| `npm run build` | Builds `packages/shared`, `apps/api`, and `apps/web` |
| `npm run backup` | Exports all MongoDB collections to `./backups/` with SHA-256 manifest |
| `npm run verify:dr` | Verifies backup archive checksums and structure |
| `npm run restore` | Restores a backup archive into the target MongoDB |
