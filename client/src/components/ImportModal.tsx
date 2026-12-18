import { AlertCircle, FileUp, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { api, ApiError } from '../api';
import type { DocumentDetail } from '../types';
import { useToast } from './Toast';

const ALLOWED_EXTENSIONS = ['.txt', '.md', '.docx'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

interface ImportModalProps {
  open: boolean;
  targetDocId?: string;
  onClose: () => void;
  onImported: (doc: DocumentDetail) => void;
}

export function ImportModal({ open, targetDocId, onClose, onImported }: ImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'append' | 'replace'>('append');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { notify } = useToast();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const validateAndSelect = (selected: File | undefined) => {
    setError(null);
    if (!selected) return;

    const lower = selected.name.toLowerCase();
    const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!hasValidExt) {
      setError(`Unsupported file type. Please choose a .txt, .md, or .docx file.`);
      setFile(null);
      return;
    }

    if (selected.size === 0) {
      setError('The selected file is empty.');
      setFile(null);
      return;
    }

    if (selected.size > MAX_SIZE_BYTES) {
      setError('File exceeds the 5 MB maximum size limit.');
      setFile(null);
      return;
    }

    setFile(selected);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    validateAndSelect(e.target.files?.[0]);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    validateAndSelect(e.dataTransfer.files?.[0]);
  };

  const handleUpload = async () => {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const result = targetDocId
        ? await api.importIntoDoc(targetDocId, file, mode)
        : await api.importAsNewDoc(file);
      notify(`Imported "${file.name}"`);
      onImported(result.document);
      setFile(null);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to import file.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {targetDocId ? 'Import File into Document' : 'Import File as New Document'}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Supported formats:{' '}
              <span className="font-medium text-slate-700 dark:text-slate-200">.txt</span>,{' '}
              <span className="font-medium text-slate-700 dark:text-slate-200">.md</span>, and{' '}
              <span className="font-medium text-slate-700 dark:text-slate-200">.docx</span> (up to 5
              MB).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close import modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`mt-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition ${
            dragging
              ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
              : 'border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:border-blue-500 dark:hover:bg-slate-800'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".txt,.md,.docx"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400">
            <FileUp className="h-6 w-6" />
          </div>
          {file ? (
            <div className="mt-3">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {(file.size / 1024).toFixed(1)} KB · Click to choose a different file
              </p>
            </div>
          ) : (
            <div className="mt-3">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Drop a file here, or <span className="text-blue-600 dark:text-blue-400">browse</span>
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Headings, lists, bold, italic, and paragraphs are converted into editable rich text.
              </p>
            </div>
          )}
        </div>

        {targetDocId && (
          <div className="mt-4 flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
            <label className="flex flex-1 cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
              <input
                type="radio"
                name="importMode"
                checked={mode === 'append'}
                onChange={() => setMode('append')}
                className="text-blue-600"
              />
              <span>Append to end of draft</span>
            </label>
            <label className="flex flex-1 cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
              <input
                type="radio"
                name="importMode"
                checked={mode === 'replace'}
                onChange={() => setMode('replace')}
                className="text-blue-600"
              />
              <span>Replace current content</span>
            </label>
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!file || uploading}
            onClick={handleUpload}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {uploading ? 'Importing...' : targetDocId ? 'Import Content' : 'Create Document'}
          </button>
        </div>
      </div>
    </div>
  );
}
