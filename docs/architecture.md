# Architecture

This project uses a **Modular Monolith** architecture on top of the Next.js App Router.
The application is a single deployable unit, but its code is partitioned into
self-contained business modules with explicit public APIs and a shared kernel.

## Goals

- **High cohesion, low coupling** — each business capability owns its UI, domain
  types, and server logic.
- **Clear boundaries** — modules communicate through their public entry point
  (`index.ts`) only, never through internal files of another module.
- **Framework-independent domain** — module rules and types do not depend on
  React or Next.js, so they can be reused, tested, and eventually extracted.
- **Room to grow** — a module can later become a separate service without a
  rewrite, because its boundary is already enforced.

## Top-level layout

```
social-media-manager/
├─ app/                     # Next.js routing only (unchanged)
│  ├─ layout.tsx
│  ├─ page.tsx
│  └─ globals.css
├─ src/
│  ├─ modules/              # Business capabilities (the "modules")
│  │  ├─ auth/
│  │  ├─ posts/
│  │  ├─ media/
│  │  ├─ social-accounts/
│  │  ├─ publishing/
│  │  ├─ scheduler/
│  │  └─ analytics/
│  └─ shared/               # Cross-cutting kernel reused by all modules
│     ├─ components/
│     ├─ types/
│     └─ utils/
├─ docs/
│  └─ architecture.md       # This document
├─ public/                  # Static assets
└─ (config files unchanged)
```

`app/` stays at the project root and remains responsible for **routing and
composition only**. Feature code lives under `src/`, which Next.js supports as an
ordinary source root (it is *not* a `src/app` convention here, so routing is
unaffected).

## Module anatomy

Every module follows the same internal shape:

```
src/modules/<module>/
├─ components/     # UI for this capability (client/server React components)
│  └─ index.ts     # Optional barrel for module-internal component imports
├─ server/         # Server-only logic: actions, services, repositories
│  └─ index.ts     # Optional barrel; never imported from client components
├─ types.ts        # Domain types, value objects, and contracts
└─ index.ts        # PUBLIC API — the only entry point other code may import
```

| Layer         | Responsibility                                                        | May import from                       |
| ------------- | --------------------------------------------------------------------- | ------------------------------------- |
| `types.ts`    | Pure TypeScript domain model. No framework, no I/O.                   | `shared/types`                        |
| `server/`     | Server Actions, use cases, data access, external API clients.         | own `types`, `shared`, other modules' **public** API |
| `components/` | Presentation for the capability.                                      | own `types`, `shared/components`, own `server` actions |
| `index.ts`    | The module's public surface. Re-exports what the outside world needs. | own internals                         |

### Modules

| Module            | Capability                                                        |
| ----------------- | ----------------------------------------------------------------- |
| `auth`            | Users, sessions, authentication and authorization.                |
| `posts`           | Authoring and lifecycle of post content.                          |
| `media`           | Uploads, storage, and metadata for images/video/documents.        |
| `social-accounts` | Connecting and managing external platform accounts.               |
| `publishing`      | Delivering posts to connected social accounts.                    |
| `scheduler`       | Timing and recurrence of future publishing.                       |
| `analytics`       | Collecting engagement metrics from platforms.                     |

## Shared kernel

`src/shared` holds framework-agnostic code used across modules. It must **not**
depend on any module.

```
src/shared/
├─ components/   # Reusable, presentation-only UI primitives (Button, Card, ...)
├─ db/           # Server-only data access. Exposes the Prisma client singleton.
├─ types/        # Generic types: Result, Paginated, Nullable, PaginationParams
└─ utils/        # Pure helper functions: assertNever, isDefined, ...
```

`db/` is server-only infrastructure. Import it only from Server Components, Route
Handlers, Server Actions, or module `server/` code — never from a `"use client"`
file. Modules still own their repositories and query logic; `db/` only provides
the shared connection/client.

Only genuinely cross-cutting code belongs here. If something is used by a single
module, it stays inside that module.

## Dependency rules

These rules keep the monolith modular:

1. **Import through public entry points only.**
   ```ts
   // ✅ allowed
   import { type Post } from "@/src/modules/posts";
   // ❌ forbidden — reaches into internals
   import { Post } from "@/src/modules/posts/types";
   ```
2. **No cycles between modules.** If two modules need each other, move the shared
   contract into `shared/types` or introduce an application service in `app/`.
3. **`shared` never imports `modules`.** Dependencies point inward to `shared`.
4. **`types.ts` stays framework-free.** No `react`, no `next/*`, no server-only APIs.
5. **Server code never reaches the client.** Import `server/` only from Server
   Components, Route Handlers, or Server Actions — never from a `"use client"` file.

## Import conventions

The `@/*` alias maps to the project root (`tsconfig.json`), so:

```ts
import { type User } from "@/src/modules/auth";
import { type Result } from "@/src/shared/types";
import { assertNever } from "@/src/shared/utils";
```

Always import a module by its folder (`@/src/modules/<module>`), which resolves to
its `index.ts` public API.

## How routes use modules

Route files in `app/` are thin. They compose a page from module components and
call module server actions; they contain little or no business logic.

```
app/
├─ (dashboard)/
│  ├─ posts/page.tsx        → imports posts module components + server actions
│  └─ analytics/page.tsx    → imports analytics module
└─ api/
   └─ publish/route.ts      → calls publishing module server use case
```

Example end-to-end flow for publishing a scheduled post:

```
scheduler ──(due job)──▶ publishing ──▶ social-accounts (auth/token)
                              │
                              ├─▶ media (attachments)
                              └─▶ posts (mark status = published)
```

Each arrow is a call into another module's **public** API, keeping boundaries
intact.

## Conventions

- **File names:** `kebab-case` for files and folders, `PascalCase` for React
  components, `camelCase` for functions and variables.
- **One capability per module:** if a folder would span multiple businesses,
  split it.
- **Colocate tests** next to the code they cover (`*.test.ts`) as modules grow.
- **Server-first:** default to Server Components and Server Actions; add
  `"use client"` only for interactivity.

## Constraints honored by this scaffold

- The existing `app/` directory and all project configuration
  (`next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `package.json`) are
  unchanged.
- No dependencies were installed. All placeholder modules use plain TypeScript
  only; add libraries (validation, ORM, auth, etc.) per module when needed.

## Next steps

1. Replace empty `components/index.ts` and `server/index.ts` barrels with real
   exports as you implement each capability.
2. Add request/response schemas and validation at each module's `server` boundary.
3. Introduce a data-access layer inside each module's `server/` (repository
   pattern) so persistence stays out of route files.
4. Add per-module tests and, if needed, a lint rule to forbid deep imports into
   `modules/*/types` from outside the module.
