# AI-Native Workflow Note

## AI Tools Used

- **Antigravity (Gemini 4 Hydrogen):** Used as the primary engineering partner for architecture planning, full-stack TypeScript scaffolding, TipTap integration, Express API + SQLite implementation, automated test authoring, and documentation.

---

## Where AI Materially Sped Up Work

1. **Rapid Full-Stack Scaffolding & Schema Design:** Generated the monorepo workspace setup (`server/` + `client/`), SQLite relational schema with cascading foreign keys, and seeded multi-user dataset in minutes rather than spending time on boilerplate.
2. **File Conversion Pipeline:** Quickly assembled the `.txt`, `.md` (`marked`), and `.docx` (`mammoth`) import pipeline paired with `sanitize-html` allowlists and `turndown` Markdown export, including explicit error classes (`FileImportError`) for `400`/`415`/`413` responses.
3. **End-to-End Verification:** Generated the Supertest API suite (`server/src/app.test.ts`) covering auth, HTML XSS sanitization, role-based sharing permissions, file uploads, and version restoration, plus React Testing Library checks (`client/src/components/DashboardPage.test.tsx`).

---

## What AI Output Was Changed, Adjusted, or Rejected

1. **Rejected Native Addon SQLite in Favor of `node:sqlite`:** To avoid Windows/Linux `node-gyp` native build failures for reviewers, I verified and used Node 22's built-in `node:sqlite` (`DatabaseSync`) instead of introducing `better-sqlite3` native compilation dependencies.
2. **Fixed Package Peer-Dependency & Type Mismatches:** During dependency installation, npm workspaces hit an `ERESOLVE` mismatch between React 18 and React 19 ecosystem packages (`react-router-dom@7`, `@testing-library/react@16.2`), and `@types/express@5` conflicted with `express@4.21`. I pinned React 19 consistently on the client and `@types/express@^4.17.21` on the server so TypeScript strict checks (`tsc -b` / `tsc -p`) passed cleanly.
3. **Changed Session Cookie `secure` Handling:** Initial cookie code gated `secure` solely on `NODE_ENV === 'production'`, which breaks local `http://localhost:3001` production testing and curl smoke checks. I changed `server/src/app.ts` to enable `app.set('trust proxy', 1)` and pass `req.secure` dynamically into `setSessionCookie`, supporting both HTTPS reverse proxies (Render/Railway) and local HTTP production verification.
4. **Replaced Silent Overwrite Sync With Non-Destructive Conflict Banner:** Instead of letting background polling overwrite an active TipTap editor buffer (which resets cursor position and loses in-progress typing), I kept auto-refresh restricted to read-only viewers and showed an explicit **"Reload latest"** banner when another collaborator edits an open document.
5. **Fixed Render Production Build (`devDependencies` & Node Version):** Setting `NODE_ENV=production` in `render.yaml` caused Render's build phase to omit `devDependencies` (`typescript`, `vite`), failing `npm run build`. Updated `render.yaml` to run `npm install --include=dev && npm run build` and bounded `engines.node` (`>=22.5.0 <23.0.0`) in `package.json`.

---

## Verification & Quality Checks

- **TypeScript Compilation:** `npm run build` (`tsc -b && vite build` on client + `tsc -p tsconfig.json` on server) — passed with zero errors.
- **Automated Tests:** `npm test` — all 5 server Supertest integration tests and 2 client Vitest UI tests passed after final edits.
- **Live Production Smoke Check:** Booted the compiled `server/dist/index.js` (`NODE_ENV=production`) and verified `/api/health`, static SPA delivery (`/`), demo cookie authentication (`/api/auth/demo-login`), and seeded document retrieval (`/api/docs`).
