import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import { ThemeProvider } from '../theme';
import type { DocumentListItem, User } from '../types';
import { DashboardPage } from './DashboardPage';
import { ImportModal } from './ImportModal';
import { ToastProvider } from './Toast';

const alice: User = {
  id: 'user-alice',
  email: 'alice@ajaia.dev',
  name: 'Alice Chen',
  avatarColor: '#2563EB',
};

const bob: User = {
  id: 'user-bob',
  email: 'bob@ajaia.dev',
  name: 'Bob Patel',
  avatarColor: '#059669',
};

const mockDocs: DocumentListItem[] = [
  {
    id: 'doc-1',
    title: 'Alice Roadmap',
    excerpt: 'Planning doc',
    owner: alice,
    accessRole: 'owner',
    collaboratorCount: 1,
    wordCount: 42,
    lastEditedByName: 'Alice Chen',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'doc-2',
    title: 'Bob Architecture RFC',
    excerpt: 'Shared RFC',
    owner: bob,
    accessRole: 'editor',
    collaboratorCount: 1,
    wordCount: 120,
    lastEditedByName: 'Bob Patel',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.spyOn(api, 'listDocs').mockResolvedValue({ documents: mockDocs });
  });

  it('distinguishes owned vs shared documents, filters by scope, and toggles dark mode', async () => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter>
            <DashboardPage
              user={alice}
              demoAccounts={[alice, bob]}
              onSwitchDemo={vi.fn()}
              onLogout={vi.fn()}
            />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Alice Roadmap')).toBeInTheDocument();
      expect(screen.getByText('Bob Architecture RFC')).toBeInTheDocument();
    });

    expect(screen.getByText('Owned by me')).toBeInTheDocument();
    expect(screen.getByText('Shared · Editor')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Shared with me/i }));
    expect(screen.queryByText('Alice Roadmap')).not.toBeInTheDocument();
    expect(screen.getByText('Bob Architecture RFC')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Switch to dark mode/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('ajaia-theme')).toBe('dark');
  });
});

describe('ImportModal', () => {
  it('validates unsupported file extensions before upload', () => {
    const onClose = vi.fn();
    const onImported = vi.fn();
    const { container } = render(
      <ImportModal open={true} onClose={onClose} onImported={onImported} />,
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const invalidFile = new File(['bad'], 'image.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [invalidFile] } });

    expect(
      screen.getByText(/Unsupported file type\. Please choose a \.txt, \.md, or \.docx file\./i),
    ).toBeInTheDocument();
  });
});
