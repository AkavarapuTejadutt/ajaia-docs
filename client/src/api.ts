import type {
  DocumentDetail,
  DocumentListItem,
  DocumentVersion,
  PresenceUser,
  ShareRole,
  User,
} from './types';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = isFormData
    ? {}
    : { 'Content-Type': 'application/json' };

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      ...headers,
      ...(options.headers as Record<string, string> | undefined),
    },
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
  }
  return data;
}

export const api = {
  getMe: () => request<{ user: User }>('/api/auth/me'),
  getDemoAccounts: () => request<{ accounts: User[] }>('/api/auth/demo-accounts'),
  login: (email: string, password: string) =>
    request<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  demoLogin: (email: string) =>
    request<{ user: User }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  register: (name: string, email: string, password: string) =>
    request<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  listUsers: () => request<{ users: User[] }>('/api/users'),

  listDocs: (scope: 'all' | 'owned' | 'shared' = 'all', q = '') => {
    const params = new URLSearchParams({ scope });
    if (q.trim()) params.set('q', q.trim());
    return request<{ documents: DocumentListItem[] }>(`/api/docs?${params.toString()}`);
  },
  createDoc: (title?: string, contentHtml?: string) =>
    request<{ document: DocumentDetail }>('/api/docs', {
      method: 'POST',
      body: JSON.stringify({ title, contentHtml }),
    }),
  getDoc: (id: string) => request<{ document: DocumentDetail }>(`/api/docs/${id}`),
  updateDoc: (
    id: string,
    payload: {
      title?: string;
      contentHtml?: string;
      createVersion?: boolean;
      versionLabel?: string;
    },
  ) =>
    request<{ document: DocumentDetail }>(`/api/docs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteDoc: (id: string) =>
    request<{ ok: boolean }>(`/api/docs/${id}`, { method: 'DELETE' }),

  importAsNewDoc: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ document: DocumentDetail; sourceExtension: string }>('/api/docs/import', {
      method: 'POST',
      body: form,
    });
  },
  importIntoDoc: (id: string, file: File, mode: 'append' | 'replace') => {
    const form = new FormData();
    form.append('file', file);
    form.append('mode', mode);
    return request<{ document: DocumentDetail }>(`/api/docs/${id}/import`, {
      method: 'POST',
      body: form,
    });
  },
  getExportUrl: (id: string, format: 'md' | 'html') =>
    `/api/docs/${id}/export?format=${format}`,

  shareDoc: (id: string, email: string, role: ShareRole) =>
    request<{ document: DocumentDetail }>(`/api/docs/${id}/share`, {
      method: 'POST',
      body: JSON.stringify({ email, role }),
    }),
  revokeShare: (id: string, userId: string) =>
    request<{ document: DocumentDetail }>(`/api/docs/${id}/share/${userId}`, {
      method: 'DELETE',
    }),

  listVersions: (id: string) =>
    request<{ versions: DocumentVersion[] }>(`/api/docs/${id}/versions`),
  createVersion: (id: string, label?: string) =>
    request<{ versions: DocumentVersion[] }>(`/api/docs/${id}/versions`, {
      method: 'POST',
      body: JSON.stringify({ label }),
    }),
  restoreVersion: (id: string, versionId: string) =>
    request<{ document: DocumentDetail }>(`/api/docs/${id}/versions/${versionId}/restore`, {
      method: 'POST',
    }),

  heartbeatPresence: (id: string) =>
    request<{ activeUsers: PresenceUser[]; updatedAt: string; lastEditedBy: string | null }>(
      `/api/docs/${id}/presence`,
      { method: 'POST' },
    ),
};
