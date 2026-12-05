# ResolveIQ

**Situation-Aware, Explainable Loan Recovery Intelligence Platform**

ResolveIQ is a full-stack loan recovery and borrower resolution platform that connects **Recovery Managers**, **Recovery Agents**, and **Borrowers** on a single auditable system backed by Express.js, Supabase Authentication, and PostgreSQL Row Level Security (RLS). Instead of pushing generic, script-driven collection reminders, ResolveIQ combines borrower-context-aware deterministic rules, compliance safeguards, transparent payment-request tracking, promise-to-pay accountability, and self-service grievance resolution.

### Live Deployment
- **Frontend (Vercel):** https://resolve-iq-wine.vercel.app
- **Backend API (Render):** https://resolveiq-9yfn.onrender.com
- **API Health Check:** https://resolveiq-9yfn.onrender.com/api/health

---

## Table of Contents

- [A. Project Introduction](#a-project-introduction)
- [B. Problem Statement](#b-problem-statement)
- [C. Our Solution](#c-our-solution)
- [D. Core USP — Situation-Aware, Explainable Recovery Intelligence](#d-core-usp--situation-aware-explainable-recovery-intelligence)
- [E. Features by User Role](#e-features-by-user-role)
- [F. Technology Stack](#f-technology-stack)
- [G. Security and Architecture](#g-security-and-architecture)
- [H. Project Structure](#h-project-structure)
- [I. Setup and Local Development](#i-setup-and-local-development)
- [J. Environment Variables](#j-environment-variables)
- [K. Deployment Guide](#k-deployment-guide)
- [L. Current Limitations and Future Scope](#l-current-limitations-and-future-scope)
- [M. Hackathon Product Summary](#m-hackathon-product-summary)

---

## A. Project Introduction

**Tagline:** *Situation-aware, compliance-first loan recovery intelligence uniting managers, agents, and borrowers.*

ResolveIQ is an operational loan recovery platform built for lending teams, NBFC/fintech collections operations, field and digital recovery agents, and end-borrowers. It replaces fragmented spreadsheets, opaque collection follow-ups, and one-size-fits-all scripts with a role-separated workspace where:

- **Managers** oversee portfolio health, borrower onboarding, case prioritization, agent workload assignment, and operational visibility.
- **Agents** work assigned recovery cases with structured interaction logs, promise-to-pay tracking, voice-note attachments, and explainable next-best-action guidance.
- **Borrowers** sign into a dedicated self-service portal to review balances, initiate payment requests, submit repayment promises, file grievances, and manage preferred communication language settings.

---

## B. Problem Statement

Traditional loan recovery operations suffer from recurring structural failures:

- **Manual and inefficient recovery processes:** Case prioritization, follow-up tracking, and agent assignments frequently rely on spreadsheets and disconnected tools.
- **Poor borrower–agent communication:** Agents often reach out without context from earlier calls, payment attempts, or language preferences, leading to friction and distrust.
- **Generic recovery strategies:** Standard dialer scripts treat an active dispute, a pending payment verification, and a long-unresponsive account identically.
- **Lack of transparency for borrowers:** Borrowers rarely have a clean self-service portal to verify dues, submit payment commitments, or track payment request statuses and grievances.
- **Inefficient agent allocation and follow-ups:** Without workload limits and compare-and-set concurrency checks, agents become overloaded while scheduled follow-ups slip through the cracks.
- **Difficulty tracking promises and grievances:** Informal verbal promises-to-pay and scattered borrower complaints cause repeat outreach on disputed accounts.
- **Compliance and accountability challenges:** Repeated contact within short cooldown windows or collection pressure during open grievances creates regulatory and audit risks without immutable audit trails.

---

## C. Our Solution

ResolveIQ addresses these challenges through a single organization-scoped platform uniting three role-protected portals over live PostgreSQL tables:

```text
+-------------------+       Assigns cases, tracks KPIs,        +-------------------+
|  Manager Portal   | ----  manages borrowers & capacity  ---> |   Agent Portal    |
| (admin / manager) | <---  reviews updates & audit logs  ---- |     (agent)       |
+-------------------+                                          +-------------------+
         |                                                               |
         | Onboarding, invitations,                                      | Guided outreach,
         | grievance oversight                                           | follow-ups, promises
         v                                                               v
+----------------------------------------------------------------------------------+
|                       Shared PostgreSQL + Supabase RLS Truth                     |
|  Borrowers | Cases | Assignments | Interactions | Promises | Payments | Grievances |
+----------------------------------------------------------------------------------+
                                         ^
                                         | Self-service account view,
                                         | payment initiation, PTP & grievances
                                         |
                               +-------------------+
                               |  Borrower Portal  |
                               |    (borrower)     |
                               +-------------------+
```

### End-to-End Workflow Across Roles

1. **Onboarding & Case Creation (Manager):** A manager creates borrower records, issues secure borrower portal invitation codes, creates recovery cases (`case_reference`, `loan_account_number`, dues, DPD, risk score, recovery channel), and assigns cases to eligible agents within configured capacity limits.
2. **Situation-Aware Execution (Agent):** The assigned agent opens the case workspace, inspects borrower history, reviews deterministic rule-based guidance and preferred-language templates, schedules follow-ups, logs calls/visits/notes, updates promises-to-pay, and optionally attaches audio voice notes.
3. **Self-Service Transparency (Borrower):** The borrower logs in to inspect loan case balances, submit a promise-to-pay, initiate a payment request (tracked transparently until gateway settlement), update contact/language preferences, or raise a grievance.
4. **Closed-Loop Safeguards:** Open grievances, pending payment requests, recent outreach timestamps, and active promises automatically update the next-best-action recommendation engine and audit logs across portals.

---

## D. Core USP — Situation-Aware, Explainable Recovery Intelligence

ResolveIQ’s primary differentiator is its **deterministic, explainable, context-aware recovery decision-support engine** (`backend/src/modules/agents/assistant.service.js` and `backend/src/utils/language.js`), paired with optional visibility into stored `ai_recommendations` database rows.

> **Technical Accuracy Note:** The active assistant engine in ResolveIQ is **100% deterministic and rule-based** (`source: 'rule_based_engine'`, `modelExecuted: false`, `aiGenerationConfigured: false`, `aiTranslationExecuted: false`). It does **not** invoke a live LLM or autonomous AI agent in production.

### How Situation-Aware Intelligence Works

For every accessible case (`GET /api/cases/:id/assistant` and `GET /api/agents/me/assistant`), the backend evaluates live case context from PostgreSQL across six priority-ranked rule categories:

1. **Priority 1 — Compliance / Grievance Hold:** Triggered automatically if there are open/investigating grievances or open/in-review compliance alerts. Recommends pausing routine collection calls and routing to `internal_review` with an explicit compliance warning.
2. **Priority 2 — Unverified Payment Pending:** Triggered when `initiated` or `pending_verification` payments exist. Advises agents to verify pending payment settlement on the portal before requesting funds again.
3. **Priority 3 — Promise Follow-up Due / Active Promise Monitoring:** Inspects active promises-to-pay (`promised_amount`, `promised_date`). Distinguishes overdue commitments (courteous check-in) from upcoming commitments (gentle pre-due reminder without duplicate calls).
4. **Priority 4 — Recent Outreach Cooldown:** Checks `interactions` timestamps and warns agents when outreach occurred within the last **24 hours**, advising adherence to prior notes and preventing harassment-risk repeat calls.
5. **Priority 5 — Overdue Scheduled Follow-up:** Flags missed `next_followup_at` deadlines with DPD and outstanding-amount context and recommends daytime outreach windows (`08:00–19:00`).
6. **Priority 6 — Elevated Overdue Risk / Routine Recovery Follow-up:** Uses `priority`, `risk_score`, `overdue_days`, `due_amount`, and `recovery_channel` to recommend structured partial repayment plans or courteous digital reminders.

### Explainability, Channel & Language Guidance

- **Human-readable explanations:** Every recommendation returns `situationClassification`, `recommendedAction`, `explanation`, `suggestedChannel`, `followupTiming`, `complianceWarning`, `complianceNote`, and a `contextSnapshot` so agents understand *why* an action is recommended rather than blindly following a script.
- **Multilingual communication cues:** `buildLanguageCue()` provides rule-based greeting, opener, and tone guidance templates across **8 supported languages**: `English`, `Hindi`, `Marathi`, `Gujarati`, `Tamil`, `Telugu`, `Kannada`, and `Bengali` (with `aiTranslationExecuted: false`).
- **Accountability:** Because recommendations are derived from live case, promise, payment, interaction, and grievance state, every portal reflects compliant next steps immediately when status changes.

---

## E. Features by User Role

### 1. Manager Portal (`/manager/*`)

Role access: `admin`, `manager`

**Live Backend & Supabase-Integrated Pages:**
- **Overview (`/manager/overview`):** Live recovery KPIs, performance trend series, risk distribution chart, recovery pipeline summary, and recent activity feed via `/api/dashboard/*`.
- **Borrowers Directory (`/manager/borrowers`):** Search, filter, create, edit, and view organization borrowers with role-aware data formatting.
- **Borrower Detail (`/manager/borrowers/:id`):** Borrower profile, linked cases, payment records, and one-time borrower portal invitation generation (`POST /api/borrowers/:id/invite`).
- **Recovery Cases (`/manager/cases`):** Live paginated case list with status, priority, channel, agent assignment, and follow-up filters plus case creation.
- **Case Detail (`/manager/cases/:id`):** Complete operational view with status transitions, priority updates, next follow-up scheduling, agent assignment/reassignment/unassignment (with CAS workload protection), interaction logging, promise-to-pay creation and updates, and case timeline.

**Starter / Demo UI Pages (Not Wired to Live Backend):**
The following manager routes currently render starter/mock state from `useRecoveryDemo` (`frontend/src/hooks/useRecoveryDemo.tsx`) and `frontend/src/data/demo.ts` and should **not** be presented as live production integrations:
- Analytics (`/manager/analytics`)
- Agent Allocation (`/manager/agent-allocation`)
- Payment Tracking (`/manager/payments`)
- AI Insights (`/manager/ai-insights`)
- Voice Intelligence (`/manager/voice-intelligence`)
- Sentiment Analysis (`/manager/sentiment`)
- Compliance Center (`/manager/compliance`)
- Audit Logs (`/manager/audit-logs`)
- Settings (`/manager/settings`) & Help/Support (`/manager/help`)

*(Note: Core assignment history, promise updates, grievance actions, and audit log writes execute in live manager workflows and backend APIs even where the standalone top-level manager subpages remain starter UI.)*

### 2. Agent Portal (`/agent/*`)

Role access: `agent` — fully integrated with live backend and Supabase:
- **Agent Dashboard (`/agent/overview`):** Assigned active cases count, overdue follow-ups, active promises, availability toggle (`available`, `busy`, `offline`), and recent notifications (`/api/agents/me/dashboard`).
- **Assigned Cases (`/agent/cases`):** Searchable, filterable view scoped strictly to the authenticated agent’s assigned cases.
- **Agent Case Workspace (`/agent/cases/:id`):** Case details, follow-up scheduling, call/visit/SMS/WhatsApp/email/note interaction logging, promise-to-pay tracking, timeline, and embedded Situation-Aware Assistant panel.
- **Recovery Assistant (`/agent/assistant`):** Cross-case deterministic recommendations dashboard (`/api/agents/me/assistant`).
- **Voice Notes (`/agent/voice`):** Signed Storage URL upload (`voice-notes` Supabase Storage bucket, up to 15 MB audio MIME types) and signed URL playback (`/api/voice/*`, `/api/agents/me/voice-notes`). Triggering analysis (`POST /api/voice/analyze`) intentionally returns `pending_implementation` (`aiConfigured: false`) until a transcription worker is connected.
- **Agent Profile (`/agent/profile`):** Agent profile details, availability management, and notification list.

### 3. Borrower Portal (`/borrower/*`)

Role access: `borrower` — fully integrated with live backend and Supabase:
- **Borrower Dashboard (`/borrower/overview`):** Active loan case summary, outstanding/due balances, active promises, pending/initiated payments, recent grievances, and language welcome cue (`/api/borrowers/me/dashboard`).
- **My Loans (`/borrower/loans`):** Read-only list of recovery cases belonging to the authenticated borrower (with internal agent/risk fields sanitized out).
- **Loan Detail (`/borrower/loans/:id`):** Case balance breakdown, repayment timeline/interactions/promises, direct payment request initiation, and promise-to-pay submission.
- **Payments (`/borrower/payments`):** Submit self-service payment requests (`upi`, `card`, `netbanking`, `cash`, `bank_transfer`, `other`) recorded as `initiated` (`verified_by_gateway: false`) and track payment history/status (`/api/payments/*`).
- **Grievances (`/borrower/grievances`):** Submit disputes/complaints (`billing_dispute`, `harassment`, `wrong_amount`, `payment_not_reflected`, `service_issue`, `other`) linked to a borrower case and track resolution status (`/api/grievances/*`).
- **Profile & Preferences (`/borrower/profile`):** Update permitted self-service contact details (email, alternate phone, address, preferred language) while protected identity/status fields remain locked.

---

## F. Technology Stack

Verified directly against `frontend/package.json`, `backend/package.json`, and `backend/supabase/`:

### Frontend (`frontend/`)
- **React** (`^19.0.0`) & **React DOM** (`^19.0.0`)
- **TypeScript** (`^5.7.0`)
- **Vite** (`^8.1.7`) with `@vitejs/plugin-react` (`^6.0.0`)
- **Tailwind CSS v4** (`^4.0.0`) with `@tailwindcss/vite` (`^4.0.0`)
- **React Router DOM** (`^7.18.7`) for role-guarded SPA routing
- **Supabase JS Client** (`@supabase/supabase-js` `^2.120.0`) for browser auth/session handling
- **Recharts** (`^3.11.3`) for dashboard visualizations
- **Lucide React** (`^1.87.0`) for iconography
- **oxfmt** (`^0.76.0`) for code formatting

### Backend (`backend/`)
- **Node.js** (ES Modules, `"type": "module"`)
- **Express.js** (`^4.21.2`)
- **Supabase JS Client** (`@supabase/supabase-js` `^2.49.1`)
- **Helmet** (`^8.1.0`) for security headers
- **CORS** (`^2.8.5`) with environment-driven origin allowlist
- **dotenv** (`^16.4.7`) for local environment loading
- **Node built-in test runner** (`node --test tests/*.test.js`) for automated API & lifecycle tests

### Database & Auth (`backend/supabase/`)
- **Supabase PostgreSQL** with schema migrations `001` through `007`
- **Supabase Authentication** (JWT Bearer verification + invitation registration flow)
- **PostgreSQL Row Level Security (RLS)** & explicit role grants (`002`, `003`, `005`, `006`, `007`)
- **Supabase Storage** (`voice-notes` bucket for signed upload/playback)

---

## G. Security and Architecture

- **DB-Authoritative Authentication & RBAC:** `requireAuth` (`backend/src/middleware/auth.js`) verifies the Supabase Bearer JWT, fetches the user’s `profiles` row (`role`, `organization_id`, `account_status`), and attaches verified `agentId` or `borrowerId` bindings. `requireRole(...)` never trusts client-supplied roles.
- **Three-Portal Route Isolation:** Frontend routes use `ProtectedRoute` (`admin`/`manager` -> `/manager/*`, `agent` -> `/agent/*`, `borrower` -> `/borrower/*`), and backend endpoints independently enforce role and ownership permissions on every API call.
- **Per-Request RLS-Scoped Database Clients:** API requests instantiate `createUserSupabaseClient(accessToken)` so PostgreSQL RLS policies (`002_rls_policies.sql`, `003_security_integrity_fixes.sql`, `006_agent_voice_notes_rls.sql`, `007_borrower_self_profile_rls.sql`) enforce organization, agent-assignment, and borrower-ownership boundaries at the database layer.
- **Borrower Data Privacy & Field Protection:**
  - `formatBorrowerForRole()` masks phone (`maskPhone`) and email (`maskEmail`) according to role permissions, while `sanitizeBorrowerCaseItem()` strips internal operational/scoring fields from borrower case responses.
  - Service-layer allowlists block updates to protected columns (`PROTECTED_BORROWER_FIELDS`, `PROTECTED_BORROWER_SELF_FIELDS`, `PROTECTED_CASE_CREATE_FIELDS`, `PROTECTED_CASE_UPDATE_FIELDS`).
- **Concurrency-Safe Agent Workload Updates:** Agent assignments use compare-and-set (CAS) workload checks and rollback safeguards (`adjustAgentWorkload()`) to prevent race-condition over-allocation beyond `max_active_cases`.
- **Rate Limiting, CORS & Audit Logging:** Sensitive routes (`/api/auth/login`, `/api/auth/register`, `/api/payments/initiate`, `/api/voice/upload-url`) apply in-memory rate limiters; `corsMiddleware` enforces `FRONTEND_URL` origins in production; mutations record entries in `audit_logs` via `recordAuditLog()`.
- **Strict Secret Isolation:** `SUPABASE_SERVICE_ROLE_KEY` is restricted exclusively to `backend/` (`supabaseAdmin`) and is never included in `frontend/` code or `VITE_*` variables.

---

## H. Project Structure

```text
ResolveIQ/
│
├── frontend/
│   ├── src/
│   │   ├── app/              # App root & role-based React Router definitions
│   │   ├── components/       # Shared UI, auth guards, case, borrower, voice & chart components
│   │   ├── data/             # Demo dataset used only by unmigrated starter Manager views
│   │   ├── hooks/            # Auth context/lifecycle & starter demo context
│   │   ├── layouts/          # ManagerLayout, AgentLayout, BorrowerLayout
│   │   ├── lib/              # Browser-safe Supabase client (publishable key only)
│   │   ├── pages/            # auth/, manager/, agent/, borrower/ views
│   │   ├── services/         # Typed REST API client (VITE_API_BASE_URL)
│   │   ├── types/            # API and domain TypeScript interfaces
│   │   ├── utils/            # Formatting and styling helpers
│   │   ├── index.css         # Tailwind CSS v4 import & base styles
│   │   └── main.tsx          # React entrypoint
│   ├── public/               # Static assets (favicon)
│   ├── index.html            # Vite HTML entry
│   ├── package.json          # Frontend dependencies and scripts
│   ├── package-lock.json     # Frontend npm lockfile
│   ├── tsconfig.json         # TypeScript compiler config
│   ├── vite.config.ts        # Vite + Tailwind v4 + React configuration
│   ├── vercel.json           # Vercel SPA fallback rewrite configuration
│   └── .env.example          # Frontend environment variable template
│
├── backend/
│   ├── src/
│   │   ├── config/           # Environment parsing (env.js) & Supabase clients
│   │   ├── controllers/      # Health & DB connectivity controllers
│   │   ├── middleware/       # Auth, RBAC, CORS/Helmet security, rate limits, validation, errors
│   │   ├── modules/          # auth, agents, borrowers, cases, compliance, dashboard,
│   │   │                     # grievances, interactions, payments, promises, voice
│   │   ├── routes/           # API router mounting under /api
│   │   ├── services/         # Shared DB error helpers
│   │   ├── utils/            # Audit logging, language cues, pagination
│   │   ├── app.js            # Express app setup
│   │   └── server.js         # HTTP server bootstrap
│   ├── supabase/
│   │   ├── migrations/       # 001 through 007 PostgreSQL schema, RLS & grant migrations
│   │   └── seed/             # 001_dev_seed.sql
│   ├── tests/                # api.test.js & authLifecycle.test.js (node --test)
│   ├── package.json          # Backend dependencies and scripts
│   ├── package-lock.json     # Backend npm lockfile
│   └── .env.example          # Backend environment variable template
│
├── .gitignore
└── README.md
```

Frontend and backend are cleanly separated into independent Node/npm packages (`frontend/` and `backend/`) with no shared `node_modules` or cross-boundary imports, allowing independent local development and separate hosting on Vercel and Render/Railway/Fly.io.

---

## I. Setup and Local Development

### Prerequisites
- **Node.js** 20+ and **npm**
- A **Supabase** project with SQL migrations `001` through `007` applied from `backend/supabase/migrations/` in order (`001_initial_schema.sql` through `007_borrower_self_profile_rls.sql`)
- *(Optional for voice uploads)* A Supabase Storage bucket named `voice-notes`

### 1. Install Dependencies

Install backend and frontend dependencies separately:

```bash
cd backend
npm install

cd ../frontend
npm install
```

*(Alternatively, from the repository root: `npm --prefix backend install && npm --prefix frontend install`.)*

### 2. Configure Environment Variables

Create local `.env` files from the provided templates (do not commit `.env` files):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Fill in your Supabase project values in both `.env` files (see [Section J](#j-environment-variables)).

### 3. Run Database Migrations (Supabase SQL Editor)

Execute the SQL files in `backend/supabase/migrations/` sequentially (`001` -> `007`), and optionally load `backend/supabase/seed/001_dev_seed.sql` for sample development records.

### 4. Start the Backend API

```bash
cd backend
npm run dev
```

Or for non-watch startup:

```bash
cd backend
npm start
```

The backend listens on `http://localhost:5001` by default (`PORT=5001`), exposing `/api/health` and `/api/health/db`.

### 5. Start the Frontend App

In a separate terminal:

```bash
cd frontend
npm run dev
```

Vite serves the frontend on port `8443` by default (configurable via `PORT`).

### 6. Run Verification Checks & Build

```bash
# Backend unit/integration tests (mocked test suite)
npm --prefix backend test

# Frontend TypeScript check & production build
cd frontend
npx tsc --noEmit
npm run build
```

---

## J. Environment Variables

### Frontend (`frontend/.env` / Vercel Environment Variables)

Defined in `frontend/.env.example`:

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Required in production | Full base URL of the deployed Express API including `/api` (e.g., `https://your-backend.onrender.com/api`). Falls back to `http://localhost:5001/api` only in Vite `DEV` mode. |
| `VITE_SUPABASE_URL` | Required | Supabase project URL (`https://<your-project-ref>.supabase.co`). |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Required | Supabase browser-safe publishable/anon key. |

### Backend (`backend/.env` / Hosting Provider Environment Variables)

Defined in `backend/.env.example`:

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | Optional (default `5001`) | HTTP port for the Express server (hosted platforms often inject `PORT` automatically). |
| `NODE_ENV` | Recommended | Set to `development` locally or `production` in deployment. |
| `FRONTEND_URL` | Required in production | Comma-separated list of allowed frontend origins for CORS (e.g., `https://your-app.vercel.app`). In non-production mode only, defaults to `http://localhost:8443,http://localhost:5173`. |
| `SUPABASE_URL` | Required | Supabase project URL. |
| `SUPABASE_PUBLISHABLE_KEY` | Required | Supabase public/anon key used for scoped per-request RLS clients and public auth calls. |
| `SUPABASE_SERVICE_ROLE_KEY` | Required (Backend only) | Privileged Supabase service-role key for server-side admin auth lookup, invitation management, and signed Storage URL generation. |

> **Security Warning:** Never expose `SUPABASE_SERVICE_ROLE_KEY` in `frontend/`, never prefix it with `VITE_`, and never commit `.env` files containing credentials or keys.

---

## K. Deployment Guide

### 1. Backend Deployment (Render, Railway, or Fly.io)

Configure the service using the `backend` subdirectory:

- **Root Directory:** `backend`
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Environment Variables:** `NODE_ENV=production`, `FRONTEND_URL=https://<your-vercel-domain>`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (and `PORT` if required by the host)
- **Health Check Path:** `/api/health` (and verify `/api/health/db` reports `"connected": true`)

### 2. Frontend Deployment (Vercel)

Configure the Vercel project using the `frontend` subdirectory:

- **Framework Preset:** Vite
- **Root Directory:** `frontend`
- **Build Command:** `npm install && npm run build`
- **Output Directory:** `dist`
- **SPA Routing:** Handled by `frontend/vercel.json` (`/(.*) -> /index.html`)
- **Environment Variables:**
  - `VITE_API_BASE_URL=https://<your-deployed-backend>/api`
  - `VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co`
  - `VITE_SUPABASE_PUBLISHABLE_KEY=<your-publishable-key>`

### 3. Post-Deploy CORS & Supabase Auth Configuration

1. Set `FRONTEND_URL` on your backend host to the exact Vercel production URL (without a trailing slash, e.g., `https://resolveiq.vercel.app`; add preview URLs comma-separated if needed).
2. In **Supabase Dashboard -> Authentication -> URL Configuration**, set **Site URL** to your Vercel URL and add it under **Redirect URLs**.
3. Verify `GET /api/health` and `GET /api/health/db`, then test logins and core workflows across Manager, Agent, and Borrower accounts.

---

## L. Current Limitations and Future Scope

ResolveIQ’s current implementation is explicit about what is live versus what remains scoped for future iterations:

### Current Limitations
- **No live payment gateway integration:** Borrower payment submission (`POST /api/payments/initiate`) creates verifiable database payment request records with `payment_status: 'initiated'` and `verified_by_gateway: false`. Live Razorpay/Stripe/UPI webhook verification is not yet connected.
- **No live Voice AI / Speech-to-Text worker:** Agents can upload audio to the Supabase `voice-notes` Storage bucket and play it back via signed URLs, and voice-note metadata is persisted in `voice_notes`. However, `POST /api/voice/analyze` returns `status: 'pending_implementation'` (`aiConfigured: false`) until a transcription/NLP worker is integrated.
- **Deterministic rule-based assistant (no live LLM):** Next-best-action guidance and 8-language outreach cues are deterministic and rule-based (`modelExecuted: false`, `aiGenerationConfigured: false`, `aiTranslationExecuted: false`).
- **Starter/Demo secondary Manager pages:** While Manager Overview, Borrowers, Borrower Detail, Recovery Cases, and Case Detail run end-to-end on live Supabase data, secondary Manager pages (`Analytics`, `Agent Allocation`, `Payment Tracking`, `AI Insights`, `Voice Intelligence`, `Sentiment Analysis`, `Compliance Center`, `Audit Logs`, `Settings`, `Help & Support`) currently use starter/mock client data (`useRecoveryDemo`).
- **In-memory rate limiting:** Express route limiters (`backend/src/middleware/rateLimit.js`) operate in-memory per process rather than via a shared Redis store.

### Future Scope
- Payment gateway webhook verification (`verified_by_gateway = true`, automated balance reconciliation).
- Asynchronous Speech-to-Text + sentiment/intent extraction pipeline for `voice_notes`.
- Replacing the remaining Manager starter UI views with live endpoints (`/api/dashboard/analytics`, `/api/compliance`, `/api/audit-logs`, `/api/payments`).
- Automated RBI/fair-practice compliance rule triggers and outbound WhatsApp/SMS provider connectors.

---

## M. Hackathon Product Summary

- **Problem Being Solved:** Fragmented, script-driven loan recovery workflows that overlook borrower circumstances, create compliance risk during open disputes or recent outreach, and offer borrowers no transparent self-service path.
- **Target Users:** Lending & NBFC recovery managers, field/digital recovery agents, and loan borrowers.
- **Key Innovation:** Closing the loop across three role-specific portals over a shared, RLS-enforced PostgreSQL core where borrower actions (grievances, payment requests, promises, language preferences) immediately govern agent next-best-action recommendations.
- **Main USP:** **Situation-Aware, Explainable Recovery Intelligence** — transparent, rule-based recommendations with compliance holds, 24-hour contact cooldown warnings, pending-payment checks, and multilingual communication guidance.
- **Expected Real-World Impact:** Higher borrower trust, fewer compliance violations on disputed or recently contacted accounts, balanced agent workloads, and clear visibility from delinquency to resolution.
- **Why ResolveIQ Is Different:** Instead of operating as an opaque black-box dialer or a static manager-only dashboard, ResolveIQ pairs real multi-role workflow execution (live RLS security, CAS assignment integrity, self-service borrower transparency) with explainable, situation-aware recovery guidance.
