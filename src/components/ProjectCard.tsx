import { ArrowUpRight, Code2, Download, ExternalLink } from 'lucide-react';
import type { Project } from '../../shared/types.ts';
import { sanitizeHref } from '../lib/api.ts';
import { SmartImage } from './SmartImage.tsx';

interface ProjectCardProps {
  project: Project;
  onOpenDetails: (slug: string) => void;
  onDownload: (project: Project) => void;
}

export function ProjectCard({ project, onOpenDetails, onDownload }: ProjectCardProps) {
  const demoHref = sanitizeHref(project.demoUrl);
  const sourceHref = sanitizeHref(project.sourceUrl);
  const downloadHref = sanitizeHref(project.downloadUrl);

  return (
    <article className="glass-card rounded-2xl overflow-hidden flex flex-col h-full group">
      {/* Banner */}
      <button
        type="button"
        onClick={() => onOpenDetails(project.slug)}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[#0E1118] text-left block focus-visible:outline-offset-[-2px]"
        aria-label={`View details for ${project.name}`}
      >
        <SmartImage
          src={project.bannerUrl}
          alt={`${project.name} banner`}
          fallbackLabel={project.name}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08090D]/80 via-[#08090D]/15 to-transparent" />
      </button>

      {/* Card Body */}
      <div className="p-5 flex flex-col flex-1 gap-4">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl overflow-hidden border border-white/10 bg-[#0F1219] shrink-0">
            <SmartImage
              src={project.logoUrl}
              alt={`${project.name} logo`}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#9EA6B8] mb-1">
              <span className="truncate">{project.categoryName}</span>
              {project.isFeatured && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-600 dark:text-[#FACC15] font-medium shrink-0">Featured</span>
                </>
              )}
            </div>
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F4F5F7] leading-snug group-hover:text-amber-600 dark:group-hover:text-[#FACC15] transition-colors truncate">
              <button
                type="button"
                onClick={() => onOpenDetails(project.slug)}
                className="text-left w-full truncate"
              >
                {project.name}
              </button>
            </h3>
          </div>
        </div>

        <p className="text-sm text-slate-600 dark:text-[#9DA5B7] leading-relaxed line-clamp-2 flex-1">
          {project.shortDescription}
        </p>

        {/* Clean Action Footer */}
        <div className="pt-3 border-t border-slate-200 dark:border-white/[0.07] space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onOpenDetails(project.slug)}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#FACC15] px-3 py-2 text-xs font-semibold text-[#08090D] hover:bg-[#EAB308] transition-colors whitespace-nowrap"
            >
              View Details
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </button>

            {downloadHref ? (
              <a
                href={downloadHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onDownload(project)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-white/[0.03] px-3 py-2 text-xs font-medium text-slate-800 dark:text-[#E5E9F0] hover:border-amber-500 dark:hover:border-[#FACC15]/45 hover:text-amber-700 dark:hover:text-[#FACC15] transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                Download
              </a>
            ) : (
              <span className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-white/[0.02] px-3 py-2 text-xs font-medium text-slate-400 dark:text-[#6B7285] cursor-not-allowed whitespace-nowrap">
                <Download className="w-3.5 h-3.5 shrink-0" />
                Download
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {demoHref ? (
              <a
                href={demoHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-[#A8B0C2] hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-[#F4F5F7] transition-colors whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                Live Demo
              </a>
            ) : (
              <span className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-400 dark:text-[#5A6173] cursor-not-allowed whitespace-nowrap">
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                Live Demo
              </span>
            )}

            {sourceHref ? (
              <a
                href={sourceHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-[#A8B0C2] hover:bg-slate-100 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-[#F4F5F7] transition-colors whitespace-nowrap"
              >
                <Code2 className="w-3.5 h-3.5 shrink-0" />
                Source Code
              </a>
            ) : (
              <span className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-400 dark:text-[#5A6173] cursor-not-allowed whitespace-nowrap">
                <Code2 className="w-3.5 h-3.5 shrink-0" />
                Source Code
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
