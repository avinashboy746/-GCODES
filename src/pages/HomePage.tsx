import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { Category, Project, SiteSettings } from '../../shared/types.ts';
import { sanitizeAssetSrc } from '../lib/api.ts';

interface HomePageProps {
  settings: SiteSettings;
  categories: Category[];
  projects: Project[];
  searchQuery: string;
  loading: boolean;
  error: string | null;
  onClearSearch: () => void;
  onRetry: () => void;
  onOpenProject: (slug: string) => void;
}

const ITEMS_PER_PAGE = 8;

function ThumbnailCard({
  project,
  onOpen,
}: {
  project: Project;
  onOpen: (slug: string) => void;
}) {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeAssetSrc(project.bannerUrl);
  const showImage = Boolean(safeSrc) && !failed;

  return (
    <button
      type="button"
      onClick={() => onOpen(project.slug)}
      className="group flex flex-col text-left focus-visible:outline-offset-4 rounded-2xl"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-200 dark:bg-[#1E1E22] transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-amber-500/50 dark:group-hover:border-[#FACC15]/40 group-hover:shadow-lg dark:group-hover:shadow-black/60">
        {showImage ? (
          <img
            src={safeSrc}
            alt={project.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-4 text-center bg-slate-100 dark:bg-[#222226]">
            <span className="font-display text-xs sm:text-sm font-bold leading-snug text-slate-800 dark:text-[#F2F3F5] line-clamp-3">
              {project.name}
            </span>
          </div>
        )}
      </div>

      <h3 className="mt-2.5 px-0.5 font-display text-[13px] sm:text-[15px] font-bold leading-snug text-slate-900 dark:text-[#F4F5F7] group-hover:text-amber-600 dark:group-hover:text-[#FACC15] transition-colors line-clamp-2">
        {project.name}
      </h3>
    </button>
  );
}

export function HomePage({
  settings,
  categories,
  projects,
  searchQuery,
  loading,
  error,
  onClearSearch,
  onRetry,
  onOpenProject,
}: HomePageProps) {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((project) => {
      const matchesCat =
        selectedCategory === 'all' || project.categorySlug === selectedCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        project.name.toLowerCase().includes(q) ||
        project.shortDescription.toLowerCase().includes(q) ||
        project.categoryName.toLowerCase().includes(q) ||
        project.technologies.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [projects, searchQuery, selectedCategory]);

  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / ITEMS_PER_PAGE));

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedProjects = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredProjects.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredProjects, currentPage]);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <main className="mx-auto max-w-6xl px-3 sm:px-6 pt-3 sm:pt-5 pb-10 min-h-[65vh]">
      {/* Active search indicator + Category filter strip */}
      <div className="mb-5 flex flex-col gap-3">
        {searchQuery.trim() && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 dark:border-[#FACC15]/25 bg-amber-50 dark:bg-[#FACC15]/[0.06] px-4 py-2.5 text-xs sm:text-sm">
            <span className="text-slate-700 dark:text-[#E5E9F0] truncate">
              Showing results for <strong className="text-slate-900 dark:text-white">&ldquo;{searchQuery.trim()}&rdquo;</strong> ({filteredProjects.length})
            </span>
            <button
              type="button"
              onClick={onClearSearch}
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-[#FACC15] hover:underline shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        )}

        {categories.length > 0 && (
          <div
            className="flex items-center gap-2 overflow-x-auto pb-1"
            role="tablist"
            aria-label="Categories"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'all'}
              onClick={() => setSelectedCategory('all')}
              className={`min-h-[36px] rounded-xl px-3.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-[#FACC15] text-[#08090D] font-semibold'
                  : 'bg-slate-200/80 dark:bg-white/[0.06] text-slate-700 dark:text-[#B4BAC8] hover:bg-slate-300/70 dark:hover:bg-white/[0.11]'
              }`}
            >
              All
            </button>

            {categories.map((cat) => {
              const active = selectedCategory === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat.slug)}
                  className={`min-h-[36px] rounded-xl px-3.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#FACC15] text-[#08090D] font-semibold'
                      : 'bg-slate-200/80 dark:bg-white/[0.06] text-slate-700 dark:text-[#B4BAC8] hover:bg-slate-300/70 dark:hover:bg-white/[0.11]'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div className="my-8 rounded-2xl border border-red-500/30 bg-red-50 dark:bg-red-950/25 p-6 text-center space-y-3">
          <p className="text-sm text-red-700 dark:text-red-200">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[40px] items-center rounded-xl border border-red-500/35 px-4 text-xs font-semibold text-red-700 dark:text-red-100 hover:bg-red-500/10"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Project Grid — 2 columns on mobile (matches screenshot!), 3 on tablet, 4 on desktop */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-2.5 animate-pulse">
              <div className="aspect-[16/10] rounded-2xl bg-slate-200 dark:bg-white/[0.06]" />
              <div className="h-4 w-4/5 rounded bg-slate-200 dark:bg-white/[0.06]" />
            </div>
          ))}
        </div>
      ) : paginatedProjects.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#121216] py-16 px-6 text-center space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#F4F5F7]">
            No projects found
          </h2>
          <p className="text-sm text-slate-500 dark:text-[#8E96A8] max-w-md mx-auto">
            {searchQuery || selectedCategory !== 'all'
              ? 'Try clearing your search or switching back to All categories.'
              : `${settings.siteName} has no published projects yet. Add your first project from the Admin Panel.`}
          </p>
          {(searchQuery || selectedCategory !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                onClearSearch();
              }}
              className="inline-flex min-h-[40px] items-center rounded-xl bg-[#FACC15] px-5 text-xs font-semibold text-[#08090D] hover:bg-[#EAB308]"
            >
              Show All Projects
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3.5 gap-y-6 sm:gap-x-5 sm:gap-y-7">
          {paginatedProjects.map((project) => (
            <ThumbnailCard
              key={project.id}
              project={project}
              onOpen={onOpenProject}
            />
          ))}
        </div>
      )}

      {/* Pagination Bar matching screenshot (Previous | 1 | Next) */}
      {!loading && filteredProjects.length > 0 && (
        <nav
          className="mt-10 flex items-center justify-center gap-3"
          aria-label="Pagination"
        >
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => goToPage(currentPage - 1)}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#17171B] px-4 text-xs font-medium text-slate-600 dark:text-[#B4BAC8] hover:border-amber-500/50 dark:hover:border-white/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Previous
          </button>

          <div className="flex items-center gap-1.5">
            {Array.from({ length: totalPages }).map((_, i) => {
              const page = i + 1;
              const active = page === currentPage;
              return (
                <button
                  key={page}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => goToPage(page)}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-xl text-xs font-semibold tabular-nums transition-colors ${
                    active
                      ? 'border border-slate-300 dark:border-white/[0.14] bg-slate-900 dark:bg-[#232329] text-white'
                      : 'text-slate-500 dark:text-[#8E96A8] hover:bg-slate-200/70 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  {page}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => goToPage(currentPage + 1)}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#17171B] px-4 text-xs font-medium text-slate-600 dark:text-[#B4BAC8] hover:border-amber-500/50 dark:hover:border-white/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Next
          </button>
        </nav>
      )}
    </main>
  );
}
