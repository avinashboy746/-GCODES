import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import {
  checkAuthRateLimit,
  createSession,
  extractBearerToken,
  getOptionalAdminSession,
  getOptionalUserSession,
  hasOwnerUserAccount,
  hashPassword,
  isAdminSetupRequired,
  isEnvAdminConfigured,
  requireAdmin,
  revokeSession,
  verifyAdminCredentials,
  verifyPassword,
} from './server/auth.ts';
import {
  db,
  ensureUniqueCategorySlug,
  ensureUniqueProjectSlug,
  getDiscordProfile,
  getProjectBySlugOrId,
  getSettings,
  listCategories,
  listProjects,
  updateDiscordProfile,
  updateSettings,
} from './server/db.ts';
import { getMimeForExtension, MAX_IMAGE_BYTES, resolveSafeUploadPath, saveValidatedImage, uploadMiddleware } from './server/uploads.ts';
import {
  adminCredentialsSchema,
  adminLoginSchema,
  categorySchema,
  discordProfileSchema,
  isSafeExternalUrl,
  memberLoginSchema,
  memberRegisterSchema,
  projectSchema,
  settingsSchema,
} from './server/validation.ts';
import type { AdminAuthStatus, AdminOverview } from './shared/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security response headers (avoid X-Frame-Options so embedded preview iframes render cleanly)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function formatZodError(issues: Array<{ message: string }>): string {
  return issues[0]?.message || 'Invalid input provided.';
}

// ---------- Health & Uploaded Images ----------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/uploads/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  const safePath = resolveSafeUploadPath(filename);
  if (!safePath) {
    res.status(404).json({ error: 'Image not found.' });
    return;
  }
  res.setHeader('Content-Type', getMimeForExtension(filename));
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(safePath);
});

// ---------- Public Storefront APIs ----------

app.get('/api/settings', (_req, res) => {
  res.json(getSettings());
});

app.get('/api/profile', (_req, res) => {
  res.json(getDiscordProfile());
});

app.get('/api/categories', (_req, res) => {
  res.json(listCategories(true));
});

app.get('/api/projects', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 120) : '';
  const category = typeof req.query.category === 'string' ? req.query.category.slice(0, 100) : 'all';
  const featured = req.query.featured === 'true' || req.query.featured === '1';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'featured';
  res.json(listProjects({ search, category, featured, sort }));
});

app.get('/api/projects/:slug', (req, res) => {
  const slug = String(req.params.slug || '').slice(0, 120);
  const project = getProjectBySlugOrId(slug);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }

  db.prepare('UPDATE projects SET views_count = views_count + 1 WHERE id = ?').run(project.id);
  const related = listProjects({ category: project.categorySlug })
    .filter((p) => p.id !== project.id)
    .slice(0, 3);

  res.json({
    project: { ...project, viewsCount: project.viewsCount + 1 },
    related,
  });
});

app.post('/api/projects/:slug/download', (req, res) => {
  const slug = String(req.params.slug || '').slice(0, 120);
  const project = getProjectBySlugOrId(slug);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  if (!project.downloadUrl || !isSafeExternalUrl(project.downloadUrl)) {
    res.status(400).json({ error: 'No download link is configured for this project yet.' });
    return;
  }

  db.prepare('UPDATE projects SET downloads_count = downloads_count + 1 WHERE id = ?').run(project.id);
  res.json({
    downloadUrl: project.downloadUrl,
    downloadsCount: project.downloadsCount + 1,
  });
});

// ---------- Public Member Auth (Strictly Controlled by registration_enabled) ----------

app.get('/api/auth/me', (req, res) => {
  const session = getOptionalUserSession(req);
  const settings = getSettings();
  const ownerSetupRequired = !hasOwnerUserAccount();
  if (!session) {
    res.json({
      authenticated: false,
      user: null,
      registrationEnabled: settings.registrationEnabled,
      ownerSetupRequired,
    });
    return;
  }
  const user = db
    .prepare('SELECT id, username, email, role, created_at FROM users WHERE id = ? LIMIT 1')
    .get(session.subjectId) as
    | { id: string; username: string; email: string; role: string; created_at: string }
    | undefined;

  if (!user) {
    res.json({
      authenticated: false,
      user: null,
      registrationEnabled: settings.registrationEnabled,
      ownerSetupRequired,
    });
    return;
  }

  res.json({
    authenticated: true,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role === 'admin' ? 'admin' : 'member',
      createdAt: user.created_at,
    },
    registrationEnabled: settings.registrationEnabled,
    ownerSetupRequired,
  });
});

app.post('/api/auth/register', (req, res) => {
  const limit = checkAuthRateLimit(req, 'member-register');
  if (!limit.allowed) {
    res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    return;
  }

  const parsed = memberRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }

  const settings = getSettings();
  const { username, email, password } = parsed.data;
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const normalizedEmail = email.toLowerCase();
  const passwordHash = hashPassword(password);
  let assignedRole: 'admin' | 'member' = 'member';

  // Atomic check-and-insert so only the very first registered account can ever claim admin owner role
  db.exec('BEGIN IMMEDIATE');
  try {
    const ownerCountRow = db
      .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'")
      .get() as { count: number };
    const isFirstOwner = ownerCountRow.count === 0;

    if (!isFirstOwner && !settings.registrationEnabled) {
      db.exec('ROLLBACK');
      res.status(403).json({ error: 'Public registration is currently disabled.' });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?) LIMIT 1')
      .get(username, normalizedEmail) as { id: string } | undefined;
    if (existing) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'An account with that username or email already exists.' });
      return;
    }

    assignedRole = isFirstOwner ? 'admin' : 'member';
    db.prepare(
      'INSERT INTO users (id, username, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, username, normalizedEmail, passwordHash, assignedRole, createdAt);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('Member registration failed:', err);
    res.status(500).json({ error: 'Could not create account.' });
    return;
  }

  const token = createSession(assignedRole === 'admin' ? 'admin' : 'user', id, username);
  res.status(201).json({
    token,
    user: { id, username, email: normalizedEmail, role: assignedRole, createdAt },
  });
});

app.post('/api/auth/login', (req, res) => {
  const limit = checkAuthRateLimit(req, 'member-login');
  if (!limit.allowed) {
    res.status(429).json({ error: 'Too many login attempts. Please try again later.' });
    return;
  }

  const parsed = memberLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }

  const settings = getSettings();
  const { identifier, password } = parsed.data;
  const user = db
    .prepare(
      'SELECT id, username, email, password_hash, role, created_at FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?) LIMIT 1'
    )
    .get(identifier, identifier) as
    | { id: string; username: string; email: string; password_hash: string; role: string; created_at: string }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }

  const userRole: 'admin' | 'member' = user.role === 'admin' ? 'admin' : 'member';
  if (!settings.registrationEnabled && userRole !== 'admin') {
    res.status(403).json({ error: 'Member accounts are currently disabled.' });
    return;
  }

  const token = createSession(userRole === 'admin' ? 'admin' : 'user', user.id, user.username);
  res.json({
    token,
    user: { id: user.id, username: user.username, email: user.email, role: userRole, createdAt: user.created_at },
  });
});

app.post('/api/auth/logout', (req, res) => {
  revokeSession(extractBearerToken(req));
  res.json({ ok: true });
});

// ---------- Admin Auth (Always Independent from Public Registration) ----------

app.get('/api/admin/auth/status', (req, res) => {
  const session = getOptionalAdminSession(req);
  const status: AdminAuthStatus = {
    authenticated: Boolean(session),
    username: session?.subjectName || null,
    setupRequired: isAdminSetupRequired(),
    envManaged: isEnvAdminConfigured(),
  };
  res.json(status);
});

app.post('/api/admin/auth/setup', (req, res) => {
  const limit = checkAuthRateLimit(req, 'admin-setup');
  if (!limit.allowed) {
    res.status(429).json({ error: 'Too many attempts. Please wait and try again.' });
    return;
  }

  if (isEnvAdminConfigured()) {
    res.status(409).json({ error: 'Admin credentials are managed by environment variables.' });
    return;
  }

  const parsed = adminCredentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }

  const { username, password } = parsed.data;
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const passwordHash = hashPassword(password);

  // Atomic check-and-insert so only the first setup call can ever succeed
  db.exec('BEGIN IMMEDIATE');
  try {
    const countRow = db.prepare('SELECT COUNT(*) as count FROM admin_accounts').get() as { count: number };
    if (countRow.count > 0) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: 'An admin account is already configured. Please sign in.' });
      return;
    }

    db.prepare('INSERT INTO admin_accounts (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)').run(
      id,
      username,
      passwordHash,
      createdAt
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('Admin setup failed:', err);
    res.status(500).json({ error: 'Could not complete admin setup.' });
    return;
  }

  const token = createSession('admin', id, username);
  res.status(201).json({ token, username });
});

app.post('/api/admin/auth/login', (req, res) => {
  const limit = checkAuthRateLimit(req, 'admin-login');
  if (!limit.allowed) {
    res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes.' });
    return;
  }

  if (isAdminSetupRequired()) {
    res.status(409).json({ error: 'Admin setup is required before signing in.' });
    return;
  }

  const parsed = adminLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }

  const result = verifyAdminCredentials(parsed.data.username, parsed.data.password);
  if (!result.ok) {
    res.status(401).json({ error: 'Invalid admin username or password.' });
    return;
  }

  const token = createSession('admin', result.adminId, result.username);
  res.json({ token, username: result.username });
});

app.post('/api/admin/auth/logout', (req, res) => {
  revokeSession(extractBearerToken(req));
  res.json({ ok: true });
});

// ---------- Protected Admin Routes ----------

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const projects = listProjects({ sort: 'newest' });
  const totals = db
    .prepare(
      'SELECT COUNT(*) as total, SUM(CASE WHEN is_featured = 1 THEN 1 ELSE 0 END) as featured, COALESCE(SUM(downloads_count), 0) as downloads, COALESCE(SUM(views_count), 0) as views FROM projects'
    )
    .get() as { total: number; featured: number; downloads: number; views: number };

  const catCount = db.prepare('SELECT COUNT(*) as count FROM categories').get() as { count: number };
  const memberCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  const settings = getSettings();

  const overview: AdminOverview = {
    totalProjects: Number(totals.total || 0),
    featuredProjects: Number(totals.featured || 0),
    totalCategories: Number(catCount.count || 0),
    totalDownloads: Number(totals.downloads || 0),
    totalViews: Number(totals.views || 0),
    totalMembers: Number(memberCount.count || 0),
    registrationEnabled: settings.registrationEnabled,
    recentProjects: projects.slice(0, 6),
  };
  res.json(overview);
});

app.get('/api/admin/projects', requireAdmin, (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 120) : '';
  const category = typeof req.query.category === 'string' ? req.query.category.slice(0, 100) : 'all';
  res.json(listProjects({ search, category, sort: 'newest' }));
});

app.post('/api/admin/projects', requireAdmin, (req, res) => {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }

  const data = parsed.data;
  const cat = db.prepare('SELECT id FROM categories WHERE id = ? LIMIT 1').get(data.categoryId) as { id: string } | undefined;
  if (!cat) {
    res.status(400).json({ error: 'Selected category does not exist.' });
    return;
  }

  const id = crypto.randomUUID();
  const slug = ensureUniqueProjectSlug(data.name);
  const now = new Date().toISOString();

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

app.put('/api/admin/projects/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const existing = getProjectBySlugOrId(id);
  if (!existing) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }

  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }

  const data = parsed.data;
  const cat = db.prepare('SELECT id FROM categories WHERE id = ? LIMIT 1').get(data.categoryId) as { id: string } | undefined;
  if (!cat) {
    res.status(400).json({ error: 'Selected category does not exist.' });
    return;
  }

  const slug = existing.name === data.name ? existing.slug : ensureUniqueProjectSlug(data.name, existing.id);
  const now = new Date().toISOString();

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

app.patch('/api/admin/projects/:id/featured', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const existing = getProjectBySlugOrId(id);
  if (!existing) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const nextValue = typeof req.body?.isFeatured === 'boolean' ? req.body.isFeatured : !existing.isFeatured;
  db.prepare('UPDATE projects SET is_featured = ?, updated_at = ? WHERE id = ?').run(
    nextValue ? 1 : 0,
    new Date().toISOString(),
    existing.id
  );
  res.json(getProjectBySlugOrId(existing.id));
});

app.delete('/api/admin/projects/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const existing = getProjectBySlugOrId(id);
  if (!existing) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  db.prepare('DELETE FROM projects WHERE id = ?').run(existing.id);
  res.json({ ok: true, id: existing.id });
});

app.get('/api/admin/categories', requireAdmin, (_req, res) => {
  res.json(listCategories(true));
});

app.post('/api/admin/categories', requireAdmin, (req, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }

  const duplicate = db
    .prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(?) LIMIT 1')
    .get(parsed.data.name) as { id: string } | undefined;
  if (duplicate) {
    res.status(409).json({ error: 'A category with that name already exists.' });
    return;
  }

  const id = crypto.randomUUID();
  const slug = ensureUniqueCategorySlug(parsed.data.name);
  const now = new Date().toISOString();

  db.prepare('INSERT INTO categories (id, name, slug, sort_order, created_at) VALUES (?, ?, ?, ?, ?)').run(
    id,
    parsed.data.name,
    slug,
    parsed.data.sortOrder,
    now
  );

  res.status(201).json({ id, name: parsed.data.name, slug, sortOrder: parsed.data.sortOrder, projectCount: 0, createdAt: now });
});

app.put('/api/admin/categories/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const existing = db.prepare('SELECT id, name, slug, sort_order, created_at FROM categories WHERE id = ? LIMIT 1').get(id) as
    | { id: string; name: string; slug: string; sort_order: number; created_at: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }

  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }

  const duplicate = db
    .prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(?) AND id != ? LIMIT 1')
    .get(parsed.data.name, id) as { id: string } | undefined;
  if (duplicate) {
    res.status(409).json({ error: 'Another category already uses that name.' });
    return;
  }

  const slug = existing.name === parsed.data.name ? existing.slug : ensureUniqueCategorySlug(parsed.data.name, id);
  db.prepare('UPDATE categories SET name = ?, slug = ?, sort_order = ? WHERE id = ?').run(
    parsed.data.name,
    slug,
    parsed.data.sortOrder,
    id
  );

  res.json({ id, name: parsed.data.name, slug, sortOrder: parsed.data.sortOrder, createdAt: existing.created_at });
});

app.delete('/api/admin/categories/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  const existing = db.prepare('SELECT id FROM categories WHERE id = ? LIMIT 1').get(id) as { id: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ ok: true, id });
});

app.get('/api/admin/settings', requireAdmin, (_req, res) => {
  res.json(getSettings());
});

app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }
  res.json(updateSettings(parsed.data));
});

app.get('/api/admin/profile', requireAdmin, (_req, res) => {
  res.json(getDiscordProfile());
});

app.put('/api/admin/profile', requireAdmin, (req, res) => {
  const parsed = discordProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error.issues) });
    return;
  }
  res.json(updateDiscordProfile(parsed.data));
});

app.post('/api/admin/upload', requireAdmin, (req, res) => {
  uploadMiddleware.single('image')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: `Image must be ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB or smaller.` });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }
    if (err) {
      res.status(400).json({ error: 'Upload failed. Please try a different image.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Please select an image file to upload.' });
      return;
    }
    try {
      const saved = saveValidatedImage(req.file);
      res.status(201).json(saved);
    } catch (uploadErr) {
      const message = uploadErr instanceof Error ? uploadErr.message : 'Invalid image file.';
      res.status(400).json({ error: message });
    }
  });
});

// Unknown API routes return JSON 404
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global JSON error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.resolve(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OG STUDIO server running on http://0.0.0.0:${PORT}`);
  });
}

const isVercel = Boolean(process.env.VERCEL);

if (!isVercel) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export { app };
export default app;

