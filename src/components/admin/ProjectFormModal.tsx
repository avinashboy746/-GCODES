import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import type { Category, Project } from '../../../shared/types.ts';
import { adminApi } from '../../lib/api.ts';
import type { ProjectPayload } from '../../lib/api.ts';
import { SmartImage } from '../SmartImage.tsx';
import { ImageUploadField } from './ImageUploadField.tsx';

interface ProjectFormModalProps {
  open: boolean;
  project: Project | null;
  categories: Category[];
  token: string;
  onClose: () => void;
  onSaved: (saved: Project) => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function ProjectFormModal({
  open,
  project,
  categories,
  token,
  onClose,
  onSaved,
  onToast,
}: ProjectFormModalProps) {
  const [name, setName] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [fullDescription, setFullDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [techInput, setTechInput] = useState('');
  const [demoUrl, setDemoUrl] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [screenshotUrlInput, setScreenshotUrlInput] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [uploadingScreenshot, setUploadingScreenshot] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const screenshotInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (project) {
      setName(project.name);
      setShortDescription(project.shortDescription);
      setFullDescription(project.fullDescription);
      setCategoryId(project.categoryId || categories[0]?.id || '');
      setLogoUrl(project.logoUrl);
      setBannerUrl(project.bannerUrl);
      setTechInput(project.technologies.join(', '));
      setDemoUrl(project.demoUrl);
      setDownloadUrl(project.downloadUrl);
      setSourceUrl(project.sourceUrl);
      setScreenshots(project.screenshots);
      setIsFeatured(project.isFeatured);
    } else {
      setName('');
      setShortDescription('');
      setFullDescription('');
      setCategoryId(categories[0]?.id || '');
      setLogoUrl('');
      setBannerUrl('');
      setTechInput('');
      setDemoUrl('');
      setDownloadUrl('');
      setSourceUrl('');
      setScreenshots([]);
      setIsFeatured(false);
    }
    setScreenshotUrlInput('');
  }, [open, project, categories]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving, onClose]);

  if (!open) return null;

  const handleUploadScreenshot = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingScreenshot(true);
    try {
      const res = await adminApi.uploadImage(token, file);
      setScreenshots((prev) => [...prev, res.url]);
      onToast('success', 'Screenshot uploaded.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Screenshot upload failed.');
    } finally {
      setUploadingScreenshot(false);
    }
  };

  const handleAddScreenshotUrl = () => {
    const trimmed = screenshotUrlInput.trim();
    if (!trimmed) return;
    setScreenshots((prev) => [...prev, trimmed]);
    setScreenshotUrlInput('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const technologies = techInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: ProjectPayload = {
      name: name.trim(),
      shortDescription: shortDescription.trim(),
      fullDescription: fullDescription.trim(),
      categoryId,
      logoUrl: logoUrl.trim(),
      bannerUrl: bannerUrl.trim(),
      technologies,
      demoUrl: demoUrl.trim(),
      downloadUrl: downloadUrl.trim(),
      sourceUrl: sourceUrl.trim(),
      screenshots,
      isFeatured,
    };

    setSaving(true);
    try {
      const saved = project
        ? await adminApi.updateProject(token, project.id, payload)
        : await adminApi.createProject(token, payload);
      onSaved(saved);
      onToast('success', project ? 'Project updated.' : 'Project published.');
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save project.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={project ? 'Edit project' : 'Add new project'}
    >
      <div className="flex flex-col w-full max-w-3xl max-h-[94vh] sm:max-h-[90vh] rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#0D1018] shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-5 sm:px-7 py-4 shrink-0">
          <div>
            <h2 className="font-display text-xl font-bold text-[#F4F5F7]">
              {project ? 'Edit Project' : 'Add New Project'}
            </h2>
            <p className="text-xs text-[#8E96A8]">
              Changes sync immediately to the public storefront.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-[#A8B0C2] hover:text-white hover:border-white/25 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 sm:px-7 py-6 space-y-6">
          {formError && (
            <div className="rounded-xl border border-red-500/35 bg-red-950/30 px-4 py-3 text-sm text-red-200">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#D1D6E2]">Project Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Obsidian UI System"
                className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#D1D6E2]">Category *</label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
              >
                {categories.length === 0 ? (
                  <option value="">Create a category first</option>
                ) : (
                  categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#D1D6E2]">Short Description *</label>
              <span className="text-[11px] font-mono text-[#7D8598] tabular-nums">
                {shortDescription.length}/240
              </span>
            </div>
            <textarea
              required
              rows={2}
              maxLength={240}
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              placeholder="Concise summary displayed on storefront cards."
              className="w-full rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 py-2.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#D1D6E2]">Full Description *</label>
            <textarea
              required
              rows={5}
              value={fullDescription}
              onChange={(e) => setFullDescription(e.target.value)}
              placeholder="Detailed overview, included files, setup notes, and highlights. Separate paragraphs with blank lines."
              className="w-full rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 py-2.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#D1D6E2]">Technologies Used</label>
            <input
              type="text"
              value={techInput}
              onChange={(e) => setTechInput(e.target.value)}
              placeholder="React, TypeScript, Tailwind CSS, Node.js (comma-separated)"
              className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
            />
          </div>

          {/* Uploads */}
          <div className="space-y-5 pt-4 border-t border-white/[0.08]">
            <ImageUploadField
              label="Project Logo"
              helperText="Square PNG, JPEG, WebP, or GIF up to 5 MB."
              value={logoUrl}
              token={token}
              aspectClass="aspect-square"
              onChange={setLogoUrl}
              onError={(msg) => onToast('error', msg)}
            />
            <ImageUploadField
              label="Project Banner"
              helperText="Recommended 4:3 or 16:9 landscape artwork up to 5 MB."
              value={bannerUrl}
              token={token}
              aspectClass="aspect-[4/3]"
              onChange={setBannerUrl}
              onError={(msg) => onToast('error', msg)}
            />
          </div>

          {/* URLs */}
          <div className="space-y-4 pt-4 border-t border-white/[0.08]">
            <h3 className="font-display text-sm font-semibold text-[#F4F5F7]">Project Links</h3>
            <div className="grid grid-cols-1 gap-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#C7CFDF]">Live Demo URL</label>
                <input
                  type="url"
                  value={demoUrl}
                  onChange={(e) => setDemoUrl(e.target.value)}
                  placeholder="https://demo.example.com"
                  className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm font-mono text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#C7CFDF]">Download URL</label>
                <input
                  type="url"
                  value={downloadUrl}
                  onChange={(e) => setDownloadUrl(e.target.value)}
                  placeholder="https://github.com/og-codes/project/releases"
                  className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm font-mono text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#C7CFDF]">Source Code URL</label>
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://github.com/og-codes/project"
                  className="w-full min-h-[42px] rounded-xl border border-white/12 bg-[#08090D]/80 px-3.5 text-sm font-mono text-[#F4F5F7] focus:border-[#FACC15]/60 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Screenshots Gallery */}
          <div className="space-y-3 pt-4 border-t border-white/[0.08]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-[#F4F5F7]">
                Screenshots & Gallery ({screenshots.length}/12)
              </h3>
              <div>
                <input
                  ref={screenshotInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleUploadScreenshot}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingScreenshot || screenshots.length >= 12}
                  onClick={() => screenshotInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#FACC15]/40 bg-[#FACC15]/10 px-3 text-xs font-semibold text-[#FACC15] hover:bg-[#FACC15]/20 disabled:opacity-50 transition-colors"
                >
                  {uploadingScreenshot ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  Upload Screenshot
                </button>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={screenshotUrlInput}
                onChange={(e) => setScreenshotUrlInput(e.target.value)}
                placeholder="Or paste screenshot https:// URL"
                className="flex-1 min-h-[40px] rounded-lg border border-white/10 bg-[#08090D]/80 px-3 text-xs font-mono text-[#E5E9F0] focus:border-[#FACC15]/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddScreenshotUrl}
                disabled={screenshots.length >= 12 || !screenshotUrlInput.trim()}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#F4F5F7] hover:border-[#FACC15]/50 disabled:opacity-40 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>

            {screenshots.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
                {screenshots.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="relative group aspect-[4/3] overflow-hidden rounded-xl border border-white/10 bg-[#08090D]"
                  >
                    <SmartImage src={url} alt={`Screenshot ${idx + 1}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setScreenshots((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1.5 right-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-black/80 text-white hover:bg-red-600 transition-colors"
                      aria-label={`Remove screenshot ${idx + 1}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Featured Switch */}
          <label className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.02] p-4 cursor-pointer">
            <div>
              <span className="text-sm font-medium text-[#F4F5F7] block">Featured Project</span>
              <span className="text-xs text-[#8E96A8]">
                Highlight this project in the homepage Featured Projects section.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isFeatured}
              onClick={() => setIsFeatured((prev) => !prev)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                isFeatured ? 'bg-[#FACC15]' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-[#08090D] transition-transform ${
                  isFeatured ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </label>

          {/* Footer Buttons */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-4 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[44px] rounded-xl border border-white/12 px-5 text-sm font-medium text-[#D1D6E2] hover:bg-white/[0.05] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || categories.length === 0}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#FACC15] px-6 text-sm font-semibold text-[#08090D] hover:bg-[#EAB308] disabled:opacity-60 transition-colors"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : project ? (
                'Save Changes'
              ) : (
                'Publish Project'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
