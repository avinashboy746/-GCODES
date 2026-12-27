import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import multer from 'multer';

const isVercel = Boolean(process.env.VERCEL);
const BUNDLED_UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');
export const UPLOADS_DIR = isVercel
  ? path.join(os.tmpdir(), 'ogstudio-uploads')
  : BUNDLED_UPLOADS_DIR;
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB (fits under Vercel 4.5 MB body limit)

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
  },
});

function detectImageType(buffer: Buffer): { mime: string; ext: string } | null {
  if (buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // GIF: GIF87a or GIF89a
  const gifSig = buffer.subarray(0, 6).toString('ascii');
  if (gifSig === 'GIF87a' || gifSig === 'GIF89a') {
    return { mime: 'image/gif', ext: 'gif' };
  }

  // WebP: RIFF....WEBP
  const riff = buffer.subarray(0, 4).toString('ascii');
  const webp = buffer.subarray(8, 12).toString('ascii');
  if (riff === 'RIFF' && webp === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp' };
  }

  return null;
}

export function saveValidatedImage(file: Express.Multer.File): { url: string; filename: string; size: number } {
  if (!ALLOWED_MIME_TO_EXT[file.mimetype]) {
    throw new Error('Only PNG, JPEG, WebP, and GIF images are allowed.');
  }

  const detected = detectImageType(file.buffer);
  if (!detected) {
    throw new Error('The uploaded file is not a valid image.');
  }

  const filename = `${crypto.randomUUID()}.${detected.ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);

  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload target path.');
  }

  fs.writeFileSync(targetPath, file.buffer);
  return {
    url: `/api/uploads/${filename}`,
    filename,
    size: file.size,
  };
}

const SAFE_UPLOAD_NAME_REGEX = /^[a-f0-9-]+\.(png|jpg|jpeg|webp|gif)$/;

export function resolveSafeUploadPath(filename: string): string | null {
  if (!SAFE_UPLOAD_NAME_REGEX.test(filename)) return null;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
    return resolved;
  }
  if (isVercel) {
    const bundled = path.resolve(BUNDLED_UPLOADS_DIR, filename);
    if (bundled.startsWith(BUNDLED_UPLOADS_DIR + path.sep) && fs.existsSync(bundled)) {
      return bundled;
    }
  }
  return null;
}

export function getMimeForExtension(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'application/octet-stream';
}
