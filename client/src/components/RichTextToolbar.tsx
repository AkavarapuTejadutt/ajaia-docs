import type { Editor } from '@tiptap/react';
import {
  Bold,
  Code,
  Download,
  FileUp,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { api } from '../api';

interface RichTextToolbarProps {
  editor: Editor | null;
  docId: string;
  canEdit: boolean;
  onOpenImport: () => void;
}

interface ToolbarBtnProps {
  active?: boolean;
  disabled?: boolean;
  title: string;
  onClick: () => void;
  children: ReactNode;
}

function ToolbarBtn({ active, disabled, title, onClick, children }: ToolbarBtnProps) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={(e) => {
        e.preventDefault();
      }}
      onClick={onClick}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-sm transition ${
        active
          ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/90 dark:text-blue-300'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
      } disabled:cursor-not-allowed disabled:opacity-35`}
    >
      {children}
    </button>
  );
}

export function RichTextToolbar({ editor, docId, canEdit, onOpenImport }: RichTextToolbarProps) {
  const [exportOpen, setExportOpen] = useState(false);

  if (!editor) return null;

  const currentBlockValue = editor.isActive('heading', { level: 1 })
    ? 'h1'
    : editor.isActive('heading', { level: 2 })
      ? 'h2'
      : editor.isActive('heading', { level: 3 })
        ? 'h3'
        : 'p';

  const handleHeadingChange = (value: string) => {
    if (!canEdit) return;
    const chain = editor.chain().focus();
    if (value === 'p') chain.setParagraph().run();
    if (value === 'h1') chain.setHeading({ level: 1 }).run();
    if (value === 'h2') chain.setHeading({ level: 2 }).run();
    if (value === 'h3') chain.setHeading({ level: 3 }).run();
  };

  return (
    <div className="no-print sticky top-[57px] z-20 border-b border-slate-200/90 bg-white/90 px-4 py-1.5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-0.5">
          <ToolbarBtn
            title="Undo (Ctrl+Z)"
            disabled={!canEdit || !editor.can().undo()}
            onClick={() => editor.chain().focus().undo().run()}
          >
            <Undo2 className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            title="Redo (Ctrl+Y)"
            disabled={!canEdit || !editor.can().redo()}
            onClick={() => editor.chain().focus().redo().run()}
          >
            <Redo2 className="h-4 w-4" />
          </ToolbarBtn>

          <div className="mx-1.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />

          <select
            aria-label="Text style"
            disabled={!canEdit}
            value={currentBlockValue}
            onChange={(e) => handleHeadingChange(e.target.value)}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none hover:border-slate-300 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-slate-600"
          >
            <option value="p">Normal text</option>
            <option value="h1">Heading 1</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Heading 3</option>
          </select>

          <div className="mx-1.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />

          <ToolbarBtn
            title="Bold (Ctrl+B)"
            active={editor.isActive('bold')}
            disabled={!canEdit}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            title="Italic (Ctrl+I)"
            active={editor.isActive('italic')}
            disabled={!canEdit}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            title="Underline (Ctrl+U)"
            active={editor.isActive('underline')}
            disabled={!canEdit}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
          >
            <Underline className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            title="Strikethrough"
            active={editor.isActive('strike')}
            disabled={!canEdit}
            onClick={() => editor.chain().focus().toggleStrike().run()}
          >
            <Strikethrough className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            title="Inline Code"
            active={editor.isActive('code')}
            disabled={!canEdit}
            onClick={() => editor.chain().focus().toggleCode().run()}
          >
            <Code className="h-4 w-4" />
          </ToolbarBtn>

          <div className="mx-1.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />

          <ToolbarBtn
            title="Bulleted list"
            active={editor.isActive('bulletList')}
            disabled={!canEdit}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <List className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            title="Numbered list"
            active={editor.isActive('orderedList')}
            disabled={!canEdit}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            title="Quote"
            active={editor.isActive('blockquote')}
            disabled={!canEdit}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          >
            <Quote className="h-4 w-4" />
          </ToolbarBtn>
          <ToolbarBtn
            title="Clear formatting"
            disabled={!canEdit}
            onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
          >
            <RemoveFormatting className="h-4 w-4" />
          </ToolbarBtn>
        </div>

        <div className="flex items-center gap-1.5">
          {canEdit && (
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FileUp className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              Import File
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              Export
            </button>
            {exportOpen && (
              <div
                onMouseLeave={() => setExportOpen(false)}
                className="absolute right-0 z-30 mt-1 w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
              >
                <a
                  href={api.getExportUrl(docId, 'md')}
                  onClick={() => setExportOpen(false)}
                  className="block rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Markdown (.md)
                </a>
                <a
                  href={api.getExportUrl(docId, 'html')}
                  onClick={() => setExportOpen(false)}
                  className="block rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  HTML (.html)
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    window.print();
                  }}
                  className="block w-full rounded-lg px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Print / Save as PDF
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
