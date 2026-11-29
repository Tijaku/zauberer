import { useEffect, useState } from 'react';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  connected?: boolean;
  className?: string;
}

const SIZES = {
  xs: 'h-6 w-6 text-[0.6rem]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-12 w-12 text-sm',
  lg: 'h-16 w-16 text-lg',
};

export function Avatar({ name, src, size = 'md', connected, className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?';

  const hue = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;

  return (
    <div className={`medallion ${SIZES[size]} ${className}`}>
      {src && !failed ? (
        <img src={src} alt={name} onError={() => setFailed(true)} className="rounded-full object-cover" />
      ) : (
        <div
          className="grid place-items-center rounded-full font-display font-bold text-[#f7e3a6]"
          style={{ background: `linear-gradient(140deg, hsl(${hue} 55% 36%), hsl(${(hue + 70) % 360} 60% 18%))` }}
          aria-label={name}
        >
          {initials}
        </div>
      )}
      {connected !== undefined && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-ink ${
            connected ? 'bg-emerald-400' : 'bg-slate-500'
          }`}
          title={connected ? 'Verbunden' : 'Offline'}
        />
      )}
    </div>
  );
}
