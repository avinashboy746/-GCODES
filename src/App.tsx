import { useCallback, useEffect, useState } from 'react';
import type { Category, DiscordProfile, MemberUser, Project, SiteSettings } from '../shared/types.ts';
import { publicApi } from './lib/api.ts';
import { Footer } from './components/Footer.tsx';
import { Navbar } from './components/Navbar.tsx';
import { ToastContainer } from './components/Toast.tsx';
import type { ToastItem } from './components/Toast.tsx';
import { AboutPage } from './pages/AboutPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ProjectDetailPage } from './pages/ProjectDetailPage.tsx';

const DEFAULT_SETTINGS: SiteSettings = {
  siteName: 'OG STUDIO',
  siteTagline: 'Curated digital projects, starter kits, and developer tools built for speed.',
  siteLogo: '/src/assets/images/og_studio_mascot_1798365335492.jpg',
  heroBanner: '/src/assets/images/og_hero_banner_1798365331672.jpg',
  heroHeading: 'Digital projects built to ship.',
  heroSubtitle:
    'Explore polished web apps, UI systems, mobile templates, and automation engines crafted by ØG CODES.',
  footerText: 'MADE BY ØG CODES',
  drawerVersionText: 'OG STUDIO v1.0',
  discordUrl: '',
  youtubeUrl: '',
  githubUrl: '',
  contactEmail: '',
  showAdminLink: true,
  registrationEnabled: false,
};

const DEFAULT_PROFILE: DiscordProfile = {
  name: 'ØG CODES',
  username: 'ogcodes',
  nickname: 'OG STUDIO',
  avatar: '/src/assets/images/og_studio_mascot_1798365335492.jpg',
  banner: '/src/assets/images/og_hero_banner_1798365331672.jpg',
  statusType: 'dnd',
  statusText: 'Building clean projects & tools for the community.',
  colorA: '#FACC15',
  colorB: '#5865F2',
  about: 'Creator behind OG STUDIO. Update this profile card anytime from the Admin Panel.',
  footer: 'MADE BY ØG CODES',
  decorationFile: 'matrix-frame',
  badges: [],
  buttons: [],
};

function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(() =>
    normalizePath(window.location.pathname)
  );
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = window.localStorage.getItem('og_studio_theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [profile, setProfile] = useState<DiscordProfile>(DEFAULT_PROFILE);
  const [categories, setCategories] = useState<Category[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Auth tokens stay strictly in JS/React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [memberToken, setMemberToken] = useState<string | null>(null);
  const [memberUser, setMemberUser] = useState<MemberUser | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('og_studio_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const pushToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadStoreData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [loadedSettings, loadedProfile, loadedCategories, loadedProjects] = await Promise.all([
        publicApi.getSettings(),
        publicApi.getProfile(),
        publicApi.getCategories(),
        publicApi.getProjects({ sort: 'featured' }),
      ]);
      setSettings(loadedSettings);
      setProfile(loadedProfile);
      setCategories(loadedCategories);
      setProjects(loadedProjects);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load store catalog. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStoreData();
  }, [loadStoreData]);

  useEffect(() => {
    document.title =
      currentPath === '/about'
        ? `About · ${settings.siteName}`
        : `${settings.siteName} – Ultimate Project Store`;
  }, [settings.siteName, currentPath]);

  useEffect(() => {
    const onPopState = () => setCurrentPath(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((path: string) => {
    const normalized = normalizePath(path);
    if (window.location.pathname !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setCurrentPath(normalized);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleDownloadProject = useCallback((project: Project) => {
    publicApi
      .recordDownload(project.slug)
      .then((res) => {
        setProjects((prev) =>
          prev.map((item) =>
            item.id === project.id ? { ...item, downloadsCount: res.downloadsCount } : item
          )
        );
      })
      .catch(() => {
        // Keep user download flow uninterrupted
      });
  }, []);

  const handleMemberAuthChange = useCallback(
    (token: string | null, user: MemberUser | null) => {
      if (!token) {
        setAdminToken((prev) => (prev && prev === memberToken ? null : prev));
      } else if (user?.role === 'admin') {
        setAdminToken(token);
      }
      setMemberToken(token);
      setMemberUser(user);
    },
    [memberToken]
  );

  const handleAdminTokenChange = useCallback(
    (nextToken: string | null) => {
      if (!nextToken && adminToken && adminToken === memberToken) {
        setMemberToken(null);
        setMemberUser(null);
      }
      setAdminToken(nextToken);
    },
    [adminToken, memberToken]
  );

  const projectRouteMatch = currentPath.match(/^\/projects\/([^/]+)$/);
  const projectSlug = projectRouteMatch ? decodeURIComponent(projectRouteMatch[1]) : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f5f7] dark:bg-[#08090D] text-slate-900 dark:text-[#F4F5F7] transition-colors">
      <Navbar
        settings={settings}
        currentPath={currentPath}
        theme={theme}
        searchQuery={searchQuery}
        memberUser={memberUser}
        onToggleTheme={toggleTheme}
        onSearchChange={setSearchQuery}
        onNavigate={navigate}
      />

      <div className="flex-1">
        {currentPath === '/admin' ? (
          adminToken ? (
            <AdminPage
              adminToken={adminToken}
              onAdminTokenChange={handleAdminTokenChange}
              onStoreChanged={loadStoreData}
              onNavigate={navigate}
              onToast={pushToast}
            />
          ) : (
            <AuthPage
              settings={settings}
              memberUser={memberUser}
              memberToken={memberToken}
              onAuthChange={handleMemberAuthChange}
              onNavigate={navigate}
              onToast={pushToast}
            />
          )
        ) : currentPath === '/about' ? (
          <AboutPage
            profile={profile}
            loading={loading}
            onBack={() => navigate('/')}
          />
        ) : currentPath === '/auth' ? (
          <AuthPage
            settings={settings}
            memberUser={memberUser}
            memberToken={memberToken}
            onAuthChange={handleMemberAuthChange}
            onNavigate={navigate}
            onToast={pushToast}
          />
        ) : projectSlug ? (
          <ProjectDetailPage
            slug={projectSlug}
            onBack={() => navigate('/')}
            onOpenProject={(slug) => navigate(`/projects/${encodeURIComponent(slug)}`)}
            onDownloadProject={handleDownloadProject}
          />
        ) : (
          <HomePage
            settings={settings}
            categories={categories}
            projects={projects}
            searchQuery={searchQuery}
            loading={loading}
            error={error}
            onClearSearch={() => setSearchQuery('')}
            onRetry={loadStoreData}
            onOpenProject={(slug) => navigate(`/projects/${encodeURIComponent(slug)}`)}
          />
        )}
      </div>

      <Footer settings={settings} onNavigate={navigate} />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
