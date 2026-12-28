export interface Category {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  projectCount?: number;
  createdAt: string;
}

export interface Project {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  fullDescription: string;
  categoryId: string | null;
  categoryName: string;
  categorySlug: string;
  logoUrl: string;
  bannerUrl: string;
  technologies: string[];
  demoUrl: string;
  downloadUrl: string;
  sourceUrl: string;
  screenshots: string[];
  isFeatured: boolean;
  downloadsCount: number;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SiteSettings {
  siteName: string;
  siteTagline: string;
  siteLogo: string;
  heroBanner: string;
  heroHeading: string;
  heroSubtitle: string;
  footerText: string;
  drawerVersionText: string;
  discordUrl: string;
  youtubeUrl: string;
  githubUrl: string;
  contactEmail: string;
  showAdminLink: boolean;
  registrationEnabled: boolean;
}

export type DiscordStatusType = 'online' | 'dnd' | 'idle' | 'offline' | 'streaming';

export interface DiscordProfileButton {
  id: string;
  name: string;
  link: string;
  icon: 'discord' | 'youtube' | 'github' | 'globe' | 'code' | 'download' | 'link';
}

export interface DiscordProfileBadge {
  id: string;
  name: string;
  image: string;
  color: string;
}

export interface DiscordProfile {
  name: string;
  username: string;
  nickname: string;
  avatar: string;
  banner: string;
  statusType: DiscordStatusType;
  statusText: string;
  colorA: string;
  colorB: string;
  about: string;
  footer: string;
  decorationFile?: 'none' | 'matrix-frame' | 'ocean-frame' | 'flower-wreath';
  badges: DiscordProfileBadge[];
  buttons: DiscordProfileButton[];
}

export interface AdminAuthStatus {
  authenticated: boolean;
  username: string | null;
  setupRequired: boolean;
  envManaged: boolean;
}

export interface MemberUser {
  id: string;
  username: string;
  email: string;
  role?: 'admin' | 'member';
  createdAt: string;
}

export interface AdminOverview {
  totalProjects: number;
  featuredProjects: number;
  totalCategories: number;
  totalDownloads: number;
  totalViews: number;
  totalMembers: number;
  registrationEnabled: boolean;
  recentProjects: Project[];
}
