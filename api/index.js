// server.ts
import "dotenv/config";
import crypto4 from "node:crypto";
import fs3 from "node:fs";
import path3 from "node:path";
import express from "express";
import multer2 from "multer";

// server/auth.ts
import crypto2 from "node:crypto";

// server/db.ts
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

// server/validation.ts
import { z } from "zod";
var SAFE_RELATIVE_PREFIXES = ["/api/uploads/", "/src/assets/images/"];
function isSafeUrl(value) {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (SAFE_RELATIVE_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
    if (trimmed.includes("..") || trimmed.includes("\\") || /[\u0000-\u001f]/.test(trimmed)) {
      return false;
    }
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
function isSafeExternalUrl(value) {
  const trimmed = value.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
function slugify(input) {
  const base = input.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 72);
  return base || "item";
}
var optionalSafeAssetUrl = z.string().trim().max(1e3, "URL is too long").refine(isSafeUrl, "Use a valid https://, http://, or uploaded image URL");
var optionalSafeLinkUrl = z.string().trim().max(1e3, "URL is too long").refine(isSafeExternalUrl, "URL must start with https:// or http://");
var categorySchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters").max(48, "Category name is too long"),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0)
});
var projectSchema = z.object({
  name: z.string().trim().min(2, "Project name must be at least 2 characters").max(120, "Project name is too long"),
  shortDescription: z.string().trim().min(10, "Short description must be at least 10 characters").max(240, "Short description must be 240 characters or fewer"),
  fullDescription: z.string().trim().min(10, "Full description must be at least 10 characters").max(8e3, "Full description is too long"),
  categoryId: z.string().trim().min(1, "Please select a category").max(100),
  logoUrl: optionalSafeAssetUrl.optional().default(""),
  bannerUrl: optionalSafeAssetUrl.optional().default(""),
  technologies: z.array(z.string().trim().min(1).max(40)).max(20, "Maximum 20 technologies").optional().default([]),
  demoUrl: optionalSafeLinkUrl.optional().default(""),
  downloadUrl: optionalSafeLinkUrl.optional().default(""),
  sourceUrl: optionalSafeLinkUrl.optional().default(""),
  screenshots: z.array(optionalSafeAssetUrl.refine((v) => v.length > 0, "Screenshot URL cannot be empty")).max(12, "Maximum 12 screenshots").optional().default([]),
  isFeatured: z.boolean().optional().default(false)
});
var settingsSchema = z.object({
  siteName: z.string().trim().min(2, "Website name is required").max(60),
  siteTagline: z.string().trim().max(180).optional().default(""),
  siteLogo: optionalSafeAssetUrl.optional().default(""),
  heroBanner: optionalSafeAssetUrl.optional().default(""),
  heroHeading: z.string().trim().min(3, "Hero heading is required").max(140),
  heroSubtitle: z.string().trim().max(320).optional().default(""),
  footerText: z.string().trim().min(2, "Footer text is required").max(160),
  drawerVersionText: z.string().trim().max(80).optional().default(""),
  discordUrl: optionalSafeLinkUrl.optional().default(""),
  youtubeUrl: optionalSafeLinkUrl.optional().default(""),
  githubUrl: optionalSafeLinkUrl.optional().default(""),
  contactEmail: z.string().trim().max(160).refine((v) => v === "" || z.string().email().safeParse(v).success, "Enter a valid email address").optional().default(""),
  showAdminLink: z.boolean().optional().default(true),
  registrationEnabled: z.boolean()
});
var hexColorSchema = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Use a valid 6-digit hex color like #FACC15");
var discordProfileSchema = z.object({
  name: z.string().trim().min(1, "Display name is required").max(80),
  username: z.string().trim().max(60).optional().default(""),
  nickname: z.string().trim().max(60).optional().default(""),
  avatar: optionalSafeAssetUrl.optional().default(""),
  banner: optionalSafeAssetUrl.optional().default(""),
  statusType: z.enum(["online", "dnd", "idle", "offline", "streaming"]).default("online"),
  statusText: z.string().trim().max(140).optional().default(""),
  colorA: hexColorSchema.optional().default("#FACC15"),
  colorB: hexColorSchema.optional().default("#5865F2"),
  about: z.string().trim().max(1200).optional().default(""),
  footer: z.string().trim().max(160).optional().default(""),
  decorationFile: z.enum(["none", "matrix-frame", "ocean-frame", "flower-wreath"]).optional().default("none"),
  badges: z.array(
    z.object({
      id: z.string().trim().min(1).max(64),
      name: z.string().trim().min(1, "Badge name is required").max(60),
      image: optionalSafeAssetUrl.refine((v) => v.length > 0, "Badge image URL is required"),
      color: hexColorSchema.optional().default("#FACC15")
    })
  ).max(16, "Maximum 16 badges").optional().default([]),
  buttons: z.array(
    z.object({
      id: z.string().trim().min(1).max(64),
      name: z.string().trim().min(1, "Button label is required").max(60),
      link: optionalSafeLinkUrl.refine((v) => v.length > 0, "Button link must start with https:// or http://"),
      icon: z.enum(["discord", "youtube", "github", "globe", "code", "download", "link"]).default("link")
    })
  ).max(12, "Maximum 12 buttons").optional().default([])
});
var adminCredentialsSchema = z.object({
  username: z.string().trim().min(3, "Username must be at least 3 characters").max(48, "Username is too long").regex(/^[a-zA-Z0-9._-]+$/, "Username can only contain letters, numbers, dots, underscores, and hyphens"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128, "Password is too long")
});
var adminLoginSchema = z.object({
  username: z.string().trim().min(1, "Username is required").max(80),
  password: z.string().min(1, "Password is required").max(128)
});
var memberRegisterSchema = z.object({
  username: z.string().trim().min(3, "Username must be at least 3 characters").max(36).regex(/^[a-zA-Z0-9._-]+$/, "Username can only contain letters, numbers, dots, underscores, and hyphens"),
  email: z.string().trim().email("Enter a valid email address").max(160),
  password: z.string().min(8, "Password must be at least 8 characters").max(128)
});
var memberLoginSchema = z.object({
  identifier: z.string().trim().min(1, "Username or email is required").max(160),
  password: z.string().min(1, "Password is required").max(128)
});

// server/db.ts
var isVercel = Boolean(process.env.VERCEL);
var BUNDLED_DB_PATH = path.resolve(process.cwd(), "data", "ogstudio.sqlite");
var resolvedDbPath = process.env.DATABASE_PATH ? path.resolve(process.cwd(), process.env.DATABASE_PATH) : isVercel ? path.join(os.tmpdir(), "ogstudio.sqlite") : BUNDLED_DB_PATH;
fs.mkdirSync(path.dirname(resolvedDbPath), { recursive: true });
if (isVercel && !process.env.DATABASE_PATH && !fs.existsSync(resolvedDbPath) && fs.existsSync(BUNDLED_DB_PATH)) {
  try {
    fs.copyFileSync(BUNDLED_DB_PATH, resolvedDbPath);
  } catch {
  }
}
function openDatabase() {
  try {
    const instance = new DatabaseSync(resolvedDbPath);
    instance.exec(isVercel ? "PRAGMA journal_mode = DELETE;" : "PRAGMA journal_mode = WAL;");
    instance.exec("PRAGMA foreign_keys = ON;");
    instance.prepare("SELECT name FROM sqlite_master WHERE type='table' LIMIT 1").get();
    return instance;
  } catch (err) {
    if (!isVercel || process.env.DATABASE_PATH) throw err;
    console.error("SQLite /tmp copy failed to open, recreating clean database:", err);
    try {
      fs.rmSync(resolvedDbPath, { force: true });
      fs.rmSync(`${resolvedDbPath}-wal`, { force: true });
      fs.rmSync(`${resolvedDbPath}-shm`, { force: true });
    } catch {
    }
    const fresh = new DatabaseSync(resolvedDbPath);
    fresh.exec("PRAGMA journal_mode = DELETE;");
    fresh.exec("PRAGMA foreign_keys = ON;");
    return fresh;
  }
}
var db = openDatabase();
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
var userTableCols = db.prepare("PRAGMA table_info(users)").all();
if (!userTableCols.some((c) => c.name === "role")) {
  db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'member';");
}
function parseJsonStringArray(raw) {
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}
function seedDatabase() {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const defaultSettings = {
    site_name: "OG STUDIO",
    site_tagline: "Curated digital projects, starter kits, and developer tools built for speed.",
    site_logo: "/src/assets/images/og_studio_mascot_1798365335492.jpg",
    hero_banner: "/src/assets/images/og_hero_banner_1798365331672.jpg",
    hero_heading: "Digital projects built to ship.",
    hero_subtitle: "Explore polished web apps, UI systems, mobile templates, and automation engines crafted by \xD8G CODES. Preview live demos, inspect source code, and download instantly without an account.",
    footer_text: "MADE BY \xD8G CODES",
    drawer_version_text: "OG STUDIO v1.0",
    discord_url: "https://discord.com",
    youtube_url: "https://youtube.com",
    github_url: "https://github.com/og-codes",
    contact_email: "hello@ogcodes.dev",
    show_admin_link: "true",
    registration_enabled: "false",
    discord_profile: JSON.stringify(getDefaultDiscordProfile())
  };
  const insertSetting = db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
  for (const [key, value] of Object.entries(defaultSettings)) {
    insertSetting.run(key, value);
  }
  const categoryCountRow = db.prepare("SELECT COUNT(*) as count FROM categories").get();
  const projectCountRow = db.prepare("SELECT COUNT(*) as count FROM projects").get();
  if (categoryCountRow.count === 0 && projectCountRow.count === 0) {
    const initialCategories = [
      { id: crypto.randomUUID(), name: "Web Apps", slug: "web-apps", sortOrder: 1 },
      { id: crypto.randomUUID(), name: "UI Kits", slug: "ui-kits", sortOrder: 2 },
      { id: crypto.randomUUID(), name: "Automation", slug: "automation", sortOrder: 3 },
      { id: crypto.randomUUID(), name: "Mobile Apps", slug: "mobile-apps", sortOrder: 4 },
      { id: crypto.randomUUID(), name: "Developer Tools", slug: "developer-tools", sortOrder: 5 }
    ];
    const insertCategory = db.prepare(
      "INSERT INTO categories (id, name, slug, sort_order, created_at) VALUES (?, ?, ?, ?, ?)"
    );
    for (const cat of initialCategories) {
      insertCategory.run(cat.id, cat.name, cat.slug, cat.sortOrder, now);
    }
    const catBySlug = Object.fromEntries(initialCategories.map((c) => [c.slug, c.id]));
    const initialProjects = [
      {
        name: "Obsidian UI System",
        shortDescription: "A dark-mode React & Tailwind component library with accessible dialogs, forms, tables, and gold-accent design tokens.",
        fullDescription: "Obsidian UI System is a production-ready component starter designed for studios shipping high-contrast dark interfaces.\n\nIt includes pre-built navigation shells, searchable data tables, responsive slide-over drawers, and keyboard-accessible modal dialogs. Every token lives cleanly in Tailwind CSS v4 variables so you can adapt accents and typography in minutes.\n\nShips with full TypeScript types, responsive breakpoints for mobile through desktop, and clean documentation for integrating into Vite or Next.js workspaces.",
        categoryId: catBySlug["ui-kits"],
        logoUrl: "/src/assets/images/og_studio_mascot_1798365335492.jpg",
        bannerUrl: "/src/assets/images/project_banner_ui_kit_1798365331671.jpg",
        technologies: ["React", "TypeScript", "Tailwind CSS", "Lucide Icons", "Vite"],
        demoUrl: "https://github.com/og-codes",
        downloadUrl: "https://github.com/og-codes",
        sourceUrl: "https://github.com/og-codes",
        screenshots: [
          "/src/assets/images/project_banner_ui_kit_1798365331671.jpg",
          "/src/assets/images/og_hero_banner_1798365331672.jpg"
        ],
        isFeatured: 1
      },
      {
        name: "Vault Commerce Kit",
        shortDescription: "Full-stack digital storefront engine with instant product search, category filtering, media uploads, and an admin console.",
        fullDescription: "Vault Commerce Kit streamlines launching your own digital downloads or template showcase without monthly SaaS lock-in.\n\nBuilt on React, Express, and SQLite, it separates the public storefront completely from the protected admin workspace. Admins can publish products, upload custom banners, toggle featured items, and manage site branding from any phone or desktop browser.\n\nInput validation, safe URL filtering, and parameterized queries are wired in from the ground up so deployments stay fast and dependable.",
        categoryId: catBySlug["web-apps"],
        logoUrl: "/src/assets/images/og_studio_mascot_1798365335492.jpg",
        bannerUrl: "/src/assets/images/project_banner_storefront_1798365333907.jpg",
        technologies: ["React", "Node.js", "Express", "SQLite", "Zod"],
        demoUrl: "https://github.com/og-codes",
        downloadUrl: "https://github.com/og-codes",
        sourceUrl: "https://github.com/og-codes",
        screenshots: [
          "/src/assets/images/project_banner_storefront_1798365333907.jpg",
          "/src/assets/images/project_banner_ui_kit_1798365331671.jpg"
        ],
        isFeatured: 1
      },
      {
        name: "Kuro Bot Engine",
        shortDescription: "Modular Node.js task runner and webhook automation companion with clean scheduling, retries, and structured error logs.",
        fullDescription: "Kuro Bot Engine gives indie developers a reliable foundation for building notification bots, release webhooks, and scheduled background jobs.\n\nEach workflow module is defined with strict schema validation and retry policies so transient API failures recover cleanly. Designed with minimal memory overhead so it runs smoothly on compact VPS nodes or container hosts.\n\nIncludes sample adapters for release alerts, backup verification, and scheduled content publishing.",
        categoryId: catBySlug["automation"],
        logoUrl: "/src/assets/images/og_studio_mascot_1798365335492.jpg",
        bannerUrl: "/src/assets/images/project_banner_bot_engine_1798365334342.jpg",
        technologies: ["Node.js", "TypeScript", "REST API", "Cron", "SQLite"],
        demoUrl: "https://github.com/og-codes",
        downloadUrl: "https://github.com/og-codes",
        sourceUrl: "https://github.com/og-codes",
        screenshots: [
          "/src/assets/images/project_banner_bot_engine_1798365334342.jpg",
          "/src/assets/images/og_hero_banner_1798365331672.jpg"
        ],
        isFeatured: 1
      },
      {
        name: "Nocturne Mobile Shell",
        shortDescription: "Responsive mobile-first app template featuring thumb-friendly navigation, offline caching hooks, and crisp gesture cards.",
        fullDescription: "Nocturne Mobile Shell is built specifically for Android and iOS web apps that demand native-feeling touch targets and clean dark-mode ergonomics.\n\nIt pairs generous 44px minimum hit areas with lightweight CSS transitions, zero layout jitter, and accessible contrast tuned for OLED displays.\n\nReady to customize as a project companion, client portal, creator catalog, or installable Progressive Web App.",
        categoryId: catBySlug["mobile-apps"],
        logoUrl: "/src/assets/images/og_studio_mascot_1798365335492.jpg",
        bannerUrl: "/src/assets/images/project_banner_mobile_app_1798365334699.jpg",
        technologies: ["React", "Tailwind CSS", "TypeScript", "PWA"],
        demoUrl: "https://github.com/og-codes",
        downloadUrl: "https://github.com/og-codes",
        sourceUrl: "https://github.com/og-codes",
        screenshots: [
          "/src/assets/images/project_banner_mobile_app_1798365334699.jpg",
          "/src/assets/images/project_banner_storefront_1798365333907.jpg"
        ],
        isFeatured: 0
      }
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
function getDefaultDiscordProfile() {
  return {
    name: "T U Z H I \u{1F940}",
    username: "tuzhicodes",
    nickname: "TuZhi Codes",
    avatar: "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjHXDSo69quh8j6IsBuJ4zIW4yyQ3EFhlqVCkdTCA20DFp5rQuBbcY9EXBWD_1ATGvH0XDRiDU4DRXQy12P9EpexR2lEzXDF9RmzMnn1ti8ZNGIBJPIllIqY9vcv4u5WFYiK4dgWN7N9TyW7oy7KLaVT8LIkRfnLBr5IAfhnPiNop-rQLkz5gNHcKhyl-QO/s1024/file_00000000df18720881374740bf634620.png",
    banner: "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEiPe_P3kVBwu8Z5WdZxDRFgce6ylIBVIYRfcpuhGVrG9tShMJWerTMU8goc3OEtpA5Zs-P8Oh832Vb6en1BCM6rqMdT4jm9KtFZv3bgmOJYp6Knq6TQ_uV9pvDhA0XC2ponyB4rqztXOb2BEe41R3o77T8m5Lh6JS73H2_e5kOd7ND_SajWMswzwgmyqhtr/s736/229f824d9c404edc56b7fd1efe9a4df9_1.jpg",
    statusType: "dnd",
    statusText: "I Am TuZhi Codes \u2665\uFE0F",
    colorA: "#9b59b6",
    colorB: "#2ecc71",
    about: "\u{1F430} A Dreamer Who Never Sleeps !! \u{1F430}\nDeveloper | Gamer | Content Creator",
    footer: "\xA9 2026 Made with \u2764\uFE0F TuZhi Codes",
    decorationFile: "matrix-frame",
    badges: [
      { id: "badge-owner", name: "Owner", image: "https://cdn3.emoji.gg/emojis/561031-king.png", color: "#9b59b6" },
      {
        id: "badge-winner",
        name: "Winner Of TuZhi",
        image: "https://cdn3.emoji.gg/emojis/575836-chalice.png",
        color: "#9b59b6"
      },
      {
        id: "badge-hypesquad",
        name: "HypeSquad Balance",
        image: "https://cdn.discordapp.com/badge-icons/8a88d63823d8a71cd5e390baa45efa02.png",
        color: "#9b59b6"
      },
      {
        id: "badge-dev",
        name: "Active Developer",
        image: "https://cdn.discordapp.com/badge-icons/6bdc42827a38498929a4920da12695d9.png",
        color: "#2ecc71"
      },
      {
        id: "badge-early",
        name: "Early Supporter",
        image: "https://cdn.discordapp.com/badge-icons/7060786766c9c840eb3019e725d2b358.png",
        color: "#e67e22"
      },
      {
        id: "badge-nitro",
        name: "Nitro",
        image: "https://cdn.discordapp.com/badge-icons/2ba85e8026a8614b640c2837bcdfe21b.png",
        color: "#ff6b9d"
      },
      {
        id: "badge-boost",
        name: "Server Boosting",
        image: "https://cdn.discordapp.com/badge-icons/bf01d1073931f921909045f3a39fd264.png",
        color: "#3498db"
      }
    ],
    buttons: [
      { id: "btn-discord-support", name: "Discord Support", link: "https://discord.gg/gZKZQQdGMB", icon: "discord" },
      {
        id: "btn-discord-community",
        name: "Discord Community",
        link: "https://discord.gg/ERJdY5HYgx",
        icon: "discord"
      },
      { id: "btn-github", name: "GitHub", link: "https://github.com/tuzhicodes", icon: "github" },
      { id: "btn-youtube", name: "YouTube", link: "https://youtube.com/@TuZhiCodes", icon: "youtube" }
    ]
  };
}
function getSettings() {
  const rows = db.prepare("SELECT key, value FROM settings").all();
  const map = /* @__PURE__ */ new Map();
  for (const row of rows) {
    map.set(row.key, row.value);
  }
  return {
    siteName: map.get("site_name") || "OG STUDIO",
    siteTagline: map.get("site_tagline") || "",
    siteLogo: map.get("site_logo") || "",
    heroBanner: map.get("hero_banner") || "",
    heroHeading: map.get("hero_heading") || "Digital projects built to ship.",
    heroSubtitle: map.get("hero_subtitle") || "",
    footerText: map.get("footer_text") || "MADE BY \xD8G CODES",
    drawerVersionText: map.get("drawer_version_text") || "OG STUDIO",
    discordUrl: map.get("discord_url") || "",
    youtubeUrl: map.get("youtube_url") || "",
    githubUrl: map.get("github_url") || "",
    contactEmail: map.get("contact_email") || "",
    showAdminLink: map.get("show_admin_link") !== "false",
    registrationEnabled: map.get("registration_enabled") === "true"
  };
}
function updateSettings(settings) {
  const stmt = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  const entries = [
    ["site_name", settings.siteName],
    ["site_tagline", settings.siteTagline],
    ["site_logo", settings.siteLogo],
    ["hero_banner", settings.heroBanner],
    ["hero_heading", settings.heroHeading],
    ["hero_subtitle", settings.heroSubtitle],
    ["footer_text", settings.footerText],
    ["drawer_version_text", settings.drawerVersionText],
    ["discord_url", settings.discordUrl],
    ["youtube_url", settings.youtubeUrl],
    ["github_url", settings.githubUrl],
    ["contact_email", settings.contactEmail],
    ["show_admin_link", settings.showAdminLink ? "true" : "false"],
    ["registration_enabled", settings.registrationEnabled ? "true" : "false"]
  ];
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const [k, v] of entries) {
      stmt.run(k, v);
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return getSettings();
}
function getDiscordProfile() {
  const row = db.prepare("SELECT value FROM settings WHERE key = ? LIMIT 1").get("discord_profile");
  const fallback = getDefaultDiscordProfile();
  if (!row?.value) return fallback;
  try {
    const parsed = JSON.parse(row.value);
    return {
      ...fallback,
      ...parsed,
      badges: Array.isArray(parsed.badges) ? parsed.badges : fallback.badges,
      buttons: Array.isArray(parsed.buttons) ? parsed.buttons : fallback.buttons
    };
  } catch {
    return fallback;
  }
}
function updateDiscordProfile(profile) {
  db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(
    "discord_profile",
    JSON.stringify(profile)
  );
  return getDiscordProfile();
}
function listCategories(includeCounts = false) {
  if (includeCounts) {
    const rows2 = db.prepare(
      `SELECT c.id, c.name, c.slug, c.sort_order, c.created_at, COUNT(p.id) as project_count
         FROM categories c
         LEFT JOIN projects p ON p.category_id = c.id
         GROUP BY c.id
         ORDER BY c.sort_order ASC, c.name ASC`
    ).all();
    return rows2.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      sortOrder: r.sort_order,
      projectCount: Number(r.project_count),
      createdAt: r.created_at
    }));
  }
  const rows = db.prepare("SELECT id, name, slug, sort_order, created_at FROM categories ORDER BY sort_order ASC, name ASC").all();
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    sortOrder: r.sort_order,
    createdAt: r.created_at
  }));
}
function mapProject(row) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortDescription: row.short_description,
    fullDescription: row.full_description,
    categoryId: row.category_id,
    categoryName: row.category_name || "Uncategorized",
    categorySlug: row.category_slug || "uncategorized",
    logoUrl: row.logo_url || "",
    bannerUrl: row.banner_url || "",
    technologies: parseJsonStringArray(row.technologies),
    demoUrl: row.demo_url || "",
    downloadUrl: row.download_url || "",
    sourceUrl: row.source_url || "",
    screenshots: parseJsonStringArray(row.screenshots),
    isFeatured: row.is_featured === 1,
    downloadsCount: Number(row.downloads_count || 0),
    viewsCount: Number(row.views_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
var PROJECT_SELECT_BASE = `
  SELECT p.id, p.slug, p.name, p.short_description, p.full_description,
         p.category_id, c.name as category_name, c.slug as category_slug,
         p.logo_url, p.banner_url, p.technologies, p.demo_url, p.download_url,
         p.source_url, p.screenshots, p.is_featured, p.downloads_count, p.views_count,
         p.created_at, p.updated_at
  FROM projects p
  LEFT JOIN categories c ON c.id = p.category_id
`;
function listProjects(filters) {
  const conditions = [];
  const params = [];
  if (filters?.search && filters.search.trim()) {
    const q = `%${filters.search.trim().toLowerCase()}%`;
    conditions.push(
      "(LOWER(p.name) LIKE ? OR LOWER(p.short_description) LIKE ? OR LOWER(p.technologies) LIKE ? OR LOWER(COALESCE(c.name, '')) LIKE ?)"
    );
    params.push(q, q, q, q);
  }
  if (filters?.category && filters.category !== "all") {
    conditions.push("(c.slug = ? OR p.category_id = ?)");
    params.push(filters.category, filters.category);
  }
  if (filters?.featured) {
    conditions.push("p.is_featured = 1");
  }
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  let orderBy = "ORDER BY p.is_featured DESC, p.updated_at DESC";
  if (filters?.sort === "popular") {
    orderBy = "ORDER BY p.downloads_count DESC, p.views_count DESC, p.updated_at DESC";
  } else if (filters?.sort === "name") {
    orderBy = "ORDER BY LOWER(p.name) ASC";
  } else if (filters?.sort === "newest") {
    orderBy = "ORDER BY p.created_at DESC";
  }
  const sql = `${PROJECT_SELECT_BASE} ${whereClause} ${orderBy}`;
  const rows = db.prepare(sql).all(...params);
  return rows.map(mapProject);
}
function getProjectBySlugOrId(identifier) {
  const row = db.prepare(`${PROJECT_SELECT_BASE} WHERE p.slug = ? OR p.id = ? LIMIT 1`).get(identifier, identifier);
  return row ? mapProject(row) : null;
}
function ensureUniqueProjectSlug(baseName, excludeId) {
  const base = slugify(baseName);
  let candidate = base;
  let suffix = 2;
  while (true) {
    const existing = excludeId ? db.prepare("SELECT id FROM projects WHERE slug = ? AND id != ? LIMIT 1").get(candidate, excludeId) : db.prepare("SELECT id FROM projects WHERE slug = ? LIMIT 1").get(candidate);
    if (!existing) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}
function ensureUniqueCategorySlug(baseName, excludeId) {
  const base = slugify(baseName);
  let candidate = base;
  let suffix = 2;
  while (true) {
    const existing = excludeId ? db.prepare("SELECT id FROM categories WHERE slug = ? AND id != ? LIMIT 1").get(candidate, excludeId) : db.prepare("SELECT id FROM categories WHERE slug = ? LIMIT 1").get(candidate);
    if (!existing) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}
seedDatabase();

// server/auth.ts
var SESSION_TTL_MS = 1e3 * 60 * 60 * 24 * 7;
var RATE_WINDOW_MS = 1e3 * 60 * 15;
var RATE_MAX_ATTEMPTS = 12;
var rateBuckets = /* @__PURE__ */ new Map();
function hashPassword(password) {
  const salt = crypto2.randomBytes(16).toString("hex");
  const derived = crypto2.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const expectedBuf = Buffer.from(expectedHex, "hex");
    const derivedBuf = crypto2.scryptSync(password, salt, expectedBuf.length);
    return expectedBuf.length === derivedBuf.length && crypto2.timingSafeEqual(expectedBuf, derivedBuf);
  } catch {
    return false;
  }
}
function safeEqualStrings(a, b) {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  const maxLen = Math.max(bufA.length, bufB.length);
  const paddedA = Buffer.alloc(maxLen);
  const paddedB = Buffer.alloc(maxLen);
  bufA.copy(paddedA);
  bufB.copy(paddedB);
  return bufA.length === bufB.length && crypto2.timingSafeEqual(paddedA, paddedB);
}
function hashToken(token) {
  return crypto2.createHash("sha256").update(token).digest("hex");
}
var ADMIN_TOKEN_PREFIX = "adm1.";
var revokedSignedHashes = /* @__PURE__ */ new Set();
function getAdminTokenSigningKey() {
  const raw = process.env.SESSION_SECRET?.trim() || process.env.ADMIN_PASSWORD?.trim();
  if (!raw) return null;
  return crypto2.createHash("sha256").update(`og-studio-admin-session:${raw}`).digest();
}
function signAdminPayload(payloadB64, key) {
  return crypto2.createHmac("sha256", key).update(payloadB64).digest("base64url");
}
function createSignedAdminToken(subjectId, subjectName, expiresAtMs) {
  const key = getAdminTokenSigningKey();
  if (!key) return null;
  const payload = {
    t: "admin",
    id: subjectId,
    u: subjectName,
    exp: expiresAtMs,
    jti: crypto2.randomBytes(8).toString("hex")
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signAdminPayload(payloadB64, key);
  return `${ADMIN_TOKEN_PREFIX}${payloadB64}.${sig}`;
}
function verifySignedAdminToken(rawToken) {
  if (!rawToken.startsWith(ADMIN_TOKEN_PREFIX)) return null;
  const key = getAdminTokenSigningKey();
  if (!key) return null;
  const body = rawToken.slice(ADMIN_TOKEN_PREFIX.length);
  const dot = body.indexOf(".");
  if (dot <= 0) return null;
  const payloadB64 = body.slice(0, dot);
  const providedSig = body.slice(dot + 1);
  if (!payloadB64 || !providedSig) return null;
  const expectedSig = signAdminPayload(payloadB64, key);
  if (!safeEqualStrings(providedSig, expectedSig)) return null;
  const tokenHash = hashToken(rawToken);
  if (revokedSignedHashes.has(tokenHash)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (parsed.t !== "admin" || typeof parsed.id !== "string" || typeof parsed.u !== "string" || typeof parsed.exp !== "number" || parsed.exp <= Date.now()) {
      return null;
    }
    return {
      tokenHash,
      subjectType: "admin",
      subjectId: parsed.id,
      subjectName: parsed.u
    };
  } catch {
    return null;
  }
}
function isEnvAdminConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
}
function getEnvAdminUsername() {
  const raw = process.env.ADMIN_USERNAME?.trim();
  return raw && raw.length > 0 ? raw : "admin";
}
function hasClaimedAdminAccount() {
  const row = db.prepare("SELECT COUNT(*) as count FROM admin_accounts").get();
  return row.count > 0;
}
function hasOwnerUserAccount() {
  const row = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'").get();
  return row.count > 0;
}
function isAdminSetupRequired() {
  return !isEnvAdminConfigured() && !hasClaimedAdminAccount() && !hasOwnerUserAccount();
}
function verifyAdminCredentials(username, password) {
  const normalizedUser = username.trim();
  const normalizedPass = password.trim();
  if (isEnvAdminConfigured()) {
    const expectedUser = getEnvAdminUsername();
    const expectedPass = process.env.ADMIN_PASSWORD.trim();
    if (safeEqualStrings(normalizedUser.toLowerCase(), expectedUser.toLowerCase()) && (safeEqualStrings(password, expectedPass) || safeEqualStrings(normalizedPass, expectedPass))) {
      return { ok: true, adminId: "env-admin", username: expectedUser };
    }
  }
  const row = db.prepare("SELECT id, username, password_hash FROM admin_accounts WHERE LOWER(username) = LOWER(?) LIMIT 1").get(normalizedUser);
  if (row && verifyPassword(password, row.password_hash)) {
    return { ok: true, adminId: row.id, username: row.username };
  }
  const ownerRow = db.prepare(
    "SELECT id, username, password_hash FROM users WHERE role = 'admin' AND (LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)) LIMIT 1"
  ).get(normalizedUser, normalizedUser);
  if (ownerRow && verifyPassword(password, ownerRow.password_hash)) {
    return { ok: true, adminId: ownerRow.id, username: ownerRow.username };
  }
  return { ok: false };
}
function createSession(subjectType, subjectId, subjectName) {
  const now = /* @__PURE__ */ new Date();
  const expiresAtMs = now.getTime() + SESSION_TTL_MS;
  if (subjectType === "admin") {
    const signedToken = createSignedAdminToken(subjectId, subjectName, expiresAtMs);
    if (signedToken) {
      return signedToken;
    }
  }
  const rawToken = crypto2.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(expiresAtMs).toISOString();
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now.toISOString());
  db.prepare(
    "INSERT INTO sessions (token_hash, subject_type, subject_id, subject_name, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(tokenHash, subjectType, subjectId, subjectName, expiresAt, now.toISOString());
  return rawToken;
}
function revokeSession(rawToken) {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  if (rawToken.startsWith(ADMIN_TOKEN_PREFIX)) {
    revokedSignedHashes.add(tokenHash);
    if (revokedSignedHashes.size > 500) {
      revokedSignedHashes.clear();
    }
  }
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
}
function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token.length > 0 ? token : null;
}
function getValidSession(rawToken, expectedType) {
  if (!rawToken) return null;
  if (rawToken.startsWith(ADMIN_TOKEN_PREFIX)) {
    if (expectedType && expectedType !== "admin") return null;
    return verifySignedAdminToken(rawToken);
  }
  const tokenHash = hashToken(rawToken);
  const row = db.prepare("SELECT token_hash, subject_type, subject_id, subject_name, expires_at FROM sessions WHERE token_hash = ? LIMIT 1").get(tokenHash);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }
  if (expectedType && row.subject_type !== expectedType) return null;
  return {
    tokenHash: row.token_hash,
    subjectType: row.subject_type,
    subjectId: row.subject_id,
    subjectName: row.subject_name
  };
}
function requireAdmin(req, res, next) {
  const token = extractBearerToken(req);
  const session = getValidSession(token, "admin");
  if (!session) {
    res.status(401).json({ error: "Admin authentication required." });
    return;
  }
  req.session = session;
  next();
}
function getOptionalAdminSession(req) {
  return getValidSession(extractBearerToken(req), "admin");
}
function getOptionalUserSession(req) {
  return getValidSession(extractBearerToken(req));
}
function checkAuthRateLimit(req, scope) {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const key = `${scope}:${ip}`;
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return { allowed: true };
  }
  if (entry.count >= RATE_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1e3) };
  }
  entry.count += 1;
  return { allowed: true };
}

// server/uploads.ts
import crypto3 from "node:crypto";
import fs2 from "node:fs";
import os2 from "node:os";
import path2 from "node:path";
import multer from "multer";
var isVercel2 = Boolean(process.env.VERCEL);
var BUNDLED_UPLOADS_DIR = path2.resolve(process.cwd(), "data", "uploads");
var UPLOADS_DIR = isVercel2 ? path2.join(os2.tmpdir(), "ogstudio-uploads") : BUNDLED_UPLOADS_DIR;
fs2.mkdirSync(UPLOADS_DIR, { recursive: true });
var MAX_IMAGE_BYTES = 4 * 1024 * 1024;
var ALLOWED_MIME_TO_EXT = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif"
};
var uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1
  }
});
function detectImageType(buffer) {
  if (buffer.length < 12) return null;
  if (buffer[0] === 137 && buffer[1] === 80 && buffer[2] === 78 && buffer[3] === 71 && buffer[4] === 13 && buffer[5] === 10 && buffer[6] === 26 && buffer[7] === 10) {
    return { mime: "image/png", ext: "png" };
  }
  if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  const gifSig = buffer.subarray(0, 6).toString("ascii");
  if (gifSig === "GIF87a" || gifSig === "GIF89a") {
    return { mime: "image/gif", ext: "gif" };
  }
  const riff = buffer.subarray(0, 4).toString("ascii");
  const webp = buffer.subarray(8, 12).toString("ascii");
  if (riff === "RIFF" && webp === "WEBP") {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}
function saveValidatedImage(file) {
  if (!ALLOWED_MIME_TO_EXT[file.mimetype]) {
    throw new Error("Only PNG, JPEG, WebP, and GIF images are allowed.");
  }
  const detected = detectImageType(file.buffer);
  if (!detected) {
    throw new Error("The uploaded file is not a valid image.");
  }
  const filename = `${crypto3.randomUUID()}.${detected.ext}`;
  const targetPath = path2.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path2.sep)) {
    throw new Error("Invalid upload target path.");
  }
  fs2.writeFileSync(targetPath, file.buffer);
  return {
    url: `/api/uploads/${filename}`,
    filename,
    size: file.size
  };
}
var SAFE_UPLOAD_NAME_REGEX = /^[a-f0-9-]+\.(png|jpg|jpeg|webp|gif)$/;
function resolveSafeUploadPath(filename) {
  if (!SAFE_UPLOAD_NAME_REGEX.test(filename)) return null;
  const resolved = path2.resolve(UPLOADS_DIR, filename);
  if (resolved.startsWith(UPLOADS_DIR + path2.sep) && fs2.existsSync(resolved)) {
    return resolved;
  }
  if (isVercel2) {
    const bundled = path2.resolve(BUNDLED_UPLOADS_DIR, filename);
    if (bundled.startsWith(BUNDLED_UPLOADS_DIR + path2.sep) && fs2.existsSync(bundled)) {
      return bundled;
    }
  }
  return null;
}
function getMimeForExtension(filename) {
  const ext = path2.extname(filename).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "application/octet-stream";
}

// server.ts
var PORT = Number(process.env.PORT) || 3e3;
var app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});
function formatZodError(issues) {
  return issues[0]?.message || "Invalid input provided.";
}
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});
app.get("/api/uploads/:filename", (req, res) => {
  const filename = String(req.params.filename || "");
  const safePath = resolveSafeUploadPath(filename);
  if (!safePath) {
    res.status(404).json({ error: "Image not found." });
    return;
  }
  res.setHeader("Content-Type", getMimeForExtension(filename));
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(safePath);
});
app.get("/api/settings", (_req, res) => {
  res.json(getSettings());
});
app.get("/api/profile", (_req, res) => {
  res.json(getDiscordProfile());
});
app.get("/api/categories", (_req, res) => {
  res.json(listCategories(true));
});
app.get("/api/projects", (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search.slice(0, 120) : "";
  const category = typeof req.query.category === "string" ? req.query.category.slice(0, 100) : "all";
  const featured = req.query.featured === "true" || req.query.featured === "1";
  const sort = typeof req.query.sort === "string" ? req.query.sort : "featured";
  res.json(listProjects({ search, category, featured, sort }));
});
app.get("/api/projects/:slug", (req, res) => {
  const slug = String(req.params.slug || "").slice(0, 120);
  const project = getProjectBySlugOrId(slug);
  if (!project) {
    res.status(404).json({ error: "Project not found." });
    return;
  }
  db.prepare("UPDATE projects SET views_count = views_count + 1 WHERE id = ?").run(project.id);
  const related = listProjects({ category: project.categorySlug }).filter((p) => p.id !== project.id).slice(0, 3);
  res.json({
    project: { ...project, viewsCount: project.viewsCount + 1 },
    related
  });
});
app.post("/api/projects/:slug/download", (req, res) => {
  const slug = String(req.params.slug || "").slice(0, 120);
  const project = getProjectBySlugOrId(slug);
  if (!project) {
    res.status(404).json({ error: "Project not found." });
    return;
  }
  if (!project.downloadUrl || !isSafeExternalUrl(project.downloadUrl)) {
    res.status(400).json({ error: "No download link is configured for this project yet." });
    return;
  }
  db.prepare("UPDATE projects SET downloads_count = downloads_count + 1 WHERE id = ?").run(project.id);
  res.json({
    downloadUrl: project.downloadUrl,
    downloadsCount: project.downloadsCount + 1
  });
});
app.get("/api/auth/me", (req, res) => {
  const session = getOptionalUserSession(req);
  const settings = getSettings();
  const ownerSetupRequired = !hasOwnerUserAccount();
  if (!session) {
    res.json({
      authenticated: false,
      user: null,
      registrationEnabled: settings.registrationEnabled,
      ownerSetupRequired
    });
    return;
  }
  const user = db.prepare("SELECT id, username, email, role, created_at FROM users WHERE id = ? LIMIT 1").get(session.subjectId);
  if (!user) {
    res.json({
      authenticated: false,
      user: null,
      registrationEnabled: settings.registrationEnabled,
      ownerSetupRequired
    });
    return;
  }
  res.json({
    authenticated: true,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role === "admin" ? "admin" : "member",
      createdAt: user.created_at
    },
    registrationEnabled: settings.registrationEnabled,
    ownerSetupRequired
  });
});
app.post("/api/auth/register", (req, res) => {
  const limit = checkAuthRateLimit(req, "member-register");
  if (!limit.allowed) {
    res.status(429).json({ error: "Too many attempts. Please wait a few minutes and try again." });
    return;
  }
  const parsed = memberRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }
  const settings = getSettings();
  const { username, email, password } = parsed.data;
  const id = crypto4.randomUUID();
  const createdAt = (/* @__PURE__ */ new Date()).toISOString();
  const normalizedEmail = email.toLowerCase();
  const passwordHash = hashPassword(password);
  let assignedRole = "member";
  db.exec("BEGIN IMMEDIATE");
  try {
    const ownerCountRow = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'").get();
    const isFirstOwner = ownerCountRow.count === 0;
    if (!isFirstOwner && !settings.registrationEnabled) {
      db.exec("ROLLBACK");
      res.status(403).json({ error: "Public registration is currently disabled." });
      return;
    }
    const existing = db.prepare("SELECT id FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?) LIMIT 1").get(username, normalizedEmail);
    if (existing) {
      db.exec("ROLLBACK");
      res.status(409).json({ error: "An account with that username or email already exists." });
      return;
    }
    assignedRole = isFirstOwner ? "admin" : "member";
    db.prepare(
      "INSERT INTO users (id, username, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, username, normalizedEmail, passwordHash, assignedRole, createdAt);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    console.error("Member registration failed:", err);
    res.status(500).json({ error: "Could not create account." });
    return;
  }
  const token = createSession(assignedRole === "admin" ? "admin" : "user", id, username);
  res.status(201).json({
    token,
    user: { id, username, email: normalizedEmail, role: assignedRole, createdAt }
  });
});
app.post("/api/auth/login", (req, res) => {
  const limit = checkAuthRateLimit(req, "member-login");
  if (!limit.allowed) {
    res.status(429).json({ error: "Too many login attempts. Please try again later." });
    return;
  }
  const parsed = memberLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }
  const settings = getSettings();
  const { identifier, password } = parsed.data;
  const user = db.prepare(
    "SELECT id, username, email, password_hash, role, created_at FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?) LIMIT 1"
  ).get(identifier, identifier);
  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: "Invalid credentials." });
    return;
  }
  const userRole = user.role === "admin" ? "admin" : "member";
  if (!settings.registrationEnabled && userRole !== "admin") {
    res.status(403).json({ error: "Member accounts are currently disabled." });
    return;
  }
  const token = createSession(userRole === "admin" ? "admin" : "user", user.id, user.username);
  res.json({
    token,
    user: { id: user.id, username: user.username, email: user.email, role: userRole, createdAt: user.created_at }
  });
});
app.post("/api/auth/logout", (req, res) => {
  revokeSession(extractBearerToken(req));
  res.json({ ok: true });
});
app.get("/api/admin/auth/status", (req, res) => {
  const session = getOptionalAdminSession(req);
  const status = {
    authenticated: Boolean(session),
    username: session?.subjectName || null,
    setupRequired: isAdminSetupRequired(),
    envManaged: isEnvAdminConfigured()
  };
  res.json(status);
});
app.post("/api/admin/auth/setup", (req, res) => {
  const limit = checkAuthRateLimit(req, "admin-setup");
  if (!limit.allowed) {
    res.status(429).json({ error: "Too many attempts. Please wait and try again." });
    return;
  }
  if (isEnvAdminConfigured()) {
    res.status(409).json({ error: "Admin credentials are managed by environment variables." });
    return;
  }
  const parsed = adminCredentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }
  const { username, password } = parsed.data;
  const id = crypto4.randomUUID();
  const createdAt = (/* @__PURE__ */ new Date()).toISOString();
  const passwordHash = hashPassword(password);
  db.exec("BEGIN IMMEDIATE");
  try {
    const countRow = db.prepare("SELECT COUNT(*) as count FROM admin_accounts").get();
    if (countRow.count > 0) {
      db.exec("ROLLBACK");
      res.status(409).json({ error: "An admin account is already configured. Please sign in." });
      return;
    }
    db.prepare("INSERT INTO admin_accounts (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)").run(
      id,
      username,
      passwordHash,
      createdAt
    );
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    console.error("Admin setup failed:", err);
    res.status(500).json({ error: "Could not complete admin setup." });
    return;
  }
  const token = createSession("admin", id, username);
  res.status(201).json({ token, username });
});
app.post("/api/admin/auth/login", (req, res) => {
  const limit = checkAuthRateLimit(req, "admin-login");
  if (!limit.allowed) {
    res.status(429).json({ error: "Too many login attempts. Please wait a few minutes." });
    return;
  }
  if (isAdminSetupRequired()) {
    res.status(409).json({ error: "Admin setup is required before signing in." });
    return;
  }
  const parsed = adminLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }
  const result = verifyAdminCredentials(parsed.data.username, parsed.data.password);
  if (!result.ok) {
    res.status(401).json({ error: "Invalid admin username or password." });
    return;
  }
  const token = createSession("admin", result.adminId, result.username);
  res.json({ token, username: result.username });
});
app.post("/api/admin/auth/logout", (req, res) => {
  revokeSession(extractBearerToken(req));
  res.json({ ok: true });
});
app.get("/api/admin/overview", requireAdmin, (_req, res) => {
  const projects = listProjects({ sort: "newest" });
  const totals = db.prepare(
    "SELECT COUNT(*) as total, SUM(CASE WHEN is_featured = 1 THEN 1 ELSE 0 END) as featured, COALESCE(SUM(downloads_count), 0) as downloads, COALESCE(SUM(views_count), 0) as views FROM projects"
  ).get();
  const catCount = db.prepare("SELECT COUNT(*) as count FROM categories").get();
  const memberCount = db.prepare("SELECT COUNT(*) as count FROM users").get();
  const settings = getSettings();
  const overview = {
    totalProjects: Number(totals.total || 0),
    featuredProjects: Number(totals.featured || 0),
    totalCategories: Number(catCount.count || 0),
    totalDownloads: Number(totals.downloads || 0),
    totalViews: Number(totals.views || 0),
    totalMembers: Number(memberCount.count || 0),
    registrationEnabled: settings.registrationEnabled,
    recentProjects: projects.slice(0, 6)
  };
  res.json(overview);
});
app.get("/api/admin/projects", requireAdmin, (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search.slice(0, 120) : "";
  const category = typeof req.query.category === "string" ? req.query.category.slice(0, 100) : "all";
  res.json(listProjects({ search, category, sort: "newest" }));
});
app.post("/api/admin/projects", requireAdmin, (req, res) => {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }
  const data = parsed.data;
  const cat = db.prepare("SELECT id FROM categories WHERE id = ? LIMIT 1").get(data.categoryId);
  if (!cat) {
    res.status(400).json({ error: "Selected category does not exist." });
    return;
  }
  const id = crypto4.randomUUID();
  const slug = ensureUniqueProjectSlug(data.name);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.prepare(`
    INSERT INTO projects (
      id, slug, name, short_description, full_description, category_id,
      logo_url, banner_url, technologies, demo_url, download_url, source_url,
      screenshots, is_featured, downloads_count, views_count, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)
  `).run(
    id,
    slug,
    data.name,
    data.shortDescription,
    data.fullDescription,
    cat.id,
    data.logoUrl,
    data.bannerUrl,
    JSON.stringify(data.technologies),
    data.demoUrl,
    data.downloadUrl,
    data.sourceUrl,
    JSON.stringify(data.screenshots),
    data.isFeatured ? 1 : 0,
    now,
    now
  );
  const created = getProjectBySlugOrId(id);
  res.status(201).json(created);
});
app.put("/api/admin/projects/:id", requireAdmin, (req, res) => {
  const id = String(req.params.id || "");
  const existing = getProjectBySlugOrId(id);
  if (!existing) {
    res.status(404).json({ error: "Project not found." });
    return;
  }
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }
  const data = parsed.data;
  const cat = db.prepare("SELECT id FROM categories WHERE id = ? LIMIT 1").get(data.categoryId);
  if (!cat) {
    res.status(400).json({ error: "Selected category does not exist." });
    return;
  }
  const slug = existing.name === data.name ? existing.slug : ensureUniqueProjectSlug(data.name, existing.id);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.prepare(`
    UPDATE projects SET
      slug = ?, name = ?, short_description = ?, full_description = ?, category_id = ?,
      logo_url = ?, banner_url = ?, technologies = ?, demo_url = ?, download_url = ?,
      source_url = ?, screenshots = ?, is_featured = ?, updated_at = ?
    WHERE id = ?
  `).run(
    slug,
    data.name,
    data.shortDescription,
    data.fullDescription,
    cat.id,
    data.logoUrl,
    data.bannerUrl,
    JSON.stringify(data.technologies),
    data.demoUrl,
    data.downloadUrl,
    data.sourceUrl,
    JSON.stringify(data.screenshots),
    data.isFeatured ? 1 : 0,
    now,
    existing.id
  );
  res.json(getProjectBySlugOrId(existing.id));
});
app.patch("/api/admin/projects/:id/featured", requireAdmin, (req, res) => {
  const id = String(req.params.id || "");
  const existing = getProjectBySlugOrId(id);
  if (!existing) {
    res.status(404).json({ error: "Project not found." });
    return;
  }
  const nextValue = typeof req.body?.isFeatured === "boolean" ? req.body.isFeatured : !existing.isFeatured;
  db.prepare("UPDATE projects SET is_featured = ?, updated_at = ? WHERE id = ?").run(
    nextValue ? 1 : 0,
    (/* @__PURE__ */ new Date()).toISOString(),
    existing.id
  );
  res.json(getProjectBySlugOrId(existing.id));
});
app.delete("/api/admin/projects/:id", requireAdmin, (req, res) => {
  const id = String(req.params.id || "");
  const existing = getProjectBySlugOrId(id);
  if (!existing) {
    res.status(404).json({ error: "Project not found." });
    return;
  }
  db.prepare("DELETE FROM projects WHERE id = ?").run(existing.id);
  res.json({ ok: true, id: existing.id });
});
app.get("/api/admin/categories", requireAdmin, (_req, res) => {
  res.json(listCategories(true));
});
app.post("/api/admin/categories", requireAdmin, (req, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }
  const duplicate = db.prepare("SELECT id FROM categories WHERE LOWER(name) = LOWER(?) LIMIT 1").get(parsed.data.name);
  if (duplicate) {
    res.status(409).json({ error: "A category with that name already exists." });
    return;
  }
  const id = crypto4.randomUUID();
  const slug = ensureUniqueCategorySlug(parsed.data.name);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  db.prepare("INSERT INTO categories (id, name, slug, sort_order, created_at) VALUES (?, ?, ?, ?, ?)").run(
    id,
    parsed.data.name,
    slug,
    parsed.data.sortOrder,
    now
  );
  res.status(201).json({ id, name: parsed.data.name, slug, sortOrder: parsed.data.sortOrder, projectCount: 0, createdAt: now });
});
app.put("/api/admin/categories/:id", requireAdmin, (req, res) => {
  const id = String(req.params.id || "");
  const existing = db.prepare("SELECT id, name, slug, sort_order, created_at FROM categories WHERE id = ? LIMIT 1").get(id);
  if (!existing) {
    res.status(404).json({ error: "Category not found." });
    return;
  }
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }
  const duplicate = db.prepare("SELECT id FROM categories WHERE LOWER(name) = LOWER(?) AND id != ? LIMIT 1").get(parsed.data.name, id);
  if (duplicate) {
    res.status(409).json({ error: "Another category already uses that name." });
    return;
  }
  const slug = existing.name === parsed.data.name ? existing.slug : ensureUniqueCategorySlug(parsed.data.name, id);
  db.prepare("UPDATE categories SET name = ?, slug = ?, sort_order = ? WHERE id = ?").run(
    parsed.data.name,
    slug,
    parsed.data.sortOrder,
    id
  );
  res.json({ id, name: parsed.data.name, slug, sortOrder: parsed.data.sortOrder, createdAt: existing.created_at });
});
app.delete("/api/admin/categories/:id", requireAdmin, (req, res) => {
  const id = String(req.params.id || "");
  const existing = db.prepare("SELECT id FROM categories WHERE id = ? LIMIT 1").get(id);
  if (!existing) {
    res.status(404).json({ error: "Category not found." });
    return;
  }
  db.prepare("DELETE FROM categories WHERE id = ?").run(id);
  res.json({ ok: true, id });
});
app.get("/api/admin/settings", requireAdmin, (_req, res) => {
  res.json(getSettings());
});
app.put("/api/admin/settings", requireAdmin, (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }
  res.json(updateSettings(parsed.data));
});
app.get("/api/admin/profile", requireAdmin, (_req, res) => {
  res.json(getDiscordProfile());
});
app.put("/api/admin/profile", requireAdmin, (req, res) => {
  const parsed = discordProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }
  res.json(updateDiscordProfile(parsed.data));
});
app.post("/api/admin/upload", requireAdmin, (req, res) => {
  uploadMiddleware.single("image")(req, res, (err) => {
    if (err instanceof multer2.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        res.status(400).json({ error: `Image must be ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB or smaller.` });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }
    if (err) {
      res.status(400).json({ error: "Upload failed. Please try a different image." });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: "Please select an image file to upload." });
      return;
    }
    try {
      const saved = saveValidatedImage(req.file);
      res.status(201).json(saved);
    } catch (uploadErr) {
      const message = uploadErr instanceof Error ? uploadErr.message : "Invalid image file.";
      res.status(400).json({ error: message });
    }
  });
});
app.all("/api/*", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});
app.use((err, _req, res, _next) => {
  console.error("Unhandled server error:", err);
  res.status(500).json({ error: "An unexpected server error occurred." });
});
async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path3.resolve(process.cwd(), "dist");
    if (fs3.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path3.resolve(distDir, "index.html"));
      });
    }
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`OG STUDIO server running on http://0.0.0.0:${PORT}`);
  });
}
var isVercel3 = Boolean(process.env.VERCEL);
if (!isVercel3) {
  startServer().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}
var server_default = app;
export {
  app,
  server_default as default
};
