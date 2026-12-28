import { FormEvent, useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, LogOut, ShieldCheck, User } from 'lucide-react';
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
  const [ownerSetupRequired, setOwnerSetupRequired] = useState<boolean>(false);
  const [checkingOwner, setCheckingOwner] = useState<boolean>(true);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    memberApi
      .me(memberToken)
      .then((res) => {
        if (!active) return;
        setOwnerSetupRequired(res.ownerSetupRequired);
        if (res.ownerSetupRequired) {
          setMode('register');
        }
      })
      .catch(() => {
        if (!active) return;
        setOwnerSetupRequired(false);
      })
      .finally(() => {
        if (active) setCheckingOwner(false);
      });
    return () => {
      active = false;
    };
  }, [memberToken]);

  if (memberUser) {
    const isAdminOwner = memberUser.role === 'admin';
    return (
      <main className="mx-auto max-w-md px-4 sm:px-6 py-16">
        <div className="glass-panel rounded-3xl p-8 space-y-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FACC15]/15 text-[#FACC15]">
            {isAdminOwner ? <ShieldCheck className="w-7 h-7" /> : <User className="w-7 h-7" />}
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-[#F4F5F7]">{memberUser.username}</h1>
            <p className="text-sm text-[#98A0B2]">{memberUser.email}</p>
            {isAdminOwner && (
              <p className="text-xs font-semibold text-[#FACC15]">Admin Owner Account</p>
            )}
          </div>
          <p className="text-xs text-[#7D8598]">
            {isAdminOwner
              ? 'You have full access to manage projects, profile, registration, and visibility settings.'
              : `Signed in as a community member since ${new Date(memberUser.createdAt).toLocaleDateString()}.`}
          </p>
          <div className="space-y-2.5 pt-2">
            {isAdminOwner && (
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#FACC15] px-4 text-sm font-semibold text-[#08090D] hover:bg-[#EAB308] transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                Open Admin Panel
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className={`flex w-full min-h-[44px] items-center justify-center rounded-xl px-4 text-sm font-semibold transition-colors ${
                isAdminOwner
                  ? 'border border-white/15 text-[#F4F5F7] hover:bg-white/[0.06]'
                  : 'bg-[#FACC15] text-[#08090D] hover:bg-[#EAB308]'
              }`}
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

  if (checkingOwner) {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center text-[#98A0B2]">
        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3 text-[#FACC15]" />
        <p className="text-sm">Loading account portal...</p>
      </main>
    );
  }

  const allowRegister = ownerSetupRequired || settings.registrationEnabled;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'register' && allowRegister) {
        const res = await memberApi.register({ username, email, password });
        onAuthChange(res.token, res.user);
        if (res.user.role === 'admin') {
          onToast('success', `Welcome ${res.user.username}! Admin Panel access unlocked.`);
          onNavigate('/admin');
        } else {
          onToast('success', `Welcome to ${settings.siteName}, ${res.user.username}!`);
          onNavigate('/');
        }
      } else {
        const res = await memberApi.login({ identifier, password });
        onAuthChange(res.token, res.user);
        if (res.user.role === 'admin') {
          onToast('success', `Welcome back, ${res.user.username}! Admin Panel unlocked.`);
          onNavigate('/admin');
        } else {
          onToast('success', `Welcome back, ${res.user.username}!`);
          onNavigate('/');
        }
      }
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
            {ownerSetupRequired
              ? 'Register Admin Owner Account'
              : mode === 'register' && allowRegister
              ? 'Create Member Account'
              : 'Account Sign In'}
          </h1>
          <p className="text-sm text-[#98A0B2]">
            {ownerSetupRequired
              ? 'Register once to become the Admin Owner and unlock the full Admin Panel. Afterwards you can turn public registration and admin links ON or OFF.'
              : mode === 'register' && allowRegister
              ? `Join ${settings.siteName} community. Browsing projects remains open to everyone.`
              : `Sign in to your ${settings.siteName} account. Admin Owner can always sign in here even when registration is OFF.`}
          </p>
        </div>

        {ownerSetupRequired && (
          <div className="rounded-xl border border-[#FACC15]/35 bg-[#FACC15]/[0.08] px-4 py-3 text-xs leading-relaxed text-[#FDE68A]">
            First registered account automatically receives <strong>Admin Panel</strong> access. After this, only the Admin Owner can turn registration ON/OFF from <strong>/admin</strong>.
          </div>
        )}

        {allowRegister && (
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
        )}

        {!allowRegister && (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-xs text-[#98A0B2]">
            Public registration is currently <strong>OFF</strong>. Existing Admin Owner accounts can still sign in below.
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/35 bg-red-950/30 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && allowRegister ? (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#C7CFDF]">Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="tuzhicodes"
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
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                autoComplete={mode === 'register' && allowRegister ? 'new-password' : 'current-password'}
                className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#08090D]/80 pl-3.5 pr-11 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#8E96A8] hover:text-[#F4F5F7]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#FACC15] px-4 text-sm font-semibold text-[#08090D] hover:bg-[#EAB308] disabled:opacity-60 transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Please wait...
              </>
            ) : mode === 'register' && allowRegister ? (
              ownerSetupRequired ? 'Register & Open Admin Panel' : 'Create Account'
            ) : (
              'Sign In'
            )}
          </button>
        </form>
      </div>
    </main>
  );
}
