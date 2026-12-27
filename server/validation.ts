import { z } from 'zod';

const SAFE_RELATIVE_PREFIXES = ['/api/uploads/', '/src/assets/images/'];

export function isSafeUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;

  // Allow safe internal asset/upload paths without traversal
  if (SAFE_RELATIVE_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
    if (trimmed.includes('..') || trimmed.includes('\\') || /[\u0000-\u001f]/.test(trimmed)) {
      return false;
    }
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeExternalUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return base || 'item';
}

const optionalSafeAssetUrl = z
  .string()
  .trim()
  .max(1000, 'URL is too long')
  .refine(isSafeUrl, 'Use a valid https://, http://, or uploaded image URL');

const optionalSafeLinkUrl = z
  .string()
  .trim()
  .max(1000, 'URL is too long')
  .refine(isSafeExternalUrl, 'URL must start with https:// or http://');

export const categorySchema = z.object({
  name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(48, 'Category name is too long'),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
});

export const projectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(120, 'Project name is too long'),
  shortDescription: z
    .string()
    .trim()
    .min(10, 'Short description must be at least 10 characters')
    .max(240, 'Short description must be 240 characters or fewer'),
  fullDescription: z
    .string()
    .trim()
    .min(10, 'Full description must be at least 10 characters')
    .max(8000, 'Full description is too long'),
  categoryId: z.string().trim().min(1, 'Please select a category').max(100),
  logoUrl: optionalSafeAssetUrl.optional().default(''),
  bannerUrl: optionalSafeAssetUrl.optional().default(''),
  technologies: z
    .array(z.string().trim().min(1).max(40))
    .max(20, 'Maximum 20 technologies')
    .optional()
    .default([]),
  demoUrl: optionalSafeLinkUrl.optional().default(''),
  downloadUrl: optionalSafeLinkUrl.optional().default(''),
  sourceUrl: optionalSafeLinkUrl.optional().default(''),
  screenshots: z
    .array(optionalSafeAssetUrl.refine((v) => v.length > 0, 'Screenshot URL cannot be empty'))
    .max(12, 'Maximum 12 screenshots')
    .optional()
    .default([]),
  isFeatured: z.boolean().optional().default(false),
});

export const settingsSchema = z.object({
  siteName: z.string().trim().min(2, 'Website name is required').max(60),
  siteTagline: z.string().trim().max(180).optional().default(''),
  siteLogo: optionalSafeAssetUrl.optional().default(''),
  heroBanner: optionalSafeAssetUrl.optional().default(''),
  heroHeading: z.string().trim().min(3, 'Hero heading is required').max(140),
  heroSubtitle: z.string().trim().max(320).optional().default(''),
  footerText: z.string().trim().min(2, 'Footer text is required').max(160),
  drawerVersionText: z.string().trim().max(80).optional().default(''),
  discordUrl: optionalSafeLinkUrl.optional().default(''),
  youtubeUrl: optionalSafeLinkUrl.optional().default(''),
  githubUrl: optionalSafeLinkUrl.optional().default(''),
  contactEmail: z
    .string()
    .trim()
    .max(160)
    .refine((v) => v === '' || z.string().email().safeParse(v).success, 'Enter a valid email address')
    .optional()
    .default(''),
  showAdminLink: z.boolean().optional().default(true),
  registrationEnabled: z.boolean(),
});

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Use a valid 6-digit hex color like #FACC15');

export const discordProfileSchema = z.object({
  name: z.string().trim().min(1, 'Display name is required').max(80),
  username: z.string().trim().max(60).optional().default(''),
  nickname: z.string().trim().max(60).optional().default(''),
  avatar: optionalSafeAssetUrl.optional().default(''),
  banner: optionalSafeAssetUrl.optional().default(''),
  statusType: z.enum(['online', 'dnd', 'idle', 'offline', 'streaming']).default('online'),
  statusText: z.string().trim().max(140).optional().default(''),
  colorA: hexColorSchema.optional().default('#FACC15'),
  colorB: hexColorSchema.optional().default('#5865F2'),
  about: z.string().trim().max(1200).optional().default(''),
  footer: z.string().trim().max(160).optional().default(''),
  decorationFile: z.enum(['none', 'matrix-frame', 'ocean-frame', 'flower-wreath']).optional().default('none'),
  badges: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        name: z.string().trim().min(1, 'Badge name is required').max(60),
        image: optionalSafeAssetUrl.refine((v) => v.length > 0, 'Badge image URL is required'),
        color: hexColorSchema.optional().default('#FACC15'),
      })
    )
    .max(16, 'Maximum 16 badges')
    .optional()
    .default([]),
  buttons: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(64),
        name: z.string().trim().min(1, 'Button label is required').max(60),
        link: optionalSafeLinkUrl.refine((v) => v.length > 0, 'Button link must start with https:// or http://'),
        icon: z.enum(['discord', 'youtube', 'github', 'globe', 'code', 'download', 'link']).default('link'),
      })
    )
    .max(12, 'Maximum 12 buttons')
    .optional()
    .default([]),
});

export const adminCredentialsSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(48, 'Username is too long')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username can only contain letters, numbers, dots, underscores, and hyphens'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128, 'Password is too long'),
});

export const adminLoginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required').max(80),
  password: z.string().min(1, 'Password is required').max(128),
});

export const memberRegisterSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(36)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username can only contain letters, numbers, dots, underscores, and hyphens'),
  email: z.string().trim().email('Enter a valid email address').max(160),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const memberLoginSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or email is required').max(160),
  password: z.string().min(1, 'Password is required').max(128),
});
