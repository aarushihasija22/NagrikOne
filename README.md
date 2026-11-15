# NagrikOne

> **Explainable & Verified Civic Issue Platform for Indian Municipalities**  
> *Gurugram Municipal Pilot Edition*

NagrikOne is a civic issue resolution platform that replaces arbitrary triage with transparent, formulaic prioritization, strictly validates reports with Gemini multimodal vision, clusters and routes field repairs via greedy nearest-neighbor work orders, and confirms physical resolution with location-checked resolution photos and citizen verification.

---

## 🏛️ System Architecture

- **Frontend & App Framework**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons, Recharts, Leaflet.
- **Backend & Database**: Supabase PostgreSQL with PostGIS extension for spatial computations (`ST_DWithin`, `ST_SetSRID`, `ST_MakePoint`).
- **AI Multimodal Vision**: Google Gemini API (`gemini-3.5-flash-lite` primary with automatic fallback to `gemini-3.8-flash`) for instant citizen photo validation, civic defect categorization, severity rating, and non-civic rejection.
- **Notification Engine**: Multi-channel event dispatcher with adapters for In-App DB notifications (`public.notifications`), Resend Email, Telegram Bot, and SMS / WhatsApp sandbox logging with ring-buffer storage.
- **Offline PWA**: Progressive Web App with service worker (`/public/sw.js`), Web App Manifest (`/public/manifest.json`), and IndexedDB queue with auto-sync on reconnect.

---

## 🔑 Environment Variables Reference

Create a `.env.local` file in the root directory:

| Variable | Required | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | **Yes** | Your Supabase project URL (`https://<project-ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Yes** | Supabase anonymous / public publishable key. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | Supabase service-role secret key (used strictly in secure server-side API routes). |
| `GEMINI_API_KEY` | **Yes** | Google Gemini API Key for AI photo gate and defect categorization. |
| `GEMINI_MODEL` | No | Primary Gemini model (defaults to `gemini-3.5-flash-lite`). |
| `GEMINI_FALLBACK_MODEL` | No | Fallback Gemini model (defaults to `gemini-3.8-flash`). |
| `CRON_SECRET` | **Yes** | Bearer secret required for invoking `/api/cron/auto-close`. |
| `WEBHOOK_SECRET` | **Yes** | Shared secret for `/api/webhooks/mock`. |
| `RESEND_API_KEY` | Optional | API key for transactional email notifications via Resend. |
| `TELEGRAM_BOT_TOKEN` | Optional | Telegram Bot token for pushing civic alerts to channels. |
| `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` | No | `"true"` to enable one-click demo logins locally. **Must be omitted or `"false"` in production.** |
| `TEST_OFFICER_EMAIL` | For tests | Municipal officer email for automated RBAC testing. |
| `TEST_OFFICER_PASSWORD` | For tests | Municipal officer password for automated RBAC testing. |
| `TEST_CITIZEN_EMAIL` | For tests | Citizen email for automated RBAC testing. |
| `TEST_CITIZEN_PASSWORD` | For tests | Citizen password for automated RBAC testing. |
| `TEST_DEPTHEAD_EMAIL` | For tests | Department head email for automated RBAC testing. |
| `TEST_DEPTHEAD_PASSWORD` | For tests | Department head password for automated RBAC testing. |

---

## 🗄️ Database Setup & Migrations

Execute the SQL migrations in Supabase SQL Editor in exact numerical order:

1. **`supabase/migrations/001_schema.sql`**  
   Enables PostGIS extension and creates the 14 core application tables (`wards`, `departments`, `profiles`, `issues`, `reports`, `issue_media`, `issue_events`, `upvotes`, `confirmations`, `sla_policies`, `audit_logs`, `notifications`, `work_orders`, `status_history`).

2. **`supabase/migrations/002_scoring.sql`**  
   Defines the canonical priority calculation function `compute_priority(p_issue_id uuid)` and proximity triggers.

3. **`supabase/migrations/003_rls.sql`**  
   Configures Row Level Security (RLS) policies, helper functions (`is_staff()`), and table access grants.

4. **`supabase/migrations/seed_gurugram.sql`**  
   Seeds Gurugram wards (DLF Phase 1-5, Cyber City, Sector 14/29/56, Old Railway Road, etc.), municipal departments, staff profiles, and realistic pilot issues with photos and history.

---

## 👥 Staff Credentials Guide & Role Provisioning

NagrikOne enforces strict Role-Based Access Control (RBAC) across frontend views and backend API routes:

| Role | Interface | Permissions |
| :--- | :--- | :--- |
| **`citizen`** | Citizen Portal (`/`, `/report`, `/my-issues`, `/profile`) | Submit issues, attach photos, support duplicates, confirm/dispute repairs, earn points/badges. **Blocked (403)** from `/officer`. |
| **`officer`** | Officer Portal (`/officer`, `/officer/work-orders`) | View ranked ward queue, claim work orders, change status to `in_progress`, submit location-checked resolution proof. |
| **`dept_head`** | Officer Analytics (`/officer/analytics`, `/officer`) | Reassign issues across departments, adjust SLA priorities, inspect ward equity metrics. |
| **`admin`** | Complete System | Full override, system configuration, work order dispatch, audit log inspection. |

### How to Create Real Staff Accounts in Supabase:
1. In the Supabase Dashboard, navigate to **Authentication > Users** and click **Add User > Create User**.
2. Supply the official staff email and a strong password (minimum 12 characters with mixed case, numbers, and symbols).
3. Copy the newly created user's `User UID`.
4. Open the Supabase **SQL Editor** and insert/update their profile record with the authorized role:
   ```sql
   INSERT INTO public.profiles (id, name, email, role, ward_id)
   VALUES (
     '<USER_UID>',
     'Officer Name',
     'official.email@municipality.gov.in',
     'officer', -- or 'dept_head' or 'admin'
     'a1111111-1111-1111-1111-111111111111' -- assigned ward UUID
   )
   ON CONFLICT (id) DO UPDATE SET
     role = EXCLUDED.role,
     ward_id = EXCLUDED.ward_id;
   ```

---

## 📐 Priority Scoring Specification

The priority score $S \in [0, 100]$ is computed deterministically across 5 factors:

$$S = \text{Severity (0-30)} + \text{Location (0-25)} + \text{Frequency (0-25)} + \text{Age (0-20)} + \text{Equity (0-10)}$$

- **Severity (0-30)**: Base category weight + Gemini severity rating.
- **Location & Density (0-25)**: Proximity to schools, hospitals, transit hubs, arterial roads, plus ward population density bonus (+2 for high-density wards).
- **Frequency (0-25)**: Unique reporters count (1 report = +0, 2-3 reports = +10, 4-6 reports = +18, 7+ reports = +25).
- **Age (0-20)**: +1 point per day open (capped at +20).
- **Equity (0-10)**: +5 to +10 adjustment for historically underserved wards to prevent infrastructure bias.

**Worked Canonical Example**:  
Dangerous pothole (+24) on arterial road (+7) 120m from school (+10) in high-density ward (+2) with 6 reports (+18) open 7 days (+7) with equity adjustment (+5) = **Exact Score 73 (High Priority)**.

---

## 🧪 Automated Verification Test Suite

Run the full verification test suite (set test credentials in `.env.local` first):

```bash
# 1. Scoring Parity Matrix (Postgres SQL compute_priority vs TypeScript scoring.ts)
node --env-file=.env.local scripts/test-scoring-parity.mjs

# 2. AI Multimodal Photo Gate (Validates 4 civic problems, 4 non-civic rejections, 1 repaired road check)
node --env-file=.env.local scripts/test-photo-gate.mjs

# 3. RBAC & Officer Portal Protection (Ensures citizen is blocked 403 from officer queue)
node --env-file=.env.local scripts/test-officer-citizen.mjs

# 4. Multi-Channel Notifications E2E (All 7 issue lifecycle events dispatched to SMS/WhatsApp sandbox)
node --env-file=.env.local scripts/test-notifications-e2e.mjs

# 5. Production Credential & Secret Leak Scan (Audits src/ and .next/ for exposed credentials)
node scripts/search_credentials.cjs
```

---

## 🚀 Building & Running for Production

```bash
# Install dependencies
npm install

# Build production bundle (30 static & dynamic routes)
node node_modules/next/dist/bin/next build

# Start production server
node node_modules/next/dist/bin/next start -p 3000
```
Navigate to `http://localhost:3000` to interact with NagrikOne.

---
*Notice: Prototype with demo data. Figures marked (simulated) represent synthetic pilot metrics.*
