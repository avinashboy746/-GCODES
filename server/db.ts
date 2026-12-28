import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Category, DiscordProfile, Project, SiteSettings } from '../shared/types.ts';
import { slugify } from './validation.ts';

const isVercel = Boolean(process.env.VERCEL);
const BUNDLED_DB_PATH = path.resolve(process.cwd(), 'data', 'ogstudio.sqlite');
const resolvedDbPath = process.env.DATABASE_PATH
  ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
  : isVercel
    ? path.join(os.tmpdir(), 'ogstudio.sqlite')
    : BUNDLED_DB_PATH;

fs.mkdirSync(path.dirname(resolvedDbPath), { recursive: true });

if (isVercel && !process.env.DATABASE_PATH && !fs.existsSync(resolvedDbPath) && fs.existsSync(BUNDLED_DB_PATH)) {
  try {
    fs.copyFileSync(BUNDLED_DB_PATH, resolvedDbPath);
  } catch {
    // Fallback to creating and seeding a fresh DB in /tmp
  }
}

function openDatabase(): DatabaseSync {
  try {
    const instance = new DatabaseSync(resolvedDbPath);
    instance.exec(isVercel ? 'PRAGMA journal_mode = DELETE;' : 'PRAGMA journal_mode = WAL;');
    instance.exec('PRAGMA foreign_keys = ON;');
    // Force quick read check so corrupt copied files fail fast and recover cleanly
    instance.prepare("SELECT name FROM sqlite_master WHERE type='table' LIMIT 1").get();
    return instance;
  } catch (err) {
    if (!isVercel || process.env.DATABASE_PATH) throw err;
    console.error('SQLite /tmp copy failed to open, recreating clean database:', err);
    try {
      fs.rmSync(resolvedDbPath, { force: true });
      fs.rmSync(`${resolvedDbPath}-wal`, { force: true });
      fs.rmSync(`${resolvedDbPath}-shm`, { force: true });
    } catch {
      // ignore cleanup error
    }
    const fresh = new DatabaseSync(resolvedDbPath);
    fresh.exec('PRAGMA journal_mode = DELETE;');
    fresh.exec('PRAGMA foreign_keys = ON;');
    return fresh;
  }
}

export const db = openDatabase();

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    short_description TEXT NOT NULL,
    full_description TEXT NOT NULL,
    category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
    logo_url TEXT NOT NULL DEFAULT '',
    banner_url TEXT NOT NULL DEFAULT '',
    technologies TEXT NOT NULL DEFAULT '[]',
    demo_url TEXT NOT NULL DEFAULT '',
    download_url TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    screenshots TEXT NOT NULL DEFAULT '[]',
    is_featured INTEGER NOT NULL DEFAULT 0,
    downloads_count INTEGER NOT NULL DEFAULT 0,
    views_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_accounts (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    subject_type TEXT NOT NULL,
    subject_id TEXT NOT NULL,
    subject_name TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

const userTableCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
if (!userTableCols.some((c) => c.name === 'role')) {
  db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'member';");
}

function parseJsonStringArray(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function seedDatabase(): void {
  const now = new Date().toISOString();

  const defaultSettings: Record<string, string> = {
    site_name: 'OG STUDIO',
    site_tagline: 'Curated digital projects, starter kits, and developer tools built for speed.',
    site_logo: '/src/assets/images/og_studio_mascot_1798365335492.jpg',
    hero_banner: '/src/assets/images/og_hero_banner_1798365331672.jpg',
    hero_heading: 'Digital projects built to ship.',
    hero_subtitle:
      'Explore polished web apps, UI systems, mobile templates, and automation engines crafted by ØG CODES. Preview live demos, inspect source code, and download instantly without an account.',
    footer_text: 'MADE BY ØG CODES',
    drawer_version_text: 'OG STUDIO v1.0',
    discord_url: 'https://discord.com',
    youtube_url: 'https://youtube.com',
    github_url: 'https://github.com/og-codes',
    contact_email: 'hello@ogcodes.dev',
    show_admin_link: 'true',
    registration_enabled: 'false',
    discord_profile: JSON.stringify(getDefaultDiscordProfile()),
  };

  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [key, value] of Object.entries(defaultSettings)) {
    insertSetting.run(key, value);
  }

  const categoryCountRow = db.prepare('SELECT COUNT(*) as count FROM categories').get() as { count: number };
  const projectCountRow = db.prepare('SELECT COUNT(*) as count FROM projects').get() as { count: number };

  if (categoryCountRow.count === 0 && projectCountRow.count === 0) {
    const initialCategories = [
      { id: crypto.randomUUID(), name: 'Web Apps', slug: 'web-apps', sortOrder: 1 },
      { id: crypto.randomUUID(), name: 'UI Kits', slug: 'ui-kits', sortOrder: 2 },
      { id: crypto.randomUUID(), name: 'Automation', slug: 'automation', sortOrder: 3 },
      { id: crypto.randomUUID(), name: 'Mobile Apps', slug: 'mobile-apps', sortOrder: 4 },
      { id: crypto.randomUUID(), name: 'Developer Tools', slug: 'developer-tools', sortOrder: 5 },
    ];

    const insertCategory = db.prepare(
      'INSERT INTO categories (id, name, slug, sort_order, created_at) VALUES (?, ?, ?, ?, ?)'
    );
    for (const cat of initialCategories) {
      insertCategory.run(cat.id, cat.name, cat.slug, cat.sortOrder, now);
    }

    const catBySlug = Object.fromEntries(initialCategories.map((c) => [c.slug, c.id]));

    const initialProjects = [
      {
        name: 'Obsidian UI System',
        shortDescription:
          'A dark-mode React & Tailwind component library with accessible dialogs, forms, tables, and gold-accent design tokens.',
        fullDescription:
          'Obsidian UI System is a production-ready component starter designed for studios shipping high-contrast dark interfaces.\n\nIt includes pre-built navigation shells, searchable data tables, responsive slide-over drawers, and keyboard-accessible modal dialogs. Every token lives cleanly in Tailwind CSS v4 variables so you can adapt accents and typography in minutes.\n\nShips with full TypeScript types, responsive breakpoints for mobile through desktop, and clean documentation for integrating into Vite or Next.js workspaces.',
        categoryId: catBySlug['ui-kits'],
        logoUrl: '/src/assets/images/og_studio_mascot_1798365335492.jpg',
        bannerUrl: '/src/assets/images/project_banner_ui_kit_1798365331671.jpg',
        technologies: ['React', 'TypeScript', 'Tailwind CSS', 'Lucide Icons', 'Vite'],
        demoUrl: 'https://github.com/og-codes',
        downloadUrl: 'https://github.com/og-codes',
        sourceUrl: 'https://github.com/og-codes',
        screenshots: [
          '/src/assets/images/project_banner_ui_kit_1798365331671.jpg',
          '/src/assets/images/og_hero_banner_1798365331672.jpg',
        ],
        isFeatured: 1,
      },
      {
        name: 'Vault Commerce Kit',
        shortDescription:
          'Full-stack digital storefront engine with instant product search, category filtering, media uploads, and an admin console.',
        fullDescription:
          'Vault Commerce Kit streamlines launching your own digital downloads or template showcase without monthly SaaS lock-in.\n\nBuilt on React, Express, and SQLite, it separates the public storefront completely from the protected admin workspace. Admins can publish products, upload custom banners, toggle featured items, and manage site branding from any phone or desktop browser.\n\nInput validation, safe URL filtering, and parameterized queries are wired in from the ground up so deployments stay fast and dependable.',
        categoryId: catBySlug['web-apps'],
        logoUrl: '/src/assets/images/og_studio_mascot_1798365335492.jpg',
        bannerUrl: '/src/assets/images/project_banner_storefront_1798365333907.jpg',
        technologies: ['React', 'Node.js', 'Express', 'SQLite', 'Zod'],
        demoUrl: 'https://github.com/og-codes',
        downloadUrl: 'https://github.com/og-codes',
        sourceUrl: 'https://github.com/og-codes',
        screenshots: [
          '/src/assets/images/project_banner_storefront_1798365333907.jpg',
          '/src/assets/images/project_banner_ui_kit_1798365331671.jpg',
        ],
        isFeatured: 1,
      },
      {
        name: 'Kuro Bot Engine',
        shortDescription:
          'Modular Node.js task runner and webhook automation companion with clean scheduling, retries, and structured error logs.',
        fullDescription:
          'Kuro Bot Engine gives indie developers a reliable foundation for building notification bots, release webhooks, and scheduled background jobs.\n\nEach workflow module is defined with strict schema validation and retry policies so transient API failures recover cleanly. Designed with minimal memory overhead so it runs smoothly on compact VPS nodes or container hosts.\n\nIncludes sample adapters for release alerts, backup verification, and scheduled content publishing.',
        categoryId: catBySlug['automation'],
        logoUrl: '/src/assets/images/og_studio_mascot_1798365335492.jpg',
        bannerUrl: '/src/assets/images/project_banner_bot_engine_1798365334342.jpg',
        technologies: ['Node.js', 'TypeScript', 'REST API', 'Cron', 'SQLite'],
        demoUrl: 'https://github.com/og-codes',
        downloadUrl: 'https://github.com/og-codes',
        sourceUrl: 'https://github.com/og-codes',
        screenshots: [
          '/src/assets/images/project_banner_bot_engine_1798365334342.jpg',
          '/src/assets/images/og_hero_banner_1798365331672.jpg',
        ],
        isFeatured: 1,
      },
      {
        name: 'Nocturne Mobile Shell',
        shortDescription:
          'Responsive mobile-first app template featuring thumb-friendly navigation, offline caching hooks, and crisp gesture cards.',
        fullDescription:
          'Nocturne Mobile Shell is built specifically for Android and iOS web apps that demand native-feeling touch targets and clean dark-mode ergonomics.\n\nIt pairs generous 44px minimum hit areas with lightweight CSS transitions, zero layout jitter, and accessible contrast tuned for OLED displays.\n\nReady to customize as a project companion, client portal, creator catalog, or installable Progressive Web App.',
        categoryId: catBySlug['mobile-apps'],
        logoUrl: '/src/assets/images/og_studio_mascot_1798365335492.jpg',
        bannerUrl: '/src/assets/images/project_banner_mobile_app_1798365334699.jpg',
        technologies: ['React', 'Tailwind CSS', 'TypeScript', 'PWA'],
        demoUrl: 'https://github.com/og-codes',
        downloadUrl: 'https://github.com/og-codes',
        sourceUrl: 'https://github.com/og-codes',
        screenshots: [
          '/src/assets/images/project_banner_mobile_app_1798365334699.jpg',
          '/src/assets/images/project_banner_storefront_1798365333907.jpg',
        ],
        isFeatured: 0,
      },
    ];

    const insertProject = db.prepare(`
      INSERT INTO projects (
        id, slug, name, short_description, full_description, category_id,
        logo_url, banner_url, technologies, demo_url, download_url, source_url,
        screenshots, is_featured, downloads_count, views_count, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
    `);

    for (const p of initialProjects) {
      insertProject.run(
        crypto.randomUUID(),
        slugify(p.name),
        p.name,
        p.shortDescription,
        p.fullDescription,
        p.categoryId,
        p.logoUrl,
        p.bannerUrl,
        JSON.stringify(p.technologies),
        p.demoUrl,
        p.downloadUrl,
        p.sourceUrl,
        JSON.stringify(p.screenshots),
        p.isFeatured,
        now,
        now
      );
    }
  }
}

export function getDefaultDiscordProfile(): DiscordProfile {
  return {
    name: 'T U Z H I 🥀',
    username: 'tuzhicodes',
    nickname: 'TuZhi Codes',
    avatar:
      'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjHXDSo69quh8j6IsBuJ4zIW4yyQ3EFhlqVCkdTCA20DFp5rQuBbcY9EXBWD_1ATGvH0XDRiDU4DRXQy12P9EpexR2lEzXDF9RmzMnn1ti8ZNGIBJPIllIqY9vcv4u5WFYiK4dgWN7N9TyW7oy7KLaVT8LIkRfnLBr5IAfhnPiNop-rQLkz5gNHcKhyl-QO/s1024/file_00000000df18720881374740bf634620.png',
    banner:
      'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEiPe_P3kVBwu8Z5WdZxDRFgce6ylIBVIYRfcpuhGVrG9tShMJWerTMU8goc3OEtpA5Zs-P8Oh832Vb6en1BCM6rqMdT4jm9KtFZv3bgmOJYp6Knq6TQ_uV9pvDhA0XC2ponyB4rqztXOb2BEe41R3o77T8m5Lh6JS73H2_e5kOd7ND_SajWMswzwgmyqhtr/s736/229f824d9c404edc56b7fd1efe9a4df9_1.jpg',
    statusType: 'dnd',
    statusText: 'I Am TuZhi Codes ♥️',
    colorA: '#9b59b6',
    colorB: '#2ecc71',
    about: '🐰 A Dreamer Who Never Sleeps !! 🐰\nDeveloper | Gamer | Content Creator',
    footer: '© 2026 Made with ❤️ TuZhi Codes',
    decorationFile: 'matrix-frame',
    badges: [
      { id: 'badge-owner', name: 'Owner', image: 'https://cdn3.emoji.gg/emojis/561031-king.png', color: '#9b59b6' },
      {
        id: 'badge-winner',
        name: 'Winner Of TuZhi',
        image: 'https://cdn3.emoji.gg/emojis/575836-chalice.png',
        color: '#9b59b6',
      },
      {
        id: 'badge-hypesquad',
        name: 'HypeSquad Balance',
        image: 'https://cdn.discordapp.com/badge-icons/8a88d63823d8a71cd5e390baa45efa02.png',
        color: '#9b59b6',
      },
      {
        id: 'badge-dev',
        name: 'Active Developer',
        image: 'https://cdn.discordapp.com/badge-icons/6bdc42827a38498929a4920da12695d9.png',
        color: '#2ecc71',
      },
      {
        id: 'badge-early',
        name: 'Early Supporter',
        image: 'https://cdn.discordapp.com/badge-icons/7060786766c9c840eb3019e725d2b358.png',
        color: '#e67e22',
      },
      {
        id: 'badge-nitro',
        name: 'Nitro',
        image: 'https://cdn.discordapp.com/badge-icons/2ba85e8026a8614b640c2837bcdfe21b.png',
        color: '#ff6b9d',
      },
      {
        id: 'badge-boost',
        name: 'Server Boosting',
        image: 'https://cdn.discordapp.com/badge-icons/bf01d1073931f921909045f3a39fd264.png',
        color: '#3498db',
      },
    ],
    buttons: [
      { id: 'btn-discord-support', name: 'Discord Support', link: 'https://discord.gg/gZKZQQdGMB', icon: 'discord' },
      {
        id: 'btn-discord-community',
        name: 'Discord Community',
        link: 'https://discord.gg/ERJdY5HYgx',
        icon: 'discord',
      },
      { id: 'btn-github', name: 'GitHub', link: 'https://github.com/tuzhicodes', icon: 'github' },
      { id: 'btn-youtube', name: 'YouTube', link: 'https://youtube.com/@TuZhiCodes', icon: 'youtube' },
    ],
  };
}

export function getSettings(): SiteSettings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  const map = new Map<string, string>();
  for (const row of rows) {
    map.set(row.key, row.value);
  }
  return {
    siteName: map.get('site_name') || 'OG STUDIO',
    siteTagline: map.get('site_tagline') || '',
    siteLogo: map.get('site_logo') || '',
    heroBanner: map.get('hero_banner') || '',
    heroHeading: map.get('hero_heading') || 'Digital projects built to ship.',
    heroSubtitle: map.get('hero_subtitle') || '',
    footerText: map.get('footer_text') || 'MADE BY ØG CODES',
    drawerVersionText: map.get('drawer_version_text') || 'OG STUDIO',
    discordUrl: map.get('discord_url') || '',
    youtubeUrl: map.get('youtube_url') || '',
    githubUrl: map.get('github_url') || '',
    contactEmail: map.get('contact_email') || '',
    showAdminLink: map.get('show_admin_link') !== 'false',
    registrationEnabled: map.get('registration_enabled') === 'true',
  };
}

export function updateSettings(settings: SiteSettings): SiteSettings {
  const stmt = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  const entries: Array<[string, string]> = [
    ['site_name', settings.siteName],
    ['site_tagline', settings.siteTagline],
    ['site_logo', settings.siteLogo],
    ['hero_banner', settings.heroBanner],
    ['hero_heading', settings.heroHeading],
    ['hero_subtitle', settings.heroSubtitle],
    ['footer_text', settings.footerText],
    ['drawer_version_text', settings.drawerVersionText],
    ['discord_url', settings.discordUrl],
    ['youtube_url', settings.youtubeUrl],
    ['github_url', settings.githubUrl],
    ['contact_email', settings.contactEmail],
    ['show_admin_link', settings.showAdminLink ? 'true' : 'false'],
    ['registration_enabled', settings.registrationEnabled ? 'true' : 'false'],
  ];

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const [k, v] of entries) {
      stmt.run(k, v);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getSettings();
}

export function getDiscordProfile(): DiscordProfile {
  const row = db.prepare('SELECT value FROM settings WHERE key = ? LIMIT 1').get('discord_profile') as
    | { value: string }
    | undefined;
  const fallback = getDefaultDiscordProfile();
  if (!row?.value) return fallback;
  try {
    const parsed = JSON.parse(row.value) as Partial<DiscordProfile>;
    return {
      ...fallback,
      ...parsed,
      badges: Array.isArray(parsed.badges) ? parsed.badges : fallback.badges,
      buttons: Array.isArray(parsed.buttons) ? parsed.buttons : fallback.buttons,
    };
  } catch {
    return fallback;
  }
}

export function updateDiscordProfile(profile: DiscordProfile): DiscordProfile {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    'discord_profile',
    JSON.stringify(profile)
  );
  return getDiscordProfile();
}

export function listCategories(includeCounts = false): Category[] {
  if (includeCounts) {
    const rows = db
      .prepare(
        `SELECT c.id, c.name, c.slug, c.sort_order, c.created_at, COUNT(p.id) as project_count
         FROM categories c
         LEFT JOIN projects p ON p.category_id = c.id
         GROUP BY c.id
         ORDER BY c.sort_order ASC, c.name ASC`
      )
      .all() as Array<{
      id: string;
      name: string;
      slug: string;
      sort_order: number;
      created_at: string;
      project_count: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      sortOrder: r.sort_order,
      projectCount: Number(r.project_count),
      createdAt: r.created_at,
    }));
  }

  const rows = db
    .prepare('SELECT id, name, slug, sort_order, created_at FROM categories ORDER BY sort_order ASC, name ASC')
    .all() as Array<{ id: string; name: string; slug: string; sort_order: number; created_at: string }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    sortOrder: r.sort_order,
    createdAt: r.created_at,
  }));
}

interface RawProjectRow {
  id: string;
  slug: string;
  name: string;
  short_description: string;
  full_description: string;
  category_id: string | null;
  category_name: string | null;
  category_slug: string | null;
  logo_url: string;
  banner_url: string;
  technologies: string;
  demo_url: string;
  download_url: string;
  source_url: string;
  screenshots: string;
  is_featured: number;
  downloads_count: number;
  views_count: number;
  created_at: string;
  updated_at: string;
}

function mapProject(row: RawProjectRow): Project {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortDescription: row.short_description,
    fullDescription: row.full_description,
    categoryId: row.category_id,
    categoryName: row.category_name || 'Uncategorized',
    categorySlug: row.category_slug || 'uncategorized',
    logoUrl: row.logo_url || '',
    bannerUrl: row.banner_url || '',
    technologies: parseJsonStringArray(row.technologies),
    demoUrl: row.demo_url || '',
    downloadUrl: row.download_url || '',
    sourceUrl: row.source_url || '',
    screenshots: parseJsonStringArray(row.screenshots),
    isFeatured: row.is_featured === 1,
    downloadsCount: Number(row.downloads_count || 0),
    viewsCount: Number(row.views_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const PROJECT_SELECT_BASE = `
  SELECT p.id, p.slug, p.name, p.short_description, p.full_description,
         p.category_id, c.name as category_name, c.slug as category_slug,
         p.logo_url, p.banner_url, p.technologies, p.demo_url, p.download_url,
         p.source_url, p.screenshots, p.is_featured, p.downloads_count, p.views_count,
         p.created_at, p.updated_at
  FROM projects p
  LEFT JOIN categories c ON c.id = p.category_id
`;

export function listProjects(filters?: {
  search?: string;
  category?: string;
  featured?: boolean;
  sort?: string;
}): Project[] {
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filters?.search && filters.search.trim()) {
    const q = `%${filters.search.trim().toLowerCase()}%`;
    conditions.push(
      '(LOWER(p.name) LIKE ? OR LOWER(p.short_description) LIKE ? OR LOWER(p.technologies) LIKE ? OR LOWER(COALESCE(c.name, \'\')) LIKE ?)'
    );
    params.push(q, q, q, q);
  }

  if (filters?.category && filters.category !== 'all') {
    conditions.push('(c.slug = ? OR p.category_id = ?)');
    params.push(filters.category, filters.category);
  }

  if (filters?.featured) {
    conditions.push('p.is_featured = 1');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  let orderBy = 'ORDER BY p.is_featured DESC, p.updated_at DESC';
  if (filters?.sort === 'popular') {
    orderBy = 'ORDER BY p.downloads_count DESC, p.views_count DESC, p.updated_at DESC';
  } else if (filters?.sort === 'name') {
    orderBy = 'ORDER BY LOWER(p.name) ASC';
  } else if (filters?.sort === 'newest') {
    orderBy = 'ORDER BY p.created_at DESC';
  }

  const sql = `${PROJECT_SELECT_BASE} ${whereClause} ${orderBy}`;
  const rows = db.prepare(sql).all(...params) as unknown as RawProjectRow[];
  return rows.map(mapProject);
}

export function getProjectBySlugOrId(identifier: string): Project | null {
  const row = db
    .prepare(`${PROJECT_SELECT_BASE} WHERE p.slug = ? OR p.id = ? LIMIT 1`)
    .get(identifier, identifier) as unknown as RawProjectRow | undefined;
  return row ? mapProject(row) : null;
}

export function ensureUniqueProjectSlug(baseName: string, excludeId?: string): string {
  const base = slugify(baseName);
  let candidate = base;
  let suffix = 2;

  while (true) {
    const existing = excludeId
      ? (db.prepare('SELECT id FROM projects WHERE slug = ? AND id != ? LIMIT 1').get(candidate, excludeId) as
          | { id: string }
          | undefined)
      : (db.prepare('SELECT id FROM projects WHERE slug = ? LIMIT 1').get(candidate) as { id: string } | undefined);
    if (!existing) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

export function ensureUniqueCategorySlug(baseName: string, excludeId?: string): string {
  const base = slugify(baseName);
  let candidate = base;
  let suffix = 2;

  while (true) {
    const existing = excludeId
      ? (db.prepare('SELECT id FROM categories WHERE slug = ? AND id != ? LIMIT 1').get(candidate, excludeId) as
          | { id: string }
          | undefined)
      : (db.prepare('SELECT id FROM categories WHERE slug = ? LIMIT 1').get(candidate) as { id: string } | undefined);
    if (!existing) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

seedDatabase();
