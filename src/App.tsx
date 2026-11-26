import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AcceptInviteView, SignInView } from './components/AuthPages';
import { LandingPage } from './components/LandingPage';
import { WorkspaceShell } from './components/WorkspaceShell';

type AppRoute = 'landing' | 'signin' | 'workspace';

const AppRouter: React.FC = () => {
  const { user, loading } = useAuth();
  const [isDark, setIsDark] = useState<boolean>(false);
  const [prefillEmail, setPrefillEmail] = useState<string>('');
  const [inviteToken, setInviteToken] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('invite');
  });
  const [route, setRoute] = useState<AppRoute>(() => {
    if (window.location.hash === '#/workspace') return 'workspace';
    if (window.location.hash === '#/signin') return 'signin';
    return 'landing';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  const navigate = (next: AppRoute) => {
    setRoute(next);
    if (next === 'landing') {
      window.history.replaceState(null, '', '/');
    } else {
      window.history.replaceState(null, '', `/#/${next}`);
    }
  };

  if (inviteToken) {
    return (
      <AcceptInviteView
        inviteToken={inviteToken}
        onSuccess={() => {
          setInviteToken(null);
          navigate('workspace');
        }}
        onCancel={() => {
          setInviteToken(null);
          navigate('landing');
        }}
      />
    );
  }

  if (route === 'signin') {
    if (!loading && user) {
      return (
        <WorkspaceShell
          isDark={isDark}
          onToggleTheme={() => setIsDark((p) => !p)}
          onBackToLanding={() => navigate('landing')}
        />
      );
    }
    return (
      <SignInView
        initialEmail={prefillEmail}
        onBackToLanding={() => navigate('landing')}
        onSuccess={() => navigate('workspace')}
      />
    );
  }

  if (route === 'workspace') {
    if (loading) {
      return (
        <div className="min-h-screen bg-[#F6F4EE] dark:bg-[#0B0C0E] flex items-center justify-center text-xs text-[#54676A] dark:text-[#9CAEB1]">
          Restoring encrypted workspace session...
        </div>
      );
    }
    if (!user) {
      return (
        <SignInView
          initialEmail={prefillEmail}
          onBackToLanding={() => navigate('landing')}
          onSuccess={() => navigate('workspace')}
        />
      );
    }
    return (
      <WorkspaceShell
        isDark={isDark}
        onToggleTheme={() => setIsDark((p) => !p)}
        onBackToLanding={() => navigate('landing')}
      />
    );
  }

  return (
    <LandingPage
      isDark={isDark}
      onToggleTheme={() => setIsDark((p) => !p)}
      onGoToSignIn={(email) => {
        if (email) setPrefillEmail(email);
        navigate('signin');
      }}
      onGoToWorkspace={() => navigate('workspace')}
    />
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
