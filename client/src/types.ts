export type ShareRole = 'editor' | 'viewer';
export type AccessRole = 'owner' | ShareRole;

export interface User {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
}

export interface DocumentShare {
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
  owner: User;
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
  owner: User;
  accessRole: AccessRole;
  shares: DocumentShare[];
  lastEditedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentVersion {
  id: string;
  title: string;
  contentHtml: string;
  label: string | null;
  savedBy: User;
  createdAt: string;
}

export interface PresenceUser {
  userId: string;
  name: string;
  avatarColor: string;
  role: string;
  lastSeenAt: number;
}
