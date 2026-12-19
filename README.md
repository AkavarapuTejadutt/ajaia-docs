# Ajaia Docs

A lightweight, Google Docs–inspired collaborative document editor built for the Ajaia AI-Native Full Stack Developer Assignment.

## Core Capabilities

- **Document Creation & Rich-Text Editing (TipTap / ProseMirror)**
  - Create blank documents, rename inline from the dashboard or editor header, and reopen anytime.
  - Rich-text toolbar + keyboard shortcuts: Bold, Italic, Underline, Strikethrough, Inline Code, Normal / Heading 1 / Heading 2 / Heading 3, Bulleted Lists, Numbered Lists, Blockquotes, Undo / Redo, and Clear Formatting.
  - Debounced auto-save (`750ms`) with live status (`Saved`, `Saving...`, `Unsaved changes`, `Save failed · Retry`) plus `Ctrl+S` / `Cmd+S` manual checkpoint saving.
- **File Upload & Export**
  - **Supported upload formats**: `.txt`, `.md`, and `.docx` (up to **5 MB** per file, validated client-side and server-side).
  - **Upload as New Document** from the dashboard, or **Import into Current Document** (`Append` or `Replace`) from the editor toolbar.
  - **Export** documents to Markdown (`.md`), standalone HTML (`.html`), or Print / Save as PDF.
- **Sharing & Access Control**
  - Explicit **Owner**, **Editor**, and **Viewer** roles.
  - Dashboard clearly separates **All Documents**, **Owned by me**, and **Shared with me** with role badges and owner attribution.
  - Owners can share by email (with quick-pick teammate chips), change roles (`Editor` ↔ `Viewer`), revoke access, and copy shareable document links (`/docs/:id`).
  - Viewers open documents in read-only mode and cannot modify content, rename, or manage shares.
- **Persistence & Version History**
  - SQLite (`node:sqlite` in WAL mode) persists users, documents, sanitized rich HTML, sharing permissions, and version snapshots across refreshes and restarts.
  - Built-in **Version History** drawer allows saving named checkpoints and restoring earlier versions.
  - Lightweight presence heartbeat (`POST /api/docs/:id/presence`) displays active collaborators and notifies editors when someone else saves newer changes.
- **Workspace UX & Dark Mode**
  - Persistent **Light / Dark mode** toggle (`localStorage` + system preference fallback) with dedicated dark ProseMirror canvas styling and clean light-paper Print/PDF overrides.
  - **Quick-Start Templates** (*Blank Document*, *Meeting Notes*, *Project Spec*), **List / Grid** view switcher, and non-intrusive **Toast notifications** for saves, shares, imports, and restores.

---

## Requirements

- **Node.js `>= 22.5.0`** (uses Node's built-in `node:sqlite` module — verified on `v22.22.0`).

---

## Local Setup & Run

### 1. Install dependencies

```bash
npm install
```

### 2. Run in development mode (API + Vite HMR)

```bash
npm run dev
```

- Web UI: `http://localhost:5173`
- API server: `http://localhost:3001` (proxied automatically from Vite `/api`)

### 3. Build and run in production mode (single-origin server)

```bash
npm run build
npm start
```

- App & API served together on `http://localhost:3001` (or `process.env.PORT`).

### 4. Run automated tests

```bash
npm test
```

Runs:
- `server/src/app.test.ts` (Supertest API integration tests on an isolated `:memory:` SQLite DB)
- `client/src/components/DashboardPage.test.tsx` (React Testing Library UI & validation tests)

---

## Seeded Demo Accounts

On first startup, the SQLite database automatically seeds three demo users and three starter documents so reviewers can immediately test owned vs. shared access flows:

| Name | Email | Password | Seeded Role Example |
| :--- | :--- | :--- | :--- |
| **Alice Chen** | `alice@ajaia.dev` | `password123` | Owner of *Q1 Team Productivity Initiative* & *Personal Meeting Notes*; Editor on Bob's RFC |
| **Bob Patel** | `bob@ajaia.dev` | `password123` | Owner of *API & Storage Design Notes*; Editor on Alice's Roadmap |
| **Carol Rivera** | `carol@ajaia.dev` | `password123` | Viewer (read-only) on Alice's Roadmap |

> **Tip for Reviewers:** Use the **1-Click Reviewer Access** cards on the sign-in screen or the **Switch Demo Account** dropdown in the top-right profile menu to switch users while staying on the same document URL.

---

## Supported File Types & Limits

- **Import formats:** `.txt` (plain text converted to paragraphs), `.md` (GitHub-flavored Markdown converted via `marked` + sanitized), `.docx` (Word documents converted via `mammoth` + sanitized).
- **Size limit:** `5 MB` per upload (`413 Payload Too Large` returned if exceeded).
- **Unsupported types:** Any extension other than `.txt`, `.md`, or `.docx` returns `415 Unsupported Media Type` with a clear message.

---

## Deployment

This repository includes turnkey deployment configs for single-service Node hosting (no paid services required):

- **Render (`render.yaml`):** Connect the Git repo as a Blueprint or Web Service on the Free plan (`npm install && npm run build`, `npm run start`, `NODE_ENV=production`, `DATABASE_PATH=/tmp/ajaia-docs.db`).
- **Docker (`Dockerfile`):**
  ```bash
  docker build -t ajaia-docs .
  docker run -p 3001:3001 -e SESSION_SECRET=your-secret ajaia-docs
  ```
- **Environment variables:**
  - `PORT` (default `3001`)
  - `SESSION_SECRET` (HMAC secret for signed session cookies)
  - `DATABASE_PATH` (default `server/data/ajaia-docs.db`)
