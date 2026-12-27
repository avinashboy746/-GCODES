import { FormEvent, useState } from 'react';
import { ArrowLeft, LogOut, User } from 'lucide-react';
import type { MemberUser, SiteSettings } from '../../shared/types.ts';
import { memberApi } from '../lib/api.ts';

interface AuthPageProps {
  settings: SiteSettings;
  memberUser: MemberUser | null;
  memberToken: string | null;
  onAuthChange: (token: string | null, user: MemberUser | null) => void;
  onNavigate: (path: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function AuthPage({
  settings,
  memberUser,
  memberToken,
  onAuthChange,
  onNavigate,
  onToast,
}: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (memberUser) {
    return (
      <main className="mx-auto max-w-md px-4 sm:px-6 py-16">
        <div className="glass-panel rounded-3xl p-8 space-y-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FACC15]/15 text-[#FACC15]">
            <User className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold text-[#F4F5F7]">{memberUser.username}</h1>
            <p className="text-sm text-[#98A0B2]">{memberUser.email}</p>
          </div>
          <p className="text-xs text-[#7D8598]">
            Signed in as a community member since {new Date(memberUser.createdAt).toLocaleDateString()}.
          </p>
          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex w-full min-h-[44px] items-center justify-center rounded-xl bg-[#FACC15] px-4 text-sm font-semibold text-[#08090D] hover:bg-[#EAB308] transition-colors"
            >
              Browse Project Store
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await memberApi.logout(memberToken);
                } catch {
                  // clear client session regardless
                }
                onAuthChange(null, null);
                onToast('success', 'Signed out successfully.');
              }}
              className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/12 px-4 text-sm font-medium text-[#D1D6E2] hover:bg-white/[0.05] transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!settings.registrationEnabled) {
    return (
      <main className="mx-auto max-w-lg px-4 sm:px-6 py-20">
        <div className="glass-panel rounded-3xl p-8 text-center space-y-5">
          <h1 className="font-display text-2xl font-bold text-[#F4F5F7]">Public registration is disabled</h1>
          <p className="text-sm text-[#98A0B2] leading-relaxed">
            You do not need an account to explore, preview, or download any project on {settings.siteName}.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FACC15] px-6 py-2.5 text-sm font-semibold text-[#08090D] hover:bg-[#EAB308] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to Store
          </button>
        </div>
      </main>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await memberApi.register({ username, email, password });
        onAuthChange(res.token, res.user);
        onToast('success', `Welcome to ${settings.siteName}, ${res.user.username}!`);
      } else {
        const res = await memberApi.login({ identifier, password });
        onAuthChange(res.token, res.user);
        onToast('success', `Welcome back, ${res.user.username}!`);
      }
      onNavigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-md px-4 sm:px-6 py-14">
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-[#F4F5F7]">
            {mode === 'register' ? 'Create Member Account' : 'Member Sign In'}
          </h1>
          <p className="text-sm text-[#98A0B2]">
            {mode === 'register'
              ? `Join ${settings.siteName} community. Browsing projects remains open to everyone.`
              : `Sign in to your ${settings.siteName} member account.`}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#08090D]/80 p-1 border border-white/[0.06]">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
              mode === 'login' ? 'bg-[#FACC15] text-[#08090D]' : 'text-[#98A0B2] hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
              mode === 'register' ? 'bg-[#FACC15] text-[#08090D]' : 'text-[#98A0B2] hover:text-white'
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/35 bg-red-950/30 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' ? (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#C7CFDF]">Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="builder_01"
                  autoComplete="username"
                  className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#C7CFDF]">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                />
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#C7CFDF]">Username or Email</label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com"
                autoComplete="username"
                className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#C7CFDF]">Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full min-h-[44px] items-center justify-center rounded-xl bg-[#FACC15] px-4 text-sm font-semibold text-[#08090D] hover:bg-[#EAB308] disabled:opacity-60 transition-colors"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'register'
              ? 'Create Account'
              : 'Sign In'}
          </button>
        </form>
      </div>
    </main>
  );
}
