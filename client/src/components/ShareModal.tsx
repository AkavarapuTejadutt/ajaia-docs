import { Check, Copy, Trash2, UserPlus, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import type { DocumentDetail, ShareRole, User } from '../types';
import { Avatar } from './Avatar';
import { useToast } from './Toast';

interface ShareModalProps {
  open: boolean;
  document: DocumentDetail | null;
  onClose: () => void;
  onUpdated: (doc: DocumentDetail) => void;
}

export function ShareModal({ open, document, onClose, onUpdated }: ShareModalProps) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ShareRole>('editor');
  const [workspaceUsers, setWorkspaceUsers] = useState<User[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { notify } = useToast();

  useEffect(() => {
    if (!open) return;
    setError(null);
    api
      .listUsers()
      .then((res) => setWorkspaceUsers(res.users))
      .catch(() => setWorkspaceUsers([]));

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !document) return null;

  const isOwner = document.accessRole === 'owner';
  const sharedUserIds = new Set(document.shares.map((s) => s.userId));
  const quickPickUsers = workspaceUsers.filter(
    (u) => u.id !== document.owner.id && !sharedUserIds.has(u.id),
  );

  const handleShare = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setError(null);
    setSubmitting(true);
    try {
      const targetEmail = email.trim();
      const res = await api.shareDoc(document.id, targetEmail, role);
      onUpdated(res.document);
      setEmail('');
      notify(`Shared with ${targetEmail} as ${role}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to share document.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (targetEmail: string, nextRole: ShareRole) => {
    setError(null);
    try {
      const res = await api.shareDoc(document.id, targetEmail, nextRole);
      onUpdated(res.document);
      notify(`Updated ${targetEmail} to ${nextRole}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update role.');
    }
  };

  const handleRevoke = async (userId: string, name: string) => {
    setError(null);
    try {
      const res = await api.revokeShare(document.id, userId);
      onUpdated(res.document);
      notify(`Removed ${name}'s access`, 'info');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to remove collaborator.');
    }
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/docs/${document.id}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    notify('Document link copied to clipboard');
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-slate-900 dark:text-white">
              Share &ldquo;{document.title}&rdquo;
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isOwner
                ? 'Grant teammate access as an Editor or read-only Viewer.'
                : 'View who has access to this document. Only the owner can modify permissions.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close share modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isOwner && (
          <form onSubmit={handleShare} className="mt-5">
            <div className="flex gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Teammate email (e.g. bob@ajaia.dev)"
                className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as ShareRole)}
                aria-label="Permission role"
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                Share
              </button>
            </div>

            {quickPickUsers.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  Quick add:
                </span>
                {quickPickUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setEmail(u.email)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:bg-blue-950/60 dark:hover:text-blue-300"
                  >
                    + {u.name} ({u.email})
                  </button>
                ))}
              </div>
            )}
          </form>
        )}

        {error && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="mt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            People with access
          </h3>
          <div className="mt-2.5 max-h-60 space-y-2 overflow-y-auto pr-1">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/70">
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar name={document.owner.name} color={document.owner.avatarColor} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                    {document.owner.name}
                  </div>
                  <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {document.owner.email}
                  </div>
                </div>
              </div>
              <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                Owner
              </span>
            </div>

            {document.shares.length === 0 ? (
              <p className="py-2 text-center text-xs text-slate-400 dark:text-slate-500">
                Only the owner currently has access.
              </p>
            ) : (
              document.shares.map((share) => (
                <div
                  key={share.userId}
                  className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={share.name} color={share.avatarColor} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                        {share.name}
                      </div>
                      <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {share.email}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isOwner ? (
                      <>
                        <select
                          value={share.role}
                          onChange={(e) =>
                            handleRoleChange(share.email, e.target.value as ShareRole)
                          }
                          aria-label={`Role for ${share.name}`}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                        >
                          <option value="editor">Editor</option>
                          <option value="viewer">Viewer</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRevoke(share.userId, share.name)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          title="Remove access"
                          aria-label={`Remove ${share.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium capitalize text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                        {share.role}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? 'Link copied' : 'Copy document link'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
