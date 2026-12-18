import { ChevronDown, LogOut, Moon, Sun, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../theme';
import type { User } from '../types';
import { Avatar } from './Avatar';

interface UserMenuProps {
  user: User;
  demoAccounts: User[];
  onSwitchDemo: (email: string) => Promise<void>;
  onLogout: () => Promise<void>;
}

export function UserMenu({ user, demoAccounts, onSwitchDemo, onLogout }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1.5 pr-3 text-sm font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        aria-label="Account menu"
      >
        <Avatar name={user.name} color={user.avatarColor} size="sm" />
        <span className="hidden max-w-[140px] truncate sm:inline">{user.name}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-100 px-3 py-2.5 dark:border-slate-800">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{user.name}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
          </div>

          {demoAccounts.length > 0 && (
            <div className="border-b border-slate-100 py-1.5 dark:border-slate-800">
              <p className="flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                <Users className="h-3 w-3" />
                Switch Demo Account
              </p>
              {demoAccounts.map((acc) => {
                const isCurrent = acc.id === user.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={isCurrent || switching}
                    onClick={async () => {
                      setSwitching(true);
                      try {
                        await onSwitchDemo(acc.email);
                        setOpen(false);
                      } finally {
                        setSwitching(false);
                      }
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-sm transition ${
                      isCurrent
                        ? 'bg-blue-50 font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Avatar name={acc.name} color={acc.avatarColor} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium">{acc.name}</div>
                      <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {acc.email}
                      </div>
                    </div>
                    {isCurrent && (
                      <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-900/70 dark:text-blue-200">
                        Active
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="border-b border-slate-100 py-1 dark:border-slate-800">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span className="flex items-center gap-2">
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-slate-500" />
                )}
                <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
              </span>
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                {theme}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={async () => {
              setOpen(false);
              await onLogout();
            }}
            className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
