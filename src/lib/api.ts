import type {
  AdminAuthStatus,
  AdminOverview,
  Category,
  DiscordProfile,
  MemberUser,
  Project,
  SiteSettings,
} from '../../shared/types.ts';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function safeParseUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/uploads/') || trimmed.startsWith('/src/assets/images/')) {
    if (trimmed.includes('..') || trimmed.includes('\\')) return '';
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizeHref(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function sanitizeAssetSrc(url: string): string {
  return safeParseUrl(url);
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }

  return data as T;
}

export const publicApi = {
  getSettings: () => requestJson<SiteSettings>('/api/settings'),
  getProfile: () => requestJson<DiscordProfile>('/api/profile'),
  getCategories: () => requestJson<Category[]>('/api/categories'),
  getProjects: (params?: { search?: string; category?: string; featured?: boolean; sort?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.category && params.category !== 'all') qs.set('category', params.category);
    if (params?.featured) qs.set('featured', 'true');
    if (params?.sort) qs.set('sort', params.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<Project[]>(`/api/projects${suffix}`);
  },
  getProjectDetail: (slug: string) =>
    requestJson<{ project: Project; related: Project[] }>(`/api/projects/${encodeURIComponent(slug)}`),
  recordDownload: (slug: string) =>
    requestJson<{ downloadUrl: string; downloadsCount: number }>(
      `/api/projects/${encodeURIComponent(slug)}/download`,
      { method: 'POST' }
    ),
};

export const memberApi = {
  me: (token: string | null) =>
    requestJson<{
      authenticated: boolean;
      user: MemberUser | null;
      registrationEnabled: boolean;
      ownerSetupRequired: boolean;
    }>('/api/auth/me', {}, token),
  register: (payload: { username: string; email: string; password: string }) =>
    requestJson<{ token: string; user: MemberUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { identifier: string; password: string }) =>
    requestJson<{ token: string; user: MemberUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: (token: string | null) =>
    requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, token),
};

export interface ProjectPayload {
  name: string;
  shortDescription: string;
  fullDescription: string;
  categoryId: string;
  logoUrl: string;
  bannerUrl: string;
  technologies: string[];
  demoUrl: string;
  downloadUrl: string;
  sourceUrl: string;
  screenshots: string[];
  isFeatured: boolean;
}

export const adminApi = {
  status: (token: string | null) => requestJson<AdminAuthStatus>('/api/admin/auth/status', {}, token),
  setup: (payload: { username: string; password: string }) =>
    requestJson<{ token: string; username: string }>('/api/admin/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { username: string; password: string }) =>
    requestJson<{ token: string; username: string }>('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: (token: string | null) =>
    requestJson<{ ok: boolean }>('/api/admin/auth/logout', { method: 'POST' }, token),
  overview: (token: string) => requestJson<AdminOverview>('/api/admin/overview', {}, token),
  listProjects: (token: string, search?: string, category?: string) => {
    const qs = new URLSearchParams();
    if (search) qs.set('search', search);
    if (category && category !== 'all') qs.set('category', category);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<Project[]>(`/api/admin/projects${suffix}`, {}, token);
  },
  createProject: (token: string, payload: ProjectPayload) =>
    requestJson<Project>(
      '/api/admin/projects',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  updateProject: (token: string, id: string, payload: ProjectPayload) =>
    requestJson<Project>(
      `/api/admin/projects/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),
  toggleFeatured: (token: string, id: string, isFeatured: boolean) =>
    requestJson<Project>(
      `/api/admin/projects/${encodeURIComponent(id)}/featured`,
      { method: 'PATCH', body: JSON.stringify({ isFeatured }) },
      token
    ),
  deleteProject: (token: string, id: string) =>
    requestJson<{ ok: boolean; id: string }>(
      `/api/admin/projects/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),
  listCategories: (token: string) => requestJson<Category[]>('/api/admin/categories', {}, token),
  createCategory: (token: string, payload: { name: string; sortOrder: number }) =>
    requestJson<Category>(
      '/api/admin/categories',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),
  updateCategory: (token: string, id: string, payload: { name: string; sortOrder: number }) =>
    requestJson<Category>(
      `/api/admin/categories/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),
  deleteCategory: (token: string, id: string) =>
    requestJson<{ ok: boolean; id: string }>(
      `/api/admin/categories/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),
  getSettings: (token: string) => requestJson<SiteSettings>('/api/admin/settings', {}, token),
  updateSettings: (token: string, payload: SiteSettings) =>
    requestJson<SiteSettings>(
      '/api/admin/settings',
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),
  getProfile: (token: string) => requestJson<DiscordProfile>('/api/admin/profile', {}, token),
  updateProfile: (token: string, payload: DiscordProfile) =>
    requestJson<DiscordProfile>(
      '/api/admin/profile',
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),
  uploadImage: (token: string, file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    return requestJson<{ url: string; filename: string; size: number }>(
      '/api/admin/upload',
      { method: 'POST', body: formData },
      token
    );
  },
};
