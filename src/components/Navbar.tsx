import { useEffect, useRef, useState } from 'react';
import { Home, Info, Moon, Search, ShieldCheck, Sun, User, X } from 'lucide-react';
import type { MemberUser, SiteSettings } from '../../shared/types.ts';

interface NavbarProps {
  settings: SiteSettings;
  currentPath: string;
  theme: 'dark' | 'light';
  searchQuery: string;
  memberUser: MemberUser | null;
  onToggleTheme: () => void;
  onSearchChange: (q: string) => void;
  onNavigate: (path: string) => void;
}

export function Navbar({
  settings,
  currentPath,
  theme,
  searchQuery,
  memberUser,
  onToggleTheme,
  onSearchChange,
  onNavigate,
}: NavbarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSearchInput = (val: string) => {
    onSearchChange(val);
    if (currentPath !== '/') {
      onNavigate('/');
    }
  };

  const navigateAndClose = (path: string) => {
    setDrawerOpen(false);
    onNavigate(path);
  };

  return (
    <>
      {/* Floating minimal top bar matching reference screenshot */}
      <header className="sticky top-0 z-40 px-3 sm:px-6 pt-3 pb-2 pointer-events-none">
        <div className="pointer-events-auto mx-auto flex h-13 max-w-6xl items-center justify-between gap-4 rounded-2xl border border-slate-200/90 dark:border-white/[0.09] bg-white/90 dark:bg-[#141418]/88 px-3 sm:px-5 shadow-lg shadow-slate-900/5 dark:shadow-black/45 backdrop-blur-xl transition-colors">
          {/* Left: Search icon button */}
          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-700 dark:text-[#E5E7EB] hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors shrink-0"
            aria-label="Search projects"
          >
            <Search className="w-[18px] h-[18px]" strokeWidth={1.8} />
          </button>

          {/* Center: Dynamic site name (editable in Admin Panel) */}
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-[#F4F5F7] hover:text-amber-600 dark:hover:text-[#FACC15] transition-colors whitespace-nowrap truncate max-w-[200px] sm:max-w-xs"
          >
            {settings.siteName}
          </button>

          {/* Right: Two-line minimalist menu button */}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex h-10 w-10 flex-col items-end justify-center gap-[5px] rounded-xl px-2.5 text-slate-700 dark:text-[#E5E7EB] hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors shrink-0"
            aria-label="Open menu"
            aria-expanded={drawerOpen}
          >
            <span className="block h-[1.8px] w-5 rounded-full bg-current" />
            <span className="block h-[1.8px] w-3.5 rounded-full bg-current" />
          </button>
        </div>

        {/* Expandable Search Bar */}
        {searchOpen && (
          <div className="pointer-events-auto mx-auto mt-2 max-w-2xl rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white/95 dark:bg-[#141418]/95 p-2 shadow-xl backdrop-blur-xl">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 w-4 h-4 text-slate-400 dark:text-[#8E96A8]" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => handleSearchInput(e.target.value)}
                placeholder={`Search ${settings.siteName} projects...`}
                className="w-full min-h-[42px] rounded-xl bg-transparent pl-9 pr-10 text-sm text-slate-900 dark:text-[#F4F5F7] placeholder:text-slate-400 dark:placeholder:text-[#7D8598] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (searchQuery) {
                    onSearchChange('');
                  } else {
                    setSearchOpen(false);
                  }
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-[#98A0B2] hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors shrink-0"
                aria-label={searchQuery ? 'Clear search' : 'Close search'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Left Slide-Over Drawer matching reference screenshot */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px] transition-opacity"
            onClick={() => setDrawerOpen(false)}
          />

          {/* Drawer Panel */}
          <aside className="relative z-10 flex h-full w-[min(320px,84vw)] flex-col justify-between bg-white dark:bg-[#19191D] text-slate-900 dark:text-[#F4F5F7] border-r border-slate-200 dark:border-white/[0.08] shadow-2xl">
            <div>
              {/* Drawer Header: Brand + Light/Dark toggle + Close */}
              <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-slate-200 dark:border-white/[0.07]">
                <span className="font-display text-base font-bold tracking-tight truncate">
                  {settings.siteName}
                </span>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-white/[0.12] bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-[#F4F5F7] hover:border-amber-500/60 dark:hover:border-[#FACC15]/60 transition-colors"
                    aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                    title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
                  >
                    {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-white/[0.12] bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-[#F4F5F7] hover:bg-slate-200 dark:hover:bg-white/[0.12] transition-colors"
                    aria-label="Close menu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Drawer Navigation Links */}
              <nav className="p-3 space-y-1" aria-label="Drawer navigation">
                <button
                  type="button"
                  onClick={() => navigateAndClose('/')}
                  className={`flex w-full min-h-[46px] items-center gap-3.5 rounded-xl px-4 text-sm font-medium transition-colors ${
                    currentPath === '/'
                      ? 'bg-amber-500/12 dark:bg-[#FACC15]/12 text-amber-700 dark:text-[#FACC15]'
                      : 'text-slate-700 dark:text-[#D4D8E2] hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <Home className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
                  Home
                </button>

                <button
                  type="button"
                  onClick={() => navigateAndClose('/about')}
                  className={`flex w-full min-h-[46px] items-center gap-3.5 rounded-xl px-4 text-sm font-medium transition-colors ${
                    currentPath === '/about'
                      ? 'bg-amber-500/12 dark:bg-[#FACC15]/12 text-amber-700 dark:text-[#FACC15]'
                      : 'text-slate-700 dark:text-[#D4D8E2] hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <Info className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
                  About
                </button>

                {(settings.registrationEnabled || memberUser) && (
                  <button
                    type="button"
                    onClick={() => navigateAndClose('/auth')}
                    className={`flex w-full min-h-[46px] items-center gap-3.5 rounded-xl px-4 text-sm font-medium transition-colors ${
                      currentPath === '/auth'
                        ? 'bg-amber-500/12 dark:bg-[#FACC15]/12 text-amber-700 dark:text-[#FACC15]'
                        : 'text-slate-700 dark:text-[#D4D8E2] hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <User className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
                    {memberUser ? memberUser.username : 'Sign In / Register'}
                  </button>
                )}

                {(settings.showAdminLink || memberUser?.role === 'admin') && (
                  <>
                    <div className="my-2 border-t border-slate-200 dark:border-white/[0.06]" />

                    <button
                      type="button"
                      onClick={() => navigateAndClose('/admin')}
                      className={`flex w-full min-h-[46px] items-center gap-3.5 rounded-xl px-4 text-sm font-medium transition-colors ${
                        currentPath.startsWith('/admin')
                          ? 'bg-amber-500/12 dark:bg-[#FACC15]/12 text-amber-700 dark:text-[#FACC15]'
                          : 'text-slate-700 dark:text-[#D4D8E2] hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <ShieldCheck className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
                      Admin Panel
                    </button>
                  </>
                )}
              </nav>
            </div>

            {/* Bottom Editable Brand / Version Footer */}
            <div className="border-t border-slate-200 dark:border-white/[0.07] px-5 py-4 text-center text-xs text-slate-500 dark:text-[#8E96A8]">
              {settings.drawerVersionText || settings.footerText || settings.siteName}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
