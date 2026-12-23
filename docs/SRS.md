# Software Requirements Specification (SRS)
## Centre for Advanced Studies — Educational ERP (CAS ERP)

| Document Attribute | Details |
| :--- | :--- |
| **System Name** | Centre for Advanced Studies — Educational ERP (`CAS ERP`) |
| **Institution** | Centre for Advanced Studies (CAS), Dr. A.P.J. Abdul Kalam Technical University (AKTU), Lucknow |
| **Academic Course** | B.Tech — Software Engineering Lab (`CAI 351`) |
| **GitHub Repository** | [https://github.com/tanishqkesarwani01/CasErp](https://github.com/tanishqkesarwani01/CasErp) |
| **Backend API (Render)** | [https://caserp.onrender.com](https://caserp.onrender.com) (`GET /api/health`) |
| **Database** | MongoDB Atlas (M0 Cloud Cluster in production; local `mongod` / embedded `./data/db` in dev) |
| **Frontend Hosting** | Vercel (Vite + React SPA with `/api/*` rewrite proxy to Render) |
| **Document ID** | `CAS-ERP-SRS-002` |
| **Version** | `2.0` (As-Built Final Baseline) |
| **Status** | Implemented, Verified & Deployed |
| **Standards Followed** | IEEE Std 830-1998 & ISO/IEC/IEEE 29148:2018 |
| **Date** | 24 December 2026 |
| **Process Model** | Incremental Model with Agile-Style Reviews (Experiment 01) |

---

## Revision History

| Version | Date | Author | Description |
| :--- | :--- | :--- | :--- |
| `1.0` | 2026-12-23 | Project Team | Initial baseline SRS consolidated from CAI 351 Experiments 01–14. |
| `2.0` | 2026-12-24 | Project Team | **As-Built final SRS**: Added GitHub repo & live cloud deployment architecture (Vercel + Render + MongoDB Atlas), detailed end-to-end "How the Website Works" guide, required User Role selector on Sign In, automatic session-expiry redirect, privacy-safe public footer, corrected API endpoint contracts, lining numerals on KPI cards, and documented removal of standalone QR Document Verification module. |

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [How the Website Works (End-to-End Flow)](#2-how-the-website-works-end-to-end-flow)
3. [Overall Description](#3-overall-description)
4. [System Architecture & Deployment](#4-system-architecture--deployment)
5. [Specific Requirements — Functional Requirements](#5-specific-requirements--functional-requirements)
6. [Non-Functional Requirements](#6-non-functional-requirements)
7. [Business Rules & Data Integrity Constraints](#7-business-rules--data-integrity-constraints)
8. [External Interface Requirements](#8-external-interface-requirements)
9. [Logical Data Model & Persistence Specification](#9-logical-data-model--persistence-specification)
10. [Security, Privacy & Access Control Specification](#10-security-privacy--access-control-specification)
11. [Traceability Matrix & Test Case Mapping](#11-traceability-matrix--test-case-mapping)
12. [Risks, Milestones & Deliverables](#12-risks-milestones--deliverables)

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) documents the **complete, as-built functional, non-functional, architectural, security, data, and deployment specification** for the **Centre for Advanced Studies — Educational ERP (`CAS ERP`)**. It accurately reflects every implemented feature, workflow, API contract, and operational rule in the repository at [https://github.com/tanishqkesarwani01/CasErp](https://github.com/tanishqkesarwani01/CasErp).

This document serves as the formal requirements and project artefact for **CAI 351 — Software Engineering Lab** (Experiments 01–13 and Experiment 14 mini-project).

### 1.2 Document Conventions
- **SHALL** — mandatory requirement implemented in the system.
- **SHOULD** — strongly recommended requirement or operational practice.
- **MAY** — optional capability.
- **Priority**: `H` = High (Essential), `M` = Medium (Important), `L` = Low (Desirable).
- **ID Taxonomy**: `FR-<MOD>-<NN>` (functional), `NFR-<CAT>-<NN>` (non-functional), `BR-<NN>` (business rule), `UI-<NN>` (interface design).

### 1.3 Scope
**Implemented in v2.0:**
- **Zero-Demo-Data First-Run Setup Wizard** for creating the initial `SUPER_ADMIN` account and institution profile.
- **Role-Based Authentication** with Email, Password, and **required User Role selector** (all 12 roles), rotating refresh cookies, 15-minute idle timeout, account lockout, and automatic redirect to `/login` on session expiry.
- **Public Institutional Portal** (live counts, active programs directory, bilingual circulars, Admission Application submission, and Application Tracking by Tracking Code + Email — **no personal admin contact details exposed**).
- **Admissions Management** (review queue, status filter, document uploads, approve/reject decisions with remarks, and idempotent conversion to active `Student` + optional `FeeInvoice` + balanced double-entry ledger entry).
- **Role-Based Access Control (RBAC)** across **12 institutional roles** with an interactive permission matrix.
- **Academic Master Data** (Departments, Programs, Semesters, Courses, Rooms, Semester Course Offerings, Single & Bulk Student Enrollments).
- **Timetable Scheduling** with **Room, Faculty, and Batch overlap conflict detection** (`409 Conflict`).
- **Attendance Management** (assigned-faculty manual class sheet with bulk Mark All Present/Absent, idempotent duplicate prevention, `(attended / held) × 100` calculation, 75% defaulter alerts, and **short-lived QR Attendance Session Check-in** for enrolled students).
- **Fees & Double-Entry Accounting** (Fee Plans, Invoices, Receipts with idempotency keys, and balanced double-entry Ledger enforcing `totalDebit === totalCredit`).
- **Examinations, Marks & LMS** (Exam Schedules with room conflict checks, Assessments with max marks & weightage, strict `0 ≤ marks ≤ max` validation, weighted totals, verification/publish/reopen locking, and Course Notes upload/download).
- **Live Reports & Exports** (Course-wise, Semester-wise, Student-wise, Attendance Defaulters, and Financial Ledger in JSON, **CSV**, and **PDF**).
- **Immutable Audit Event Log** and **Institution Settings**.
- **Bilingual English / Hindi (`हिन्दी`) UI** toggle persisted in `localStorage`.
- **Operational DR Scripts** (`backup.mjs`, `restore.mjs`, `verify-dr.mjs` with SHA-256 checksum manifests).

**Excluded / Removed in v2.0:**
- **Standalone QR Document Verification (`Verify Document` / `QR Verification` page & `/api/qr`, `/api/public/qr/verify`)** — removed completely in commit `062fef1` per stakeholder request to simplify the portal and dashboard. *(Note: short-lived QR Attendance Session Check-In inside the Attendance module remains active.)*
- **Live Payment Gateway Webhooks** — payments are recorded and verified internally with reference numbers and idempotency keys.
- **Demo / Seed Data** — strictly prohibited. All records are entered by authorized users.

### 1.4 Definitions & Acronyms

| Term | Definition |
| :--- | :--- |
| **CAS** | Centre for Advanced Studies, AKTU, Lucknow |
| **AKTU** | Dr. A.P.J. Abdul Kalam Technical University, Lucknow |
| **RBAC / ABAC** | Role-Based / Attribute-Based (scope) Access Control |
| **JWT** | JSON Web Token used for short-lived (`15m`) API authentication |
| **CRUD** | Create, Read, Update, and Delete |
| **LMS** | Learning Management System (course notes & study materials) |
| **DR** | Disaster Recovery (backup, checksum verification, restore) |
| **Double-Entry** | Accounting invariant requiring `totalDebit === totalCredit` for every posted journal entry |
| **SPA** | Single-Page Application (React + Vite) |

### 1.5 References
1. Source Repository: [https://github.com/tanishqkesarwani01/CasErp](https://github.com/tanishqkesarwani01/CasErp)
2. CAI 351 Software Engineering Lab Record — Experiments 01–14.
3. IEEE Std 830-1998 & ISO/IEC/IEEE 29148:2018.
4. W3C WCAG 2.2 Level AA Accessibility Guidelines.

---

## 2. How the Website Works (End-to-End Flow)

```text
  [Visitor / User]
         │
         ▼
  Vercel Frontend (React 18 + Vite)
         │  Calls /api/* (proxied via vercel.json rewrite)
         ▼
  Render Backend (Express 5 + TypeScript)
         │  Auth + Role Check + Zod Validation + Business Rules + Audit Log
         ▼
  MongoDB Atlas (Cloud M0 Database — 25 Active Collections)
```

### 2.1 First-Time Launch (Bootstrap Mode)
1. When the app loads, `AuthProvider` calls `GET /api/auth/setup-status`.
2. If the database has **0 users**, `needsSetup` is `true`, and the app routes to **`/setup` (First-Run Setup Wizard)**.
3. Submitting the form calls `POST /api/auth/setup`, which creates:
   - The `InstitutionSettings` record (leaving `contactEmail` and `contactPhone` blank so personal admin details are never exposed publicly).
   - All **12 system RBAC role templates**.
   - The initial **`SUPER_ADMIN`** user (password hashed with `bcryptjs`, cost factor `12`).
   - An authenticated session + 15-minute JWT access token + rotating `HttpOnly` refresh cookie (`cas_refresh`).
4. Once at least 1 user exists, `/setup` is permanently locked (`409 Conflict`).

### 2.2 Signing In & Session Lifecycle
1. On **`/login`**, the user enters **Email**, **Password**, and selects their **User Role** from the dropdown (`Please Select User Role`).
2. `POST /api/auth/login` verifies the email, active status, lockout state, and password hash first, and **then** verifies that the selected `roleCode` matches the user's assigned role (preventing role enumeration before password check).
3. On success, the server returns a **15-minute JWT access token** and sets an `HttpOnly` `cas_refresh` cookie (`7 days`).
4. On every protected request, middleware checks: valid JWT → session not revoked → idle time `<= sessionIdleMinutes` (default `15 min`) → active user → server-side permission & scope.
5. If an access token expires, `apiFetch` automatically attempts `POST /api/auth/refresh`. If the refresh fails or idle timeout is reached, it clears the token, dispatches `cas:session-expired`, and cleanly redirects to **`/login`**.

### 2.3 Public Portal Workflow (No Login Required)
- Displays live institutional counts (`departments`, `programs`, `courses`, `students`, `faculty`, `circulars`), the **Academic Programs** directory, and **Published Circulars**.
- **Apply for Admission**: Applicants submit personal, guardian, qualification, and program details (`POST /api/public/admissions/apply`). The system generates a unique tracking code (e.g., `CAS-ADM-2026-48220E`).
- **Track Application**: Applicants enter **both** their Tracking Code **and** Registered Email (`GET /api/public/admissions/track?trackingCode=...&email=...`) to see live status, remarks, and timeline without exposing other applicants' data.

### 2.4 Core Institutional Workflows (Authenticated Dashboard `/app`)
1. **Master Data Setup (`Academics`)**: Admin creates Departments → Programs → Semesters → Courses → Rooms → Semester Course Offerings (assigning a Faculty member) → Student Enrollments (single or bulk).
2. **Admissions Review (`Admissions`)**: Officer/Admin filters applications (`/api/admissions/applications`), uploads supporting documents, records decisions (`UNDER_REVIEW`, `VERIFIED`, `APPROVED`, `REJECTED`), and clicks **Convert** to create a `Student` account (+ optional `FeeInvoice` and balanced `LedgerEntry`).
3. **Timetable (`Timetable`)**: Admin/HOD assigns offerings to rooms and weekly slots (`/api/timetable/slots`). Overlapping **Room**, **Faculty**, or **Batch** slots are blocked with `409 Conflict`.
4. **Attendance (`Attendance`)**: Assigned faculty picks an offering & date, marks students Present/Absent (or uses **Mark All Present**), and submits idempotently (re-submitting updates existing entries). Faculty may also generate a short-lived **QR Attendance Session Token** that enrolled students submit to self-mark Present. Students below `75%` (configurable) are flagged as **Defaulters**.
5. **Fees & Double-Entry Ledger (`Fees & Ledger`)**: Accountant creates Fee Plans, generates Student Invoices (`DR 1100 Accounts Receivable / CR 4000 Fee Income`), records Receipts with optional idempotency keys (`DR 1000 Cash/Bank / CR 1100 Accounts Receivable`), and posts manual journal entries strictly validated for `totalDebit === totalCredit`.
6. **Exams, Marks & LMS (`Examinations` & `Course Notes`)**: Exam Controller schedules exams (room-conflict protected); Faculty creates weighted assessments, enters marks (`0 ≤ marks ≤ max`), and uploads course notes; HOD/Controller verifies, publishes & locks results (students see **only** published results).
7. **Reports & Audit (`Reports & Exports`, `Audit Log`)**: Authorized users preview live Course-wise, Semester-wise, Student-wise, Defaulter, and Ledger reports and download them as **CSV** or **PDF**. Every sensitive state change is recorded in the immutable **Audit Log**.

---

## 3. Overall Description

### 3.1 User Classes (12 Role Profiles)

| # | Role Code | Label (EN / HI) | Key Responsibilities |
| :-: | :--- | :--- | :--- |
| 1 | `SUPER_ADMIN` | Super Admin / सुपर एडमिन | Full system config, RBAC matrix, users, audit log, academic, finance & DR oversight. |
| 2 | `DIRECTOR` | Director / Principal / निदेशक / प्राचार्य | Executive read-only oversight, circulars, audit log, and reports. |
| 3 | `COLLEGE_ADMIN` | College Admin / कॉलेज एडमिन | Users, departments, programs, courses, offerings, rooms, enrollments, timetables, notices. |
| 4 | `DEAN_HOD` | Dean / HOD / डीन / विभागाध्यक्ष | Department offerings, timetables, attendance summaries, marks verification. |
| 5 | `FACULTY` | Faculty / संकाय सदस्य | Assigned offerings, attendance (manual & QR session), assessments, marks, course notes. |
| 6 | `STUDENT` | Student / छात्र | Own profile, timetable, attendance & QR check-in, published results, fees, course notes. |
| 7 | `PARENT` | Parent / Guardian / अभिभावक | Read-only view of linked ward attendance, published results, fees, and notices. |
| 8 | `ACCOUNTANT` | Accountant / लेखाकार | Fee plans, invoices, receipts, balanced double-entry ledger, financial reports. |
| 9 | `ADMISSION_OFFICER` | Admission Officer / प्रवेश अधिकारी | Review applications, verify documents, approve/reject, convert to student. |
| 10 | `EXAM_CONTROLLER` | Controller of Exams / परीक्षा नियंत्रक | Exam schedules, marks verification, locking/publishing/reopening results. |
| 11 | `LIBRARIAN` | Librarian / पुस्तकालयाध्यक्ष | Circulars and read-only user directory access. |
| 12 | `HOSTEL_WARDEN` | Hostel Warden / छात्रावास अधीक्षक | Circulars and read-only user directory access. |

### 3.2 Operating Environment
- **Client Browsers**: Latest Chrome, Edge, and Firefox on desktop, tablet, and mobile.
- **Runtime**: Node.js `>= 22.0.0`, npm `>= 10.0.0`.
- **Development DB**: Local `mongod` at `mongodb://127.0.0.1:27017/cas_erp`, or automatic persistent embedded MongoDB (`mongodb-memory-server`) under `./data/db`.
- **Production DB**: MongoDB Atlas M0 Cloud Cluster (`MONGODB_FALLBACK_EMBEDDED=false`, `15s` remote selection timeout).

---

## 4. System Architecture & Deployment

### 4.1 Monorepo Structure

```text
CasErp/
├── packages/shared/       # 12 role templates, permission verbs, Zod schemas, pure calculators
├── apps/api/              # Express 5 + TypeScript REST API, Mongoose models, PDF/CSV exports
├── apps/web/              # React 18 + Vite + Tailwind CSS SPA (EN/HI, Heritage Editorial UI)
│   └── vercel.json        # Vercel proxy rewrite (/api/* → Render) + SPA fallback
├── scripts/               # backup.mjs, restore.mjs, verify-dr.mjs (SHA-256 manifest)
├── docs/SRS.md            # This specification document
├── .env.example           # Safe environment variable template
└── README.md              # Local setup & operational guide
```

### 4.2 Production Deployment Configuration
| Layer | Provider | Configuration |
| :--- | :--- | :--- |
| **Database** | MongoDB Atlas (M0 Free) | Network Access: `0.0.0.0/0` (Active); DB user configured; URI stored in `MONGODB_URI`. |
| **Backend API** | Render (Web Service) | URL: `https://caserp.onrender.com`<br>Build: `npm install --include=dev && npm run build --workspace=packages/shared && npm run build --workspace=apps/api`<br>Start: `npm run start --workspace=apps/api`<br>Env: `NODE_ENV=production`, `MONGODB_URI`, `MONGODB_FALLBACK_EMBEDDED=false`, `CLIENT_ORIGIN`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_SIGNING_SECRET`. |
| **Frontend** | Vercel (Vite Preset) | Root Directory: `apps/web`<br>Install: `cd ../.. && npm install`<br>Build: `cd ../.. && npm run build --workspace=packages/shared && npm run build --workspace=apps/web`<br>Output: `dist` (uses `vercel.json` rewrite proxy; no frontend env vars required). |

---

## 5. Specific Requirements — Functional Requirements

### 5.1 Bootstrap & Authentication (`FR-AUTH`)
- **`FR-AUTH-01`** (`H`): When `users.count === 0`, `GET /api/auth/setup-status` returns `{ needsSetup: true }`, rendering `/setup` to create the sole initial `SUPER_ADMIN`. Calling `/setup` again returns `409 Conflict`. Personal admin contact details are **not** copied into public `InstitutionSettings`.
- **`FR-AUTH-02`** (`H`): `POST /api/auth/login` authenticates active users with Email, Password, and optional/UI-required **User Role** selector (`roleCode`). Password is verified before checking role match (`403 ROLE_MISMATCH` + audit event `LOGIN_ROLE_MISMATCH` on mismatch).
- **`FR-AUTH-03`** (`H`): `POST /api/auth/logout` revokes the refresh session server-side and clears `cas_refresh`.
- **`FR-AUTH-04`** (`H`): Inactive sessions expire after `sessionIdleMinutes` (default `15 min`, configurable in Settings). On failed refresh, the UI fires `cas:session-expired`, clears auth state, and redirects cleanly to `/login`.
- **`FR-AUTH-05`** (`M`): Accounts lock temporarily (`423 Locked`) for `15 min` after `5` consecutive failed login attempts.
- **`FR-AUTH-06`** (`M`): Authenticated users can view their profile and change their password (`POST /api/auth/change-password`), revoking other active sessions.

### 5.2 Public Portal & Circulars (`FR-PUB`)
- **`FR-PUB-01`** (`H`): Public landing page shows CAS, AKTU, Lucknow branding, live DB counts (`GET /api/public/overview`), active programs, and published circulars with clean empty states. Personal Super Admin email/phone are never rendered in the public footer.
- **`FR-PUB-02`** (`H`): Authorized staff CRUD bilingual Circulars (`titleEn`/`titleHi`, `bodyEn`/`bodyHi`, category, publish, pin). Only published circulars appear publicly.

### 5.3 Dashboard, RBAC & User Management (`FR-RBAC`)
- **`FR-RBAC-01`** (`H`): System enforces all 12 role templates and granular permission verbs on the server.
- **`FR-RBAC-02`** (`H`): `GET /api/admin/dashboard` returns live `metrics` (`users`, `students`, `faculty`, `departments`, `programs`, `courses`, `offerings`, `pendingAdmissions`, `unpaidInvoices`, `publishedCirculars`, `myOfferings`, `myEnrollments`) and `recentCirculars`.
- **`FR-RBAC-03`** (`H`): Admins CRUD users (with dynamic Student fields `rollNo`, `programId`, `semesterNumber`, `section` and Faculty fields `employeeId`, `departmentId`, `designation`) and soft-deactivate accounts while protecting the last active `SUPER_ADMIN`.
- **`FR-RBAC-04`** (`M`): `SUPER_ADMIN` edits role permissions via `/app/roles` (core `SUPER_ADMIN` permissions cannot be removed).

### 5.4 Admissions (`FR-ADM`)
- **`FR-ADM-01`** (`H`): Public/staff intake (`POST /api/public/admissions/apply`, `POST /api/admissions/applications`) generates unique `CAS-ADM-YYYY-XXXXXX` tracking codes.
- **`FR-ADM-02`** (`H`): Applicants track status via `GET /api/public/admissions/track?trackingCode=...&email=...` (both required; `code` accepted as fallback).
- **`FR-ADM-03`** (`H`): Staff manage applications under `/api/admissions/applications`: filter by status, upload supporting documents (10 MB limit), and submit decisions (`UNDER_REVIEW`, `VERIFIED`, `APPROVED`, `REJECTED`).
- **`FR-ADM-04`** (`H`): One-click idempotent conversion (`POST /api/admissions/applications/:id/convert`) creates an active `Student` user and optionally generates a `FeeInvoice` + balanced double-entry `LedgerEntry`.

### 5.5 Academic Master Data & Enrollment (`FR-ACAD`)
- **`FR-ACAD-01`** (`H`): Full CRUD for Departments, Programs, Semesters, Courses, Rooms, and Semester Course Offerings (`/api/academic/*`).
- **`FR-ACAD-02`** (`H`): Single & bulk student enrollment enforcing active-only students/offerings (`BR-01`) and duplicate prevention (`BR-07`).

### 5.6 Timetable & Conflict Detection (`FR-TT`)
- **`FR-TT-01`** (`H`): CRUD slots via `/api/timetable/slots` (`GET /my` returns role-scoped schedule).
- **`FR-TT-02`** (`H`): Rejects overlapping slots on the same `semesterId` + `dayOfWeek` for `ROOM`, `FACULTY`, or `BATCH` (`409 Conflict` with conflict type and details).

### 5.7 Attendance (`FR-ATT`)
- **`FR-ATT-01`** (`H`): Assigned faculty load class sheet and submit attendance idempotently (upsert on `(enrollmentId, date)`). Unassigned faculty are denied (`403`).
- **`FR-ATT-02`** (`H`): Calculates `attended / held × 100` (safe `0` when `held === 0`) and flags `< threshold` (default `75%`) as **Defaulter**.
- **`FR-ATT-03`** (`M`): Faculty can start a short-lived signed **QR Attendance Session Token** (`POST /api/attendance/qr-session`); enrolled students self-mark `PRESENT` (`POST /api/attendance/qr-checkin`).

### 5.8 Fees & Double-Entry Accounting (`FR-FEE`)
- **`FR-FEE-01`** (`H`): Fee Plans CRUD with dynamic line items and auto-totaling.
- **`FR-FEE-02`** (`H`): Fee Invoices auto-post balanced double-entry ledger entries (`DR 1100 Accounts Receivable`, `CR 4000 Fee Income`).
- **`FR-FEE-03`** (`H`): Fee Receipts enforce `amount <= balanceDue`, support `idempotencyKey` replay protection, update invoice status (`PARTIAL`/`PAID`), and auto-post (`DR 1000 Cash/Bank`, `CR 1100 Accounts Receivable`).
- **`FR-FEE-04`** (`H`): Manual journal entries reject any entry where `totalDebit !== totalCredit` (`400 Bad Request`).

### 5.9 Examinations, Marks & LMS (`FR-EXAM`, `FR-LMS`)
- **`FR-EXAM-01`** (`H`): Exam schedules with room/time conflict checks.
- **`FR-EXAM-02`** (`H`): Assessments with `maxMarks` & `weightage`; marks entry strictly enforces `0 <= marks <= maxMarks`.
- **`FR-EXAM-03`** (`H`): Marks verification, result publication & locking (`isLocked: true, isPublished: true`), and audited reopen. Students/Parents see **only** published results.
- **`FR-LMS-01`** (`M`): Offering-scoped course notes supporting file upload (20 MB) or external URL, streamed securely with `Content-Disposition: attachment`.

### 5.10 Reports, Exports, Audit & DR (`FR-REP`, `FR-AUD`, `FR-OPS`)
- **`FR-REP-01`** (`H`): Live Course-wise, Semester-wise, Student-wise, Attendance Defaulter, and Financial Ledger reports exported as JSON, **CSV**, or **PDF** (`?format=json|csv|pdf`).
- **`FR-AUD-01`** (`H`): Append-only `AuditEvent` recording across setup, auth, role mismatch, RBAC, users, admissions, attendance, marks locks, fees, and ledger postings.
- **`FR-OPS-01`** (`H`): CLI utilities `npm run backup`, `npm run verify:dr`, and `npm run restore` using SHA-256 checksum manifests.

---

## 6. Non-Functional Requirements

| ID | Category | Requirement & Measurable Criterion |
| :--- | :--- | :--- |
| `NFR-PERF-01` | Performance | Common dashboard pages load within `< 3 seconds` once backend is warm. |
| `NFR-PERF-02` | Performance | Class/semester CSV & PDF reports generate within `< 5 seconds` (normal class sizes). |
| `NFR-SEC-01` | Security | Server-side RBAC/ABAC on every protected route; role check after password check on login. |
| `NFR-SEC-02` | Security | Salted `bcryptjs` password hashing; secrets exclusively in env vars (never committed). |
| `NFR-SESS-01` | Session | Configurable idle timeout (default `15 min`); clean redirect to `/login` on expiry. |
| `NFR-PRIV-01` | Privacy | Personal admin email/phone never exposed on public portal footer or unauthenticated routes. |
| `NFR-USE-01` | Usability | Bulk Mark All Present/Absent enables marking a 60-student class in `< 2 minutes`. |
| `NFR-ACC-01` | Accessibility | WCAG 2.2 AA baseline: semantic landmarks, labels, skip link, focus rings, keyboard modals. |
| `NFR-I18N-01` | Localization | Live English / हिन्दी toggle persisted in `localStorage`. |
| `NFR-INT-01` | Integrity | Compound unique indexes prevent duplicate offerings, enrollments, attendance, and receipts. |
| `NFR-BKP-01` | Backup / DR | Timestamped JSON backups verified by SHA-256 manifest checksums. |
| `NFR-MNT-01` | Maintainability | Strict TypeScript monorepo sharing Zod schemas and calculators in `packages/shared`. |

---

## 7. Business Rules & Data Integrity Constraints

| ID | Rule |
| :--- | :--- |
| `BR-01` | Only `ACTIVE` students may be enrolled in `ACTIVE` course offerings. |
| `BR-02` | Only assigned faculty (or authorized admins/HODs/controllers) may record attendance, notes, or marks. |
| `BR-03` | Attendance `% = (attended / held) × 100` (returns `0` when `held === 0`; rejects `attended > held`). |
| `BR-04` | Students with `held > 0` and attendance `< threshold` (default `75%`) are flagged as **Defaulter**. |
| `BR-05` | Marks obtained MUST satisfy `0 <= marksObtained <= assessment.maxMarks`. |
| `BR-06` | Weighted total = `Σ((marks/max) × weight) / Σ(weight) × 100`. |
| `BR-07` | At most one active enrollment per `(studentId, offeringId)`. |
| `BR-08` | At most one attendance record per `(enrollmentId, date)` — re-submissions update existing records. |
| `BR-09` | Timetable slots MUST NOT overlap on the same `semesterId` + `dayOfWeek` for Room, Faculty, or Batch. |
| `BR-10` | Every posted `LedgerEntry` MUST balance: `totalDebit === totalCredit > 0`. |
| `BR-11` | Fee receipt amount MUST be `> 0` and `<= balanceDue`; replaying `idempotencyKey` never double-posts. |
| `BR-12` | Published results are locked until reopened by authorized staff with an audit event. |
| `BR-13` | Zero demo/seed data in database or source code. |
| `BR-14` | Last active `SUPER_ADMIN` cannot be deactivated; core `SUPER_ADMIN` permissions cannot be stripped. |
| `BR-15` | `passwordHash`, refresh token hashes, and secrets MUST never be returned in API responses or logs. |

---

## 8. External Interface Requirements

### 8.1 Visual Design — Heritage Academic Editorial
- **Palette**: Warm ivory paper canvas (`#FAF8F3`), parchment cards (`#FFFFFF`), subtle stone tint (`#F2EFE9`), hairline borders (`#E2DDD2`), deep Oxford navy (`#132238`), antique brass accents (`#9A7B3E`), accessible muted status tones (Forest `#1E5B45`, Amber `#8F5B12`, Oxblood `#8A2C2C`).
- **Typography**: `Cormorant Garamond` serif for headings & branding; `Inter` / `Noto Sans Devanagari` for body copy, tables, forms, and **lining `tabular-nums` numerals** on all KPI StatCards (`font-sans tabular-nums`) so digits like `1` render crisply instead of oldstyle serif glyphs.
- **Print Support**: Clean `@media print` styling hides navigation chrome and prints crisp black-on-white reports and timetables.

### 8.2 REST API Route Groups
- `/api/health`
- `/api/auth` (`setup-status`, `setup`, `login`, `refresh`, `logout`, `me`, `change-password`)
- `/api/public` (`overview`, `programs`, `circulars`, `admissions/apply`, `admissions/track`)
- `/api/admin` (`dashboard`, `users`, `roles`, `settings`, `audit-logs`, `circulars`)
- `/api/academic` (`departments`, `programs`, `semesters`, `courses`, `rooms`, `offerings`, `enrollments`, `enrollments/bulk`)
- `/api/admissions` (`applications`, `applications/:id`, `applications/:id/decision`, `applications/:id/documents`, `applications/:id/convert`)
- `/api/timetable` (`slots`, `slots/:id`, `my`)
- `/api/attendance` (`offerings`, `sheet`, `submit`, `qr-session`, `qr-checkin`, `summary`, `my`, `defaulters`)
- `/api/fees` (`plans`, `invoices`, `receipts`, `ledger`, `my`)
- `/api/exams` (`schedules`, `assessments`, `marks`, `assessments/:id/verify|publish|reopen`, `results/my`)
- `/api/lms` (`notes`, `notes/:id/download`)
- `/api/reports` (`course`, `semester`, `student`, `defaulters`, `ledger` — `?format=json|csv|pdf`)

---

## 9. Logical Data Model & Persistence Specification

25 active MongoDB collections managed by Mongoose ODM (note: `QrCredential` schema remains defined in code as dormant/unused after removal of `/api/qr` routes):

`InstitutionSettings`, `Role`, `User`, `Session`, `Department`, `Program`, `Semester`, `Course`, `Room`, `CourseOffering`, `Enrollment`, `TimetableSlot`, `Attendance`, `QrAttendanceSession`, `AdmissionApplication`, `FeePlan`, `FeeInvoice`, `FeeReceipt`, `LedgerEntry`, `ExamSchedule`, `Assessment`, `MarkRecord`, `CourseNote`, `Circular`, `AuditEvent`.

Key compound unique indexes:
- `CourseOffering`: `(courseId, semesterId, section)`
- `Enrollment`: `(studentId, offeringId)`
- `Attendance`: `(enrollmentId, date)`
- `MarkRecord`: `(assessmentId, enrollmentId)`
- Sparse unique: `User.rollNo`, `User.employeeId`, `FeeReceipt.idempotencyKey`.

---

## 10. Security, Privacy & Access Control Specification
- Passwords hashed with salted `bcryptjs` (cost factor 12 on setup / standard on user create).
- Rotating `HttpOnly` refresh cookie (`SameSite=Lax`, `Secure` in production) paired with `15m` JWT access tokens.
- Server-side `authenticate` + `requirePermission` + resource scope checks (`own student`, `linked parent ward`, `assigned faculty offering`).
- Security headers via `helmet`; CORS restricted to `CLIENT_ORIGIN` with credentials; Zod validation on all write payloads; path-traversal protection on file downloads.
- Personal admin email/phone are never seeded into public settings or rendered in public footers.

---

## 11. Traceability Matrix & Test Case Mapping

| Domain | SRS IDs | Business Rules | Exp 09 / 14 Test Cases | Status |
| :--- | :--- | :--- | :--- | :---: |
| Setup, Login (Role Select), Logout & Expiry | `FR-AUTH-01..06` | `BR-13`, `BR-15` | `TC-01`, `TC-02`, `TC-15`, `MTC-01` | Implemented |
| RBAC, Dashboard Metrics & Users | `FR-RBAC-01..04` | `BR-14` | `TC-03`, `MTC-02` | Implemented |
| Public Portal & Circulars | `FR-PUB-01..02` | — | `MTC-10` | Implemented |
| Admissions Apply, Track & Convert | `FR-ADM-01..04` | — | `TC-04` | Implemented |
| Academic Setup & Enrollment | `FR-ACAD-01..02` | `BR-01`, `BR-07` | `TC-05`, `TC-06` | Implemented |
| Timetable & Conflict Guard | `FR-TT-01..02` | `BR-09` | `MTC-04` | Implemented |
| Attendance (Manual & QR Check-in) | `FR-ATT-01..03` | `BR-02..04`, `BR-08` | `TC-07`, `TC-08`, `TC-09`, `MTC-03` | Implemented |
| Fees & Double-Entry Ledger | `FR-FEE-01..04` | `BR-10`, `BR-11` | `TC-12`, `MTC-05` | Implemented |
| Exams, Marks, Results & LMS | `FR-EXAM-01..03`, `FR-LMS-01` | `BR-02`, `BR-05`, `BR-06`, `BR-12` | `TC-10`, `TC-11`, `MTC-06` | Implemented |
| Reports (CSV/PDF) & Audit Log | `FR-REP-01`, `FR-AUD-01` | `BR-15` | `TC-14` | Implemented |
| Backup, Restore & DR | `FR-OPS-01` | — | `MTC-09` | Implemented |
| Standalone QR Document Verification | *(Removed)* | — | `TC-13`, `MTC-07`, `MTC-08` | Removed (v2.0) |

---

## 12. Risks, Milestones & Deliverables

### 12.1 Key Risks & Mitigations
- **R1 Unauthorized Access** → Server-side RBAC/ABAC, role match check, session revocation, audit logs.
- **R2 Secret / Personal Data Exposure** → `.env` gitignored, hashed passwords, personal admin contact hidden from public footer.
- **R3 Duplicate / Corrupt Academic Data** → Zod schemas, unique compound indexes, idempotent attendance upsert.
- **R4 Ledger Imbalance** → Strict `totalDebit === totalCredit` check and receipt idempotency keys.
- **R5 Cloud Cold-Start Timeouts** → Remote MongoDB selection timeout raised to `15s`; `0.0.0.0/0` configured on Atlas; `npm install --include=dev` on Render build.

### 12.2 Milestones Achieved
- **M1**: Baseline SRS (`CAS-ERP-SRS-001` v1.0) authored and approved.
- **M2**: Monorepo scaffold, `packages/shared`, MongoDB models, Setup Wizard, Auth & RBAC built.
- **M3**: All academic, admission, timetable, attendance, fee/ledger, exam, LMS, report & DR modules built.
- **M4**: Deployed live to **MongoDB Atlas + Render (`caserp.onrender.com`) + Vercel**.
- **M5**: Post-deployment fixes verified (tracking params, admissions routes, dashboard metrics, lining numerals, role selector on login, clean session expiry redirect, private footer) and documented in **As-Built SRS `v2.0` (`CAS-ERP-SRS-002`)**.

### 12.3 Repository Deliverables
- **GitHub**: [https://github.com/tanishqkesarwani01/CasErp](https://github.com/tanishqkesarwani01/CasErp)
- `docs/SRS.md` — This As-Built SRS (`CAS-ERP-SRS-002`, v2.0)
- `README.md` — Local setup & operational guide
- `scripts/backup.mjs`, `scripts/restore.mjs`, `scripts/verify-dr.mjs` — Backup & DR utilities
