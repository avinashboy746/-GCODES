import { ChangeEvent, FormEvent, useState } from 'react';
import { ChevronDown, ChevronUp, Code2, ExternalLink, Loader2, Plus, Trash2, Upload } from 'lucide-react';
import type {
  DiscordProfile,
  DiscordProfileBadge,
  DiscordProfileButton,
  DiscordStatusType,
} from '../../../shared/types.ts';
import { adminApi, sanitizeAssetSrc, sanitizeHref } from '../../lib/api.ts';
import { ImageUploadField } from './ImageUploadField.tsx';

interface ProfileEditorTabProps {
  profile: DiscordProfile;
  token: string;
  onChange: (next: DiscordProfile) => void;
  onSaved: (saved: DiscordProfile) => void;
  onPreview: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

type DecorationOption = NonNullable<DiscordProfile['decorationFile']>;

const STATUS_OPTIONS: Array<{ value: DiscordStatusType; label: string }> = [
  { value: 'online', label: 'Online (Green)' },
  { value: 'dnd', label: 'Do Not Disturb (Red)' },
  { value: 'idle', label: 'Idle (Amber)' },
  { value: 'streaming', label: 'Streaming (Purple)' },
  { value: 'offline', label: 'Offline (Gray)' },
];

const DECORATION_OPTIONS: Array<{ value: DecorationOption; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'matrix-frame', label: 'Matrix Frame (Neon Emerald)' },
  { value: 'ocean-frame', label: 'Ocean Frame (Cyan Wave)' },
  { value: 'flower-wreath', label: 'Flower Wreath (Sakura)' },
];

const ICON_OPTIONS: Array<{ value: DiscordProfileButton['icon']; label: string }> = [
  { value: 'discord', label: 'Discord' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'github', label: 'GitHub' },
  { value: 'globe', label: 'Website' },
  { value: 'code', label: 'Code' },
  { value: 'download', label: 'Download' },
  { value: 'link', label: 'Link' },
];

function normalizeStatusType(raw: unknown): DiscordStatusType {
  if (raw === 'online' || raw === 'dnd' || raw === 'idle' || raw === 'offline' || raw === 'streaming') {
    return raw;
  }
  return 'dnd';
}

function normalizeDecoration(raw: unknown): DecorationOption {
  if (raw === 'matrix-frame' || raw === 'ocean-frame' || raw === 'flower-wreath' || raw === 'none') {
    return raw;
  }
  return 'none';
}

function normalizeButtonIcon(raw: unknown): DiscordProfileButton['icon'] {
  if (typeof raw !== 'string') return 'link';
  const lower = raw.toLowerCase();
  if (lower.includes('discord')) return 'discord';
  if (lower.includes('youtube')) return 'youtube';
  if (lower.includes('github')) return 'github';
  if (lower.includes('globe') || lower.includes('web')) return 'globe';
  if (lower.includes('code')) return 'code';
  if (lower.includes('download')) return 'download';
  return 'link';
}

function normalizeHex(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) || /^#[0-9a-fA-F]{3}$/.test(trimmed) ? trimmed : fallback;
}

export function ProfileEditorTab({
  profile,
  token,
  onChange,
  onSaved,
  onPreview,
  onToast,
}: ProfileEditorTabProps) {
  const [saving, setSaving] = useState(false);
  const [showJsonImport, setShowJsonImport] = useState(false);
  const [jsonInput, setJsonInput] = useState('');
  const [uploadingBadgeId, setUploadingBadgeId] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await adminApi.updateProfile(token, profile);
      onSaved(updated);
      onToast('success', 'Discord profile saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const addBadge = () => {
    if (profile.badges.length >= 16) return;
    const next: DiscordProfileBadge = {
      id: `badge-${Date.now()}`,
      name: 'New Badge',
      image: 'https://',
      color: '#9b59b6',
    };
    onChange({ ...profile, badges: [...profile.badges, next] });
  };

  const updateBadge = (id: string, patch: Partial<DiscordProfileBadge>) => {
    onChange({
      ...profile,
      badges: profile.badges.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    });
  };

  const removeBadge = (id: string) => {
    onChange({
      ...profile,
      badges: profile.badges.filter((b) => b.id !== id),
    });
  };

  const handleBadgeImageUpload = async (id: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingBadgeId(id);
    try {
      const uploaded = await adminApi.uploadImage(token, file);
      updateBadge(id, { image: uploaded.url });
      onToast('success', 'Badge image uploaded.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to upload badge image.');
    } finally {
      setUploadingBadgeId(null);
    }
  };

  const addButton = () => {
    if (profile.buttons.length >= 12) return;
    const next: DiscordProfileButton = {
      id: `btn-${Date.now()}`,
      name: 'New Link',
      link: 'https://',
      icon: 'link',
    };
    onChange({ ...profile, buttons: [...profile.buttons, next] });
  };

  const updateButton = (id: string, patch: Partial<DiscordProfileButton>) => {
    onChange({
      ...profile,
      buttons: profile.buttons.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    });
  };

  const removeButton = (id: string) => {
    onChange({
      ...profile,
      buttons: profile.buttons.filter((b) => b.id !== id),
    });
  };

  const handleApplyJson = () => {
    const trimmed = jsonInput.trim();
    if (!trimmed) {
      onToast('error', 'Paste your profile JSON before applying.');
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      onToast('error', 'Invalid JSON syntax. Please check commas and quotes.');
      return;
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      onToast('error', 'JSON must be a profile object or { "profile": { ... } }.');
      return;
    }

    const root = parsed as Record<string, unknown>;
    const src =
      root.profile && typeof root.profile === 'object' && !Array.isArray(root.profile)
        ? (root.profile as Record<string, unknown>)
        : root;

    const statusObj =
      src.status && typeof src.status === 'object' && !Array.isArray(src.status)
        ? (src.status as Record<string, unknown>)
        : null;

    const decorationObj =
      src.decoration && typeof src.decoration === 'object' && !Array.isArray(src.decoration)
        ? (src.decoration as Record<string, unknown>)
        : null;

    const nextAvatar =
      typeof src.avatar === 'string' ? sanitizeAssetSrc(src.avatar) : profile.avatar;
    const nextBanner =
      typeof src.banner === 'string' ? sanitizeAssetSrc(src.banner) : profile.banner;

    if (typeof src.avatar === 'string' && src.avatar.trim() && !nextAvatar) {
      onToast('error', 'Invalid avatar URL in JSON (must be http/https or uploaded asset).');
      return;
    }
    if (typeof src.banner === 'string' && src.banner.trim() && !nextBanner) {
      onToast('error', 'Invalid banner URL in JSON (must be http/https or uploaded asset).');
      return;
    }

    let nextBadges = profile.badges;
    if (Array.isArray(src.badges)) {
      const mapped: DiscordProfileBadge[] = [];
      for (let i = 0; i < Math.min(src.badges.length, 16); i++) {
        const item = src.badges[i];
        if (!item || typeof item !== 'object') continue;
        const b = item as Record<string, unknown>;
        const safeImg = typeof b.image === 'string' ? sanitizeAssetSrc(b.image) : '';
        const name = typeof b.name === 'string' ? b.name.trim() : '';
        if (!name || !safeImg) continue;
        mapped.push({
          id: typeof b.id === 'string' && b.id.trim() ? b.id.trim() : `badge-${Date.now()}-${i}`,
          name: name.slice(0, 60),
          image: safeImg,
          color: normalizeHex(b.color, '#9b59b6'),
        });
      }
      nextBadges = mapped;
    }

    let nextButtons = profile.buttons;
    if (Array.isArray(src.buttons)) {
      const mapped: DiscordProfileButton[] = [];
      for (let i = 0; i < Math.min(src.buttons.length, 12); i++) {
        const item = src.buttons[i];
        if (!item || typeof item !== 'object') continue;
        const b = item as Record<string, unknown>;
        const safeLink = typeof b.link === 'string' ? sanitizeHref(b.link) : '';
        const name = typeof b.name === 'string' ? b.name.trim() : '';
        if (!name || !safeLink) continue;
        mapped.push({
          id: typeof b.id === 'string' && b.id.trim() ? b.id.trim() : `btn-${Date.now()}-${i}`,
          name: name.slice(0, 60),
          link: safeLink,
          icon: normalizeButtonIcon(b.icon),
        });
      }
      nextButtons = mapped;
    }

    const nextProfile: DiscordProfile = {
      ...profile,
      name: typeof src.name === 'string' && src.name.trim() ? src.name.trim().slice(0, 80) : profile.name,
      username: typeof src.username === 'string' ? src.username.trim().slice(0, 80) : profile.username,
      nickname: typeof src.nickname === 'string' ? src.nickname.trim().slice(0, 80) : profile.nickname,
      avatar: nextAvatar,
      banner: nextBanner,
      statusText:
        statusObj && typeof statusObj.text === 'string'
          ? statusObj.text.slice(0, 180)
          : typeof src.statusText === 'string'
            ? src.statusText.slice(0, 180)
            : profile.statusText,
      statusType: statusObj
        ? normalizeStatusType(statusObj.type)
        : src.statusType
          ? normalizeStatusType(src.statusType)
          : profile.statusType,
      colorA: normalizeHex(src.colorA, profile.colorA),
      colorB: normalizeHex(src.colorB, profile.colorB),
      about: typeof src.about === 'string' ? src.about.slice(0, 1000) : profile.about,
      footer: typeof src.footer === 'string' ? src.footer.slice(0, 120) : profile.footer,
      decorationFile: decorationObj
        ? normalizeDecoration(decorationObj.file)
        : src.decorationFile
          ? normalizeDecoration(src.decorationFile)
          : profile.decorationFile,
      badges: nextBadges,
      buttons: nextButtons,
    };

    onChange(nextProfile);
    setJsonInput('');
    setShowJsonImport(false);
    onToast('success', 'JSON applied! Click "Save About Profile" to save changes.');
  };

  return (
    <form
      onSubmit={handleSave}
      className="rounded-2xl border border-white/[0.08] bg-[#0F1219]/75 p-5 sm:p-7 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#F4F5F7]">
            About / Discord Profile Card
          </h2>
          <p className="text-xs text-[#8E96A8] mt-1">
            Customize every detail of your public Discord-style profile card shown on the About page.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowJsonImport((v) => !v)}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/15 px-3.5 text-xs font-medium text-[#E5E9F0] hover:border-[#FACC15]/50 hover:text-[#FACC15] transition-colors whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5" />
            Import JSON
            {showJsonImport ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onPreview}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/15 px-3.5 text-xs font-medium text-[#E5E9F0] hover:border-[#FACC15]/50 hover:text-[#FACC15] transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Preview About Page
          </button>
        </div>
      </div>

      {/* Collapsible Import Profile JSON Panel */}
      {showJsonImport && (
        <div className="rounded-xl border border-[#FACC15]/25 bg-[#08090D]/80 p-4 space-y-3">
          <div>
            <h3 className="text-xs font-semibold text-[#FACC15]">Import Profile JSON</h3>
            <p className="text-[11px] text-[#8E96A8] mt-0.5">
              Paste your Discord profile JSON (supports <code className="text-[#E5E9F0]">&#123; &quot;profile&quot;: &#123; ... &#125; &#125;</code> or a direct profile object). Badges, buttons, status, and avatar decoration will be mapped automatically.
            </p>
          </div>
          <textarea
            rows={7}
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            placeholder='{ "profile": { "name": "...", "badges": [...], "buttons": [...], "decoration": { "file": "matrix-frame" } } }'
            className="w-full rounded-xl border border-white/12 bg-[#0F1219] px-3.5 py-2.5 text-xs font-mono text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setJsonInput('');
                setShowJsonImport(false);
              }}
              className="min-h-[36px] rounded-lg border border-white/15 px-3.5 text-xs font-medium text-[#D1D6E2] hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyJson}
              className="min-h-[36px] rounded-lg bg-[#FACC15] px-4 text-xs font-semibold text-[#08090D] hover:bg-[#EAB308]"
            >
              Apply JSON
            </button>
          </div>
        </div>
      )}

      {/* Media Uploads */}
      <div className="space-y-5 pt-4 border-t border-white/[0.08]">
        <ImageUploadField
          label="Profile Avatar"
          helperText="Circular avatar displayed overlapping the banner."
          value={profile.avatar}
          token={token}
          aspectClass="aspect-square"
          onChange={(url) => onChange({ ...profile, avatar: url })}
          onError={(msg) => onToast('error', msg)}
        />
        <ImageUploadField
          label="Profile Banner"
          helperText="Wide banner image displayed across the top of the card."
          value={profile.banner}
          token={token}
          aspectClass="aspect-[16/9]"
          onChange={(url) => onChange({ ...profile, banner: url })}
          onError={(msg) => onToast('error', msg)}
        />
      </div>

      {/* Identity Fields */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-white/[0.08]">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#D1D6E2]">Display Name *</label>
          <input
            type="text"
            required
            value={profile.name}
            onChange={(e) => onChange({ ...profile, name: e.target.value })}
            className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#D1D6E2]">Username</label>
          <input
            type="text"
            value={profile.username}
            onChange={(e) => onChange({ ...profile, username: e.target.value })}
            placeholder="tuzhicodes"
            className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#D1D6E2]">Nickname / Tag</label>
          <input
            type="text"
            value={profile.nickname}
            onChange={(e) => onChange({ ...profile, nickname: e.target.value })}
            placeholder="TuZhi Codes"
            className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
          />
        </div>
      </div>

      {/* Status + Decoration + Bubble */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#D1D6E2]">Discord Status</label>
          <select
            value={profile.statusType}
            onChange={(e) => onChange({ ...profile, statusType: e.target.value as DiscordStatusType })}
            className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#D1D6E2]">Avatar Decoration</label>
          <select
            value={profile.decorationFile || 'none'}
            onChange={(e) =>
              onChange({ ...profile, decorationFile: e.target.value as DecorationOption })
            }
            className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
          >
            {DECORATION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#D1D6E2]">Status Bubble Text</label>
          <input
            type="text"
            value={profile.statusText}
            onChange={(e) => onChange({ ...profile, statusText: e.target.value })}
            placeholder="I Am TuZhi Codes ♥️"
            className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#D1D6E2]">Accent Color Start</label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={profile.colorA}
              onChange={(e) => onChange({ ...profile, colorA: e.target.value })}
              className="h-10 w-12 rounded-lg border border-white/15 bg-transparent cursor-pointer shrink-0"
            />
            <input
              type="text"
              value={profile.colorA}
              onChange={(e) => onChange({ ...profile, colorA: e.target.value })}
              className="flex-1 min-h-[40px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3 text-xs font-mono text-[#F4F5F7]"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#D1D6E2]">Accent Color End</label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={profile.colorB}
              onChange={(e) => onChange({ ...profile, colorB: e.target.value })}
              className="h-10 w-12 rounded-lg border border-white/15 bg-transparent cursor-pointer shrink-0"
            />
            <input
              type="text"
              value={profile.colorB}
              onChange={(e) => onChange({ ...profile, colorB: e.target.value })}
              className="flex-1 min-h-[40px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3 text-xs font-mono text-[#F4F5F7]"
            />
          </div>
        </div>
      </div>

      {/* About Me Bio & Card Footer */}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#D1D6E2]">About Me Description</label>
          <textarea
            rows={4}
            value={profile.about}
            onChange={(e) => onChange({ ...profile, about: e.target.value })}
            placeholder="Write your bio, skills, or creator tagline..."
            className="w-full rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 py-2.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#D1D6E2]">Card Footer Text</label>
          <input
            type="text"
            value={profile.footer}
            onChange={(e) => onChange({ ...profile, footer: e.target.value })}
            placeholder="© 2026 Made with ❤️ TuZhi Codes"
            className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
          />
        </div>
      </div>

      {/* Badges Editor */}
      <div className="space-y-3 pt-4 border-t border-white/[0.08]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-[#F4F5F7]">
            Profile Badges ({profile.badges.length}/16)
          </h3>
          <button
            type="button"
            disabled={profile.badges.length >= 16}
            onClick={addBadge}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#FACC15]/40 bg-[#FACC15]/10 px-3 text-xs font-semibold text-[#FACC15] hover:bg-[#FACC15]/20 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Badge
          </button>
        </div>

        <div className="space-y-2.5">
          {profile.badges.map((badge) => {
            const previewUrl = sanitizeAssetSrc(badge.image);
            return (
              <div
                key={badge.id}
                className="grid grid-cols-1 sm:grid-cols-[44px_1fr_1.4fr_auto_auto_auto] gap-2 rounded-xl border border-white/[0.08] bg-[#08090D]/60 p-3 items-center"
              >
                <div className="h-9 w-9 rounded-lg border border-white/10 bg-[#0F1219] flex items-center justify-center overflow-hidden p-1">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={badge.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] text-[#6d6f78]">—</span>
                  )}
                </div>
                <input
                  type="text"
                  required
                  value={badge.name}
                  onChange={(e) => updateBadge(badge.id, { name: e.target.value })}
                  placeholder="Badge name"
                  className="min-h-[38px] rounded-lg border border-white/12 bg-[#0F1219] px-3 text-xs text-[#F4F5F7]"
                />
                <input
                  type="text"
                  required
                  value={badge.image}
                  onChange={(e) => updateBadge(badge.id, { image: e.target.value })}
                  placeholder="https://... or /api/uploads/..."
                  className="min-h-[38px] rounded-lg border border-white/12 bg-[#0F1219] px-3 text-xs font-mono text-[#F4F5F7]"
                />
                <label className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/15 text-[#D1D6E2] hover:border-[#FACC15]/50 hover:text-[#FACC15] transition-colors justify-self-end">
                  {uploadingBadgeId === badge.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    disabled={uploadingBadgeId === badge.id}
                    onChange={(e) => handleBadgeImageUpload(badge.id, e)}
                  />
                </label>
                <input
                  type="color"
                  value={normalizeHex(badge.color, '#9b59b6')}
                  onChange={(e) => updateBadge(badge.id, { color: e.target.value })}
                  title="Badge glow color"
                  className="h-9 w-10 rounded-lg border border-white/15 bg-transparent cursor-pointer shrink-0 justify-self-end"
                />
                <button
                  type="button"
                  onClick={() => removeBadge(badge.id)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/25 text-red-300 hover:bg-red-500/15 transition-colors justify-self-end"
                  aria-label="Remove badge"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
          {profile.badges.length === 0 && (
            <p className="text-xs text-[#6d6f78] px-1">
              No badges yet. Click &quot;Add Badge&quot; or use &quot;Import JSON&quot; to load badges.
            </p>
          )}
        </div>
      </div>

      {/* Dynamic Profile Buttons */}
      <div className="space-y-3 pt-4 border-t border-white/[0.08]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-[#F4F5F7]">
            Profile Link Buttons ({profile.buttons.length}/12)
          </h3>
          <button
            type="button"
            disabled={profile.buttons.length >= 12}
            onClick={addButton}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#FACC15]/40 bg-[#FACC15]/10 px-3 text-xs font-semibold text-[#FACC15] hover:bg-[#FACC15]/20 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Button
          </button>
        </div>

        <div className="space-y-2.5">
          {profile.buttons.map((btn) => (
            <div
              key={btn.id}
              className="grid grid-cols-1 sm:grid-cols-[120px_1fr_1.4fr_auto] gap-2 rounded-xl border border-white/[0.08] bg-[#08090D]/60 p-3 items-center"
            >
              <select
                value={btn.icon}
                onChange={(e) => updateButton(btn.id, { icon: e.target.value as DiscordProfileButton['icon'] })}
                className="min-h-[38px] rounded-lg border border-white/12 bg-[#0F1219] px-2.5 text-xs text-[#F4F5F7]"
              >
                {ICON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={btn.name}
                onChange={(e) => updateButton(btn.id, { name: e.target.value })}
                placeholder="Button label"
                className="min-h-[38px] rounded-lg border border-white/12 bg-[#0F1219] px-3 text-xs text-[#F4F5F7]"
              />
              <input
                type="url"
                required
                value={btn.link}
                onChange={(e) => updateButton(btn.id, { link: e.target.value })}
                placeholder="https://..."
                className="min-h-[38px] rounded-lg border border-white/12 bg-[#0F1219] px-3 text-xs font-mono text-[#F4F5F7]"
              />
              <button
                type="button"
                onClick={() => removeButton(btn.id)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/25 text-red-300 hover:bg-red-500/15 transition-colors justify-self-end"
                aria-label="Remove button"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#FACC15] px-7 text-sm font-semibold text-[#08090D] hover:bg-[#EAB308] disabled:opacity-60 transition-colors"
        >
          {saving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Saving Profile...
            </>
          ) : (
            'Save About Profile'
          )}
        </button>
      </div>
    </form>
  );
}

