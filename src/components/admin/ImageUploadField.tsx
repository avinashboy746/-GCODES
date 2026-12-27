import { ChangeEvent, useRef, useState } from 'react';
import { Loader2, Trash2, Upload } from 'lucide-react';
import { adminApi } from '../../lib/api.ts';
import { SmartImage } from '../SmartImage.tsx';

interface ImageUploadFieldProps {
  label: string;
  helperText?: string;
  value: string;
  token: string;
  aspectClass?: string;
  onChange: (url: string) => void;
  onError: (msg: string) => void;
}

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MAX_BYTES = 5 * 1024 * 1024;

export function ImageUploadField({
  label,
  helperText,
  value,
  token,
  aspectClass = 'aspect-[16/9]',
  onChange,
  onError,
}: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      onError('Please upload a PNG, JPEG, WebP, or GIF image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      onError('Image must be 5 MB or smaller.');
      return;
    }

    setUploading(true);
    try {
      const result = await adminApi.uploadImage(token, file);
      onChange(result.url);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-[#D1D6E2]">{label}</label>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="inline-flex items-center gap-1 text-xs text-[#98A0B2] hover:text-red-400 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-start">
        <div
          className={`w-full sm:w-36 ${aspectClass} overflow-hidden rounded-xl border border-white/10 bg-[#08090D] shrink-0`}
        >
          <SmartImage
            src={value}
            alt={label}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex-1 space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#FACC15]/40 bg-[#FACC15]/10 px-3.5 py-2 text-xs font-semibold text-[#FACC15] hover:bg-[#FACC15]/20 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  Upload Image
                </>
              )}
            </button>
          </div>

          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Or paste an https:// image URL"
            className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#08090D]/80 px-3 text-xs font-mono text-[#E5E9F0] placeholder:text-[#6E7688] focus:border-[#FACC15]/60 focus:outline-none"
          />

          {helperText && <p className="text-[11px] text-[#7D8598]">{helperText}</p>}
        </div>
      </div>
    </div>
  );
}
