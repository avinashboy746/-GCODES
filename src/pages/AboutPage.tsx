import { CSSProperties, MouseEvent, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Code2,
  Download,
  Github,
  Globe,
  Link as LinkIcon,
  MessageSquare,
  Youtube,
} from 'lucide-react';
import type { DiscordProfile, DiscordProfileBadge, DiscordProfileButton, DiscordStatusType } from '../../shared/types.ts';
import { sanitizeAssetSrc, sanitizeHref } from '../lib/api.ts';
import { AvatarDecorationCanvas } from '../components/AvatarDecorationCanvas.tsx';

function safeHexColor(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) || /^#[0-9a-fA-F]{3}$/.test(trimmed) ? trimmed : null;
}

interface AboutPageProps {
  profile: DiscordProfile;
  loading: boolean;
  onBack: () => void;
}

function renderStatusIcon(type: DiscordStatusType, ringColor: string) {
  switch (type) {
    case 'online':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-label="Online">
          <circle cx="8" cy="8" r="8" fill="#3ba55d" />
        </svg>
      );
    case 'dnd':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-label="Do Not Disturb">
          <circle cx="8" cy="8" r="8" fill="#ed4245" />
          <rect x="3" y="6.4" width="10" height="3.2" rx="1.6" fill="#fff" />
        </svg>
      );
    case 'idle':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-label="Idle">
          <circle cx="8" cy="8" r="8" fill="#faa61a" />
          <circle cx="5" cy="4.5" r="7" fill={ringColor} />
        </svg>
      );
    case 'streaming':
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-label="Streaming">
          <circle cx="8" cy="8" r="8" fill="#593695" />
          <polygon points="5.5,4.5 5.5,11.5 12,8" fill="#fff" />
        </svg>
      );
    default:
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-label="Offline">
          <circle cx="8" cy="8" r="8" fill="#747f8d" />
          <circle cx="8" cy="8" r="3.5" fill={ringColor} />
        </svg>
      );
  }
}

function renderButtonIcon(icon: DiscordProfileButton['icon']) {
  switch (icon) {
    case 'discord':
      return <MessageSquare className="w-[15px] h-[15px]" />;
    case 'youtube':
      return <Youtube className="w-[16px] h-[16px]" />;
    case 'github':
      return <Github className="w-[15px] h-[15px]" />;
    case 'globe':
      return <Globe className="w-[15px] h-[15px]" />;
    case 'code':
      return <Code2 className="w-[15px] h-[15px]" />;
    case 'download':
      return <Download className="w-[15px] h-[15px]" />;
    default:
      return <LinkIcon className="w-[15px] h-[15px]" />;
  }
}

export function AboutPage({ profile, loading, onBack }: AboutPageProps) {
  const [bannerFailed, setBannerFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [failedBadges, setFailedBadges] = useState<Record<string, boolean>>({});
  const [activeBadge, setActiveBadge] = useState<DiscordProfileBadge | null>(null);

  // Subtle deterministic starfield particles matching the user's Discord profile HTML
  const stars = useMemo(
    () =>
      Array.from({ length: 65 }).map((_, i) => {
        const left = ((i * 37.3 + 11) % 100).toFixed(2);
        const top = ((i * 53.7 + 7) % 100).toFixed(2);
        const size = i % 6 === 0 ? 2.5 : 1.5;
        const duration = (2.6 + (i % 5) * 0.9).toFixed(1);
        const delay = ((i * 0.43) % 6).toFixed(2);
        const brightness = (0.16 + (i % 4) * 0.08).toFixed(2);
        return { i, left, top, size, duration, delay, brightness };
      }),
    []
  );

  const handleRipple = (e: MouseEvent<HTMLAnchorElement>) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 1.3;
    const span = document.createElement('span');
    span.className = 'discord-ripple';
    span.style.width = `${size}px`;
    span.style.height = `${size}px`;
    span.style.left = `${e.clientX - rect.left - size / 2}px`;
    span.style.top = `${e.clientY - rect.top - size / 2}px`;
    el.appendChild(span);
    window.setTimeout(() => span.remove(), 520);
  };

  const safeBanner = sanitizeAssetSrc(profile.banner);
  const safeAvatar = sanitizeAssetSrc(profile.avatar);

  return (
    <main className="relative min-h-[calc(100vh-140px)] flex flex-col items-center justify-start px-3 sm:px-5 pt-4 sm:pt-8 pb-20 overflow-hidden">
      {/* Subtle twinkling stars in dark mode */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden hidden dark:block" aria-hidden="true">
        {stars.map((s) => (
          <span
            key={s.i}
            className="star-twinkle absolute rounded-full bg-white"
            style={
              {
                left: `${s.left}%`,
                top: `${s.top}%`,
                width: `${s.size}px`,
                height: `${s.size}px`,
                '--star-d': `${s.duration}s`,
                '--star-e': `${s.delay}s`,
                '--star-b': s.brightness,
              } as CSSProperties
            }
          />
        ))}
      </div>

      {/* Ambient glows */}
      <div
        className="pointer-events-none fixed -top-24 -left-24 h-80 w-[440px] rounded-full blur-[95px] opacity-50 dark:opacity-100 z-0"
        style={{ background: `radial-gradient(ellipse, ${profile.colorA}20 0%, transparent 70%)` }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none fixed -bottom-16 -right-24 h-72 w-[380px] rounded-full blur-[95px] opacity-40 dark:opacity-100 z-0"
        style={{ background: `radial-gradient(ellipse, ${profile.colorB}22 0%, transparent 70%)` }}
        aria-hidden="true"
      />

      {/* Badge Tooltip */}
      {activeBadge && (
        <div
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#222228] px-4 py-2 shadow-2xl"
          role="status"
        >
          <img
            src={sanitizeAssetSrc(activeBadge.image)}
            alt={activeBadge.name}
            referrerPolicy="no-referrer"
            className="h-6 w-6 object-contain"
          />
          <span className="text-xs font-semibold text-slate-900 dark:text-[#F2F3F5] whitespace-nowrap">
            {activeBadge.name}
          </span>
        </div>
      )}

      {/* Back Link */}
      <div className="relative z-10 w-full max-w-[440px] mb-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-[#9CA3AF] hover:text-slate-900 dark:hover:text-[#FACC15] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>
      </div>

      {/* Loading Skeleton */}
      {loading ? (
        <div className="relative z-10 w-full max-w-[440px] rounded-2xl border border-slate-200 dark:border-white/[0.06] bg-white dark:bg-[#1a1a1e] overflow-hidden animate-pulse">
          <div className="h-[130px] bg-slate-200 dark:bg-[#222228]" />
          <div className="px-5 -mt-10 flex items-end gap-3">
            <div className="h-[90px] w-[90px] rounded-full bg-slate-300 dark:bg-[#2a2a32] border-4 border-white dark:border-[#1a1a1e]" />
            <div className="h-11 flex-1 rounded-xl bg-slate-200 dark:bg-[#222228] mb-3" />
          </div>
          <div className="p-5 space-y-3">
            <div className="h-6 w-1/2 rounded bg-slate-200 dark:bg-[#222228]" />
            <div className="h-3.5 w-1/3 rounded bg-slate-200 dark:bg-[#222228]" />
            <div className="h-20 rounded-xl bg-slate-200 dark:bg-[#222228]" />
            <div className="h-11 rounded-xl bg-slate-200 dark:bg-[#222228]" />
          </div>
        </div>
      ) : (
        /* Discord Profile Card */
        <article className="discord-card-enter relative z-10 w-full max-w-[440px] rounded-2xl border border-slate-200 dark:border-white/[0.07] bg-white dark:bg-[#1a1a1e] shadow-2xl shadow-slate-900/10 dark:shadow-black/65 overflow-visible">
          {/* Banner */}
          <div className="relative h-[126px] sm:h-[142px] w-full rounded-t-2xl bg-slate-900 dark:bg-[#111] overflow-hidden">
            {safeBanner && !bannerFailed ? (
              <img
                src={safeBanner}
                alt={`${profile.name} banner`}
                referrerPolicy="no-referrer"
                onError={() => setBannerFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                className="h-full w-full"
                style={{
                  background: `linear-gradient(135deg, ${profile.colorA}55, ${profile.colorB}55)`,
                }}
              />
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/35" />
          </div>

          {/* Avatar + Status Bubble Row */}
          <div className="relative z-10 px-4 sm:px-5 -mt-10 flex items-end gap-3.5">
            <div className="relative h-[90px] w-[90px] shrink-0 mb-2">
              <div className="relative z-[2] h-full w-full rounded-full border-4 border-white dark:border-[#1a1a1e] bg-slate-200 dark:bg-[#222228] overflow-hidden shadow-md">
                {safeAvatar && !avatarFailed ? (
                  <img
                    src={safeAvatar}
                    alt={`${profile.name} avatar`}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-display text-2xl font-bold text-slate-600 dark:text-[#FACC15]">
                    {profile.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
              </div>

              <AvatarDecorationCanvas decoration={profile.decorationFile} />

              {/* Status dot */}
              <div className="absolute -bottom-0.5 -right-0.5 z-[4] h-6 w-6 rounded-full bg-white dark:bg-[#1a1a1e] border-[3px] border-white dark:border-[#1a1a1e] flex items-center justify-center">
                {renderStatusIcon(profile.statusType, '#1a1a1e')}
              </div>
            </div>

            {profile.statusText && (
              <div className="flex-1 min-w-0 mb-3 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-slate-100 dark:bg-[#222228] px-3 py-2 text-xs text-slate-700 dark:text-[#b4bac4] leading-snug break-words">
                {profile.statusText}
              </div>
            )}
          </div>

          {/* Profile Body */}
          <div className="px-4 sm:px-5 pt-2 pb-5">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-[#f2f3f5] leading-tight">
              {profile.name}
            </h1>

            {(profile.username || profile.nickname) && (
              <div className="mt-1 mb-3.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-[#949ba4]">
                {profile.username && <span>{profile.username}</span>}
                {profile.username && profile.nickname && (
                  <span className="text-slate-400 dark:text-[#6d6f78]">•</span>
                )}
                {profile.nickname && <span>{profile.nickname}</span>}
              </div>
            )}

            {/* Accent Color Gradient Bar */}
            {(profile.colorA || profile.colorB) && (
              <div
                className="h-[3px] w-full rounded-full mb-3.5"
                style={{
                  background: `linear-gradient(90deg, ${profile.colorA || '#FACC15'}, ${profile.colorB || '#5865F2'})`,
                }}
              />
            )}

            {/* Badges */}
            {profile.badges.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-3.5">
                {profile.badges.map((badge) => {
                  const safeImg = sanitizeAssetSrc(badge.image);
                  if (!safeImg || failedBadges[badge.id]) return null;
                  const hex = safeHexColor(badge.color);
                  return (
                    <button
                      key={badge.id}
                      type="button"
                      onClick={() => {
                        setActiveBadge(badge);
                        window.setTimeout(() => {
                          setActiveBadge((cur) => (cur?.id === badge.id ? null : cur));
                        }, 2400);
                      }}
                      title={badge.name}
                      style={
                        hex
                          ? {
                              borderColor: `${hex}44`,
                              backgroundColor: `${hex}14`,
                            }
                          : undefined
                      }
                      className="h-9 w-9 rounded-lg border border-slate-200 dark:border-white/[0.06] bg-slate-100 dark:bg-[#222228] p-1.5 flex items-center justify-center hover:-translate-y-0.5 hover:scale-110 transition-transform"
                    >
                      <img
                        src={safeImg}
                        alt={badge.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedBadges((prev) => ({ ...prev, [badge.id]: true }))
                        }
                        className="h-full w-full object-contain"
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {/* About Me Box */}
            {profile.about && (
              <div className="mb-3.5 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-[#222228] p-3.5">
                <div className="text-[10px] font-bold uppercase tracking-[1.3px] text-slate-500 dark:text-[#6d6f78] mb-1.5">
                  About Me
                </div>
                <p className="text-[13px] text-slate-800 dark:text-[#f2f3f5] leading-relaxed whitespace-pre-wrap">
                  {profile.about}
                </p>
              </div>
            )}

            {/* Link Buttons */}
            {profile.buttons.length > 0 && (
              <div className="flex flex-col gap-2">
                {profile.buttons.map((btn) => {
                  const href = sanitizeHref(btn.link);
                  if (!href) return null;
                  return (
                    <a
                      key={btn.id}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={handleRipple}
                      className="discord-btn relative overflow-hidden grid grid-cols-[30px_1fr_24px] items-center rounded-xl border border-slate-200 dark:border-white/[0.06] bg-slate-100 dark:bg-[#222228] hover:bg-slate-200/80 dark:hover:bg-[#2a2a32] hover:border-slate-300 dark:hover:border-white/[0.12] px-3.5 py-3 text-slate-900 dark:text-[#f2f3f5] transition-all hover:-translate-y-[1px] active:scale-[0.98]"
                    >
                      <span className="text-slate-600 dark:text-[#949ba4] flex items-center justify-start">
                        {renderButtonIcon(btn.icon)}
                      </span>
                      <span className="text-center text-[13px] font-semibold truncate px-2">
                        {btn.name}
                      </span>
                      <span className="text-slate-400 dark:text-[#6d6f78] flex items-center justify-end">
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </span>
                    </a>
                  );
                })}
              </div>
            )}
          </div>

          {/* Profile Card Footer */}
          {profile.footer && (
            <div className="rounded-b-2xl border-t border-slate-200 dark:border-white/[0.06] px-5 py-3 text-center text-[11px] font-medium tracking-wide text-slate-500 dark:text-[#6d6f78]">
              {profile.footer}
            </div>
          )}
        </article>
      )}
    </main>
  );
}
