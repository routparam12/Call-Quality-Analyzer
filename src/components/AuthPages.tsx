import React, { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Lock,
  Shield,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

const PILOT_ACCOUNTS = [
  { role: 'Admin', email: 'admin@bankqa.local', pw: 'PilotAdmin123!', note: 'Users, invites, projects, audit logs (no review work)' },
  { role: 'QA Lead', email: 'lead@bankqa.local', pw: 'PilotLead123!', note: 'Upload batches, specs, assign reviews, audio play' },
  { role: 'QA Reviewer', email: 'reviewer@bankqa.local', pw: 'PilotReview123!', note: 'Cards Support only · Play audio & override verdicts' },
  { role: 'Analyst', email: 'analyst@bankqa.local', pw: 'PilotAnalyst123!', note: 'Read-only dashboards & audited CSV exports' },
  { role: 'Auditor', email: 'auditor@bankqa.local', pw: 'PilotAuditor123!', note: 'Read-only audit logs & review history' },
];

export const SignInView: React.FC<{
  initialEmail?: string;
  onBackToLanding: () => void;
  onSuccess: () => void;
}> = ({ initialEmail = '', onBackToLanding, onSuccess }) => {
  const { login, providerInfo } = useAuth();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [showMfaInput, setShowMfaInput] = useState(false);
  const [showSandbox, setShowSandbox] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ssoMessage, setSsoMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password, showMfaInput ? totpCode : undefined);
      onSuccess();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (msg === 'MFA_REQUIRED') {
        setShowMfaInput(true);
        setError('Enter the 6-digit authenticator code for your account.');
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSsoClick = async () => {
    setSsoMessage(null);
    try {
      const res = await fetch('/api/auth/sso/authorize');
      const data = await res.json();
      if (res.ok && data.authorize_url) {
        window.location.href = data.authorize_url;
      } else {
        setSsoMessage(data.detail || 'OIDC SSO is ready behind AuthProvider; configure Entra ID / Okta env vars to activate.');
      }
    } catch {
      setSsoMessage('Unable to reach SSO configuration endpoint.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7F4] dark:bg-[#0B140E] text-[#11191A] dark:text-[#F3F2EC] flex flex-col justify-center px-4 py-10">
      <div className="max-w-md w-full mx-auto space-y-6">
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#54676A] dark:text-[#9CAEB1] hover:text-[#17311E] dark:hover:text-[#D1F470]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to KoralQA overview
        </button>

        <div className="rounded-2xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-7 shadow-sm space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#17311E]/8 dark:bg-[#D1F470]/12 text-[#17311E] dark:text-[#D1F470] text-[11px] font-semibold">
              <Shield className="w-3.5 h-3.5" />
              Admin-Provisioned Workspace · No Public Signup
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight">Sign in to KoralQA</h1>
            <p className="text-xs text-[#54676A] dark:text-[#9CAEB1]">
              Access project-scoped call queues, QA reviews, and compliance audit logs.
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {ssoMessage && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
              {ssoMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1.5">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@bank.com"
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12 focus:outline-none focus:border-[#17311E] dark:focus:border-[#D1F470]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12 focus:outline-none focus:border-[#17311E] dark:focus:border-[#D1F470]"
              />
            </div>

            {showMfaInput && (
              <div>
                <label className="block text-xs font-medium mb-1.5">Authenticator TOTP Code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full px-3.5 py-2.5 rounded-lg font-mono text-sm bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12 focus:outline-none focus:border-[#17311E] dark:focus:border-[#D1F470]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg text-sm font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E] hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {submitting ? 'Authenticating...' : 'Sign In'}
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#17311E]/10 dark:border-white/10" />
            <span className="px-3 text-[11px] uppercase tracking-wider text-[#54676A] dark:text-[#8E9EA1]">
              Enterprise SSO
            </span>
            <div className="flex-grow border-t border-[#17311E]/10 dark:border-white/10" />
          </div>

          <button
            type="button"
            onClick={handleSsoClick}
            className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold border border-[#17311E]/20 dark:border-white/15 flex items-center justify-center gap-2 hover:border-[#17311E] dark:hover:border-[#D1F470] transition-colors"
          >
            <Building2 className="w-4 h-4" />
            {providerInfo?.sso_label || 'Sign in with Microsoft Entra ID / Okta'}
          </button>

          <div className="pt-2 border-t border-[#17311E]/10 dark:border-white/10">
            <button
              type="button"
              onClick={() => setShowSandbox((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-medium text-[#54676A] dark:text-[#9CAEB1] hover:text-[#17311E] dark:hover:text-[#D1F470]"
            >
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                Pilot Role Sandbox Credentials
              </span>
              {showSandbox ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showSandbox && (
              <div className="mt-3 space-y-1.5">
                {PILOT_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pw);
                      setError(null);
                    }}
                    className="w-full text-left p-2.5 rounded-lg bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/10 dark:border-white/10 hover:border-[#17311E] dark:hover:border-[#D1F470] transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{acc.role}</span>
                      <span className="text-[11px] font-mono text-[#54676A] dark:text-[#8E9EA1]">{acc.email}</span>
                    </div>
                    <div className="text-[11px] text-[#54676A] dark:text-[#8E9EA1] mt-0.5">{acc.note}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const AcceptInviteView: React.FC<{
  inviteToken: string;
  onSuccess: () => void;
  onCancel: () => void;
}> = ({ inviteToken, onSuccess, onCancel }) => {
  const { acceptInvite } = useAuth();
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 10) {
      setError('Password must be at least 10 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await acceptInvite(inviteToken, password, fullName || undefined);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept invite.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7F4] dark:bg-[#0B140E] text-[#11191A] dark:text-[#F3F2EC] flex flex-col justify-center px-4 py-10">
      <div className="max-w-md w-full mx-auto rounded-2xl border border-[#17311E]/12 dark:border-white/10 bg-white dark:bg-[#101E15] p-7 space-y-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] dark:text-[#34D399]">
            <Lock className="w-3.5 h-3.5" />
            One-Time Workspace Invitation
          </div>
          <h1 className="font-display text-2xl font-bold">Activate your KoralQA account</h1>
          <p className="text-xs text-[#54676A] dark:text-[#9CAEB1]">
            Set your password to join your assigned project workspace.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name (optional override)</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Leave blank to keep invited name"
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">New Password (min 10 chars)</label>
            <input
              type="password"
              required
              minLength={10}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Confirm Password</label>
            <input
              type="password"
              required
              minLength={10}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[#F4F7F4] dark:bg-[#0B140E] border border-[#17311E]/15 dark:border-white/12"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold bg-[#17311E] text-white dark:bg-[#D1F470] dark:text-[#0B140E]"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'Activating...' : 'Activate & Sign In'}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 rounded-lg text-xs font-semibold border border-[#17311E]/15 dark:border-white/15"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
