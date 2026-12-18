import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.js';

export type ShareRole = 'editor' | 'viewer';
export type AccessRole = 'owner' | ShareRole;

export function createDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      avatar_color TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content_html TEXT NOT NULL,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      last_edited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_shares (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('editor', 'viewer')),
      granted_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      UNIQUE(document_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS document_versions (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content_html TEXT NOT NULL,
      saved_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner_id);
    CREATE INDEX IF NOT EXISTS idx_shares_doc ON document_shares(document_id);
    CREATE INDEX IF NOT EXISTS idx_shares_user ON document_shares(user_id);
    CREATE INDEX IF NOT EXISTS idx_versions_doc ON document_versions(document_id, created_at DESC);
  `);

  seedDatabase(db);
  return db;
}

export const DEMO_USERS = [
  {
    id: 'user-alice',
    email: 'alice@ajaia.dev',
    name: 'Alice Chen',
    avatarColor: '#2563EB',
    password: 'password123',
  },
  {
    id: 'user-bob',
    email: 'bob@ajaia.dev',
    name: 'Bob Patel',
    avatarColor: '#059669',
    password: 'password123',
  },
  {
    id: 'user-carol',
    email: 'carol@ajaia.dev',
    name: 'Carol Rivera',
    avatarColor: '#D97706',
    password: 'password123',
  },
] as const;

function seedDatabase(db: DatabaseSync): void {
  const existingCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (existingCount.count > 0) return;

  const now = new Date().toISOString();
  const insertUser = db.prepare(`
    INSERT INTO users (id, email, name, avatar_color, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const user of DEMO_USERS) {
    insertUser.run(
      user.id,
      user.email,
      user.name,
      user.avatarColor,
      hashPassword(user.password),
      now,
    );
  }

  const insertDoc = db.prepare(`
    INSERT INTO documents (id, title, content_html, owner_id, last_edited_by, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertShare = db.prepare(`
    INSERT INTO document_shares (id, document_id, user_id, role, granted_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertVersion = db.prepare(`
    INSERT INTO document_versions (id, document_id, title, content_html, saved_by, label, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const doc1Html = [
    '<h1>Q1 Team Productivity Initiative</h1>',
    '<p>Welcome to <strong>Ajaia Docs</strong>. This document is owned by <strong>Alice Chen</strong> and shared with Bob (Editor) and Carol (Viewer).</p>',
    '<h2>Core Milestones</h2>',
    '<ul>',
    '<li><p><strong>Rich-text editor</strong> with headings, lists, bold, italic, and underline formatting.</p></li>',
    '<li><p><strong>File import workflow</strong> supporting <code>.txt</code>, <code>.md</code>, and <code>.docx</code> uploads.</p></li>',
    '<li><p><strong>Access control</strong> with Owner, Editor, and Viewer permissions.</p></li>',
    '</ul>',
    '<h2>Next Steps</h2>',
    '<ol>',
    '<li><p>Review the imported architecture spec.</p></li>',
    '<li><p>Test switching demo accounts from the top-right profile menu to see <u>Editor</u> vs <u>Viewer</u> behavior.</p></li>',
    '</ol>',
  ].join('');

  const doc2Html = [
    '<h1>API &amp; Storage Design Notes</h1>',
    '<p>Authored by <em>Bob Patel</em> and shared with Alice as an Editor.</p>',
    '<h2>Why SQLite?</h2>',
    '<p>For a focused collaborative workspace, SQLite with WAL mode gives us zero-config ACID persistence, foreign-key integrity on shares, and instant local setup without external database provisioning.</p>',
    '<blockquote><p>Prioritize depth and reliability in core workflows over premature distributed complexity.</p></blockquote>',
  ].join('');

  const doc3Html = [
    '<h1>Personal Meeting Notes</h1>',
    '<p>Private draft owned by Alice Chen. Not shared with anyone yet — click <strong>Share</strong> in the top bar to invite teammates.</p>',
    '<ul>',
    '<li><p>Follow up on customer feedback</p></li>',
    '<li><p>Prepare walkthrough recording</p></li>',
    '</ul>',
  ].join('');

  insertDoc.run('doc-roadmap', 'Q1 Team Productivity Initiative', doc1Html, 'user-alice', 'user-alice', now, now);
  insertShare.run('share-1', 'doc-roadmap', 'user-bob', 'editor', 'user-alice', now);
  insertShare.run('share-2', 'doc-roadmap', 'user-carol', 'viewer', 'user-alice', now);
  insertVersion.run('ver-1', 'doc-roadmap', 'Q1 Team Productivity Initiative', doc1Html, 'user-alice', 'Initial seeded version', now);

  insertDoc.run('doc-arch', 'API & Storage Design Notes', doc2Html, 'user-bob', 'user-bob', now, now);
  insertShare.run('share-3', 'doc-arch', 'user-alice', 'editor', 'user-bob', now);
  insertVersion.run('ver-2', 'doc-arch', 'API & Storage Design Notes', doc2Html, 'user-bob', 'Initial seeded version', now);

  insertDoc.run('doc-notes', 'Personal Meeting Notes', doc3Html, 'user-alice', 'user-alice', now, now);
  insertVersion.run('ver-3', 'doc-notes', 'Personal Meeting Notes', doc3Html, 'user-alice', 'Initial seeded version', now);
}
