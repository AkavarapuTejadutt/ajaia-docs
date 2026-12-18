import CharacterCount from '@tiptap/extension-character-count';
import Placeholder from '@tiptap/extension-placeholder';
import Underline from '@tiptap/extension-underline';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  History,
  Loader2,
  RefreshCw,
  Save,
  Share2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import { ThemeToggle } from '../theme';
import type { DocumentDetail, PresenceUser, User } from '../types';
import { Avatar } from './Avatar';
import { ImportModal } from './ImportModal';
import { RichTextToolbar } from './RichTextToolbar';
import { ShareModal } from './ShareModal';
import { useToast } from './Toast';
import { UserMenu } from './UserMenu';
import { VersionHistoryDrawer } from './VersionHistoryDrawer';

interface EditorPageProps {
  user: User;
  demoAccounts: User[];
  onSwitchDemo: (email: string) => Promise<void>;
  onLogout: () => Promise<void>;
}

type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error';

export function EditorPage({
  user,
  demoAccounts,
  onSwitchDemo,
  onLogout,
}: EditorPageProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [activeUsers, setActiveUsers] = useState<PresenceUser[]>([]);
  const [remoteUpdatedBy, setRemoteUpdatedBy] = useState<string | null>(null);

  const [shareOpen, setShareOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const latestUpdatedAtRef = useRef<string>('');
  const isDirtyRef = useRef(false);
  const suppressNextUpdateRef = useRef(false);

  const canEdit = doc?.accessRole === 'owner' || doc?.accessRole === 'editor';

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      Placeholder.configure({
        placeholder: 'Start writing your document, or type # for Heading 1, - for bullets...',
      }),
      CharacterCount,
    ],
    content: '',
    editable: false,
    onUpdate: ({ editor: ed }) => {
      if (suppressNextUpdateRef.current) {
        suppressNextUpdateRef.current = false;
        return;
      }
      isDirtyRef.current = true;
      setSaveStatus('unsaved');
      scheduleAutoSave(undefined, ed.getHTML());
    },
  });

  const persistChanges = useCallback(
    async (nextTitle?: string, nextHtml?: string, createVersion = false) => {
      if (!id || !canEdit) return;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      setSaveStatus('saving');
      setSaveError(null);
      try {
        const res = await api.updateDoc(id, {
          title: nextTitle ?? title,
          contentHtml: nextHtml ?? editor?.getHTML(),
          createVersion,
          versionLabel: createVersion ? 'Manual save' : undefined,
        });
        latestUpdatedAtRef.current = res.document.updatedAt;
        isDirtyRef.current = false;
        setDoc(res.document);
        setSaveStatus('saved');
        setRemoteUpdatedBy(null);
        if (createVersion) {
          notify('Saved document checkpoint');
        }
      } catch (err) {
        setSaveStatus('error');
        setSaveError(err instanceof ApiError ? err.message : 'Save failed.');
      }
    },
    [id, canEdit, title, editor, notify],
  );

  const scheduleAutoSave = useCallback(
    (nextTitle?: string, nextHtml?: string) => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        void persistChanges(nextTitle, nextHtml, false);
      }, 750);
    },
    [persistChanges],
  );

  const loadDocument = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    setRemoteUpdatedBy(null);
    try {
      const res = await api.getDoc(id);
      setDoc(res.document);
      setTitle(res.document.title);
      latestUpdatedAtRef.current = res.document.updatedAt;
      isDirtyRef.current = false;
      setSaveStatus('saved');

      if (editor) {
        suppressNextUpdateRef.current = true;
        editor.commands.setContent(res.document.contentHtml, false);
        editor.setEditable(
          res.document.accessRole === 'owner' || res.document.accessRole === 'editor',
        );
      }
    } catch (err) {
      setDoc(null);
      setLoadError(err instanceof ApiError ? err.message : 'Unable to load this document.');
    } finally {
      setLoading(false);
    }
  }, [id, editor]);

  useEffect(() => {
    void loadDocument();
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [loadDocument, user.id]);

  useEffect(() => {
    if (editor && doc) {
      editor.setEditable(doc.accessRole === 'owner' || doc.accessRole === 'editor');
    }
  }, [editor, doc]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (canEdit) {
          void persistChanges(title, editor?.getHTML(), true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canEdit, persistChanges, title, editor]);

  useEffect(() => {
    if (!id || !doc) return;

    const sendHeartbeat = async () => {
      try {
        const res = await api.heartbeatPresence(id);
        setActiveUsers(res.activeUsers.filter((u) => u.userId !== user.id));

        if (
          latestUpdatedAtRef.current &&
          res.updatedAt > latestUpdatedAtRef.current &&
          res.lastEditedBy !== user.id
        ) {
          if (!canEdit && !isDirtyRef.current) {
            await loadDocument();
          } else {
            const editorMatch = res.activeUsers.find((u) => u.userId === res.lastEditedBy);
            setRemoteUpdatedBy(editorMatch?.name ?? 'a collaborator');
          }
        }
      } catch {
        // Ignore transient heartbeat errors
      }
    };

    void sendHeartbeat();
    const interval = window.setInterval(sendHeartbeat, 6000);
    return () => window.clearInterval(interval);
  }, [id, doc, user.id, canEdit, loadDocument]);

  const handleTitleChange = (nextTitle: string) => {
    setTitle(nextTitle);
    if (!canEdit) return;
    isDirtyRef.current = true;
    setSaveStatus('unsaved');
    scheduleAutoSave(nextTitle, editor?.getHTML());
  };

  const applyExternalDocUpdate = (updated: DocumentDetail) => {
    setDoc(updated);
    setTitle(updated.title);
    latestUpdatedAtRef.current = updated.updatedAt;
    isDirtyRef.current = false;
    setSaveStatus('saved');
    setRemoteUpdatedBy(null);
    if (editor) {
      suppressNextUpdateRef.current = true;
      editor.commands.setContent(updated.contentHtml, false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          Opening document...
        </div>
      </div>
    );
  }

  if (loadError || !doc) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center dark:bg-slate-950">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
            Unable to open document
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {loadError ?? 'You may not have access to this document.'}
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Back to Documents
            </button>
          </div>
        </div>
      </div>
    );
  }

  const wordCount = editor?.storage.characterCount?.words() ?? 0;
  const charCount = editor?.storage.characterCount?.characters() ?? 0;
  const readingMins = Math.max(1, Math.ceil(wordCount / 200));

  return (
    <div className="min-h-screen bg-slate-100/80 pb-20 transition-colors dark:bg-slate-950">
      {/* Top Header */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 px-4 py-2.5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              title="Back to all documents"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Docs</span>
            </button>

            <input
              type="text"
              value={title}
              readOnly={!canEdit}
              aria-label="Document title"
              onChange={(e) => handleTitleChange(e.target.value)}
              onBlur={() => {
                if (canEdit && title.trim() && isDirtyRef.current) {
                  void persistChanges(title.trim(), editor?.getHTML(), false);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className={`min-w-0 flex-1 rounded-xl border border-transparent px-2.5 py-1 text-base font-semibold text-slate-900 outline-none transition dark:text-white ${
                canEdit
                  ? 'hover:border-slate-200 focus:border-blue-500 focus:bg-slate-50 dark:hover:border-slate-700 dark:focus:bg-slate-800'
                  : 'cursor-default'
              }`}
            />

            {canEdit && (
              <div className="hidden items-center gap-1.5 text-xs sm:flex">
                {saveStatus === 'saving' && (
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Saving...
                  </span>
                )}
                {saveStatus === 'saved' && (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Saved
                  </span>
                )}
                {saveStatus === 'unsaved' && (
                  <span className="text-amber-600 dark:text-amber-400">Unsaved changes</span>
                )}
                {saveStatus === 'error' && (
                  <button
                    type="button"
                    onClick={() => void persistChanges(title, editor?.getHTML(), false)}
                    className="font-medium text-rose-600 underline dark:text-rose-400"
                    title={saveError ?? 'Retry save'}
                  >
                    Save failed · Retry
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {activeUsers.length > 0 && (
              <div
                className="hidden items-center -space-x-1.5 pr-1 md:flex"
                title={`Active now: ${activeUsers.map((u) => u.name).join(', ')}`}
              >
                {activeUsers.map((u) => (
                  <Avatar
                    key={u.userId}
                    name={u.name}
                    color={u.avatarColor}
                    size="sm"
                    title={`${u.name} (${u.role})`}
                  />
                ))}
              </div>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={() => void persistChanges(title, editor?.getHTML(), true)}
                title="Save now and create a version checkpoint (Ctrl+S)"
                className="hidden items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 sm:inline-flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Save className="h-3.5 w-3.5" />
                Save
              </button>
            )}

            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <History className="h-3.5 w-3.5" />
              <span className="hidden md:inline">History</span>
            </button>

            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share
            </button>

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

      <RichTextToolbar
        editor={editor}
        docId={doc.id}
        canEdit={canEdit}
        onOpenImport={() => setImportOpen(true)}
      />

      <div className="no-print mx-auto mt-4 max-w-[840px] space-y-2 px-4">
        {!canEdit && (
          <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
            <Eye className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>View-only access</strong> — Owned by {doc.owner.name}. You can read and
              export this document, but cannot edit it.
            </span>
          </div>
        )}

        {remoteUpdatedBy && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-200">
            <span>
              <strong>{remoteUpdatedBy}</strong> saved newer changes to this document.
            </span>
            <button
              type="button"
              onClick={() => void loadDocument()}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 font-semibold text-white hover:bg-blue-700"
            >
              <RefreshCw className="h-3 w-3" />
              Reload latest
            </button>
          </div>
        )}
      </div>

      {/* Document Page Canvas */}
      <main className="mx-auto mt-5 max-w-[840px] px-4">
        <div className="print-sheet rounded-2xl bg-white px-8 py-10 shadow-sm ring-1 ring-slate-200/90 transition-colors sm:px-14 sm:py-12 dark:bg-slate-900 dark:ring-slate-800">
          <h1 className="mb-6 hidden text-3xl font-bold text-slate-900 print:block">{title}</h1>
          <EditorContent editor={editor} />
        </div>

        <div className="no-print mt-3.5 flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-slate-400 dark:text-slate-500">
          <span>
            {wordCount} {wordCount === 1 ? 'word' : 'words'} · {charCount} characters · ~
            {readingMins} min read
          </span>
          <span>
            Owner:{' '}
            <strong className="font-medium text-slate-600 dark:text-slate-300">
              {doc.owner.name}
            </strong>{' '}
            · Your role:{' '}
            <strong className="font-medium capitalize text-slate-600 dark:text-slate-300">
              {doc.accessRole}
            </strong>
          </span>
        </div>
      </main>

      <ShareModal
        open={shareOpen}
        document={doc}
        onClose={() => setShareOpen(false)}
        onUpdated={(updated) => setDoc(updated)}
      />

      <VersionHistoryDrawer
        open={historyOpen}
        docId={doc.id}
        canEdit={canEdit}
        onClose={() => setHistoryOpen(false)}
        onRestored={applyExternalDocUpdate}
      />

      <ImportModal
        open={importOpen}
        targetDocId={doc.id}
        onClose={() => setImportOpen(false)}
        onImported={applyExternalDocUpdate}
      />
    </div>
  );
}
