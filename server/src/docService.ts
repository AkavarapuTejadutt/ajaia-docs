import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { AccessRole, ShareRole } from './db.js';

export interface UserSummary {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
}

export interface DocumentShareEntry {
  userId: string;
  email: string;
  name: string;
  avatarColor: string;
  role: ShareRole;
  createdAt: string;
}

export interface DocumentListItem {
  id: string;
  title: string;
  excerpt: string;
  owner: UserSummary;
  accessRole: AccessRole;
  collaboratorCount: number;
  wordCount: number;
  lastEditedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail {
  id: string;
  title: string;
  contentHtml: string;
  owner: UserSummary;
  accessRole: AccessRole;
  shares: DocumentShareEntry[];
  lastEditedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentVersionEntry {
  id: string;
  title: string;
  contentHtml: string;
  label: string | null;
  savedBy: UserSummary;
  createdAt: string;
}

interface RawDocRow {
  id: string;
  title: string;
  content_html: string;
  owner_id: string;
  owner_email: string;
  owner_name: string;
  owner_color: string;
  last_edited_by_name: string | null;
  shared_role: ShareRole | null;
  collaborator_count: number;
  created_at: string;
  updated_at: string;
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function countWords(html: string): number {
  const text = stripHtmlToText(html);
  if (!text) return 0;
  return text.split(/\s+/).length;
}

export function getAccessRole(
  db: DatabaseSync,
  documentId: string,
  userId: string,
): { exists: boolean; accessRole: AccessRole | null; ownerId: string | null } {
  const doc = db
    .prepare('SELECT id, owner_id FROM documents WHERE id = ?')
    .get(documentId) as { id: string; owner_id: string } | undefined;

  if (!doc) {
    return { exists: false, accessRole: null, ownerId: null };
  }

  if (doc.owner_id === userId) {
    return { exists: true, accessRole: 'owner', ownerId: doc.owner_id };
  }

  const share = db
    .prepare('SELECT role FROM document_shares WHERE document_id = ? AND user_id = ?')
    .get(documentId, userId) as { role: ShareRole } | undefined;

  return {
    exists: true,
    accessRole: share?.role ?? null,
    ownerId: doc.owner_id,
  };
}

export function listAccessibleDocuments(
  db: DatabaseSync,
  userId: string,
  scope: 'all' | 'owned' | 'shared' = 'all',
  query = '',
): DocumentListItem[] {
  const rows = db
    .prepare(
      `
      SELECT
        d.id,
        d.title,
        d.content_html,
        d.owner_id,
        u.email AS owner_email,
        u.name AS owner_name,
        u.avatar_color AS owner_color,
        editor.name AS last_edited_by_name,
        ds.role AS shared_role,
        (SELECT COUNT(*) FROM document_shares s2 WHERE s2.document_id = d.id) AS collaborator_count,
        d.created_at,
        d.updated_at
      FROM documents d
      JOIN users u ON u.id = d.owner_id
      LEFT JOIN users editor ON editor.id = d.last_edited_by
      LEFT JOIN document_shares ds ON ds.document_id = d.id AND ds.user_id = ?
      WHERE (d.owner_id = ? OR ds.user_id IS NOT NULL)
      ORDER BY d.updated_at DESC
    `,
    )
    .all(userId, userId) as unknown as RawDocRow[];

  const normalizedQuery = query.trim().toLowerCase();

  return rows
    .map((row): DocumentListItem => {
      const accessRole: AccessRole = row.owner_id === userId ? 'owner' : (row.shared_role ?? 'viewer');
      const plain = stripHtmlToText(row.content_html);
      const excerpt = plain.length > 140 ? `${plain.slice(0, 140).trimEnd()}…` : plain;

      return {
        id: row.id,
        title: row.title,
        excerpt,
        owner: {
          id: row.owner_id,
          email: row.owner_email,
          name: row.owner_name,
          avatarColor: row.owner_color,
        },
        accessRole,
        collaboratorCount: row.collaborator_count,
        wordCount: countWords(row.content_html),
        lastEditedByName: row.last_edited_by_name,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    })
    .filter((doc) => {
      if (scope === 'owned' && doc.accessRole !== 'owner') return false;
      if (scope === 'shared' && doc.accessRole === 'owner') return false;
      if (normalizedQuery) {
        return (
          doc.title.toLowerCase().includes(normalizedQuery) ||
          doc.excerpt.toLowerCase().includes(normalizedQuery) ||
          doc.owner.name.toLowerCase().includes(normalizedQuery)
        );
      }
      return true;
    });
}

export function getDocumentDetail(
  db: DatabaseSync,
  documentId: string,
  userId: string,
): DocumentDetail | null {
  const row = db
    .prepare(
      `
      SELECT
        d.id,
        d.title,
        d.content_html,
        d.owner_id,
        u.email AS owner_email,
        u.name AS owner_name,
        u.avatar_color AS owner_color,
        editor.name AS last_edited_by_name,
        ds.role AS shared_role,
        0 AS collaborator_count,
        d.created_at,
        d.updated_at
      FROM documents d
      JOIN users u ON u.id = d.owner_id
      LEFT JOIN users editor ON editor.id = d.last_edited_by
      LEFT JOIN document_shares ds ON ds.document_id = d.id AND ds.user_id = ?
      WHERE d.id = ? AND (d.owner_id = ? OR ds.user_id IS NOT NULL)
    `,
    )
    .get(userId, documentId, userId) as unknown as RawDocRow | undefined;

  if (!row) return null;

  const shares = db
    .prepare(
      `
      SELECT
        s.user_id AS userId,
        u.email,
        u.name,
        u.avatar_color AS avatarColor,
        s.role,
        s.created_at AS createdAt
      FROM document_shares s
      JOIN users u ON u.id = s.user_id
      WHERE s.document_id = ?
      ORDER BY s.created_at ASC
    `,
    )
    .all(documentId) as unknown as DocumentShareEntry[];

  const accessRole: AccessRole = row.owner_id === userId ? 'owner' : (row.shared_role ?? 'viewer');

  return {
    id: row.id,
    title: row.title,
    contentHtml: row.content_html,
    owner: {
      id: row.owner_id,
      email: row.owner_email,
      name: row.owner_name,
      avatarColor: row.owner_color,
    },
    accessRole,
    shares,
    lastEditedByName: row.last_edited_by_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createDocumentVersion(
  db: DatabaseSync,
  documentId: string,
  title: string,
  contentHtml: string,
  savedBy: string,
  label: string | null = null,
): string {
  const id = `ver-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  db.prepare(
    `
    INSERT INTO document_versions (id, document_id, title, content_html, saved_by, label, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `,
  ).run(id, documentId, title, contentHtml, savedBy, label, now);
  return id;
}

export function listDocumentVersions(
  db: DatabaseSync,
  documentId: string,
): DocumentVersionEntry[] {
  const rows = db
    .prepare(
      `
      SELECT
        v.id,
        v.title,
        v.content_html,
        v.label,
        v.created_at,
        u.id AS user_id,
        u.email AS user_email,
        u.name AS user_name,
        u.avatar_color AS user_color
      FROM document_versions v
      JOIN users u ON u.id = v.saved_by
      WHERE v.document_id = ?
      ORDER BY v.created_at DESC
      LIMIT 30
    `,
    )
    .all(documentId) as Array<{
    id: string;
    title: string;
    content_html: string;
    label: string | null;
    created_at: string;
    user_id: string;
    user_email: string;
    user_name: string;
    user_color: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    contentHtml: r.content_html,
    label: r.label,
    createdAt: r.created_at,
    savedBy: {
      id: r.user_id,
      email: r.user_email,
      name: r.user_name,
      avatarColor: r.user_color,
    },
  }));
}
