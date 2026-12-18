import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  clearSessionCookie,
  hashPassword,
  requireAuth,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  verifyPassword,
  verifySessionToken,
  type AuthenticatedRequest,
  type AuthUser,
} from './auth.js';
import { config } from './config.js';
import { createDatabase, DEMO_USERS } from './db.js';
import {
  createDocumentVersion,
  getAccessRole,
  getDocumentDetail,
  listAccessibleDocuments,
  listDocumentVersions,
} from './docService.js';
import { FileImportError, parseUploadedDocument } from './fileImport.js';
import { htmlToMarkdown, sanitizeDocumentHtml } from './sanitize.js';

const AVATAR_COLORS = ['#2563EB', '#059669', '#D97706', '#7C3AED', '#DC2626', '#0891B2'];
const PRESENCE_TTL_MS = 20_000;

interface PresenceRecord {
  userId: string;
  name: string;
  avatarColor: string;
  role: string;
  lastSeenAt: number;
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please provide a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
});

const demoLoginSchema = z.object({
  email: z.string().email(),
});

const createDocSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  contentHtml: z.string().max(1_500_000).optional(),
});

const updateDocSchema = z.object({
  title: z.string().trim().min(1, 'Document title cannot be empty').max(200).optional(),
  contentHtml: z.string().max(1_500_000).optional(),
  createVersion: z.boolean().optional(),
  versionLabel: z.string().trim().max(120).optional(),
});

const shareDocSchema = z.object({
  email: z.string().trim().email('Please enter a valid user email'),
  role: z.enum(['editor', 'viewer']).default('editor'),
});

const createVersionSchema = z.object({
  label: z.string().trim().max(120).optional(),
});

export interface AppInstance {
  app: express.Express;
  db: DatabaseSync;
}

export function createApp(dbPath = config.dbPath): AppInstance {
  const db = createDatabase(dbPath);
  const app = express();
  app.set('trust proxy', 1);
  const presenceMap = new Map<string, Map<string, PresenceRecord>>();

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.maxUploadBytes },
  });

  app.use(
    cors({
      origin: config.nodeEnv === 'development' ? ['http://localhost:5173', 'http://127.0.0.1:5173'] : true,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  // Attach authenticated user if valid cookie exists
  app.use((req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    if (token) {
      const userId = verifySessionToken(token);
      if (userId) {
        const user = db
          .prepare('SELECT id, email, name, avatar_color AS avatarColor FROM users WHERE id = ?')
          .get(userId) as AuthUser | undefined;
        if (user) {
          req.user = user;
        }
      }
    }
    next();
  });

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'ajaia-docs', timestamp: new Date().toISOString() });
  });

  // --- Auth routes ---
  app.get('/api/auth/demo-accounts', (_req: Request, res: Response) => {
    res.json({
      accounts: DEMO_USERS.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        avatarColor: u.avatarColor,
      })),
    });
  });

  app.get('/api/auth/me', (req: AuthenticatedRequest, res: Response) => {
    if (!req.user) {
      res.status(401).json({ user: null });
      return;
    }
    res.json({ user: req.user });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid login payload' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const row = db
      .prepare(
        'SELECT id, email, name, avatar_color AS avatarColor, password_hash AS passwordHash FROM users WHERE email = ?',
      )
      .get(email) as (AuthUser & { passwordHash: string }) | undefined;

    if (!row || !verifyPassword(parsed.data.password, row.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    setSessionCookie(res, row.id, req.secure);
    res.json({
      user: {
        id: row.id,
        email: row.email,
        name: row.name,
        avatarColor: row.avatarColor,
      },
    });
  });

  app.post('/api/auth/demo-login', (req: Request, res: Response) => {
    const parsed = demoLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid demo account email is required.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const isDemo = DEMO_USERS.some((u) => u.email === email);
    if (!isDemo) {
      res.status(403).json({ error: 'Quick login is only allowed for seeded demo accounts.' });
      return;
    }

    const user = db
      .prepare('SELECT id, email, name, avatar_color AS avatarColor FROM users WHERE email = ?')
      .get(email) as AuthUser | undefined;

    if (!user) {
      res.status(404).json({ error: 'Demo user not found.' });
      return;
    }

    setSessionCookie(res, user.id, req.secure);
    res.json({ user });
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration data' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const id = `user-${crypto.randomUUID()}`;
    const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)] ?? '#2563EB';
    const now = new Date().toISOString();

    db.prepare(
      `
      INSERT INTO users (id, email, name, avatar_color, password_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
    ).run(id, email, parsed.data.name, avatarColor, hashPassword(parsed.data.password), now);

    const user: AuthUser = { id, email, name: parsed.data.name, avatarColor };
    setSessionCookie(res, id, req.secure);
    res.status(201).json({ user });
  });

  app.post('/api/auth/logout', (_req: Request, res: Response) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // --- Workspace users (for share autocomplete) ---
  app.get('/api/users', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const users = db
      .prepare('SELECT id, email, name, avatar_color AS avatarColor FROM users ORDER BY name ASC')
      .all() as unknown as AuthUser[];
    res.json({
      users: users.filter((u) => u.id !== req.user!.id),
    });
  });

  // --- Document routes ---
  app.get('/api/docs', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const scopeParam = req.query.scope;
    const scope =
      scopeParam === 'owned' || scopeParam === 'shared' ? scopeParam : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const documents = listAccessibleDocuments(db, req.user!.id, scope, q);
    res.json({ documents });
  });

  app.post('/api/docs', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const parsed = createDocSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid document payload' });
      return;
    }

    const id = `doc-${crypto.randomUUID()}`;
    const title = parsed.data.title ?? 'Untitled Document';
    const contentHtml = sanitizeDocumentHtml(parsed.data.contentHtml ?? '<p></p>');
    const now = new Date().toISOString();

    db.prepare(
      `
      INSERT INTO documents (id, title, content_html, owner_id, last_edited_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    ).run(id, title, contentHtml, req.user!.id, req.user!.id, now, now);

    createDocumentVersion(db, id, title, contentHtml, req.user!.id, 'Created document');

    const document = getDocumentDetail(db, id, req.user!.id);
    res.status(201).json({ document });
  });

  app.post(
    '/api/docs/import',
    requireAuth,
    upload.single('file'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!req.file) {
          res.status(400).json({ error: 'Please select a .txt, .md, or .docx file to upload.' });
          return;
        }

        const imported = await parseUploadedDocument(req.file.originalname, req.file.buffer);
        const id = `doc-${crypto.randomUUID()}`;
        const now = new Date().toISOString();

        db.prepare(
          `
          INSERT INTO documents (id, title, content_html, owner_id, last_edited_by, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        ).run(id, imported.title, imported.contentHtml, req.user!.id, req.user!.id, now, now);

        createDocumentVersion(
          db,
          id,
          imported.title,
          imported.contentHtml,
          req.user!.id,
          `Imported from ${req.file.originalname}`,
        );

        const document = getDocumentDetail(db, id, req.user!.id);
        res.status(201).json({ document, sourceExtension: imported.sourceExtension });
      } catch (err) {
        next(err);
      }
    },
  );

  app.get('/api/docs/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const docId = String(req.params.id);
    const access = getAccessRole(db, docId, req.user!.id);
    if (!access.exists) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (!access.accessRole) {
      res.status(403).json({ error: 'You do not have access to this document.' });
      return;
    }

    const document = getDocumentDetail(db, docId, req.user!.id);
    res.json({ document });
  });

  app.patch('/api/docs/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const docId = String(req.params.id);
    const access = getAccessRole(db, docId, req.user!.id);
    if (!access.exists) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (access.accessRole !== 'owner' && access.accessRole !== 'editor') {
      res.status(403).json({ error: 'Read-only viewers cannot modify this document.' });
      return;
    }

    const parsed = updateDocSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload' });
      return;
    }

    const existing = db
      .prepare('SELECT title, content_html FROM documents WHERE id = ?')
      .get(docId) as { title: string; content_html: string };

    const nextTitle = parsed.data.title ?? existing.title;
    const nextHtml =
      parsed.data.contentHtml !== undefined
        ? sanitizeDocumentHtml(parsed.data.contentHtml)
        : existing.content_html;
    const now = new Date().toISOString();

    db.prepare(
      `
      UPDATE documents
      SET title = ?, content_html = ?, last_edited_by = ?, updated_at = ?
      WHERE id = ?
    `,
    ).run(nextTitle, nextHtml, req.user!.id, now, docId);

    if (parsed.data.createVersion) {
      createDocumentVersion(
        db,
        docId,
        nextTitle,
        nextHtml,
        req.user!.id,
        parsed.data.versionLabel ?? 'Saved checkpoint',
      );
    }

    const document = getDocumentDetail(db, docId, req.user!.id);
    res.json({ document });
  });

  app.delete('/api/docs/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const docId = String(req.params.id);
    const access = getAccessRole(db, docId, req.user!.id);
    if (!access.exists) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (access.accessRole !== 'owner') {
      res.status(403).json({ error: 'Only the document owner can delete this document.' });
      return;
    }

    db.prepare('DELETE FROM documents WHERE id = ?').run(docId);
    presenceMap.delete(docId);
    res.json({ ok: true });
  });

  // Import file into an existing document (append or replace)
  app.post(
    '/api/docs/:id/import',
    requireAuth,
    upload.single('file'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const docId = String(req.params.id);
        const access = getAccessRole(db, docId, req.user!.id);
        if (!access.exists) {
          res.status(404).json({ error: 'Document not found.' });
          return;
        }
        if (access.accessRole !== 'owner' && access.accessRole !== 'editor') {
          res.status(403).json({ error: 'Read-only viewers cannot import into this document.' });
          return;
        }
        if (!req.file) {
          res.status(400).json({ error: 'Please select a .txt, .md, or .docx file.' });
          return;
        }

        const mode = req.body?.mode === 'replace' ? 'replace' : 'append';
        const imported = await parseUploadedDocument(req.file.originalname, req.file.buffer);
        const current = db
          .prepare('SELECT title, content_html FROM documents WHERE id = ?')
          .get(docId) as { title: string; content_html: string };

        const mergedHtml =
          mode === 'replace'
            ? imported.contentHtml
            : sanitizeDocumentHtml(`${current.content_html}<hr>${imported.contentHtml}`);
        const now = new Date().toISOString();

        db.prepare(
          'UPDATE documents SET content_html = ?, last_edited_by = ?, updated_at = ? WHERE id = ?',
        ).run(mergedHtml, req.user!.id, now, docId);

        createDocumentVersion(
          db,
          docId,
          current.title,
          mergedHtml,
          req.user!.id,
          `Imported ${req.file.originalname} (${mode})`,
        );

        const document = getDocumentDetail(db, docId, req.user!.id);
        res.json({ document });
      } catch (err) {
        next(err);
      }
    },
  );

  // Export document as Markdown or HTML
  app.get('/api/docs/:id/export', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const docId = String(req.params.id);
    const access = getAccessRole(db, docId, req.user!.id);
    if (!access.exists) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (!access.accessRole) {
      res.status(403).json({ error: 'You do not have access to this document.' });
      return;
    }

    const doc = getDocumentDetail(db, docId, req.user!.id)!;
    const format = req.query.format === 'html' ? 'html' : 'md';
    const safeSlug =
      doc.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'document';

    if (format === 'html') {
      const htmlDoc = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${doc.title.replaceAll('<', '&lt;')}</title>
<style>body{font-family:system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.65;color:#111827}</style>
</head>
<body>
<h1>${doc.title.replaceAll('<', '&lt;')}</h1>
${doc.contentHtml}
</body>
</html>`;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}.html"`);
      res.send(htmlDoc);
      return;
    }

    const markdown = htmlToMarkdown(doc.title, doc.contentHtml);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}.md"`);
    res.send(markdown);
  });

  // --- Sharing routes ---
  app.post('/api/docs/:id/share', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const docId = String(req.params.id);
    const access = getAccessRole(db, docId, req.user!.id);
    if (!access.exists) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (access.accessRole !== 'owner') {
      res.status(403).json({ error: 'Only the document owner can manage sharing permissions.' });
      return;
    }

    const parsed = shareDocSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid share request' });
      return;
    }

    const targetEmail = parsed.data.email.toLowerCase();
    const targetUser = db
      .prepare('SELECT id, email, name FROM users WHERE email = ?')
      .get(targetEmail) as { id: string; email: string; name: string } | undefined;

    if (!targetUser) {
      res.status(404).json({
        error: `No user found with email "${targetEmail}". Invite a registered teammate (e.g. alice@ajaia.dev, bob@ajaia.dev, carol@ajaia.dev).`,
      });
      return;
    }

    if (targetUser.id === access.ownerId) {
      res.status(400).json({ error: 'You are already the owner of this document.' });
      return;
    }

    const now = new Date().toISOString();
    const existingShare = db
      .prepare('SELECT id FROM document_shares WHERE document_id = ? AND user_id = ?')
      .get(docId, targetUser.id) as { id: string } | undefined;

    if (existingShare) {
      db.prepare('UPDATE document_shares SET role = ? WHERE id = ?').run(
        parsed.data.role,
        existingShare.id,
      );
    } else {
      db.prepare(
        `
        INSERT INTO document_shares (id, document_id, user_id, role, granted_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
      ).run(`share-${crypto.randomUUID()}`, docId, targetUser.id, parsed.data.role, req.user!.id, now);
    }

    const document = getDocumentDetail(db, docId, req.user!.id);
    res.json({ document });
  });

  app.delete(
    '/api/docs/:id/share/:userId',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const docId = String(req.params.id);
      const targetUserId = String(req.params.userId);
      const access = getAccessRole(db, docId, req.user!.id);
      if (!access.exists) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }
      if (access.accessRole !== 'owner') {
        res.status(403).json({ error: 'Only the document owner can revoke access.' });
        return;
      }

      db.prepare('DELETE FROM document_shares WHERE document_id = ? AND user_id = ?').run(
        docId,
        targetUserId,
      );
      const document = getDocumentDetail(db, docId, req.user!.id);
      res.json({ document });
    },
  );

  // --- Version History routes ---
  app.get('/api/docs/:id/versions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const docId = String(req.params.id);
    const access = getAccessRole(db, docId, req.user!.id);
    if (!access.exists) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (!access.accessRole) {
      res.status(403).json({ error: 'You do not have access to this document.' });
      return;
    }

    const versions = listDocumentVersions(db, docId);
    res.json({ versions });
  });

  app.post('/api/docs/:id/versions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const docId = String(req.params.id);
    const access = getAccessRole(db, docId, req.user!.id);
    if (!access.exists) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (access.accessRole !== 'owner' && access.accessRole !== 'editor') {
      res.status(403).json({ error: 'Read-only viewers cannot create version checkpoints.' });
      return;
    }

    const parsed = createVersionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid version label.' });
      return;
    }

    const doc = db
      .prepare('SELECT title, content_html FROM documents WHERE id = ?')
      .get(docId) as { title: string; content_html: string };

    createDocumentVersion(
      db,
      docId,
      doc.title,
      doc.content_html,
      req.user!.id,
      parsed.data.label || 'Manual checkpoint',
    );
    const versions = listDocumentVersions(db, docId);
    res.status(201).json({ versions });
  });

  app.post(
    '/api/docs/:id/versions/:versionId/restore',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const docId = String(req.params.id);
      const versionId = String(req.params.versionId);
      const access = getAccessRole(db, docId, req.user!.id);
      if (!access.exists) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }
      if (access.accessRole !== 'owner' && access.accessRole !== 'editor') {
        res.status(403).json({ error: 'Read-only viewers cannot restore document versions.' });
        return;
      }

      const version = db
        .prepare('SELECT title, content_html FROM document_versions WHERE id = ? AND document_id = ?')
        .get(versionId, docId) as { title: string; content_html: string } | undefined;

      if (!version) {
        res.status(404).json({ error: 'Version snapshot not found.' });
        return;
      }

      const now = new Date().toISOString();
      db.prepare(
        'UPDATE documents SET title = ?, content_html = ?, last_edited_by = ?, updated_at = ? WHERE id = ?',
      ).run(version.title, version.content_html, req.user!.id, now, docId);

      createDocumentVersion(
        db,
        docId,
        version.title,
        version.content_html,
        req.user!.id,
        'Restored from earlier version',
      );

      const document = getDocumentDetail(db, docId, req.user!.id);
      res.json({ document });
    },
  );

  // --- Lightweight Collaboration Presence ---
  app.post('/api/docs/:id/presence', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const docId = String(req.params.id);
    const access = getAccessRole(db, docId, req.user!.id);
    if (!access.exists || !access.accessRole) {
      res.status(404).json({ error: 'Document not found or inaccessible.' });
      return;
    }

    const now = Date.now();
    let docPresence = presenceMap.get(docId);
    if (!docPresence) {
      docPresence = new Map<string, PresenceRecord>();
      presenceMap.set(docId, docPresence);
    }

    docPresence.set(req.user!.id, {
      userId: req.user!.id,
      name: req.user!.name,
      avatarColor: req.user!.avatarColor,
      role: access.accessRole,
      lastSeenAt: now,
    });

    for (const [uid, record] of docPresence.entries()) {
      if (now - record.lastSeenAt > PRESENCE_TTL_MS) {
        docPresence.delete(uid);
      }
    }

    const docMeta = db
      .prepare('SELECT updated_at AS updatedAt, last_edited_by AS lastEditedBy FROM documents WHERE id = ?')
      .get(docId) as { updatedAt: string; lastEditedBy: string | null };

    res.json({
      activeUsers: Array.from(docPresence.values()),
      updatedAt: docMeta.updatedAt,
      lastEditedBy: docMeta.lastEditedBy,
    });
  });

  // Serve production SPA assets if built
  if (fs.existsSync(config.clientDistPath)) {
    app.use(express.static(config.clientDistPath));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(config.clientDistPath, 'index.html'));
    });
  }

  // Centralized error handler (including multer file limits and FileImportError)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'File exceeds the 5 MB upload limit.' });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }

    if (err instanceof FileImportError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }

    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return { app, db };
}
