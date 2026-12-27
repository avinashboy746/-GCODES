import { Github, MessageSquare, Youtube } from 'lucide-react';
import type { SiteSettings } from '../../shared/types.ts';
import { sanitizeHref } from '../lib/api.ts';

interface FooterProps {
  settings: SiteSettings;
  onNavigate: (path: string) => void;
}

export function Footer({ settings, onNavigate }: FooterProps) {
  const discordHref = sanitizeHref(settings.discordUrl);
  const youtubeHref = sanitizeHref(settings.youtubeUrl);
  const githubHref = sanitizeHref(settings.githubUrl);

  const hasSocials = Boolean(discordHref || youtubeHref || githubHref);

  return (
    <footer className="mt-16 border-t border-slate-200 dark:border-white/[0.06] bg-white/60 dark:bg-[#08090D] transition-colors">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-9 flex flex-col items-center gap-4 text-center">
        {hasSocials && (
          <div className="flex items-center justify-center gap-4">
            {discordHref && (
              <a
                href={discordHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Discord"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-[#A1A8B8] hover:text-slate-900 dark:hover:text-[#FACC15] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
              >
                <MessageSquare className="w-[18px] h-[18px]" />
              </a>
            )}
            {youtubeHref && (
              <a
                href={youtubeHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="YouTube"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-[#A1A8B8] hover:text-slate-900 dark:hover:text-[#FACC15] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
              >
                <Youtube className="w-[20px] h-[20px]" />
              </a>
            )}
            {githubHref && (
              <a
                href={githubHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-[#A1A8B8] hover:text-slate-900 dark:hover:text-[#FACC15] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
              >
                <Github className="w-[18px] h-[18px]" />
              </a>
            )}
          </div>
        )}

        <div className="space-y-1.5 text-xs text-slate-500 dark:text-[#8E96A8]">
          <p>
            © {new Date().getFullYear()} {settings.siteName}. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
            <span className="font-medium text-amber-600 dark:text-[#FACC15]">
              {settings.footerText || 'MADE BY ØG CODES'}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigate('/about')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              About
            </button>
            {settings.showAdminLink && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('/admin')}
                  className="hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  Admin
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
