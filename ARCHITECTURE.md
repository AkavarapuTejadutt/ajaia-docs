# Architecture Note — Ajaia Docs

## Product & Engineering Priorities

Given the 4–6 hour timebox, I prioritized **depth and reliability across the core document lifecycle** over surface breadth:

1. **Coherent Rich-Text Editing Experience:** Instead of a raw `contentEditable` div or plain textarea, I built the editor on **TipTap (ProseMirror)** (`client/src/components/EditorPage.tsx`, `RichTextToolbar.tsx`). This delivers reliable keyboard shortcuts, clean HTML output, undo/redo history, headings, lists, underline, and blockquotes with minimal custom editor bug surface.
2. **Real Server-Enforced Access Control:** Sharing is not cosmetic UI filtering. Every API endpoint (`GET`, `PATCH`, `DELETE`, `POST /share`, `DELETE /share`, `POST /import`, `GET /export`, `versions`) calls `getAccessRole(db, documentId, userId)` (`server/src/docService.ts`) and enforces `owner`, `editor`, and `viewer` capabilities with HTTP `401`/`403`/`404` responses.
3. **Zero-Friction Reviewer Verification:** Seeded accounts (`alice@ajaia.dev`, `bob@ajaia.dev`, `carol@ajaia.dev`) use real HMAC-SHA256 signed `HttpOnly` session cookies and scrypt-hashed passwords (`server/src/auth.ts`), paired with a one-click **Switch Demo Account** menu (`UserMenu.tsx`) so reviewers can test multi-user sharing flows in seconds.
4. **Product-Relevant File Handling:** Supporting `.txt`, `.md`, and `.docx` imports (`server/src/fileImport.ts`) both as new documents and into existing drafts (append/replace) turns uploaded files directly into editable rich-text documents.

---

## System Design

```
┌──────────────────────────────────────────────────────────┐
│                 React + Vite SPA (client/)               │
│  AuthPage · DashboardPage · EditorPage (TipTap)          │
│  ThemeProvider · ToastProvider · Quick-Start Templates   │
│  ShareModal · ImportModal · VersionHistoryDrawer         │
└───────────────────────────┬──────────────────────────────┘
                            │ Cookie-authenticated JSON/Multipart API
┌───────────────────────────▼──────────────────────────────┐
│              Express + TypeScript API (server/)          │
│  Zod Validation · Multer Upload · sanitize-html          │
│  marked (.md) · mammoth (.docx) · turndown (export)      │
└───────────────────────────┬──────────────────────────────┘
                            │ Synchronous SQL (WAL mode)
┌───────────────────────────▼──────────────────────────────┐
│             SQLite via node:sqlite (DatabaseSync)        │
│  users · documents · document_shares · document_versions │
└──────────────────────────────────────────────────────────┘
```

### Data Model (`server/src/db.ts`)

- `users`: `id`, `email` (unique), `name`, `avatar_color`, `password_hash` (scrypt + random salt), `created_at`
- `documents`: `id`, `title`, `content_html`, `owner_id`, `last_edited_by`, `created_at`, `updated_at`
- `document_shares`: `id`, `document_id`, `user_id`, `role` (`'editor' | 'viewer'`), `granted_by`, `created_at`, `UNIQUE(document_id, user_id)`
- `document_versions`: `id`, `document_id`, `title`, `content_html`, `saved_by`, `label`, `created_at`

---

## Key Tradeoffs & Deliberate Scope Cuts

| Decision | Tradeoff & Rationale |
| :--- | :--- |
| **SQLite (`node:sqlite`) over Postgres / Supabase** | Eliminates external database setup and paid cloud dependencies for reviewers while keeping full relational integrity (`FOREIGN KEY ... ON DELETE CASCADE`), WAL concurrency, and instant `:memory:` testability. Tradeoff: single-node filesystem persistence rather than horizontal multi-region scaling. |
| **Debounced Auto-Save + Presence Polling over CRDT/OT WebSockets** | Building bug-free CRDT/Yjs multi-cursor sync consumes significant time and risks cursor-jump bugs. Instead, I implemented `750ms` debounced saves, a lightweight 6s presence heartbeat (`POST /api/docs/:id/presence`), auto-refresh for read-only viewers, and a non-destructive **"Updated by collaborator — Reload latest"** banner for active editors so nobody's unsaved typing is overwritten. |
| **Sanitized HTML Storage over Raw TipTap JSON** | Storing sanitized HTML (`sanitize-html`) keeps `.txt` / `.md` / `.docx` import (`marked` / `mammoth`) and `.md` / `.html` export (`turndown`) simple, inspectable, and portable across editors. |
| **Single Deployable Service** | Express serves both `/api/*` and the built Vite `client/dist` bundle in production, eliminating CORS configuration complexity and allowing one-command deployment via `render.yaml` or `Dockerfile`. |
