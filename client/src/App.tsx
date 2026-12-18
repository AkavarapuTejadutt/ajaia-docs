import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api';
import { AuthPage } from './components/AuthPage';
import { DashboardPage } from './components/DashboardPage';
import { EditorPage } from './components/EditorPage';
import { ToastProvider } from './components/Toast';
import { ThemeProvider } from './theme';
import type { User } from './types';

function AppRoutes() {
  const [user, setUser] = useState<User | null>(null);
  const [demoAccounts, setDemoAccounts] = useState<User[]>([]);
  const [initializing, setInitializing] = useState(true);

  const bootstrap = useCallback(async () => {
    try {
      const [meRes, demoRes] = await Promise.allSettled([api.getMe(), api.getDemoAccounts()]);
      if (meRes.status === 'fulfilled') {
        setUser(meRes.value.user);
      } else {
        setUser(null);
      }
      if (demoRes.status === 'fulfilled') {
        setDemoAccounts(demoRes.value.accounts);
      }
    } finally {
      setInitializing(false);
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const handleSwitchDemo = async (email: string) => {
    const res = await api.demoLogin(email);
    setUser(res.user);
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
  };

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
      </div>
    );
  }

  if (!user) {
    return <AuthPage demoAccounts={demoAccounts} onAuthenticated={setUser} />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={
            <DashboardPage
              user={user}
              demoAccounts={demoAccounts}
              onSwitchDemo={handleSwitchDemo}
              onLogout={handleLogout}
            />
          }
        />
        <Route
          path="/docs/:id"
          element={
            <EditorPage
              user={user}
              demoAccounts={demoAccounts}
              onSwitchDemo={handleSwitchDemo}
              onLogout={handleLogout}
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
