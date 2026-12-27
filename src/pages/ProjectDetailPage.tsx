import { useEffect, useState } from 'react';
import { ArrowLeft, Code2, Download, ExternalLink, X } from 'lucide-react';
import type { Project } from '../../shared/types.ts';
import { publicApi, sanitizeHref } from '../lib/api.ts';
import { ProjectCard } from '../components/ProjectCard.tsx';
import { SmartImage } from '../components/SmartImage.tsx';

interface ProjectDetailPageProps {
  slug: string;
  onBack: () => void;
  onOpenProject: (slug: string) => void;
  onDownloadProject: (project: Project) => void;
}

export function ProjectDetailPage({
  slug,
  onBack,
  onOpenProject,
  onDownloadProject,
}: ProjectDetailPageProps) {
  const [project, setProject] = useState<Project | null>(null);
  const [related, setRelated] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'auto' });

    publicApi
      .getProjectDetail(slug)
      .then((res) => {
        if (!active) return;
        setProject(res.project);
        setRelated(res.related);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load project details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!lightboxImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxImage]);

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 space-y-6 animate-pulse">
        <div className="h-5 w-32 rounded bg-white/[0.06]" />
        <div className="aspect-[16/9] max-h-[460px] w-full rounded-3xl bg-white/[0.05]" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-4">
            <div className="h-8 w-2/3 rounded bg-white/[0.07]" />
            <div className="h-4 w-full rounded bg-white/[0.05]" />
            <div className="h-4 w-5/6 rounded bg-white/[0.05]" />
          </div>
          <div className="h-56 rounded-2xl bg-white/[0.05]" />
        </div>
      </main>
    );
  }

  if (error || !project) {
    return (
      <main className="mx-auto max-w-3xl px-4 sm:px-6 py-20 text-center space-y-5">
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-[#F4F5F7]">Project not found</h1>
        <p className="text-sm text-slate-600 dark:text-[#98A0B2]">
          {error || 'This project may have been removed or renamed by the studio administrator.'}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FACC15] px-6 py-2.5 text-sm font-semibold text-[#08090D] hover:bg-[#EAB308] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Store
        </button>
      </main>
    );
  }

  const demoHref = sanitizeHref(project.demoUrl);
  const downloadHref = sanitizeHref(project.downloadUrl);
  const sourceHref = sanitizeHref(project.sourceUrl);
  const paragraphs = project.fullDescription
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const gallery =
    project.screenshots.length > 0
      ? project.screenshots
      : project.bannerUrl
      ? [project.bannerUrl]
      : [];

  const handleDownloadClick = () => {
    setProject((prev) => (prev ? { ...prev, downloadsCount: prev.downloadsCount + 1 } : prev));
    onDownloadProject(project);
  };

  return (
    <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 pb-12">
      {/* Back Button */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-slate-600 dark:text-[#A3ABBD] hover:text-amber-600 dark:hover:text-[#FACC15] transition-colors mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Projects
      </button>

      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0C0F16]">
        <div className="relative aspect-[16/9] max-h-[460px] w-full">
          <SmartImage
            src={project.bannerUrl}
            alt={`${project.name} banner`}
            fallbackLabel={project.name}
            loading="eager"
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08090D] via-[#08090D]/45 to-transparent" />
          <div className="absolute bottom-0 inset-x-0 p-6 sm:p-8 flex items-end gap-4 sm:gap-5">
            <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl overflow-hidden border border-white/15 bg-[#0F1219] shrink-0 shadow-xl">
              <SmartImage
                src={project.logoUrl}
                alt={`${project.name} logo`}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#C7CFDF] mb-1 tabular-nums">
                <span>{project.categoryName}</span>
                {project.isFeatured && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#FACC15] font-medium">Featured</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Updated {new Date(project.updatedAt).toLocaleDateString()}</span>
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-[#F8FAFC]">
                {project.name}
              </h1>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content + Sticky Action Panel */}
      <div className="mt-10 grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        {/* Left: Description & Gallery */}
        <div className="lg:col-span-2 space-y-10 min-w-0">
          <section className="space-y-4">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-[#F4F5F7]">Overview</h2>
            <p className="text-base text-slate-700 dark:text-[#D1D6E2] leading-relaxed">{project.shortDescription}</p>
            <div className="pt-2 space-y-4 text-[15px] text-slate-600 dark:text-[#A8B0C2] leading-[1.7] max-w-[68ch]">
              {paragraphs.map((para, idx) => (
                <p key={idx} className="whitespace-pre-line">
                  {para}
                </p>
              ))}
            </div>
          </section>

          {project.technologies.length > 0 && (
            <section className="pt-6 border-t border-slate-200 dark:border-white/[0.08] space-y-3">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-[#F4F5F7]">Technologies Used</h2>
              <p className="text-sm text-slate-700 dark:text-[#C7CFDF] leading-relaxed">
                {project.technologies.join(' · ')}
              </p>
            </section>
          )}

          {gallery.length > 0 && (
            <section className="pt-6 border-t border-slate-200 dark:border-white/[0.08] space-y-4">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-[#F4F5F7]">Screenshots & Gallery</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {gallery.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setLightboxImage(imgUrl)}
                    className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#0F1219] text-left"
                    aria-label={`Inspect screenshot ${idx + 1}`}
                  >
                    <SmartImage
                      src={imgUrl}
                      alt={`${project.name} screenshot ${idx + 1}`}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right: Contiguous Action Panel */}
        <aside className="glass-panel rounded-2xl p-6 space-y-5 lg:sticky lg:top-24">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F4F5F7]">Project Access</h2>
            <p className="text-xs text-slate-500 dark:text-[#8E96A8]">Instant access without registration.</p>
          </div>

          <div className="space-y-2.5">
            {downloadHref ? (
              <a
                href={downloadHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleDownloadClick}
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#FACC15] px-4 py-2.5 text-sm font-semibold text-[#08090D] hover:bg-[#EAB308] transition-colors"
              >
                <Download className="w-4 h-4 shrink-0" />
                Download Project
              </a>
            ) : (
              <span className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-white/[0.02] px-4 py-2.5 text-sm font-medium text-slate-400 dark:text-[#6B7285] cursor-not-allowed">
                <Download className="w-4 h-4 shrink-0" />
                Download Unavailable
              </span>
            )}

            {demoHref ? (
              <a
                href={demoHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-[#F4F5F7] hover:border-amber-500 dark:hover:border-[#FACC15]/50 hover:text-amber-700 dark:hover:text-[#FACC15] transition-colors"
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                Live Demo
              </a>
            ) : (
              <span className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-slate-100 dark:bg-white/[0.02] px-4 py-2.5 text-sm font-medium text-slate-400 dark:text-[#6B7285] cursor-not-allowed">
                <ExternalLink className="w-4 h-4 shrink-0" />
                No Live Demo
              </span>
            )}

            {sourceHref ? (
              <a
                href={sourceHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/12 bg-transparent px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-[#D1D6E2] hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <Code2 className="w-4 h-4 shrink-0" />
                Source Code
              </a>
            ) : (
              <span className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/[0.06] px-4 py-2.5 text-sm font-medium text-slate-400 dark:text-[#6B7285] cursor-not-allowed">
                <Code2 className="w-4 h-4 shrink-0" />
                Source Unavailable
              </span>
            )}
          </div>

          <dl className="pt-4 border-t border-slate-200 dark:border-white/[0.08] space-y-2.5 text-sm tabular-nums">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500 dark:text-[#8E96A8]">Category</dt>
              <dd className="text-slate-900 dark:text-[#F4F5F7] font-medium">{project.categoryName}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500 dark:text-[#8E96A8]">Views</dt>
              <dd className="font-mono text-slate-900 dark:text-[#F4F5F7]">{project.viewsCount.toLocaleString()}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500 dark:text-[#8E96A8]">Downloads</dt>
              <dd className="font-mono text-amber-600 dark:text-[#FACC15]">{project.downloadsCount.toLocaleString()}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500 dark:text-[#8E96A8]">Added</dt>
              <dd className="text-slate-700 dark:text-[#D1D6E2]">{new Date(project.createdAt).toLocaleDateString()}</dd>
            </div>
          </dl>
        </aside>
      </div>

      {/* Related Projects */}
      {related.length > 0 && (
        <section className="mt-20 pt-10 border-t border-slate-200 dark:border-white/[0.08]">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-[#F4F5F7] mb-6">More in {project.categoryName}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {related.map((item) => (
              <ProjectCard
                key={item.id}
                project={item}
                onOpenDetails={onOpenProject}
                onDownload={onDownloadProject}
              />
            ))}
          </div>
        </section>
      )}

      {/* Lightbox Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Screenshot preview"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute top-4 right-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#0F1219]/90 text-white hover:border-[#FACC15]/50 transition-colors"
            aria-label="Close preview"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="max-w-5xl max-h-[88vh] w-full flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
            <SmartImage
              src={lightboxImage}
              alt={`${project.name} full screenshot`}
              className="max-h-[85vh] w-auto max-w-full rounded-2xl border border-white/10 object-contain shadow-2xl"
            />
          </div>
        </div>
      )}
    </main>
  );
}
