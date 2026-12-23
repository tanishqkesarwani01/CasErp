# Software Requirements Specification (SRS)
## Centre for Advanced Studies — Educational ERP (CAS ERP)

| Document Attribute | Details |
| :--- | :--- |
| **System Name** | Centre for Advanced Studies — Educational ERP (`CAS ERP`) |
| **Institution** | Centre for Advanced Studies (CAS), Dr. A.P.J. Abdul Kalam Technical University (AKTU), Lucknow |
| **Academic Course** | B.Tech — Software Engineering Lab (`CAI 351`) |
| **Document ID** | `CAS-ERP-SRS-001` |
| **Version** | `1.0` (Baseline Draft for Approval) |
| **Status** | Draft — Pending Stakeholder Sign-Off |
| **Standards Followed** | IEEE Std 830-1998 & ISO/IEC/IEEE 29148:2018 |
| **Date** | 23 December 2026 |
| **Prepared By** | CAS ERP Project Team |
| **Process Model** | Incremental Model with Agile-Style Reviews (Experiment 01) |

---

## Revision History

| Version | Date | Author | Description |
| :--- | :--- | :--- | :--- |
| `1.0` | 2026-12-23 | Project Team | Initial complete baseline SRS consolidated from CAI 351 Experiments 01–14 and stakeholder requirements. |

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Overall Description](#2-overall-description)
3. [System Architecture & Design Constraints](#3-system-architecture--design-constraints)
4. [Specific Requirements — Functional Requirements](#4-specific-requirements--functional-requirements)
5. [Non-Functional Requirements](#5-non-functional-requirements)
6. [Business Rules & Data Integrity Constraints](#6-business-rules--data-integrity-constraints)
7. [External Interface Requirements](#7-external-interface-requirements)
8. [Logical Data Model & Persistence Specification](#8-logical-data-model--persistence-specification)
9. [Security, Privacy & Access Control Specification](#9-security-privacy--access-control-specification)
10. [Traceability Matrix & Verification Mapping](#10-traceability-matrix--verification-mapping)
11. [Risks, Project Plan & Milestones](#11-risks-project-plan--milestones)
12. [Appendices](#12-appendices)

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the complete functional, non-functional, interface, data, security, and operational requirements for the **Centre for Advanced Studies — Educational ERP (CAS ERP)** web application. It is the authoritative contract between stakeholders and developers: **every implemented feature, API endpoint, database constraint, and UI workflow must conform strictly to this specification.**

This document also serves as the formal requirements artefact for **CAI 351 — Software Engineering Lab** (covering Experiments 01–13 and the Experiment 14 mini-project).

### 1.2 Document Conventions
- Requirements use normative language per ISO/IEC/IEEE 29148:
  - **SHALL** denotes a mandatory requirement.
  - **SHOULD** denotes a strongly recommended requirement.
  - **MAY** denotes an optional or future capability.
- **Requirement IDs** follow a structured taxonomy:
  - `FR-<MOD>-<NN>`: Functional requirement (with cross-reference to legacy Exp 2/3 `FR-1..FR-18` and Exp 14 `FR-01..FR-12`).
  - `NFR-<CAT>-<NN>`: Non-functional requirement.
  - `BR-<NN>`: Mandatory business rule.
  - `UI-<NN>`: User interface and visual design constraint.
  - `TC-<NN>` / `MTC-<NN>`: Verification test case identifiers from Experiments 09 and 14.
- **Priority levels**: `H` = High (Essential), `M` = Medium (Important), `L` = Low (Desirable).

### 1.3 Scope
**In Scope (Baseline v1.0):**
- Zero-demo-data First-Run Setup Wizard for initial Super Admin bootstrap.
- Role-Based Access Control (RBAC) across **12 institutional role profiles** with server-side scope enforcement.
- Public Institutional Portal (overview, programs, circulars, announcements, public QR document verification, admissions entry).
- Admissions Management (applicant submission, application tracking ID, document upload/review, approval/rejection, conversion to Student + optional Fee Invoice).
- Academic Master Data (departments, programs, semesters, courses/subjects, rooms, faculty/student profiles).
- Semester Course Offerings, faculty assignment, and student course enrollment.
- Timetable Scheduling with **room, faculty, and batch conflict detection**.
- Attendance Management (manual class sheet, QR session token attendance, duplicate prevention, attendance percentage formula, 75% defaulter flagging).
- Fee Plans, Invoices, Receipts, Payment Verification, and **balanced double-entry Ledger**.
- Examinations & Assessments (exam schedules, assessments with max marks & weightage, marks validation `0 <= marks <= max`, weighted totals, verification, result publication) and Course Notes (LMS).
- Cryptographically signed **QR Verification** (HMAC-SHA256) for transcripts, admit cards, and fee receipts, including tamper detection.
- Course-wise, semester-wise, student-wise, defaulter, and ledger **Reports with CSV and PDF export**.
- Audit Event Logging for sensitive administrative and security actions.
- Bilingual **English / Hindi (`हिन्दी`)** user interface.
- Operational scripts for **backup, restore, and disaster-recovery verification** (`backup`, `restore`, `verify:dr`).

**Explicitly Out of Scope (v1.0):**
- Live third-party payment gateway settlement (UPI/card/bank webhooks); payments are recorded/verified internally using sandbox/manual receipt workflows with reference numbers and idempotency keys.
- Automated SMS/WhatsApp/email gateway dispatch (notifications are rendered in-app).
- Automated biometric/RFID hardware device drivers (device attendance endpoint contract is supported via API payload only).
- Payroll processing and live accounting tax filing (GST/TDS).
- Automated test suites (Vitest/Playwright) — excluded from v1.0 build scope by explicit stakeholder instruction; manual verification against Section 10 test cases applies.
- **Demo / Seed Data**: **Strictly prohibited.** No sample students, faculty, courses, notices, invoices, or credentials shall be pre-populated or hardcoded into the database or source code.

### 1.4 Definitions, Acronyms & Abbreviations

| Term | Definition |
| :--- | :--- |
| **CAS** | Centre for Advanced Studies, AKTU, Lucknow |
| **AKTU** | Dr. A.P.J. Abdul Kalam Technical University, Lucknow |
| **CAS ERP / CERP** | College / Educational Enterprise Resource Planning System |
| **SRS** | Software Requirements Specification |
| **SDLC** | Software Development Life Cycle |
| **RBAC** | Role-Based Access Control |
| **ABAC** | Attribute / Scope-Based Access Control (e.g., own record, assigned offering, own department) |
| **CRUD** | Create, Read, Update, and Delete |
| **DFD** | Data Flow Diagram |
| **UML** | Unified Modeling Language |
| **LMS** | Learning Management System (course notes & study resources) |
| **QR** | Quick Response matrix barcode |
| **HMAC** | Hash-based Message Authentication Code (`HMAC-SHA256`) |
| **JWT** | JSON Web Token (used for authenticated sessions) |
| **WCAG** | Web Content Accessibility Guidelines (target: 2.2 Level AA) |
| **RTM** | Requirements Traceability Matrix |
| **DR** | Disaster Recovery |
| **Enrollment** | A student's unique active registration in a specific semester `CourseOffering` |
| **Double-Entry** | Accounting invariant requiring total debits to equal total credits for every posted transaction |

### 1.5 References
1. **CAI 351 Software Engineering Lab Record — Experiments 01–05** (College ERP System / CERP: SDLC, IEEE 830 SRS, FR/NFR, Use Case, Class & Object Diagrams).
2. **CAI 351 Software Engineering Lab Record — Experiments 06–14** (CAS ERP: Sequence/Activity Diagrams, DFDs, Layered MERN Architecture, Test Cases, Unit/Integration Testing, Software Metrics, Git Workflow, Risk Register & Project Plan, Mini-Project Documentation).
3. **IEEE Std 830-1998** — *Recommended Practice for Software Requirements Specifications*.
4. **ISO/IEC/IEEE 29148:2018** — *Systems and Software Engineering — Life Cycle Processes — Requirements Engineering*.
5. **W3C WCAG 2.2** — *Web Content Accessibility Guidelines, Level AA*.

### 1.6 Overview
Section 2 describes the product context, user classes, operating environment, and core assumptions. Section 3 locks the layered client-server architecture and tech stack. Section 4 specifies all functional requirements. Section 5 specifies measurable non-functional requirements. Section 6 lists mandatory business rules. Section 7 defines UI, hardware, software, and API interfaces. Section 8 defines the logical MongoDB schema. Section 9 details security and RBAC. Section 10 provides traceability and verification mappings. Section 11 records risks and milestones. Section 12 includes appendices.

---

## 2. Overall Description

### 2.1 Product Perspective
CAS ERP is a greenfield, standalone, browser-accessible **client-server web application** organized as an npm monorepo (`apps/web`, `apps/api`, `packages/shared`, `scripts/`). It replaces fragmented spreadsheets, paper attendance registers, and manual marksheets with a unified, permission-controlled MongoDB-backed platform.

On first startup with an empty database (`users.count === 0`), the system enters **Bootstrap Mode** and presents a First-Run Setup Wizard to create the sole initial `SUPER_ADMIN` account. No default accounts or demo records exist.

### 2.2 Product Functions Summary
1. **First-Run Bootstrap & Authentication** — Setup Wizard, salted-hash login, access/refresh sessions, 15-minute inactivity expiry, session revocation, logout.
2. **Public Portal** — CAS AKTU institutional overview, programs directory, circulars/announcements, admissions link, public QR document verifier.
3. **Role-Based Governance & User Management** — 12 role profiles, granular permission verbs, user lifecycle (create, update, activate/deactivate), audit log viewer.
4. **Admissions** — Public/staff applicant intake, tracking code, document metadata/upload verification, approve/reject workflow, conversion to active Student + optional Fee Invoice.
5. **Academic Master Data** — Departments, programs, semesters, courses/subjects, rooms, semester course offerings, faculty assignments, student enrollments.
6. **Timetable Management** — Slot creation with automated conflict detection for Room, Faculty, and Batch overlaps.
7. **Attendance Operations** — Assigned-faculty manual sheet and QR session token attendance, duplicate prevention (update-on-repeat), percentage calculation, 75% defaulter flagging.
8. **Fees & Double-Entry Accounting** — Fee plans, student invoices, receipt recording, payment verification, balanced double-entry ledger (`debit == credit`).
9. **Examinations, Marks & LMS** — Exam schedules, weighted assessments, strict marks validation, verification & result publication, course notes upload/download.
10. **Signed QR Verification** — Generate tamper-evident QR payloads for transcripts, admit cards, and fee receipts; verify authenticity publicly or internally.
11. **Reports & Exports** — Course-wise, semester-wise, student-wise, attendance defaulter, and financial ledger reports downloadable as **CSV** and **PDF**.
12. **Operations & DR** — Database backup, restore, and integrity/checksum verification scripts.

### 2.3 User Classes & Characteristics (12 Role Profiles)

| # | Role Code | Role Name | Key Responsibilities | Technical Skill |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `SUPER_ADMIN` | Super Admin | Global configuration, role/permission management, user administration, audit oversight, backup/DR visibility. | High |
| 2 | `DIRECTOR` | Director / Principal | Institutional overview, reports, circulars approval, read-only oversight across modules. | Moderate |
| 3 | `COLLEGE_ADMIN` | College Admin | Departments, programs, semesters, courses, offerings, rooms, faculty/student records, enrollments, timetables, notices. | Moderate |
| 4 | `DEAN_HOD` | Dean / HOD | Department-scoped oversight of offerings, timetables, faculty assignments, attendance summaries, marks verification. | Moderate |
| 5 | `FACULTY` | Faculty | Assigned offerings, class lists, attendance recording (manual/QR), assessments & marks entry, course notes upload. | Basic |
| 6 | `STUDENT` | Student | Own profile, registered courses, timetable, attendance & defaulter status, marks/results, fee invoices/receipts, course notes, own QR credentials. | Basic |
| 7 | `PARENT` | Parent / Guardian | Read-only view of linked ward(s): attendance, marks/published results, fee status, notices. | Basic |
| 8 | `ACCOUNTANT` | Accountant | Fee plans, student invoices, receipt posting, payment verification, double-entry ledger entries, financial reports. | Moderate |
| 9 | `ADMISSION_OFFICER` | Admission Officer | Review applications, verify documents, approve/reject, convert approved applicants into active Students (+ optional invoice). | Moderate |
| 10 | `EXAM_CONTROLLER` | Controller of Exams | Exam schedules, marks verification, locking & publishing results, issuing signed transcript/admit-card QR credentials. | Moderate |
| 11 | `LIBRARIAN` | Librarian | Dedicated role dashboard, institutional notices/circulars view, student/faculty directory lookup (read-only). | Basic |
| 12 | `HOSTEL_WARDEN` | Hostel Warden | Dedicated role dashboard, institutional notices/circulars view, student directory lookup (read-only). | Basic |

### 2.4 Operating Environment
- **Client Browsers**: Latest two major versions of Chrome, Edge, and Firefox on desktop (`>= 1024px`), tablet (`>= 768px`), and mobile (`>= 360px`).
- **Server Runtime**: Node.js `>= 22.0.0` (verified host: `v24.15.0`), npm `>= 10.0.0` (verified host: `11.12.1`), Windows / Linux / macOS.
- **Database**: MongoDB accessed via Mongoose. Uses `MONGODB_URI` (default: `mongodb://127.0.0.1:27017/cas_erp`). If no local `mongod` instance is reachable on the default local URI, the API server SHALL automatically start an embedded local MongoDB server (`mongodb-memory-server`) persisted to `./data/db` so the application runs immediately as a real MongoDB database with zero manual installation.

### 2.5 Assumptions & Dependencies
- **A-01**: All operational data (users, departments, programs, courses, students, faculty, notices, fees, exams) is entered manually by authorized users after initial bootstrap.
- **A-02**: Every `CourseOffering` belongs to exactly one `Course`, one `Semester`, and one assigned `Faculty` member (at minimum).
- **A-03**: Attendance defaulter threshold defaults to `75%` and is configurable by `SUPER_ADMIN` / `COLLEGE_ADMIN`.
- **A-04**: All timestamps are stored in UTC ISO-8601 format and formatted in the user's local timezone (IST / `Asia/Kolkata` default display).
- **A-05**: Local file uploads (admission documents, course notes) are stored securely on disk under `./data/uploads` (outside static public serving) and streamed only through authorized API endpoints.
- **D-01**: `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `QR_SIGNING_SECRET` are supplied via environment variables (never hardcoded in production; generated/configured cleanly in `.env` with `.env.example` committed and `.env` ignored by Git).

### 2.6 Apportioning of Requirements (Incremental Delivery Plan — Exp 01)
- **Increment 1 — Foundation**: Monorepo scaffold, `packages/shared` (roles, permissions, Zod schemas, calculators), MongoDB connection + embedded local fallback, First-Run Setup Wizard, Auth & RBAC, Audit log, Heritage Academic Editorial shell, EN/HI i18n.
- **Increment 2 — Public Portal, Admissions & Academic Setup**: Public portal, circulars, admissions workflow & conversion, departments/programs/semesters/courses/rooms, student/faculty master data, offerings, enrollments, timetable conflict engine.
- **Increment 3 — Academic Operations & Finance**: Attendance (manual + QR + duplicate prevention + 75% alerts), assessments/marks/verification/results, LMS course notes, fees/invoices/receipts/double-entry ledger.
- **Increment 4 — Verification, Reports & Operations**: Signed QR credential generation & tamper-evident verification, CSV/PDF reports & exports, backup/restore/verify:dr scripts, end-to-end verification.

---

## 3. System Architecture & Design Constraints

### 3.1 Layered Client-Server Architecture (Experiment 08 & 14)

```text
+-----------------------------------------------------------------------+
|  Presentation Layer (apps/web)                                        |
|  React 18 + Vite + TypeScript + Tailwind CSS (EN/HI, WCAG 2.2 AA)     |
+----------------------------------+------------------------------------+
                                   | HTTPS / HTTP REST (JSON + JWT)
                                   v
+-----------------------------------------------------------------------+
|  API / Application Layer (apps/api)                                   |
|  Express 5 + TypeScript Modular Monolith                              |
|  Auth | RBAC/Scope | Validation | Business Rules | PDF/CSV | QR HMAC  |
+------------------+----------------------------------+-----------------+
                   | imports schemas/roles            | Mongoose ODM
                   v                                  v
+----------------------------------+  +---------------------------------+
| Domain / Shared Layer            |  | Data Access Layer               |
| (packages/shared)                |  | MongoDB (Local mongod or        |
| 12 Role Templates, Permissions,  |  | persistent embedded ./data/db)  |
| Zod Schemas, Academic/Ledger     |  | Unique & Compound Indexes       |
| Pure Calculation Helpers         |  +---------------------------------+
+----------------------------------+                  |
                                                      v
                                      +---------------------------------+
                                      | Operations / DR (scripts/)      |
                                      | backup | restore | verify:dr    |
                                      +---------------------------------+
```

### 3.2 Mandatory Architectural Rules
- **DC-01**: All frontend and backend validation MUST share Zod schemas from `packages/shared`.
- **DC-02**: Every protected backend route MUST enforce authentication and server-side RBAC/ABAC checks; hiding a UI button is never sufficient authorization.
- **DC-03**: Passwords MUST be hashed using salted `bcryptjs` (cost factor `>= 10`) or Node `scrypt` and NEVER returned in any API response.
- **DC-04**: No demo/seed data scripts or mock API arrays may exist in runtime code.
- **DC-05**: Secrets MUST live in `.env` (excluded via `.gitignore`), accompanied by a safe `.env.example`.

---

## 4. Specific Requirements — Functional Requirements

### 4.1 First-Run Bootstrap & Authentication (`FR-AUTH`)

| ID | Requirement | Actor | Priority | Acceptance Criterion | Ref |
| :--- | :--- | :--- | :-: | :--- | :--- |
| `FR-AUTH-01` | When the database contains `0` users, `GET /api/auth/setup-status` SHALL return `{ needsSetup: true }` and the web app SHALL render the First-Run Setup Wizard. | System / Initial Admin | H | Submitting valid institution settings + Super Admin details creates the first `SUPER_ADMIN` user and disables the setup endpoint permanently (`409 Conflict` if called again). | User Req |
| `FR-AUTH-02` | The system SHALL authenticate active users with email/username and password, issue a short-lived JWT access token and a rotating refresh token (HttpOnly cookie or secure storage), and route them to their role-specific dashboard. | All | H | Valid active credentials open the dashboard; invalid credentials or inactive accounts return `401`/`403` with generic error messaging. | Exp 2/3 `FR-1`, Exp 14 `FR-01` |
| `FR-AUTH-03` | The system SHALL allow users to log out, revoking the active refresh session server-side so it cannot be reused. | All | H | Subsequent calls using a revoked refresh token return `401 Unauthorized`. | Exp 2/3 `FR-2`, Exp 9 `TC-15` |
| `FR-AUTH-04` | The system SHALL enforce an automatic inactivity session expiry configurable via `SESSION_IDLE_MINUTES` (default: `15` minutes). | System | H | After 15 minutes of inactivity, the session expires, tokens are cleared, and the user is redirected to Login. | Exp 2/3 `NFR-5` |
| `FR-AUTH-05` | The system SHALL lock an account temporarily after repeated failed login attempts (default: `5` attempts within `15` minutes, lock duration `15` minutes). | System | M | 6th consecutive bad login returns `423 Locked` and logs an audit event. | Exp 14 §3.2 |
| `FR-AUTH-06` | Authenticated users SHALL be able to view their own profile and change their own password (requiring current password verification). | All | M | Weak/mismatched passwords are rejected; password change revokes other active sessions. | Exp 2/3 `FR-7` |

### 4.2 Public Institutional Portal (`FR-PUB`)

| ID | Requirement | Actor | Priority | Acceptance Criterion | Ref |
| :--- | :--- | :--- | :-: | :--- | :--- |
| `FR-PUB-01` | The public portal SHALL display CAS, AKTU, Lucknow institutional information, active academic programs (entered by Admin), and navigation to Login, Admissions, and QR Verification. | Public / All | H | Loads without authentication; shows clean empty states when no programs/circulars have been added yet. | Exp 14 `FR-03` |
| `FR-PUB-02` | Authorized staff (`SUPER_ADMIN`, `DIRECTOR`, `COLLEGE_ADMIN`) SHALL create, publish/unpublish, edit, and delete Circulars and Announcements (with bilingual title/body optional, category, publish date, pinned flag). | Admin / Director | H | Only published circulars appear on the public portal and role dashboards. | Exp 14 `FR-03` |
| `FR-PUB-03` | Public visitors SHALL be able to verify any issued CAS ERP signed QR credential without logging in. | Public / All | H | Unmodified valid payload displays `VERIFIED` + credential metadata; altered payload displays `INVALID / TAMPERED`. | Exp 14 `FR-10`, `MTC-07/08` |

### 4.3 Identity, RBAC & User Management (`FR-RBAC`)

| ID | Requirement | Actor | Priority | Acceptance Criterion | Ref |
| :--- | :--- | :--- | :-: | :--- | :--- |
| `FR-RBAC-01` | The system SHALL support all 12 role profiles (`SUPER_ADMIN`, `DIRECTOR`, `COLLEGE_ADMIN`, `DEAN_HOD`, `FACULTY`, `STUDENT`, `PARENT`, `ACCOUNTANT`, `ADMISSION_OFFICER`, `EXAM_CONTROLLER`, `LIBRARIAN`, `HOSTEL_WARDEN`) with explicit permission verbs. | System | H | Every API route checks required permission verb(s) and data scope on the server. | Exp 14 §2.1, `FR-01` |
| `FR-RBAC-02` | `SUPER_ADMIN` and `COLLEGE_ADMIN` SHALL create, read, update, and activate/deactivate user accounts (including role-specific fields: Student `rollNo`, `program`, `semester`, optional `parentIds`; Faculty `employeeId`, `departmentId`, designation). | Admin | H | Deactivated users cannot log in; duplicate email, `rollNo`, or `employeeId` is rejected with `409 Conflict`. | Exp 2/3 `FR-3` |
| `FR-RBAC-03` | `SUPER_ADMIN` SHALL view and manage role permission templates via an RBAC permission matrix UI. | Super Admin | M | Updated permissions take effect immediately for subsequent API checks; `SUPER_ADMIN` cannot lock itself out of core permissions. | Exp 14 `FR-01` |
| `FR-RBAC-04` | Each authenticated user SHALL see a role-specific dashboard and sidebar navigation containing only permitted modules. | All | H | Students see only their own academic/fee data; Faculty see only assigned offerings; Parent sees only linked ward(s). | Exp 2/3 `FR-7/8`, Exp 14 `FR-02` |

### 4.4 Admissions Management (`FR-ADM`)

| ID | Requirement | Actor | Priority | Acceptance Criterion | Ref |
| :--- | :--- | :--- | :-: | :--- | :--- |
| `FR-ADM-01` | Public applicants (or `ADMISSION_OFFICER`) SHALL submit an admission application specifying program, personal details, guardian contact, previous academic qualification, and optional supporting documents. | Applicant / Officer | H | Mandatory fields are validated; system generates a unique tracking number (e.g., `CAS-ADM-YYYY-XXXX`) and stores status `SUBMITTED`. | Exp 14 `FR-04`, Exp 9 `TC-04` |
| `FR-ADM-02` | Applicants SHALL track application status (`SUBMITTED`, `UNDER_REVIEW`, `VERIFIED`, `APPROVED`, `REJECTED`, `CONVERTED`) using their tracking number and registered email/DOB. | Applicant | H | Invalid tracking/email pairs return `404` without leaking other applicants' details. | Exp 14 §3.4 |
| `FR-ADM-03` | `ADMISSION_OFFICER` / `COLLEGE_ADMIN` / `SUPER_ADMIN` SHALL review submitted applications, verify attached documents, add review remarks, and transition status to `UNDER_REVIEW`, `VERIFIED`, `APPROVED`, or `REJECTED`. | Admission Officer / Admin | H | Status transitions are validated and recorded in the audit log. | Exp 14 `FR-04` |
| `FR-ADM-04` | Approved applications SHALL support one-click conversion into an active `Student` user record (with assigned `rollNo` and initial password) and optionally generate an initial `FeeInvoice` if a fee plan is selected. | Admission Officer / Admin | H | Conversion runs safely without duplicating the student if clicked twice; application status becomes `CONVERTED`. | Exp 14 §3.4 |

### 4.5 Academic Master Data, Offerings & Enrollment (`FR-ACAD`)

| ID | Requirement | Actor | Priority | Acceptance Criterion | Ref |
| :--- | :--- | :--- | :-: | :--- | :--- |
| `FR-ACAD-01` | Authorized admins SHALL CRUD **Departments** (`code`, `name`, `hodUserId`, `status`). | Admin / HOD | H | Unique `code` enforced; cannot hard-delete departments referenced by active programs/courses. | Exp 2/3 `FR-4` |
| `FR-ACAD-02` | Authorized admins SHALL CRUD **Programs** (`code`, `name`, `departmentId`, `durationSemesters`, `degreeType`, `status`). | Admin | H | Unique `code` enforced; linked to valid department. | Exp 2/3 `FR-4` |
| `FR-ACAD-03` | Authorized admins SHALL CRUD **Semesters / Terms** (`code`, `label`, `startDate`, `endDate`, `isActive`). | Admin | H | Unique `code`; valid `endDate > startDate`. | Exp 2/3 `FR-4` |
| `FR-ACAD-04` | Authorized admins SHALL CRUD **Courses / Subjects** (`code`, `title`, `departmentId`, `programId`, `semesterNumber`, `credits`, `type`: Theory/Lab/Elective, `status`). | Admin | H | Unique `code`; `credits > 0`. | Exp 2/3 `FR-4` |
| `FR-ACAD-05` | Authorized admins SHALL CRUD **Rooms** (`code`, `name`, `building`, `capacity`, `type`: Classroom/Lab/Hall). | Admin | H | Unique `code`; `capacity > 0`. | Exp 14 §3.2 |
| `FR-ACAD-06` | Authorized admins SHALL create **Semester Course Offerings** linking a `Course`, `Semester`, `section`/`batch`, and assigned `Faculty` member (`status`: Active/Closed). | Admin / HOD | H | Prevents duplicate `(courseId, semesterId, section)` offering. | Exp 2/3 `FR-5` |
| `FR-ACAD-07` | Authorized admins SHALL enroll eligible active students into active course offerings (single or bulk batch enrollment). | Admin | H | Inactive students or closed offerings are rejected (`BR-01`); duplicate active enrollment is blocked (`BR-05`). | Exp 2/3 `FR-6`, Exp 9 `TC-05/06` |

### 4.6 Timetable Scheduling & Conflict Detection (`FR-TT`)

| ID | Requirement | Actor | Priority | Acceptance Criterion | Ref |
| :--- | :--- | :--- | :-: | :--- | :--- |
| `FR-TT-01` | Authorized admins (`SUPER_ADMIN`, `COLLEGE_ADMIN`, `DEAN_HOD`) SHALL create, update, and delete timetable slots (`offeringId`, `roomId`, `dayOfWeek` Mon–Sat, `startTime`, `endTime`). | Admin / HOD | H | `endTime > startTime` validated in `HH:MM` format. | Exp 14 `FR-06` |
| `FR-TT-02` | Before saving any timetable slot, the API SHALL check for overlapping time intervals on the same `semesterId` and `dayOfWeek` and **reject** the request (`409 Conflict`) if any of the following conflicts exist: (a) same **Room**, (b) same **Faculty**, or (c) same **Batch/Program+Semester+Section**. | System | H | Conflict response clearly specifies conflict type (`ROOM`, `FACULTY`, or `BATCH`) and conflicting slot details. | Exp 14 `FR-06`, `MTC-04` |
| `FR-TT-03` | Students SHALL view their own enrolled timetable; Faculty SHALL view their assigned teaching timetable; Admins/HODs SHALL filter by department, program, semester, room, or faculty. | Student / Faculty / Admin | H | Weekly grid renders cleanly with keyboard navigation and print support. | Exp 14 `FR-02` |

### 4.7 Attendance Management (`FR-ATT`)

| ID | Requirement | Actor | Priority | Acceptance Criterion | Ref |
| :--- | :--- | :--- | :-: | :--- | :--- |
| `FR-ATT-01` | Assigned faculty SHALL select an assigned `CourseOffering` and `date` to load the enrolled student list and mark each student `PRESENT` or `ABSENT` (optional remarks). | Faculty | H | Unassigned faculty attempting to read/write attendance are denied (`403 Forbidden`). | Exp 2/3 `FR-8/9`, `TC-07/08` |
| `FR-ATT-02` | The system SHALL prevent duplicate attendance entries for the same `(enrollmentId, date)` pair. If records already exist for that offering and date, the UI SHALL load them for review/update (idempotent upsert). | System | H | Repeated submission updates existing rows rather than inserting duplicates. | Exp 2/3 `FR-10`, Exp 6, `TC-09`, `MTC-03` |
| `FR-ATT-03` | The system SHALL calculate attendance percentage as `attended / held × 100` (safely returning `0` when `held === 0`, never `NaN`/`Infinity`) and flag any student below the configured threshold (default `75%`) as a **Defaulter**. | System | H | Matches exact formula across student view, faculty class summary, and reports. | Exp 2/3 `FR-11`, Exp 5, Exp 10 |
| `FR-ATT-04` | Assigned faculty MAY generate a short-lived signed **QR Attendance Session Token** (configurable expiry in minutes) for an offering and date; enrolled students MAY scan/enter the token to self-mark `PRESENT`. | Faculty / Student | M | Expired, tampered, or non-enrolled student submissions are rejected; duplicate check-in is handled idempotently. | Exp 14 §3.2 |
| `FR-ATT-05` | Students and linked Parents SHALL view course-wise attendance summaries (attended, held, percentage, defaulter status) and date-wise log strictly for their own / ward's enrollments. | Student / Parent | H | Cross-student record access returns `403 Forbidden`. | Exp 2/3 `FR-7/15`, `TC-03` |

### 4.8 Fees & Double-Entry Accounting (`FR-FEE`)

| ID | Requirement | Actor | Priority | Acceptance Criterion | Ref |
| :--- | :--- | :--- | :-: | :--- | :--- |
| `FR-FEE-01` | `ACCOUNTANT` / `SUPER_ADMIN` / `COLLEGE_ADMIN` SHALL CRUD **Fee Plans** (`code`, `name`, `programId`, `semesterNumber`, line items: head name + amount, auto-calculated `totalAmount`). | Accountant / Admin | H | Amounts must be `> 0`; total equals sum of line items. | Exp 14 `FR-08` |
| `FR-FEE-02` | `ACCOUNTANT` / `ADMIN` SHALL generate **Fee Invoices** for students from a fee plan (or custom line items) with due date and status (`UNPAID`, `PARTIAL`, `PAID`, `CANCELLED`). | Accountant / Admin | H | Unique invoice number; creating an invoice posts a balanced double-entry journal entry (`DR Accounts Receivable`, `CR Fee Income`). | Exp 14 `FR-08` |
| `FR-FEE-03` | `ACCOUNTANT` SHALL record **Fee Receipts / Payments** against an invoice (amount, mode: Cash/Bank/UPI/Cheque/Sandbox, reference number, optional `idempotencyKey`) and verify/post them. | Accountant | H | Amount must be `> 0` and `<= balanceDue`; duplicate `idempotencyKey` returns original receipt without double-posting; posts balanced entry (`DR Cash/Bank`, `CR Accounts Receivable`). | Exp 9 `TC-12`, Exp 14 `MTC-05` |
| `FR-FEE-04` | Every ledger transaction SHALL enforce the **double-entry invariant**: `sum(debit) === sum(credit)` with exact two-decimal precision (stored as integer minor units / paise or validated rounded currency). Unbalanced entries MUST be rejected with `400 Bad Request`. | System | H | Ledger view displays running debit/credit totals and balance status (`BALANCED`). | Exp 13 `R4`, Exp 14 `FR-08` |
| `FR-FEE-05` | Students and linked Parents SHALL view only their own / ward's fee invoices, receipts, and balance due, and download/verify signed receipt QR payloads. | Student / Parent | H | Cross-student fee access is denied (`403 Forbidden`). | Exp 14 §2.4 |

### 4.9 Examinations, Marks, Results & LMS (`FR-EXAM`, `FR-LMS`)

| ID | Requirement | Actor | Priority | Acceptance Criterion | Ref |
| :--- | :--- | :--- | :-: | :--- | :--- |
| `FR-EXAM-01` | `EXAM_CONTROLLER` / `ADMIN` SHALL create and manage **Exam Schedules** (`semesterId`, `offeringId`, `examType`, `date`, `startTime`, `endTime`, `roomId`, `maxMarks`). | Exam Controller / Admin | H | Prevents invalid time ranges and room double-booking on same date/time. | Exp 14 `FR-09` |
| `FR-EXAM-02` | Assigned faculty (or `EXAM_CONTROLLER`) SHALL create **Assessments** (`offeringId`, `title`, `type`, `maxMarks`, `weightage`) and enter marks for enrolled students. | Faculty / Exam Controller | H | `maxMarks > 0`, `weightage >= 0`; unassigned faculty denied (`403`). | Exp 2/3 `FR-12` |
| `FR-EXAM-03` | The system SHALL reject any mark where `marksObtained < 0` or `marksObtained > assessment.maxMarks`, while accepting exact boundary values `0` and `maxMarks`. | System | H | Boundary values accepted; out-of-range values rejected with `400 Bad Request`. | Exp 2/3 `FR-13`, `TC-10/11`, `MTC-06` |
| `FR-EXAM-04` | The system SHALL calculate weighted academic totals and percentages per enrollment from all assessments using configured `weightage` values (falling back to equal/summed proportion only if weights sum to 0, clearly indicated). | System | M | Calculated totals match formula `(sum((marks/max)*weight) / sum(weight)) × 100`. | Exp 2/3 `FR-14` |
| `FR-EXAM-05` | `EXAM_CONTROLLER` / `DEAN_HOD` SHALL verify and lock marks for an offering and publish official semester results. Students and Parents SHALL see published results only (draft/unverified marks remain hidden from students). | Exam Controller / HOD | H | Publishing locks marks from faculty edits until explicitly reopened with an audit event. | Exp 14 `FR-09` |
| `FR-LMS-01` | Assigned faculty SHALL upload/add **Course Notes** (file upload or external reference URL, title, description) for an assigned offering; enrolled students and faculty SHALL download/view them. | Faculty / Student | M | Only enrolled students or assigned faculty/admins can access offering files. | Exp 14 §3.2 |

### 4.10 Signed QR Verification (`FR-QR`)

| ID | Requirement | Actor | Priority | Acceptance Criterion | Ref |
| :--- | :--- | :--- | :-: | :--- | :--- |
| `FR-QR-01` | Authorized users SHALL generate cryptographically signed QR credentials (`HMAC-SHA256`) for supported institutional documents: `TRANSCRIPT`, `ADMIT_CARD`, and `FEE_RECEIPT`. | Exam Controller / Accountant / Student (own) | H | Each credential stores a unique `credentialId`, canonical JSON payload, `signature`, issuer, and issuedAt timestamp. | Exp 14 `FR-10` |
| `FR-QR-02` | The verification endpoint (`POST /api/qr/verify` and `GET /api/qr/verify/:credentialId`) SHALL recompute the HMAC signature against the payload using constant-time comparison (`crypto.timingSafeEqual`). | Public / All | H | Any 1-character modification to the payload returns `valid: false` (`TAMPERED`). Unmodified issued credential returns `valid: true` (`VERIFIED`). | Exp 9 `TC-13`, Exp 14 `MTC-07/08` |

### 4.11 Reports, Exports & Audit Logs (`FR-REP`, `FR-AUD`)

| ID | Requirement | Actor | Priority | Acceptance Criterion | Ref |
| :--- | :--- | :--- | :-: | :--- | :--- |
| `FR-REP-01` | Authorized users SHALL generate live reports reflecting saved database records: (a) **Course-wise Summary**, (b) **Semester-wise Summary**, (c) **Student-wise Academic Report**, (d) **Attendance Defaulter Report**, and (e) **Fee Ledger Summary**. | Admin / Director / HOD / Faculty (scoped) / Accountant | H | Report data strictly matches the caller's role and scope. | Exp 2/3 `FR-16/17`, `TC-14` |
| `FR-REP-02` | Every permitted report SHALL support export in both **CSV** (RFC 4180) and **PDF** (print-ready institutional header with CAS, AKTU, Lucknow branding and generation timestamp). | Authorized User | M | Exported rows/values match the on-screen filtered report verbatim. | Exp 2/3 `FR-18` |
| `FR-AUD-01` | The system SHALL record immutable **Audit Events** (`actorId`, `actorRole`, `action`, `entityType`, `entityId`, `summary`, `ip`, `timestamp`) for: setup bootstrap, login success/failure/lockout, logout/revoke, user CRUD/role changes, admission decisions/conversions, attendance modifications, marks verification/publication, fee invoices/receipts/ledger postings, QR issuance, and report exports. | System | H | Audit log viewer is restricted to `SUPER_ADMIN` / `DIRECTOR` with filtering by action, entity, actor, and date range. | Exp 14 `FR-11` |

### 4.12 Backup, Restore & Disaster Recovery (`FR-OPS`)

| ID | Requirement | Actor | Priority | Acceptance Criterion | Ref |
| :--- | :--- | :--- | :-: | :--- | :--- |
| `FR-OPS-01` | The repository SHALL provide CLI scripts `npm run backup`, `npm run restore`, and `npm run verify:dr` to export all MongoDB collections to a timestamped JSON archive with SHA-256 checksum manifest, verify checksum integrity, and restore into a target database safely. | Operator / Super Admin | H | `verify:dr` detects a corrupted archive checksum and confirms valid backup structure. | Exp 14 `FR-12`, `MTC-09` |

---

## 5. Non-Functional Requirements

| ID | Category | Requirement | Measurable Criterion |
| :--- | :--- | :--- | :--- |
| `NFR-PERF-01` | Performance | Common dashboard pages load fast under normal local/institutional load. | `< 3 seconds` initial interactive render on localhost/LAN. |
| `NFR-PERF-02` | Performance | Class/semester report generation and export. | `< 5 seconds` for normal class sizes (up to 120 students). |
| `NFR-SEC-01` | Security | Server-side RBAC & ABAC enforcement. | `0` unauthorized cross-role, cross-student, or unassigned-faculty data leaks. |
| `NFR-SEC-02` | Security | Credential protection & secret hygiene. | Salted `bcryptjs` (cost >= 10) / `scrypt`; secrets in `.env` only; no secrets committed to Git. |
| `NFR-SESS-01` | Session | Inactive session expiration & revocation. | Default `15 min` idle timeout; revoked refresh tokens rejected immediately. |
| `NFR-USE-01` | Usability | Efficient faculty attendance workflow. | Mark attendance for a 60-student class in `< 2 minutes` (with "Mark All Present" bulk action + single-click toggles). |
| `NFR-ACC-01` | Accessibility | WCAG 2.2 Level AA baseline compliance. | Semantic landmarks, explicit `<label>` associations, keyboard navigability, visible focus rings, `>= 4.5:1` text contrast. |
| `NFR-I18N-01` | Localization | Bilingual English / Hindi (`हिन्दी`) interface. | Live toggle switching navigation, auth, common actions, statuses, and core module labels without page reload; persisted in `localStorage`. |
| `NFR-REL-01` | Reliability | Graceful error handling & operational uptime. | Centralized API error middleware returns structured `{ error, code, details }` JSON; targets `>= 99%` uptime during operating hours. |
| `NFR-INT-01` | Data Integrity | Referential & uniqueness integrity in MongoDB. | Compound unique indexes on enrollments, attendance `(enrollmentId, date)`, offerings, timetables, and idempotency keys prevent orphan/duplicate records. |
| `NFR-BKP-01` | Backup / DR | Recoverable backup procedure. | Documented & executable `backup`, `restore`, and `verify:dr` scripts with SHA-256 manifest verification. |
| `NFR-MNT-01` | Maintainability | Modular layered TypeScript architecture. | Strict TypeScript across `apps/web`, `apps/api`, `packages/shared`; shared Zod schemas and role definitions. |
| `NFR-PRT-01` | Portability | Cross-browser & responsive layout. | Works on Chrome/Edge/Firefox on desktop (`1280px+`), tablet (`768px`), and mobile (`360px+`). |
| `NFR-SCL-01` | Scalability | Growth headroom. | Paginated list APIs and indexed queries support growing students, offerings, and attendance histories without schema redesign. |

---

## 6. Business Rules & Data Integrity Constraints

| ID | Rule Statement |
| :--- | :--- |
| `BR-01` | Only **active** students (`status === 'ACTIVE'`) may be enrolled in **active** course offerings (`status === 'ACTIVE'`). |
| `BR-02` | Only **assigned** faculty (or explicitly authorized admins/exam controllers where permitted) may record attendance, upload course notes, or enter assessment marks for a course offering. |
| `BR-03` | Attendance percentage = `(sessions attended / sessions held) × 100`, rounded to 2 decimal places. When `held === 0`, percentage returns `0` (no division by zero). If `attended > held`, validation rejects the input. |
| `BR-04` | Any student with `held > 0` and attendance percentage `< 75.00` (configurable institutional threshold) is automatically flagged as **Defaulter**. |
| `BR-05` | Marks obtained MUST satisfy `0 <= marksObtained <= assessment.maxMarks` (inclusive). |
| `BR-06` | Weighted assessment total = `Σ((marksObtained / maxMarks) × weightage) / Σ(weightage) × 100` (if `Σ(weightage) > 0`). |
| `BR-07` | A student MAY have at most **one** active enrollment per `CourseOffering`. |
| `BR-08` | At most **one** attendance record MAY exist per `(enrollmentId, date)`. Re-submission updates the existing record rather than duplicating it. |
| `BR-09` | A `TimetableSlot` MUST NOT overlap in time on the same `semesterId` and `dayOfWeek` with any existing slot sharing the same `roomId`, assigned `facultyId`, or batch (`programId + semesterNumber + section`). |
| `BR-10` | Every posted `LedgerEntry` MUST balance strictly: `totalDebit === totalCredit` (`> 0`). |
| `BR-11` | A `FeeReceipt` amount MUST be `> 0` and `<= invoice.balanceDue`. Replaying the same `idempotencyKey` MUST NOT create a duplicate receipt or ledger entry. |
| `BR-12` | Published results are **locked** against faculty edits until formally reopened by `EXAM_CONTROLLER` / `SUPER_ADMIN` with an audit log entry. |
| `BR-13` | Signed QR verification payloads MUST use canonical serialization + `HMAC-SHA256` with constant-time comparison; any payload mutation invalidates verification. |
| `BR-14` | **Zero Demo Data**: The application SHALL contain no seeded or hardcoded sample domain records. First-Run Setup Wizard operates strictly when `users.count === 0`. |
| `BR-15` | Only `SUPER_ADMIN` can modify role permission templates or reopen locked results; `SUPER_ADMIN` accounts cannot deactivate themselves if they are the last active `SUPER_ADMIN`. |
| `BR-16` | Sensitive fields (`passwordHash`, refresh token hashes, internal secrets) MUST NEVER be serialized into API responses or audit logs. |

---

## 7. External Interface Requirements

### 7.1 User Interface Specification (`UI-01` – `UI-06`)
- **`UI-01` Visual Identity — Heritage Academic Editorial**:
  - **Surface Palette**: Warm ivory paper canvas (`#FAF8F3`), pure parchment card surfaces (`#FFFFFF`), subtle stone tint (`#F2EFE9`), crisp hairline borders (`#E2DDD2`).
  - **Primary Accent**: Deep Oxford Navy (`#132238`) with restrained hover state (`#1C3252`).
  - **Secondary Institutional Accent**: Muted Antique Brass / Gold (`#9A7B3E`) used sparingly for active rules, crests, and subtle hairline highlights.
  - **Semantic Status Colors**: Muted, accessible institutional tones (Forest `#1E5B45` for Present/Verified/Paid, Amber `#8F5B12` for Partial/Review, Oxblood `#8A2C2C` for Absent/Defaulter/Rejected/Tampered).
  - **Typography**: Editorial serif (`Cormorant Garamond` / `Libre Baskerville` / Georgia fallback) for page titles and institutional branding; clean humanist sans-serif (`Inter` / system-ui) for body copy, forms, and dense tables; `tabular-nums` on all numeric columns, percentages, and amounts.
  - **Tone**: Calm, restrained, minimal shadows, generous whitespace, institutional gravitas — **avoiding flashy gradients, neon glows, or cluttered AI-template styling.**
- **`UI-02` Layout Structure**: Clean collapsible left sidebar (desktop) / drawer (mobile), restrained top bar with breadcrumb/page title, EN/HI toggle, role badge, and user menu.
- **`UI-03` Empty States**: Because zero demo data exists, every empty list/table displays a dignified message explaining no records exist yet, paired with a direct action button to create the first record (when permitted).
- **`UI-04` Bilingual Toggle**: Header switch between `English` and `हिन्दी` translating navigation, authentication, setup wizard, dashboard headings, table labels, statuses, and common form actions.
- **`UI-05` Accessibility**: Skip-to-content link, visible navy/brass focus rings, labeled form inputs, `aria-live` error/success announcements, modal focus management, ESC to close drawers/modals.
- **`UI-06` Print / PDF Ready**: Institutional header (`Centre for Advanced Studies, AKTU, Lucknow`) included in exported PDFs and clean `@media print` styling for timetables and reports.

### 7.2 Hardware Interfaces
No specialized hardware is required. Standard keyboard, mouse/touchscreen, and optional camera/text input for QR token entry suffice.

### 7.3 Software Interfaces
- **Frontend**: React 18, Vite, TypeScript, Tailwind CSS, React Router, Lucide Icons, `qrcode` (client rendering / preview).
- **Backend**: Express 5, TypeScript, Mongoose, Zod, `bcryptjs`, `jsonwebtoken`, `pdfkit` (PDF export), `cookie-parser`, `cors`, `helmet`.
- **Database**: MongoDB (`mongodb://127.0.0.1:27017/cas_erp` or persistent embedded local MongoDB via `mongodb-memory-server` under `./data/db`).

### 7.4 Communications / API Interface Overview
All API endpoints live under `/api/*`, exchange UTF-8 `application/json` (except `multipart/form-data` for file uploads and binary/text streams for PDF/CSV downloads), and use standard HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `423`, `500`):
- `/api/health`
- `/api/auth/*` (`setup-status`, `setup`, `login`, `refresh`, `logout`, `me`, `change-password`)
- `/api/public/*` (`overview`, `programs`, `circulars`, `admissions/apply`, `admissions/track`, `qr/verify`)
- `/api/admin/*` (`users`, `roles`, `settings`, `audit-logs`, `circulars`)
- `/api/academic/*` (`departments`, `programs`, `semesters`, `courses`, `rooms`, `offerings`, `enrollments`)
- `/api/admissions/*` (`applications`, `verify`, `decision`, `convert`, `documents`)
- `/api/timetable/*` (`slots`, `my`, `conflicts/check`)
- `/api/attendance/*` (`sheet`, `submit`, `qr-session`, `qr-checkin`, `summary`, `my`, `defaulters`)
- `/api/fees/*` (`plans`, `invoices`, `receipts`, `ledger`, `my`)
- `/api/exams/*` (`schedules`, `assessments`, `marks`, `verify`, `publish`, `reopen`, `results/my`)
- `/api/lms/*` (`notes`, `notes/:id/download`)
- `/api/qr/*` (`issue`, `credentials`, `verify`)
- `/api/reports/*` (`course`, `semester`, `student`, `defaulters`, `ledger`, with `?format=json|csv|pdf`)

---

## 8. Logical Data Model & Persistence Specification

All records live in MongoDB collections with Mongoose schemas, timestamps (`createdAt`, `updatedAt`), and strict indexes:

| Collection | Key Fields & Constraints |
| :--- | :--- |
| `institutionsettings` | Singleton document: `name`, `shortName`, `university`, `city`, `attendanceThreshold` (default `75`), `sessionIdleMinutes` (default `15`), `academicYear`, `setupCompletedAt`. |
| `roles` | `code` (unique enum of 12 roles), `labelEn`, `labelHi`, `permissions[]`, `isSystem`. |
| `users` | `email` (unique, lowercase), `name`, `passwordHash` (excluded by default), `roleCode`, `status` (`ACTIVE`/`INACTIVE`), `phone`, `failedLoginAttempts`, `lockedUntil`, `rollNo` (sparse unique), `programId`, `semesterNumber`, `section`, `parentIds[]`, `employeeId` (sparse unique), `departmentId`, `designation`. |
| `sessions` | `userId`, `refreshTokenHash` (unique), `expiresAt`, `lastActivityAt`, `revokedAt`, `userAgent`, `ip`. |
| `departments` | `code` (unique), `name`, `description`, `hodUserId`, `status`. |
| `programs` | `code` (unique), `name`, `departmentId` (ref), `degreeType`, `durationSemesters`, `status`. |
| `semesters` | `code` (unique), `label`, `startDate`, `endDate`, `isActive`. |
| `courses` | `code` (unique), `title`, `departmentId`, `programId`, `semesterNumber`, `credits`, `type`, `status`. |
| `rooms` | `code` (unique), `name`, `building`, `capacity`, `type`, `status`. |
| `courseofferings` | `courseId`, `semesterId`, `section`, `facultyId`, `maxSeats`, `status`. **Unique**: `(courseId, semesterId, section)`. |
| `enrollments` | `studentId`, `offeringId`, `status` (`ACTIVE`/`DROPPED`). **Unique active**: `(studentId, offeringId)`. |
| `timetableslots` | `semesterId`, `offeringId`, `roomId`, `facultyId` (denormalized for conflict checks), `programId`, `semesterNumber`, `section`, `dayOfWeek`, `startTime`, `endTime`, `startMinutes`, `endMinutes`. |
| `attendances` | `offeringId`, `enrollmentId`, `studentId`, `date` (`YYYY-MM-DD`), `status` (`PRESENT`/`ABSENT`), `markedBy`, `method` (`MANUAL`/`QR`/`DEVICE`), `remarks`. **Unique**: `(enrollmentId, date)`. |
| `qrattendancesessions` | `offeringId`, `date`, `tokenHash` (unique), `expiresAt`, `createdBy`, `isActive`. |
| `admissionapplications` | `trackingCode` (unique), `applicantName`, `email`, `phone`, `dob`, `guardianName`, `programId`, `qualification`, `percentage`, `address`, `documents[]`, `status`, `remarks`, `reviewedBy`, `convertedStudentId`, `convertedInvoiceId`. |
| `feeplans` | `code` (unique), `name`, `programId`, `semesterNumber`, `items[{ head, amount }]`, `totalAmount`, `status`. |
| `feeinvoices` | `invoiceNumber` (unique), `studentId`, `feePlanId`, `items[]`, `totalAmount`, `paidAmount`, `balanceDue`, `dueDate`, `status`. |
| `feereceipts` | `receiptNumber` (unique), `invoiceId`, `studentId`, `amount`, `mode`, `referenceNo`, `idempotencyKey` (sparse unique), `status` (`VERIFIED`/`VOID`), `verifiedBy`, `ledgerEntryId`. |
| `ledgerentries` | `entryNumber` (unique), `date`, `description`, `referenceType`, `referenceId`, `lines[{ accountCode, accountName, debit, credit }]`, `totalDebit`, `totalCredit`, `createdBy`. **Invariant**: `totalDebit === totalCredit`. |
| `examschedules` | `semesterId`, `offeringId`, `examType`, `date`, `startTime`, `endTime`, `roomId`, `maxMarks`, `notes`. |
| `assessments` | `offeringId`, `title`, `type`, `maxMarks`, `weightage`, `isLocked`, `isPublished`, `createdBy`. |
| `markrecords` | `assessmentId`, `offeringId`, `enrollmentId`, `studentId`, `marksObtained`, `remarks`, `enteredBy`, `verifiedBy`, `verifiedAt`. **Unique**: `(assessmentId, enrollmentId)`. |
| `coursenotes` | `offeringId`, `title`, `description`, `fileName`, `mimeType`, `sizeBytes`, `storagePath`, `externalUrl`, `uploadedBy`. |
| `circulars` | `titleEn`, `titleHi`, `bodyEn`, `bodyHi`, `category`, `isPublished`, `isPinned`, `publishedAt`, `createdBy`. |
| `qrcredentials` | `credentialId` (unique), `docType` (`TRANSCRIPT`/`ADMIT_CARD`/`FEE_RECEIPT`), `subjectUserId`, `payload` (canonical object), `signature` (`HMAC-SHA256`), `issuedBy`, `revokedAt`. |
| `auditevents` | `actorId`, `actorEmail`, `actorRole`, `action`, `entityType`, `entityId`, `summary`, `ip`, `createdAt`. |

---

## 9. Security, Privacy & Access Control Specification

1. **Authentication**: Salted `bcryptjs` password hashes (cost factor 10+). Short-lived JWT access token (`15 min`) + rotating refresh token stored hashed in `sessions` collection.
2. **Inactivity & Revocation**: `lastActivityAt` updated on authenticated requests; idle time exceeding `SESSION_IDLE_MINUTES` (default `15 min`) terminates the session. Logout and password change revoke refresh tokens immediately.
3. **Authorization (RBAC + ABAC)**: Middleware verifies:
   - Role possesses required permission verb (e.g., `attendance:write`, `fees:manage`, `exams:publish`).
   - Scope matches (e.g., `STUDENT` may access only `user._id === targetStudentId`; `PARENT` only linked `parentIds`; `FACULTY` only `offering.facultyId === user._id`; `DEAN_HOD` only their `departmentId`).
4. **Input & Output Safety**: Zod validation on every request body/query/params. Helmet security headers. Parameterized Mongoose queries only (no raw JS eval / unsafe `$where`). Uploaded filenames sanitized and served with `Content-Disposition: attachment` and safe MIME handling.
5. **Auditability**: Every state-changing administrative, security, admission, academic lock, or financial event writes an append-only `AuditEvent`.

---

## 10. Traceability Matrix & Verification Mapping

### 10.1 Requirements Traceability Matrix (RTM)

| Domain / Use Case | SRS FR IDs | Legacy Exp Ref | NFRs | Business Rules | Test Cases |
| :--- | :--- | :--- | :--- | :--- | :--- |
| First-Run Setup & Login/Logout | `FR-AUTH-01..06` | Exp 2/3 `FR-1/2` | `NFR-SEC-02`, `NFR-SESS-01` | `BR-14`, `BR-16` | `TC-01`, `TC-02`, `TC-15`, `MTC-01` |
| RBAC & User Management | `FR-RBAC-01..04` | Exp 2/3 `FR-3/7/8`, Exp 14 `FR-01/02` | `NFR-SEC-01`, `NFR-I18N-01` | `BR-15` | `TC-03`, `MTC-02` |
| Public Portal & Circulars | `FR-PUB-01..03` | Exp 14 `FR-03` | `NFR-ACC-01`, `NFR-PRT-01` | — | `MTC-10` |
| Admissions & Conversion | `FR-ADM-01..04` | Exp 14 `FR-04` | `NFR-INT-01` | — | `TC-04` |
| Academic Master Data & Enrollment | `FR-ACAD-01..07` | Exp 2/3 `FR-4/5/6`, Exp 14 `FR-05` | `NFR-INT-01`, `NFR-SCL-01` | `BR-01`, `BR-07` | `TC-05`, `TC-06` |
| Timetable & Conflicts | `FR-TT-01..03` | Exp 14 `FR-06` | `NFR-PERF-01` | `BR-09` | `MTC-04` |
| Attendance (Manual & QR) | `FR-ATT-01..05` | Exp 2/3 `FR-8..11`, Exp 14 `FR-07` | `NFR-USE-01`, `NFR-INT-01` | `BR-02`, `BR-03`, `BR-04`, `BR-08` | `TC-07`, `TC-08`, `TC-09`, `MTC-03` |
| Fees & Double-Entry Ledger | `FR-FEE-01..05` | Exp 14 `FR-08` | `NFR-INT-01` | `BR-10`, `BR-11` | `TC-12`, `MTC-05` |
| Exams, Marks, Results & LMS | `FR-EXAM-01..05`, `FR-LMS-01` | Exp 2/3 `FR-12..15`, Exp 14 `FR-09` | `NFR-INT-01` | `BR-02`, `BR-05`, `BR-06`, `BR-12` | `TC-10`, `TC-11`, `MTC-06` |
| Signed QR Verification | `FR-QR-01..02` | Exp 14 `FR-10` | `NFR-SEC-01` | `BR-13` | `TC-13`, `MTC-07`, `MTC-08` |
| Reports & CSV/PDF Exports | `FR-REP-01..02` | Exp 2/3 `FR-16..18` | `NFR-PERF-02`, `NFR-PRT-01` | — | `TC-14` |
| Audit Events & Backup/DR | `FR-AUD-01`, `FR-OPS-01` | Exp 14 `FR-11/12` | `NFR-BKP-01`, `NFR-REL-01` | `BR-16` | `MTC-09` |

### 10.2 Verification Notes
All implemented modules will be verified by manual end-to-end execution against the scenarios listed in `TC-01..TC-15` (Experiment 09) and `MTC-01..MTC-10` (Experiment 14), plus TypeScript typechecking and production builds of `packages/shared`, `apps/api`, and `apps/web`.

---

## 11. Risks, Project Plan & Milestones (Experiment 13)

### 11.1 Key Risks & Mitigations

| ID | Risk | Likelihood | Impact | Mitigation Built into SRS |
| :--- | :--- | :---: | :---: | :--- |
| `R1` | Unauthorized access / privilege escalation | Medium | High | Server-side RBAC/ABAC checks, session revocation, audit logs. |
| `R2` | Exposure of secrets or personal data | Medium | High | `.env` ignored by Git, password hashing, sanitized API responses. |
| `R3` | Incorrect / duplicated academic records | Medium | High | Zod validation, compound unique indexes, idempotent attendance upsert. |
| `R4` | Ledger imbalance / duplicate receipt | Medium | High | Double-entry `debit === credit` enforcement, idempotency keys. |
| `R5` | Data loss / failed recovery | Low–Med | High | Persistent `./data/db` + `backup`, `restore`, `verify:dr` with SHA-256 hashes. |
| `R6` | Frontend–API contract drift | Medium | Medium | Single source of truth in `packages/shared`. |
| `R7` | Accessibility / localization gaps | Medium | Medium | WCAG 2.2 AA design system + EN/HI dictionary keys from day one. |
| `R8` | Scope creep | High | Medium | Strict adherence to this approved SRS baseline. |

### 11.2 Milestones
- **M1**: SRS (`CAS-ERP-SRS-001` v1.0) approved by stakeholder.
- **M2**: Monorepo scaffold, `packages/shared`, MongoDB + First-Run Setup Wizard, Auth & RBAC complete.
- **M3**: Public Portal, Admissions, Master Data, Offerings, Enrollment, Timetable conflict engine complete.
- **M4**: Attendance (manual + QR), Fees & Double-Entry Ledger, Exams/Marks/LMS, QR Verification complete.
- **M5**: Reports (CSV/PDF), Audit Logs, `backup`/`restore`/`verify:dr` scripts, typecheck, build & manual verification complete.

---

## 12. Appendices

### 12.1 Document Deliverables Mapping (Experiment 14 §6)
- `docs/SRS.md` — This Software Requirements Specification (baseline v1.0).
- `README.md` — Local setup, architecture summary, environment configuration, user/developer/operations guide.
- `.env.example` — Safe environment configuration template.
- `scripts/backup.mjs`, `scripts/restore.mjs`, `scripts/verify-dr.mjs` — Backup, restore, and DR verification utilities.

### 12.2 Approval Block
Upon approval of this SRS by the stakeholder, implementation of **Milestone M2** (monorepo scaffold, shared layer, backend API, and frontend application) will proceed strictly against the requirements documented above.
