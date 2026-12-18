import path from 'node:path';
import mammoth from 'mammoth';
import { marked } from 'marked';
import { sanitizeDocumentHtml } from './sanitize.js';

export class FileImportError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'FileImportError';
    this.statusCode = statusCode;
  }
}

export interface ImportedFileResult {
  title: string;
  contentHtml: string;
  sourceExtension: '.txt' | '.md' | '.docx';
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function plainTextToHtml(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return '<p></p>';

  return normalized
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block.split('\n').map(escapeHtml).join('<br>');
      return `<p>${lines}</p>`;
    })
    .join('');
}

export async function parseUploadedDocument(
  originalName: string,
  buffer: Buffer,
): Promise<ImportedFileResult> {
  const ext = path.extname(originalName).toLowerCase();
  const baseTitle = path.basename(originalName, ext).trim() || 'Imported Document';

  if (ext !== '.txt' && ext !== '.md' && ext !== '.docx') {
    throw new FileImportError(
      `Unsupported file type "${ext || 'unknown'}". Supported formats are .txt, .md, and .docx.`,
      415,
    );
  }

  if (buffer.length === 0) {
    throw new FileImportError('Uploaded file is empty.', 400);
  }

  if (ext === '.txt') {
    const text = buffer.toString('utf8');
    return {
      title: baseTitle,
      contentHtml: sanitizeDocumentHtml(plainTextToHtml(text)),
      sourceExtension: '.txt',
    };
  }

  if (ext === '.md') {
    const markdown = buffer.toString('utf8');
    const rendered = await marked.parse(markdown, { gfm: true, breaks: false });
    return {
      title: baseTitle,
      contentHtml: sanitizeDocumentHtml(rendered),
      sourceExtension: '.md',
    };
  }

  // .docx
  try {
    const result = await mammoth.convertToHtml({ buffer });
    return {
      title: baseTitle,
      contentHtml: sanitizeDocumentHtml(result.value),
      sourceExtension: '.docx',
    };
  } catch {
    throw new FileImportError(
      'Could not parse .docx file. Please verify it is a valid Word (.docx) document.',
      400,
    );
  }
}
