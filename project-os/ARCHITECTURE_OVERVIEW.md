# Architecture Overview — High-Level Architecture

## Metadata

| Field | Value |
| --- | --- |
| Version | 1.2.0 |
| Status | Active |
| Last Updated | 2026-12-21 |
| Audience | Visual blueprint (Figma) + architecture orientation |

---

# Purpose

This document is a **high-level architecture summary** for the Postific product. Its goals:

- To be a **visual blueprint** that is easy to redraw in Figma (multi-frame).
- To give a one-screen picture of **who interacts with what** (context) and **how the system is organized inside** (layers + domains).
- To be the entry point before reading the details in `../product-discovery/05-architecture/`.

**It is not the architecture Source of Truth.** Details of domain, database, integration, jobs, realtime, and auth stay in `product-discovery/05-architecture/` (Baseline v1.0, ADR-025) and engineering decisions in `product-discovery/06-engineering/` (Baseline v1.0, ADR-036).

---

# How to Use in Figma

Create **2 separate frames** (one concept = one frame):

| Frame | Suggested name | Contents |
| --- | --- | --- |
| 1 | `Architecture — System Context & Containers` | Actors, external systems, deployable containers |
| 2 | `Architecture — Internal Layers & Domains` | Modular Monolith layer stack + bounded contexts |

**Suggested visual conventions:**

| Element | Shape in Figma | Example label |
| --- | --- | --- |
| Actor (person) | Circle / user icon | Marketing Team, Manager |
| Software system (external) | Thick box, solid border | Outstand API, Google OAuth |
| Container (ours) | Box with technology subtitle | `web` · Next.js / Bun |
| Data store | Cylinder or box with DB icon | PostgreSQL, Storage |
| Domain module | Box inside the Domain layer | BC-03 Publishing |
| Sync flow | Solid arrow | Request / Response |
| Async flow | Dashed arrow | Webhook, Cron, Job |

Do not put progress status (% / checklist) on the Figma canvas — live status belongs only in `PROJECT_STATE.md`.

---

# Frame 1 — System Context & Containers

## 1.1 System Context (C4 Level 1)

Answers: _who uses the system, and which systems border it?_

```text
                    ┌─────────────────────┐
                    │  Marketing Team     │
                    │  (Primary User)     │
                    │  Account Owner /    │
                    │  Admin / Creator    │
                    └──────────┬──────────┘
                               │
                               │ HTTPS (browser)
                               ▼
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│                      Postific Platform                       │
│                                                              │
│  Web platform for draft, schedule, publish, engagement,      │
│  analytics, MCP access for the user's own AI, and Start Page │
│  — one workspace.                                            │
│                                                              │
└──────────┬────────────────────────┬────────────────┬─────────┘
           │                        │                │
           │ API / Webhook          │ OAuth          │ Data / Realtime
           ▼                        ▼                ▼
┌────────────────────┐   ┌─────────────────┐   ┌──────────────────┐
│  Outstand API      │   │  Google OAuth   │   │  Supabase Cloud  │
│  Social integration│   │  Login provider │   │  PostgreSQL      │
│  Publish · Comments│   │                 │   │  Storage         │
│  Analytics · Accts │   │                 │   │  Realtime        │
└─────────┬──────────┘   └─────────────────┘   └──────────────────┘
          │
          ▼
┌──────────────────────────────────────────────────────────────┐
│  Instagram · Facebook · X/Twitter · LinkedIn · TikTok ·      │
│  YouTube · Threads · Pinterest                               │
│  (via Outstand — not a direct integration from our app)      │
└──────────────────────────────────────────────────────────────┘
```

---

## 1.2 Container Diagram (C4 Level 2)

Answers: _which containers do we deploy, and how do they talk to each other?_

```text
┌─ ACTORS ─────────────────────────────────────────────────────┐
│  Browser (Marketing Team)                                    │
└────────────────────────────┬─────────────────────────────────┘
                             │ HTTPS
                             ▼
┌─ RAILWAY · Southeast Asia (Singapore) ───────────────────────┐
│                                                              │
│  ┌──────────────────────────┐   ┌─────────────────────────┐  │
│  │  Container: web          │   │  Container: cron        │  │
│  │  Next.js + Bun           │◄──│  Railway Cron           │  │
│  │                          │   │  Scheduled trigger      │  │
│  │  · UI (RSC)              │   │                         │  │
│  │  · Server Actions        │   │  POST /api/jobs/run     │  │
│  │  · Route Handlers        │   │  (holds no              │  │
│  │  · Middleware            │   │   business logic)       │  │
│  │  · Domain modules        │   └─────────────────────────┘  │
│  │  · OutstandAdapter (ACL) │                                │
│  │  · Better Auth           │                                │
│  │  · Prisma Client         │                                │
│  └────────────┬─────────────┘                                │
└───────────────┼──────────────────────────────────────────────┘
                │
    ┌───────────┼────────────────────────┐
    │           │                        │
    ▼           ▼                        ▼
┌────────┐ ┌──────────┐          ┌──────────────┐
│Supabase│ │Supabase  │          │ Outstand API │
│Postgres│ │Storage   │          │ (external)   │
│+ RLS   │ │original  │          │Media API     │
│+ jobs  │ │media     │          │webhook → web │
└───┬────┘ └──────────┘          └──────┬───────┘
    │                                   │
    │ Realtime                          │ HTTPS
    ▼                                   ▼
┌────────┐                      Social networks
│Browser │◄── notify ── Realtime     (via Outstand)
└────────┘
```

The responsibility of each container, the stack, and the environment topology are in `../product-discovery/06-engineering/README.md` and `../product-discovery/05-architecture/`.

---

# Frame 2 — Internal Layers & Domains

## 2.1 Layer Stack (Modular Monolith)

Answers: _through which path does a request enter, and which layer may touch what?_

```text
┌─────────────────────────────────────────────────────────────┐
│  ENTRY POINTS                                               │
│  Next.js App Router                                         │
│  Server Components · Server Actions · Route Handlers · MW   │
└────────────────────────────┬────────────────────────────────┘
                             │ only calls the Application Service
                             ▼
┌─────────────────────────────────────────────────────────────┐
│  APPLICATION SERVICE LAYER                                  │
│  One service per Bounded Context                            │
│  Orchestration · Authorization (RBAC) · Use-case coord.     │
└────────────────────────────┬────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────┐
│  DOMAIN LOGIC LAYER                                         │
│  Entities · Value Objects · Domain Rules                    │
│  Pure business logic — no infrastructure dependencies       │
└────────────────────────────┬────────────────────────────────┘
                             │ via Repository interface
                             ▼
┌─────────────────────────────────────────────────────────────┐
│  REPOSITORY LAYER                                           │
│  Interface in the domain module · Prisma implementation     │
└────────────────────────────┬────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────┐
│  INFRASTRUCTURE                                             │
│  Prisma → Supabase PostgreSQL                               │
│  Supabase client → Realtime + Storage                       │
│  Better Auth · OutstandAdapter (ACL) · Job runner           │
└─────────────────────────────────────────────────────────────┘
```

### Layer rules (for labels in Figma)

The layer rules are in `../AGENTS.md` rules 3-6. For Figma diagram labels, use the layer names from the Frame 2.1 diagram above.

---

## 2.2 Domain Modules (Bounded Contexts)

Answers: _which business modules live inside the monolith?_

Lay them out as a grid inside the Domain Logic / Application Service area (one card per BC).

```text
┌─ CORE DOMAINS (MVP) ────────────────────────────────────────┐
│                                                             │
│  ┌──────────┐  ┌──────────┐  ┌────────────────────────────┐ │
│  │ BC-01    │  │ BC-02    │  │ BC-03 Publishing           │ │
│  │ Identity │  │Workspace │  │ Post · Queue · Target      │ │
│  │Better Auth│ │ Members  │  │ Draft · Format · Schedule  │ │
│  └──────────┘  │ Accounts │  └────────────────────────────┘ │
│                │ Brand    │                                 │
│                └──────────┘                                 │
│                                                             │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────────┐ │
│  │ BC-04    │  │ BC-05    │  │ BC-06    │  │ BC-07      │ │
│  │ MCP      │  │Engage-   │  │Analytics │  │ Start Page │ │
│  │ Access   │  │ ment     │  │ Snapshot │  │ Links      │ │
│  └──────────┘  └──────────┘  └──────────┘  └────────────┘ │
└─────────────────────────────────────────────────────────────┘

┌─ SUPPORTING DOMAINS ────────────────────────────────────────┐
│  ┌──────────┐  ┌────────────┐  ┌──────────────────────────┐ │
│  │ BC-08    │  │ BC-09      │  │ BC-10 Billing            │ │
│  │ Media    │  │Notification│  │ (modeled; Post-MVP)      │ │
│  └──────────┘  └────────────┘  └──────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘

┌─ CROSS-CUTTING (not a BC of its own) ───────────────────────┐
│  OutstandAdapter (ACL) · Background Jobs · Webhooks · Audit │
│  packages/shared (types only)                               │
└─────────────────────────────────────────────────────────────┘
```

The Bounded Context list, MVP flags, and the Application Service of each context are in `../product-discovery/05-architecture/domain-model.md`.

---

## 2.3 Key Runtime Flows (optional as annotation / mini-frame)

The four most important flows to draw as thin arrows in Frame 2 or a small separate frame:

### A. Scheduled publish

```text
UI → Server Action → PublishingService → DB
                         ↓
Supabase original media → Outstand Media API upload + confirm
                         ↓
       Outstand working-copy URL → create/schedule post
                         ↓
       post.published / post.error webhook
                         ↓
 durable receipt → ACK 2xx → internal job → update PostTarget
```

### B. Inbound webhook

```text
Outstand → Route Handler /api/webhooks/outstand
        → verify HMAC over the raw body
        → store idempotent receipt in outstand_webhook_events
        → ACK 2xx
        → internal job/retry
        → Application Service (Publishing / Workspace)
        → DB (+ Notification)
```

### C. In-app notification

```text
Domain event / job → NotificationService → insert notifications
                  → Supabase Realtime → Browser subscription (RLS)
```

### D. Comment/reply engagement

```text
Railway Cron (30 minutes) / Manual Refresh
  → EngagementService → OutstandAdapter
  → pull comments → store/update internally
  → user reply via OutstandAdapter
  → NotificationService (engagement_new from the sync result)
```

---

# Tech Stack

The stack table lives in `../product-discovery/06-engineering/README.md`.

---

# Source of Truth (Detail)

| Topic | Document |
| --- | --- |
| Domain & BC | `../product-discovery/05-architecture/domain-model.md` |
| Database & RLS | `../product-discovery/05-architecture/database-strategy.md` |
| Layer & services | `../product-discovery/05-architecture/application-layer.md` |
| Outstand / webhook | `../product-discovery/05-architecture/integration-layer.md` |
| Jobs | `../product-discovery/05-architecture/background-jobs.md` |
| Realtime | `../product-discovery/05-architecture/realtime-strategy.md` |
| Auth architecture | `../product-discovery/05-architecture/auth-architecture.md` |
| Monorepo layout | `../product-discovery/06-engineering/monorepo-setup.md` |
| Deploy topology | `../product-discovery/06-engineering/deployment-infrastructure.md` |
| Decisions | `DECISIONS.md` (full index, see the file for the current ADR range) |

If a Figma diagram conflicts with the documents above, **the product-discovery documents + ADRs win** — update the overview / Figma afterward.

---

# Related Documents

- `PROJECT_OVERVIEW.md`
- `PROJECT_STATE.md`
- `DECISIONS.md`
- `../product-discovery/05-architecture/README.md`
- `../product-discovery/06-engineering/README.md`
