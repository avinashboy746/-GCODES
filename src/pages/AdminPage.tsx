import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  Eye,
  EyeOff,
  FolderKanban,
  LayoutDashboard,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Star,
  Tags,
  Trash2,
  UserCircle,
} from 'lucide-react';
import type { AdminAuthStatus, AdminOverview, Category, DiscordProfile, Project, SiteSettings } from '../../shared/types.ts';
import { adminApi, ApiError } from '../lib/api.ts';
import { SmartImage } from '../components/SmartImage.tsx';
import { ImageUploadField } from '../components/admin/ImageUploadField.tsx';
import { ProfileEditorTab } from '../components/admin/ProfileEditorTab.tsx';
import { ProjectFormModal } from '../components/admin/ProjectFormModal.tsx';

type AdminTab = 'overview' | 'projects' | 'categories' | 'profile' | 'settings';

interface AdminPageProps {
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
  onStoreChanged: () => void;
  onNavigate: (path: string) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function AdminPage({
  adminToken,
  onAdminTokenChange,
  onStoreChanged,
  onNavigate,
  onToast,
}: AdminPageProps) {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Auth form fields
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState(false);
  const skipNextStatusCheckRef = useRef(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [settingsForm, setSettingsForm] = useState<SiteSettings | null>(null);
  const [profileForm, setProfileForm] = useState<DiscordProfile | null>(null);
  const [dataLoading, setDataLoading] = useState(false);

  // Projects tab state
  const [projectSearch, setProjectSearch] = useState('');
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState<Project | null>(null);
  const [deletingProject, setDeletingProject] = useState(false);

  // Categories tab state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryOrder, setNewCategoryOrder] = useState('0');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editCategoryName, setEditCategoryName] = useState('');
  const [editCategoryOrder, setEditCategoryOrder] = useState('0');
  const [confirmDeleteCategory, setConfirmDeleteCategory] = useState<Category | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);

  // Settings tab state
  const [savingSettings, setSavingSettings] = useState(false);

  const checkStatus = useCallback(async (token: string | null) => {
    setAuthLoading(true);
    try {
      const status = await adminApi.status(token);
      setAuthStatus(status);
      setStatusError(false);
      setAuthError(null);
      if (token && !status.authenticated) {
        onAdminTokenChange(null);
      }
    } catch (err) {
      setStatusError(true);
      setAuthStatus({ authenticated: false, username: null, setupRequired: false, envManaged: false });
      setAuthError(
        err instanceof Error
          ? `Unable to reach Admin API: ${err.message}`
          : 'Unable to reach Admin API. Check server logs.'
      );
    } finally {
      setAuthLoading(false);
    }
  }, [onAdminTokenChange]);

  useEffect(() => {
    if (skipNextStatusCheckRef.current) {
      skipNextStatusCheckRef.current = false;
      return;
    }
    checkStatus(adminToken);
  }, [adminToken, checkStatus]);

  const loadDashboardData = useCallback(async (token: string) => {
    setDataLoading(true);
    try {
      const [ov, projs, cats, sets, prof] = await Promise.all([
        adminApi.overview(token),
        adminApi.listProjects(token),
        adminApi.listCategories(token),
        adminApi.getSettings(token),
        adminApi.getProfile(token),
      ]);
      setOverview(ov);
      setProjects(projs);
      setCategories(cats);
      setSettingsForm(sets);
      setProfileForm(prof);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onAdminTokenChange(null);
        onToast('error', 'Admin session expired. Please sign in again.');
      } else {
        onToast('error', err instanceof Error ? err.message : 'Failed to load admin data.');
      }
    } finally {
      setDataLoading(false);
    }
  }, [onAdminTokenChange, onToast]);

  useEffect(() => {
    if (adminToken && authStatus?.authenticated) {
      loadDashboardData(adminToken);
    }
  }, [adminToken, authStatus?.authenticated, loadDashboardData]);

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q)
    );
  }, [projects, projectSearch]);

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (loginPassword !== setupConfirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await adminApi.setup({ username: loginUsername.trim(), password: loginPassword });
      skipNextStatusCheckRef.current = true;
      onAdminTokenChange(res.token);
      setAuthStatus({ authenticated: true, username: res.username, setupRequired: false, envManaged: false });
      setLoginPassword('');
      setSetupConfirmPassword('');
      onToast('success', 'Admin account created and signed in.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Setup failed.';
      if (err instanceof ApiError && err.status === 409) {
        await checkStatus(null);
      }
      setAuthError(message);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await adminApi.login({ username: loginUsername.trim(), password: loginPassword });
      skipNextStatusCheckRef.current = true;
      onAdminTokenChange(res.token);
      setAuthStatus({
        authenticated: true,
        username: res.username,
        setupRequired: false,
        envManaged: Boolean(authStatus?.envManaged),
      });
      setLoginPassword('');
      onToast('success', 'Signed in to OG STUDIO Admin.');
    } catch (err) {
      const baseMsg = err instanceof Error ? err.message : 'Sign in failed.';
      const message = err instanceof ApiError ? `${baseMsg} (HTTP ${err.status})` : baseMsg;
      if (err instanceof ApiError && err.status === 409) {
        await checkStatus(null);
      }
      setAuthError(message);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await adminApi.logout(adminToken);
    } catch {
      // clear local session regardless
    }
    onAdminTokenChange(null);
    setOverview(null);
    onToast('success', 'Signed out of admin dashboard.');
  };

  const handleToggleFeatured = async (project: Project) => {
    if (!adminToken) return;
    try {
      const updated = await adminApi.toggleFeatured(adminToken, project.id, !project.isFeatured);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      onStoreChanged();
      loadDashboardData(adminToken);
      onToast('success', updated.isFeatured ? 'Marked as featured.' : 'Removed from featured.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleConfirmDeleteProject = async () => {
    if (!adminToken || !confirmDeleteProject) return;
    setDeletingProject(true);
    try {
      await adminApi.deleteProject(adminToken, confirmDeleteProject.id);
      setConfirmDeleteProject(null);
      onStoreChanged();
      await loadDashboardData(adminToken);
      onToast('success', 'Project deleted.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeletingProject(false);
    }
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken || !newCategoryName.trim()) return;
    setSavingCategory(true);
    try {
      await adminApi.createCategory(adminToken, {
        name: newCategoryName.trim(),
        sortOrder: Number.parseInt(newCategoryOrder, 10) || 0,
      });
      setNewCategoryName('');
      setNewCategoryOrder('0');
      onStoreChanged();
      await loadDashboardData(adminToken);
      onToast('success', 'Category added.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create category.');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleSaveEditCategory = async (id: string) => {
    if (!adminToken || !editCategoryName.trim()) return;
    setSavingCategory(true);
    try {
      await adminApi.updateCategory(adminToken, id, {
        name: editCategoryName.trim(),
        sortOrder: Number.parseInt(editCategoryOrder, 10) || 0,
      });
      setEditingCategoryId(null);
      onStoreChanged();
      await loadDashboardData(adminToken);
      onToast('success', 'Category updated.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update category.');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleConfirmDeleteCategory = async () => {
    if (!adminToken || !confirmDeleteCategory) return;
    setSavingCategory(true);
    try {
      await adminApi.deleteCategory(adminToken, confirmDeleteCategory.id);
      setConfirmDeleteCategory(null);
      onStoreChanged();
      await loadDashboardData(adminToken);
      onToast('success', 'Category deleted.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to delete category.');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken || !settingsForm) return;
    setSavingSettings(true);
    try {
      const updated = await adminApi.updateSettings(adminToken, settingsForm);
      setSettingsForm(updated);
      onStoreChanged();
      await loadDashboardData(adminToken);
      onToast('success', 'Website settings saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleQuickRegistrationToggle = async () => {
    if (!adminToken || !settingsForm) return;
    const next = { ...settingsForm, registrationEnabled: !settingsForm.registrationEnabled };
    setSavingSettings(true);
    try {
      const updated = await adminApi.updateSettings(adminToken, next);
      setSettingsForm(updated);
      onStoreChanged();
      setOverview((prev) => (prev ? { ...prev, registrationEnabled: updated.registrationEnabled } : prev));
      onToast(
        'success',
        updated.registrationEnabled ? 'Public registration enabled.' : 'Public registration disabled.'
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update registration setting.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleQuickAdminLinkToggle = async () => {
    if (!adminToken || !settingsForm) return;
    const next = { ...settingsForm, showAdminLink: !settingsForm.showAdminLink };
    setSavingSettings(true);
    try {
      const updated = await adminApi.updateSettings(adminToken, next);
      setSettingsForm(updated);
      onStoreChanged();
      onToast(
        'success',
        updated.showAdminLink
          ? 'Admin Panel link is now visible in menu and footer.'
          : 'Admin Panel link is now hidden from visitors. Open /admin directly anytime.'
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update admin link visibility.');
    } finally {
      setSavingSettings(false);
    }
  };

  // Loading auth gate
  if (authLoading) {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center text-[#98A0B2]">
        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3 text-[#FACC15]" />
        <p className="text-sm">Verifying admin session...</p>
      </main>
    );
  }

  // First-Run Setup or Login Gate
  if (!adminToken || !authStatus?.authenticated) {
    const isSetup = Boolean(authStatus?.setupRequired);
    return (
      <main className="mx-auto max-w-md px-4 sm:px-6 py-14 sm:py-20">
        <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FACC15]/15 text-[#FACC15] shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-[#F4F5F7]">
                {isSetup ? 'Claim Admin Access' : 'Admin Sign In'}
              </h1>
              <p className="text-xs text-[#8E96A8]">
                {isSetup
                  ? 'First-run setup. Create your administrator account.'
                  : 'Protected workspace for managing OG STUDIO.'}
              </p>
            </div>
          </div>

          {isSetup && (
            <p className="text-xs leading-relaxed text-[#A8B0C2] rounded-xl border border-[#FACC15]/25 bg-[#FACC15]/[0.06] px-4 py-3">
              No admin account has been configured yet. Create one below (minimum 8-character password), or set <span className="font-mono text-[#F4F5F7]">ADMIN_USERNAME</span> and <span className="font-mono text-[#F4F5F7]">ADMIN_PASSWORD</span> in your hosting environment variables and redeploy.
            </p>
          )}

          {!isSetup && authStatus?.envManaged && (
            <p className="text-xs leading-relaxed text-[#A8B0C2] rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              Sign in with your <span className="font-mono text-[#F4F5F7]">ADMIN_USERNAME</span> (default: <span className="font-mono text-[#F4F5F7]">admin</span>) and <span className="font-mono text-[#F4F5F7]">ADMIN_PASSWORD</span>, or your registered Admin Owner account.
            </p>
          )}

          {authError && (
            <div className="rounded-xl border border-red-500/35 bg-red-950/30 px-4 py-3 text-sm text-red-200 space-y-2">
              <p>{authError}</p>
              {statusError && (
                <button
                  type="button"
                  onClick={() => checkStatus(null)}
                  className="inline-flex min-h-[34px] items-center rounded-lg border border-red-400/40 px-3 text-xs font-medium text-red-100 hover:bg-red-500/20 transition-colors"
                >
                  Retry Connection
                </button>
              )}
            </div>
          )}

          <form onSubmit={isSetup ? handleSetup : handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#D1D6E2]">Admin Username</label>
              <input
                type="text"
                required
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="admin"
                autoComplete="username"
                className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#D1D6E2]">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={isSetup ? 8 : 1}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder={isSetup ? 'Minimum 8 characters' : 'Enter password'}
                  autoComplete={isSetup ? 'new-password' : 'current-password'}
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

            {isSetup && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#D1D6E2]">Confirm Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={setupConfirmPassword}
                  onChange={(e) => setSetupConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  className="w-full min-h-[44px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#FACC15] px-4 text-sm font-semibold text-[#08090D] hover:bg-[#EAB308] disabled:opacity-60 transition-colors"
            >
              {authSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {isSetup ? 'Creating Account...' : 'Signing In...'}
                </>
              ) : isSetup ? (
                'Create Admin Account'
              ) : (
                'Sign In to Dashboard'
              )}
            </button>
          </form>

          <div className="space-y-3 pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => onNavigate('/auth')}
              className="flex w-full min-h-[42px] items-center justify-center rounded-xl border border-[#FACC15]/35 bg-[#FACC15]/[0.06] px-4 text-xs font-semibold text-[#FACC15] hover:bg-[#FACC15]/15 transition-colors"
            >
              Register / Sign In with Account (/auth)
            </button>
            <p className="text-center text-xs text-[#7D8598]">
              First registered account on /auth automatically unlocks full Admin Panel access.
            </p>
          </div>
        </div>
      </main>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'projects', label: 'Projects', icon: FolderKanban },
    { id: 'categories', label: 'Categories', icon: Tags },
    { id: 'profile', label: 'About Profile', icon: UserCircle },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      {/* Top Admin Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F5F7]">
            Admin Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-[#8E96A8] mt-1">
            Signed in as <span className="text-[#FACC15] font-medium">{authStatus.username}</span>
            {authStatus.envManaged ? ' · Managed by environment credentials' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setEditingProject(null);
              setProjectModalOpen(true);
            }}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#FACC15] px-4 text-xs sm:text-sm font-semibold text-[#08090D] hover:bg-[#EAB308] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Project
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-white/12 px-4 text-xs sm:text-sm font-medium text-[#D1D6E2] hover:bg-white/[0.06] transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Navigation + Content Split */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-6 lg:gap-8 items-start">
        {/* Sidebar / Mobile Scroll Tabs */}
        <nav
          className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0"
          aria-label="Admin sections"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex min-h-[42px] items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#FACC15]/15 text-[#FACC15] border border-[#FACC15]/30'
                    : 'text-[#9DA5B7] border border-transparent hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Active Panel */}
        <div className="min-w-0 space-y-6">
          {dataLoading && !overview && (
            <div className="py-12 text-center text-sm text-[#8E96A8]">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#FACC15]" />
              Loading dashboard...
            </div>
          )}

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && overview && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1219]/75 p-5">
                  <p className="text-xs text-[#8E96A8]">Total Projects</p>
                  <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#F4F5F7] tabular-nums">
                    {overview.totalProjects}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1219]/75 p-5">
                  <p className="text-xs text-[#8E96A8]">Featured</p>
                  <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#FACC15] tabular-nums">
                    {overview.featuredProjects}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1219]/75 p-5">
                  <p className="text-xs text-[#8E96A8]">Categories</p>
                  <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#F4F5F7] tabular-nums">
                    {overview.totalCategories}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1219]/75 p-5">
                  <p className="text-xs text-[#8E96A8]">Total Downloads</p>
                  <p className="mt-2 font-mono text-2xl sm:text-3xl font-semibold text-[#F4F5F7] tabular-nums">
                    {overview.totalDownloads}
                  </p>
                </div>
              </div>

              {/* Quick Access & Registration Switches */}
              {settingsForm && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0F1219]/75 p-5">
                    <div>
                      <h2 className="font-display text-base font-semibold text-[#F4F5F7]">
                        Show Admin Panel Link
                      </h2>
                      <p className="text-xs text-[#8E96A8] mt-1">
                        Currently <strong className={settingsForm.showAdminLink ? 'text-[#FACC15]' : 'text-[#C7CFDF]'}>{settingsForm.showAdminLink ? 'ON' : 'OFF'}</strong>. Direct access at <span className="font-mono text-[#D1D6E2]">/admin</span> always works.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settingsForm.showAdminLink}
                      disabled={savingSettings}
                      onClick={handleQuickAdminLinkToggle}
                      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors ${
                        settingsForm.showAdminLink ? 'bg-[#FACC15]' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`inline-block h-6 w-6 rounded-full bg-[#08090D] transition-transform ${
                          settingsForm.showAdminLink ? 'translate-x-7' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0F1219]/75 p-5">
                    <div>
                      <h2 className="font-display text-base font-semibold text-[#F4F5F7]">
                        Member Registration
                      </h2>
                      <p className="text-xs text-[#8E96A8] mt-1">
                        Currently <strong className={settingsForm.registrationEnabled ? 'text-[#FACC15]' : 'text-[#C7CFDF]'}>{settingsForm.registrationEnabled ? 'ON' : 'OFF'}</strong>. Public browsing always stays open.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settingsForm.registrationEnabled}
                      disabled={savingSettings}
                      onClick={handleQuickRegistrationToggle}
                      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors ${
                        settingsForm.registrationEnabled ? 'bg-[#FACC15]' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`inline-block h-6 w-6 rounded-full bg-[#08090D] transition-transform ${
                          settingsForm.registrationEnabled ? 'translate-x-7' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}

              {/* Recent Projects */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#0F1219]/75 overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
                  <h2 className="font-display text-base font-semibold text-[#F4F5F7]">Recent Projects</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('projects')}
                    className="text-xs font-medium text-[#FACC15] hover:underline"
                  >
                    Manage all
                  </button>
                </div>
                {overview.recentProjects.length === 0 ? (
                  <p className="p-6 text-sm text-[#8E96A8]">No projects published yet.</p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {overview.recentProjects.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-10 w-10 rounded-lg overflow-hidden border border-white/10 bg-[#08090D] shrink-0">
                            <SmartImage src={p.bannerUrl || p.logoUrl} alt={p.name} className="h-full w-full object-cover" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#F4F5F7] truncate">{p.name}</p>
                            <p className="text-xs text-[#8E96A8] tabular-nums truncate">
                              {p.categoryName} · {p.viewsCount} views · {p.downloadsCount} downloads
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProject(p);
                            setProjectModalOpen(true);
                          }}
                          className="shrink-0 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/12 px-3 text-xs font-medium text-[#D1D6E2] hover:border-[#FACC15]/50 hover:text-[#FACC15] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PROJECTS TAB */}
          {activeTab === 'projects' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 sm:max-w-sm">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7D8598]" />
                  <input
                    type="search"
                    value={projectSearch}
                    onChange={(e) => setProjectSearch(e.target.value)}
                    placeholder="Filter projects..."
                    className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#0F1219]/90 pl-10 pr-3 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                  />
                </div>
                <span className="text-xs text-[#8E96A8] tabular-nums">
                  {filteredProjects.length} {filteredProjects.length === 1 ? 'project' : 'projects'}
                </span>
              </div>

              {filteredProjects.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1219]/60 py-14 px-6 text-center space-y-4">
                  <p className="text-sm text-[#98A0B2]">No projects found.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProject(null);
                      setProjectModalOpen(true);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#FACC15] px-4 text-xs font-semibold text-[#08090D]"
                  >
                    <Plus className="w-4 h-4" />
                    Add First Project
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-white/[0.08] bg-[#0F1219]/75 overflow-hidden divide-y divide-white/[0.06]">
                  {filteredProjects.map((project) => (
                    <div
                      key={project.id}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="h-14 w-20 rounded-xl overflow-hidden border border-white/10 bg-[#08090D] shrink-0">
                          <SmartImage
                            src={project.bannerUrl || project.logoUrl}
                            alt={project.name}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-semibold text-[#F4F5F7] truncate">
                            {project.name}
                          </h3>
                          <p className="text-xs text-[#98A0B2] mt-0.5 tabular-nums">
                            {project.categoryName} · {project.viewsCount} views · {project.downloadsCount} downloads
                            {project.isFeatured ? ' · Featured' : ''}
                          </p>
                          <p className="text-xs text-[#7D8598] mt-1 line-clamp-1">
                            {project.shortDescription}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleFeatured(project)}
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                            project.isFeatured
                              ? 'border-[#FACC15]/45 bg-[#FACC15]/12 text-[#FACC15]'
                              : 'border-white/12 text-[#9DA5B7] hover:text-white'
                          }`}
                          title={project.isFeatured ? 'Remove from featured' : 'Mark as featured'}
                        >
                          <Star className={`w-3.5 h-3.5 ${project.isFeatured ? 'fill-[#FACC15]' : ''}`} />
                          {project.isFeatured ? 'Featured' : 'Feature'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate(`/projects/${project.slug}`)}
                          className="inline-flex min-h-[38px] w-9 items-center justify-center rounded-lg border border-white/12 text-[#A8B0C2] hover:text-white transition-colors"
                          aria-label={`View ${project.name}`}
                          title="Open live page"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProject(project);
                            setProjectModalOpen(true);
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 px-3 text-xs font-medium text-[#E5E9F0] hover:border-[#FACC15]/50 hover:text-[#FACC15] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProject(project)}
                          className="inline-flex min-h-[38px] w-9 items-center justify-center rounded-lg border border-red-500/25 text-red-300 hover:bg-red-500/15 transition-colors"
                          aria-label={`Delete ${project.name}`}
                          title="Delete project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* CATEGORIES TAB */}
          {activeTab === 'categories' && (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateCategory}
                className="rounded-2xl border border-white/[0.08] bg-[#0F1219]/75 p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
              >
                <div className="flex-1 space-y-1.5">
                  <label className="text-xs font-medium text-[#D1D6E2]">New Category Name</label>
                  <input
                    type="text"
                    required
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="e.g. Starter Kits"
                    className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                  />
                </div>
                <div className="sm:w-28 space-y-1.5">
                  <label className="text-xs font-medium text-[#D1D6E2]">Sort Order</label>
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    value={newCategoryOrder}
                    onChange={(e) => setNewCategoryOrder(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3 text-sm font-mono text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingCategory}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#FACC15] px-5 text-sm font-semibold text-[#08090D] hover:bg-[#EAB308] disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Add Category
                </button>
              </form>

              <div className="rounded-2xl border border-white/[0.08] bg-[#0F1219]/75 overflow-hidden divide-y divide-white/[0.06]">
                {categories.length === 0 ? (
                  <p className="p-6 text-sm text-[#8E96A8]">No categories created yet.</p>
                ) : (
                  categories.map((cat) => {
                    const isEditing = editingCategoryId === cat.id;
                    return (
                      <div
                        key={cat.id}
                        className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        {isEditing ? (
                          <div className="flex flex-col sm:flex-row flex-1 gap-2.5">
                            <input
                              type="text"
                              value={editCategoryName}
                              onChange={(e) => setEditCategoryName(e.target.value)}
                              className="flex-1 min-h-[40px] rounded-lg border border-[#FACC15]/40 bg-[#08090D] px-3 text-sm text-white focus:outline-none"
                            />
                            <input
                              type="number"
                              min={0}
                              max={9999}
                              value={editCategoryOrder}
                              onChange={(e) => setEditCategoryOrder(e.target.value)}
                              className="w-24 min-h-[40px] rounded-lg border border-white/15 bg-[#08090D] px-3 text-sm font-mono text-white tabular-nums"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={savingCategory}
                                onClick={() => handleSaveEditCategory(cat.id)}
                                className="min-h-[40px] rounded-lg bg-[#FACC15] px-4 text-xs font-semibold text-[#08090D]"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCategoryId(null)}
                                className="min-h-[40px] rounded-lg border border-white/12 px-3 text-xs text-[#C7CFDF]"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div>
                              <p className="text-sm font-semibold text-[#F4F5F7]">{cat.name}</p>
                              <p className="text-xs text-[#8E96A8] tabular-nums">
                                <span className="font-mono">{cat.slug}</span> · Order {cat.sortOrder} · {cat.projectCount ?? 0} projects
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCategoryId(cat.id);
                                  setEditCategoryName(cat.name);
                                  setEditCategoryOrder(String(cat.sortOrder));
                                }}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 px-3 text-xs font-medium text-[#E5E9F0] hover:border-[#FACC15]/50 hover:text-[#FACC15] transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Rename
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCategory(cat)}
                                className="inline-flex min-h-[38px] w-9 items-center justify-center rounded-lg border border-red-500/25 text-red-300 hover:bg-red-500/15 transition-colors"
                                aria-label={`Delete category ${cat.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* ABOUT / DISCORD PROFILE TAB */}
          {activeTab === 'profile' && profileForm && (
            <ProfileEditorTab
              profile={profileForm}
              token={adminToken}
              onChange={setProfileForm}
              onSaved={(saved) => {
                setProfileForm(saved);
                onStoreChanged();
              }}
              onPreview={() => onNavigate('/about')}
              onToast={onToast}
            />
          )}

          {/* SETTINGS TAB */}
          {activeTab === 'settings' && settingsForm && (
            <form
              onSubmit={handleSaveSettings}
              className="rounded-2xl border border-white/[0.08] bg-[#0F1219]/75 p-5 sm:p-7 space-y-6"
            >
              <div>
                <h2 className="font-display text-lg font-semibold text-[#F4F5F7]">
                  Website Branding & Settings
                </h2>
                <p className="text-xs text-[#8E96A8] mt-1">
                  Updates here immediately reflect on the public homepage, header, and footer.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#D1D6E2]">Website Name *</label>
                  <input
                    type="text"
                    required
                    value={settingsForm.siteName}
                    onChange={(e) => setSettingsForm({ ...settingsForm, siteName: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#D1D6E2]">Footer Branding Text *</label>
                  <input
                    type="text"
                    required
                    value={settingsForm.footerText}
                    onChange={(e) => setSettingsForm({ ...settingsForm, footerText: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#D1D6E2]">Site Tagline</label>
                <input
                  type="text"
                  value={settingsForm.siteTagline}
                  onChange={(e) => setSettingsForm({ ...settingsForm, siteTagline: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#D1D6E2]">Menu Drawer Footer Text</label>
                  <input
                    type="text"
                    value={settingsForm.drawerVersionText}
                    onChange={(e) => setSettingsForm({ ...settingsForm, drawerVersionText: e.target.value })}
                    placeholder="OG STUDIO v1.0"
                    className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#D1D6E2]">Contact Email</label>
                  <input
                    type="email"
                    value={settingsForm.contactEmail}
                    onChange={(e) => setSettingsForm({ ...settingsForm, contactEmail: e.target.value })}
                    placeholder="hello@ogcodes.dev"
                    className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#D1D6E2]">Discord URL</label>
                  <input
                    type="url"
                    value={settingsForm.discordUrl}
                    onChange={(e) => setSettingsForm({ ...settingsForm, discordUrl: e.target.value })}
                    placeholder="https://discord.com/..."
                    className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3 text-xs font-mono text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#D1D6E2]">YouTube URL</label>
                  <input
                    type="url"
                    value={settingsForm.youtubeUrl}
                    onChange={(e) => setSettingsForm({ ...settingsForm, youtubeUrl: e.target.value })}
                    placeholder="https://youtube.com/..."
                    className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3 text-xs font-mono text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#D1D6E2]">GitHub URL</label>
                  <input
                    type="url"
                    value={settingsForm.githubUrl}
                    onChange={(e) => setSettingsForm({ ...settingsForm, githubUrl: e.target.value })}
                    placeholder="https://github.com/..."
                    className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3 text-xs font-mono text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-5 pt-4 border-t border-white/[0.08]">
                <ImageUploadField
                  label="Website Logo"
                  helperText="Square logo mark shown in header and footer."
                  value={settingsForm.siteLogo}
                  token={adminToken}
                  aspectClass="aspect-square"
                  onChange={(url) => setSettingsForm({ ...settingsForm, siteLogo: url })}
                  onError={(msg) => onToast('error', msg)}
                />
                <ImageUploadField
                  label="Homepage Hero Banner"
                  helperText="Wide 16:9 artwork displayed behind the homepage welcome heading."
                  value={settingsForm.heroBanner}
                  token={adminToken}
                  aspectClass="aspect-[16/9]"
                  onChange={(url) => setSettingsForm({ ...settingsForm, heroBanner: url })}
                  onError={(msg) => onToast('error', msg)}
                />
              </div>

              <div className="space-y-4 pt-4 border-t border-white/[0.08]">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#D1D6E2]">Hero Heading *</label>
                  <input
                    type="text"
                    required
                    value={settingsForm.heroHeading}
                    onChange={(e) => setSettingsForm({ ...settingsForm, heroHeading: e.target.value })}
                    className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#D1D6E2]">Hero Subtitle</label>
                  <textarea
                    rows={3}
                    value={settingsForm.heroSubtitle}
                    onChange={(e) => setSettingsForm({ ...settingsForm, heroSubtitle: e.target.value })}
                    className="w-full rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 py-2.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                  />
                </div>
              </div>

              {/* Visibility & Registration Switches */}
              <div className="pt-4 border-t border-white/[0.08] space-y-3">
                <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#08090D]/60 p-4">
                  <div>
                    <p className="text-sm font-semibold text-[#F4F5F7]">
                      Show Admin Panel Link (ON / OFF)
                    </p>
                    <p className="text-xs text-[#8E96A8] mt-0.5">
                      When OFF, the Admin Panel button is hidden from the public menu drawer and footer. You can still open <span className="font-mono text-[#D1D6E2]">/admin</span> directly anytime.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settingsForm.showAdminLink}
                    onClick={() =>
                      setSettingsForm({
                        ...settingsForm,
                        showAdminLink: !settingsForm.showAdminLink,
                      })
                    }
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                      settingsForm.showAdminLink ? 'bg-[#FACC15]' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-[#08090D] transition-transform ${
                        settingsForm.showAdminLink ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#08090D]/60 p-4">
                  <div>
                    <p className="text-sm font-semibold text-[#F4F5F7]">
                      Public Member Registration (ON / OFF)
                    </p>
                    <p className="text-xs text-[#8E96A8] mt-0.5">
                      When OFF, public registration and member sign-in are completely disabled. Admin login and public browsing are unaffected.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settingsForm.registrationEnabled}
                    onClick={() =>
                      setSettingsForm({
                        ...settingsForm,
                        registrationEnabled: !settingsForm.registrationEnabled,
                      })
                    }
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                      settingsForm.registrationEnabled ? 'bg-[#FACC15]' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-[#08090D] transition-transform ${
                        settingsForm.registrationEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#FACC15] px-7 text-sm font-semibold text-[#08090D] hover:bg-[#EAB308] disabled:opacity-60 transition-colors"
                >
                  {savingSettings ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving Settings...
                    </>
                  ) : (
                    'Save Settings'
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Add / Edit Project Modal */}
      <ProjectFormModal
        open={projectModalOpen}
        project={editingProject}
        categories={categories}
        token={adminToken}
        onClose={() => setProjectModalOpen(false)}
        onSaved={() => {
          onStoreChanged();
          loadDashboardData(adminToken);
        }}
        onToast={onToast}
      />

      {/* Delete Project Confirmation Modal */}
      {confirmDeleteProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm project deletion"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#0F1219] p-6 space-y-5 shadow-2xl">
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-bold text-[#F4F5F7]">Delete Project?</h2>
              <p className="text-sm text-[#98A0B2]">
                Are you sure you want to permanently delete <strong className="text-white">{confirmDeleteProject.name}</strong>? This action cannot be undone.
              </p>
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingProject}
                onClick={() => setConfirmDeleteProject(null)}
                className="min-h-[40px] rounded-xl border border-white/12 px-4 text-sm text-[#D1D6E2] hover:bg-white/[0.05]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingProject}
                onClick={handleConfirmDeleteProject}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-60"
              >
                {deletingProject && <Loader2 className="w-4 h-4 animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Category Confirmation Modal */}
      {confirmDeleteCategory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm category deletion"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#0F1219] p-6 space-y-5 shadow-2xl">
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-bold text-[#F4F5F7]">Delete Category?</h2>
              <p className="text-sm text-[#98A0B2]">
                Delete <strong className="text-white">{confirmDeleteCategory.name}</strong>?{' '}
                {(confirmDeleteCategory.projectCount ?? 0) > 0
                  ? `${confirmDeleteCategory.projectCount} linked projects will become Uncategorized until reassigned.`
                  : 'No projects are currently assigned to this category.'}
              </p>
            </div>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                disabled={savingCategory}
                onClick={() => setConfirmDeleteCategory(null)}
                className="min-h-[40px] rounded-xl border border-white/12 px-4 text-sm text-[#D1D6E2] hover:bg-white/[0.05]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingCategory}
                onClick={handleConfirmDeleteCategory}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-60"
              >
                {savingCategory && <Loader2 className="w-4 h-4 animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
