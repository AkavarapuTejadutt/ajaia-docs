import { History, RotateCcw, Save, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { DocumentDetail, DocumentVersion } from '../types';
import { Avatar } from './Avatar';
import { useToast } from './Toast';

interface VersionHistoryDrawerProps {
  open: boolean;
  docId: string;
  canEdit: boolean;
  onClose: () => void;
  onRestored: (doc: DocumentDetail) => void;
}

export function VersionHistoryDrawer({
  open,
  docId,
  canEdit,
  onClose,
  onRestored,
}: VersionHistoryDrawerProps) {
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [label, setLabel] = useState('');
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const { notify } = useToast();

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    api
      .listVersions(docId)
      .then((res) => setVersions(res.versions))
      .finally(() => setLoading(false));

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, docId, onClose]);

  if (!open) return null;

  const handleSaveCheckpoint = async () => {
    const res = await api.createVersion(docId, label.trim() || undefined);
    setVersions(res.versions);
    setLabel('');
    notify('Saved version checkpoint');
  };

  const handleRestore = async (versionId: string) => {
    setRestoringId(versionId);
    try {
      const res = await api.restoreVersion(docId, versionId);
      onRestored(res.document);
      const updated = await api.listVersions(docId);
      setVersions(updated.versions);
      notify('Document restored to selected version');
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Version History</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          aria-label="Close version history"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {canEdit && (
        <div className="border-b border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex gap-2">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Checkpoint label (optional)"
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={handleSaveCheckpoint}
              className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Save className="h-3.5 w-3.5" />
              Save
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {loading ? (
          <p className="py-8 text-center text-xs text-slate-400">Loading versions...</p>
        ) : versions.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">No saved versions yet.</p>
        ) : (
          versions.map((ver) => (
            <div
              key={ver.id}
              className="rounded-xl border border-slate-200 bg-white p-3 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {ver.label || 'Saved version'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {new Date(ver.createdAt).toLocaleString()}
                  </p>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    disabled={restoringId === ver.id}
                    onClick={() => handleRestore(ver.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore
                  </button>
                )}
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                <Avatar name={ver.savedBy.name} color={ver.savedBy.avatarColor} size="sm" />
                <span className="text-[11px] text-slate-600 dark:text-slate-400">
                  {ver.savedBy.name}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
