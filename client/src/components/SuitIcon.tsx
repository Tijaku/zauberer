import type { Suit } from '@wizcord/shared';

interface SuitIconProps {
  suit: Suit;
  className?: string;
}

/** Elements match the suit colours: Feuer, Sonne, Baum, Tropfen. */
export function SuitIcon({ suit, className = 'h-5 w-5' }: SuitIconProps) {
  const common = { viewBox: '0 0 24 24', className, 'aria-hidden': true as const };

  if (suit === 'red') {
    return (
      <svg {...common} fill="currentColor">
        <path d="M12.4 2.2c.7 3.1-2.4 4.3-2.4 7.1 0 1 .6 1.8 1.4 2.1-.5-1.7.4-3.4 1.8-4.6 2.6 2.2 4.8 5.2 4.8 8.5a5.9 5.9 0 0 1-11.8 0c0-4.7 3.7-7.4 6.2-13.1Z" />
        <path d="M12.2 12.6c-1.3 1.6-2 2.7-2 3.8a2.2 2.2 0 0 0 4.4 0c0-1.1-.7-2.2-2.4-3.8Z" fill="white" opacity=".45" />
      </svg>
    );
  }

  if (suit === 'yellow') {
    return (
      <svg {...common} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
        <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
        <path d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3M4.8 4.8l2.1 2.1M17.1 17.1l2.1 2.1M19.2 4.8l-2.1 2.1M6.9 17.1l-2.1 2.1" />
      </svg>
    );
  }

  if (suit === 'green') {
    return (
      <svg {...common} fill="currentColor">
        <path d="M12 2.2 5.7 10.6h3.1L4.6 16.3h4.3v4.4h6.2v-4.4h4.3l-4.2-5.7h3.1L12 2.2Z" />
        <path d="M10.5 20.6h3v3.2h-3z" opacity=".75" />
      </svg>
    );
  }

  return (
    <svg {...common} fill="currentColor">
      <path d="M12 2.1c-2.7 4.3-6.4 8.1-6.4 12.1a6.4 6.4 0 0 0 12.8 0c0-4-3.7-7.8-6.4-12.1Z" />
      <path d="M9.5 14.6c.2 1.4 1.1 2.3 2.5 2.6-1.9.6-3.7-.3-4.1-2 .2-.3.9-.6 1.6-.6Z" fill="white" opacity=".5" />
    </svg>
  );
}
