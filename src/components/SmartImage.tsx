import { useState } from 'react';
import { Layers } from 'lucide-react';
import { sanitizeAssetSrc } from '../lib/api.ts';

interface SmartImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  loading?: 'lazy' | 'eager';
}

export function SmartImage({
  src,
  alt,
  className = '',
  fallbackLabel,
  loading = 'lazy',
}: SmartImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const safeSrc = sanitizeAssetSrc(src);

  if (!safeSrc || failedSrc === safeSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#141824] via-[#0D1018] to-[#08090D] text-[#FACC15]/70 select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <Layers className="w-7 h-7 opacity-75" strokeWidth={1.6} />
        {fallbackLabel && (
          <span className="mt-2 px-3 text-center text-xs font-medium text-[#A1A8B8] truncate max-w-full">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(safeSrc)}
      className={className}
    />
  );
}
