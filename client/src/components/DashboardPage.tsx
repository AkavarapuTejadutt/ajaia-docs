import {
  FilePlus2,
  FileText,
  FileUp,
  FolderOpen,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api';
import { DOCUMENT_TEMPLATES, type DocumentTemplate } from '../templates';
import { ThemeToggle } from '../theme';
import type { DocumentDetail, DocumentListItem, User } from '../types';
import { Avatar } from './Avatar';
import { ImportModal } from './ImportModal';
import { ShareModal } from './ShareModal';
import { useToast } from './Toast';
import { UserMenu } from './UserMenu';

interface DashboardPageProps {
  user: User;
  demoAccounts: User[];
  onSwitchDemo: (email: string) => Promise<void>;
  onLogout: () => Promise<void>;
}

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function DashboardPage({
  user,
  demoAccounts,
  onSwitchDemo,
  onLogout,
}: DashboardPageProps) {
  const navigate = useNavigate();
  const { notify } = useToast();
  const [docs, setDocs] = useState<DocumentListItem[]>([]);
  const [scope, setScope] = useState<'all' | 'owned' | 'shared'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [creatingId, setCreatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<DocumentDetail | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listDocs('all', '');
      setDocs(res.documents);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load documents.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs, user.id]);

  const handleCreateFromTemplate = async (template: DocumentTemplate) => {
    setCreatingId(template.id);
    setError(null);
    try {
      const res = await api.createDoc(template.title, template.contentHtml);
      navigate(`/docs/${res.document.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create document.');
      setCreatingId(null);
    }
  };

  const handleOpenShare = async (docId: string) => {
    try {
      const res = await api.getDoc(docId);
      setShareTarget(res.document);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load sharing settings.');
    }
  };

  const handleSaveRename = async (docId: string) => {
    const trimmed = renameValue.trim();
    setRenamingId(null);
    if (!trimmed) return;
    try {
      await api.updateDoc(docId, { title: trimmed });
      notify('Document renamed');
      await loadDocs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to rename document.');
    }
  };

  const handleDelete = async (docId: string) => {
    setConfirmDeleteId(null);
    try {
      await api.deleteDoc(docId);
      setDocs((prev) => prev.filter((d) => d.id !== docId));
      notify('Document deleted', 'info');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete document.');
    }
  };

  const ownedCount = docs.filter((d) => d.accessRole === 'owner').length;
  const sharedCount = docs.filter((d) => d.accessRole !== 'owner').length;

  const filteredDocs = docs.filter((doc) => {
    if (scope === 'owned' && doc.accessRole !== 'owner') return false;
    if (scope === 'shared' && doc.accessRole === 'owner') return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      doc.title.toLowerCase().includes(q) ||
      doc.excerpt.toLowerCase().includes(q) ||
      doc.owner.name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-slate-50 transition-colors dark:bg-slate-950">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                Ajaia Docs
              </span>
              <span className="ml-2 hidden rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 sm:inline dark:bg-slate-800 dark:text-slate-400">
                Workspace
              </span>
            </div>
          </div>

          <div className="relative hidden max-w-md flex-1 md:block">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search documents, content, or owners..."
              className="w-full rounded-full border border-slate-200 bg-slate-100/70 py-1.5 pr-4 pl-10 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder-slate-400 dark:focus:bg-slate-900"
            />
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <UserMenu
              user={user}
              demoAccounts={demoAccounts}
              onSwitchDemo={onSwitchDemo}
              onLogout={onLogout}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Top Action Row */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Welcome back, {user.name.split(' ')[0]}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Create rich documents, import{' '}
              <code className="rounded bg-slate-200/70 px-1 py-0.5 text-xs dark:bg-slate-800">
                .txt
              </code>{' '}
              /{' '}
              <code className="rounded bg-slate-200/70 px-1 py-0.5 text-xs dark:bg-slate-800">
                .md
              </code>{' '}
              /{' '}
              <code className="rounded bg-slate-200/70 px-1 py-0.5 text-xs dark:bg-slate-800">
                .docx
              </code>{' '}
              files, and collaborate with teammates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FileUp className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              Import File
            </button>
            <button
              type="button"
              disabled={creatingId !== null}
              onClick={() => handleCreateFromTemplate(DOCUMENT_TEMPLATES[0])}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {creatingId === 'blank' ? 'Creating...' : 'New Document'}
            </button>
          </div>
        </div>

        {/* Quick-Start Templates Strip */}
        <section className="mt-6 rounded-2xl border border-slate-200/80 bg-white/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-blue-500" />
            Quick Start Templates
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {DOCUMENT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                disabled={creatingId !== null}
                onClick={() => handleCreateFromTemplate(tpl)}
                className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-sm disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/60"
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    tpl.accent === 'emerald'
                      ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400'
                      : tpl.accent === 'violet'
                        ? 'bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400'
                        : 'bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400'
                  }`}
                >
                  <FilePlus2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-slate-900 group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400">
                    {creatingId === tpl.id ? 'Creating...' : tpl.label}
                  </div>
                  <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {tpl.subtitle}
                  </div>
                </div>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="group flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 text-left transition hover:-translate-y-0.5 hover:border-blue-400 hover:bg-white dark:border-slate-700 dark:bg-slate-900/40 dark:hover:border-blue-500 dark:hover:bg-slate-900"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                <FileUp className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Upload &amp; Convert
                </div>
                <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                  .txt, .md, or .docx
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* Mobile search */}
        <div className="relative mt-4 md:hidden">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search documents..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-4 pl-9 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        {/* Scope Filter Tabs + View Mode Toggle */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
                scope === 'all'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              All Documents ({docs.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('owned')}
              className={`rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
                scope === 'owned'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              Owned by me ({ownedCount})
            </button>
            <button
              type="button"
              onClick={() => setScope('shared')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
                scope === 'shared'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Shared with me ({sharedCount})
            </button>
          </div>

          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="List view"
              aria-label="List view"
              className={`rounded-lg p-1.5 transition ${
                viewMode === 'list'
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              aria-label="Grid view"
              className={`rounded-lg p-1.5 transition ${
                viewMode === 'grid'
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Document List / Grid */}
        {loading ? (
          <div className="mt-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-20 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              />
            ))}
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900/60">
            <FolderOpen className="h-10 w-10 text-slate-300 dark:text-slate-700" />
            <h2 className="mt-3 text-base font-semibold text-slate-800 dark:text-slate-200">
              No documents found
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
              {query
                ? 'Try clearing your search query or switching tabs.'
                : scope === 'shared'
                  ? 'No documents have been shared with this account yet.'
                  : 'Create a blank document or import a .txt, .md, or .docx file to get started.'}
            </p>
          </div>
        ) : (
          <div
            className={
              viewMode === 'grid'
                ? 'mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3'
                : 'mt-5 grid gap-3'
            }
          >
            {filteredDocs.map((doc) => {
              const isOwner = doc.accessRole === 'owner';
              const canRename = isOwner || doc.accessRole === 'editor';
              const isRenaming = renamingId === doc.id;

              return (
                <div
                  key={doc.id}
                  className={`group flex justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/50 ${
                    viewMode === 'grid' ? 'flex-col' : 'flex-col sm:flex-row sm:items-center'
                  }`}
                >
                  <div
                    onClick={() => {
                      if (!isRenaming) navigate(`/docs/${doc.id}`);
                    }}
                    className="min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameValue}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onBlur={() => handleSaveRename(doc.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveRename(doc.id);
                            if (e.key === 'Escape') setRenamingId(null);
                          }}
                          className="rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-base font-semibold text-slate-900 outline-none ring-2 ring-blue-500/20 dark:bg-slate-950 dark:text-white"
                        />
                      ) : (
                        <h3 className="truncate text-base font-semibold text-slate-900 transition group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400">
                          {doc.title}
                        </h3>
                      )}

                      {isOwner ? (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800/60">
                          Owned by me
                        </span>
                      ) : (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                            doc.accessRole === 'editor'
                              ? 'bg-blue-50 text-blue-700 ring-blue-200/70 dark:bg-blue-950/70 dark:text-blue-300 dark:ring-blue-800/60'
                              : 'bg-amber-50 text-amber-700 ring-amber-200/70 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-800/60'
                          }`}
                        >
                          Shared · {doc.accessRole === 'editor' ? 'Editor' : 'Viewer'}
                        </span>
                      )}

                      {doc.collaboratorCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          <Users className="h-3 w-3" />
                          {doc.collaboratorCount}
                        </span>
                      )}
                    </div>

                    {doc.excerpt && (
                      <p
                        className={`mt-1.5 text-sm text-slate-500 dark:text-slate-400 ${
                          viewMode === 'grid' ? 'line-clamp-2' : 'line-clamp-1'
                        }`}
                      >
                        {doc.excerpt}
                      </p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-2.5 text-xs text-slate-400 dark:text-slate-500">
                      <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <Avatar name={doc.owner.name} color={doc.owner.avatarColor} size="sm" />
                        <span>{isOwner ? 'You' : doc.owner.name}</span>
                      </span>
                      <span>·</span>
                      <span>{doc.wordCount} words</span>
                      <span>·</span>
                      <span>Updated {formatUpdatedAt(doc.updatedAt)}</span>
                    </div>
                  </div>

                  <div
                    className={`flex shrink-0 items-center gap-1.5 ${
                      viewMode === 'grid'
                        ? 'border-t border-slate-100 pt-3 dark:border-slate-800'
                        : ''
                    }`}
                  >
                    {canRename && (
                      <button
                        type="button"
                        title="Rename document"
                        onClick={() => {
                          setRenamingId(doc.id);
                          setRenameValue(doc.title);
                        }}
                        className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      title={isOwner ? 'Share document' : 'View collaborators'}
                      onClick={() => handleOpenShare(doc.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>

                    {isOwner &&
                      (confirmDeleteId === doc.id ? (
                        <div className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 dark:border-rose-900/60 dark:bg-rose-950/70">
                          <button
                            type="button"
                            onClick={() => handleDelete(doc.id)}
                            className="text-xs font-semibold text-rose-700 hover:underline dark:text-rose-300"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          title="Delete document"
                          onClick={() => setConfirmDeleteId(doc.id)}
                          className="rounded-xl border border-slate-200 p-2 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:hover:border-rose-900 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(doc) => navigate(`/docs/${doc.id}`)}
      />

      <ShareModal
        open={Boolean(shareTarget)}
        document={shareTarget}
        onClose={() => setShareTarget(null)}
        onUpdated={(updated) => {
          setShareTarget(updated);
          loadDocs();
        }}
      />
    </div>
  );
}
