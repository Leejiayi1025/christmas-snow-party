import type { GameIconKey } from '../data/content';

export function GameIcon({ icon, size = 56 }: { icon: GameIconKey; size?: number }) {
  if (icon === 'snowball') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="34" cy="36" r="19" fill="#f4f9ff" />
        <circle cx="34" cy="36" r="19" fill="none" stroke="#bfe0ff" strokeWidth="2" />
        <circle cx="27" cy="30" r="5" fill="#ffffff" opacity="0.9" />
        <circle cx="20" cy="43" r="2.4" fill="#d6e8ff" />
        <circle cx="44" cy="45" r="2.8" fill="#d6e8ff" />
        <path d="M6 24h12M4 32h9M8 40h8" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" opacity="0.85" />
        <path d="M50 9c.7 3.1 1.6 4 4.7 4.7-3.1.7-4 1.6-4.7 4.7-.7-3.1-1.6-4-4.7-4.7 3.1-.7 4-1.6 4.7-4.7z" fill="#ffe08a" />
        <path d="M12 10c.5 2.2 1.1 2.8 3.3 3.3-2.2.5-2.8 1.1-3.3 3.3-.5-2.2-1.1-2.8-3.3-3.3 2.2-.5 2.8-1.1 3.3-3.3z" fill="#ffffff" opacity="0.8" />
      </svg>
    );
  }
  if (icon === 'sled') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <path d="M10 42c8 4 26 4 40-4" stroke="#fff2d0" strokeWidth="3.4" strokeLinecap="round" fill="none" opacity="0.65" />
        <path d="M8 48c10 5 30 5 48-5" stroke="#ffffff" strokeWidth="3.4" strokeLinecap="round" fill="none" opacity="0.4" />
        <path d="M16 22h28l-4 16H20z" fill="#ffe08a" />
        <path d="M16 22h28l-1.2 4.5H17.2z" fill="#ff7a70" />
        <path d="M13 42c0 4 3 7 8 7h24" stroke="#ffd36b" strokeWidth="3.6" strokeLinecap="round" fill="none" />
        <path d="M45 42v7" stroke="#ffd36b" strokeWidth="3.6" strokeLinecap="round" />
        <rect x="23" y="11" width="14" height="11" rx="4" fill="#e8453c" />
        <circle cx="30" cy="9" r="5" fill="#ffdcc6" />
        <path d="M25 7c1-4 9-4 10 0z" fill="#ffffff" />
        <circle cx="30" cy="3.4" r="2.4" fill="#ffffff" />
        <path d="M50 14c.5 2.3 1.2 3 3.5 3.5-2.3.5-3 1.2-3.5 3.5-.5-2.3-1.2-3-3.5-3.5 2.3-.5 3-1.2 3.5-3.5z" fill="#ffffff" />
      </svg>
    );
  }
  if (icon === 'whack') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <ellipse cx="30" cy="52" rx="22" ry="6.5" fill="#ffffff" opacity="0.92" />
        <ellipse cx="30" cy="51" rx="13" ry="4" fill="#7d5a4a" opacity="0.55" />
        <path d="M21 26c-2-5 0-8-3-11M39 26c2-5 0-8 3-11M18 22l-4-5M42 22l4-5" stroke="#8a5a2b" strokeWidth="3" strokeLinecap="round" fill="none" />
        <circle cx="30" cy="36" r="13" fill="#b4713d" />
        <ellipse cx="15.5" cy="31" rx="4.6" ry="3" transform="rotate(-28 15.5 31)" fill="#b4713d" />
        <ellipse cx="44.5" cy="31" rx="4.6" ry="3" transform="rotate(28 44.5 31)" fill="#b4713d" />
        <ellipse cx="15.5" cy="31" rx="2.4" ry="1.4" transform="rotate(-28 15.5 31)" fill="#f6c9a4" />
        <ellipse cx="44.5" cy="31" rx="2.4" ry="1.4" transform="rotate(28 44.5 31)" fill="#f6c9a4" />
        <ellipse cx="30" cy="41" rx="8.2" ry="5.8" fill="#f6d3ae" />
        <circle cx="25" cy="34" r="2.2" fill="#2b1c17" />
        <circle cx="35" cy="34" r="2.2" fill="#2b1c17" />
        <circle cx="25.7" cy="33.2" r="0.8" fill="#ffffff" />
        <circle cx="35.7" cy="33.2" r="0.8" fill="#ffffff" />
        <path d="M30 38c1.6 1.4 1.6 2.6 0 3.4-1.6-.8-1.6-2 0-3.4z" fill="#e8453c" />
        <path d="M26 43c2 1.6 6 1.6 8 0" stroke="#8a4a3a" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <g transform="rotate(34 48 15)">
          <rect x="46.2" y="8" width="3.6" height="22" rx="1.6" fill="#ffe08a" />
          <rect x="40" y="5" width="16" height="8" rx="3" fill="#f6b23c" />
          <rect x="41" y="6" width="14" height="2.6" rx="1.3" fill="#fff3cf" opacity="0.8" />
        </g>
        <path d="M9 12c.4 1.9.9 2.4 2.8 2.8-1.9.4-2.4.9-2.8 2.8-.4-1.9-.9-2.4-2.8-2.8 1.9-.4 2.4-.9 2.8-2.8z" fill="#ffffff" opacity="0.9" />
      </svg>
    );
  }
  if (icon === 'draw') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <path d="M32 10C18 10 8 20.6 8 33c0 11.6 9.6 20 21 20 4 0 5.4-2.2 4.4-4.4-1-2.4.6-4.6 3.2-4.6H43c7 0 13-5.4 13-13 0-11.4-10.8-21-24-21z" fill="#fff6ea" />
        <circle cx="20" cy="30" r="4" fill="#ff7a70" />
        <circle cx="29" cy="20" r="4" fill="#ffd36b" />
        <circle cx="41" cy="21" r="4" fill="#7fd0ff" />
        <circle cx="48" cy="31" r="3.6" fill="#3be0a3" />
        <circle cx="21" cy="41" r="3.4" fill="#c084fc" />
        <path d="M40 44l14-17 3.4 2.8-13.4 17.4-5.4 1.6 1.4-4.8z" fill="#ffe08a" stroke="#a66a12" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M52 27.5l3.4 2.8 1.8-2.3c.9-1.2.7-2.8-.6-3.8-1.2-.9-2.8-.7-3.7.5l-1 2.8z" fill="#e8453c" />
        <path d="M39.5 45l-1.5 4.8 5.4-1.6z" fill="#2b4a8f" />
      </svg>
    );
  }
  if (icon === 'quiz') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <path d="M32 52C18 43 10 36 10 26.5 10 19.6 15.4 15 21.6 15c4.2 0 8 2.2 10.4 5.8C34.4 17.2 38.2 15 42.4 15 48.6 15 54 19.6 54 26.5 54 36 46 43 32 52z" fill="#fff6ea" />
        <path d="M32 52C18 43 10 36 10 26.5 10 19.6 15.4 15 21.6 15c4.2 0 8 2.2 10.4 5.8V52z" fill="#ff7a70" />
        <circle cx="21" cy="29" r="3" fill="#081428" />
        <circle cx="43" cy="29" r="3" fill="#081428" />
        <circle cx="22" cy="28" r="1" fill="#ffffff" />
        <circle cx="44" cy="28" r="1" fill="#ffffff" />
        <path d="M27.5 37c2.6 3 6.4 3 9 0" stroke="#081428" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        <path d="M52 10c.6 2.7 1.4 3.5 4.1 4.1-2.7.6-3.5 1.4-4.1 4.1-.6-2.7-1.4-3.5-4.1-4.1 2.7-.6 3.5-1.4 4.1-4.1z" fill="#ffe08a" />
      </svg>
    );
  }
  if (icon === 'knowme') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <path d="M8 16c0-4 3.2-7 7.2-7h20.6c4 0 7.2 3 7.2 7v13c0 4-3.2 7-7.2 7H25l-8.6 7.4.8-7.4H15.2c-4 0-7.2-3-7.2-7V16z" fill="#ffe08a" />
        <path d="M27 25.4c0-3.4 2.4-5.8 6.2-5.8 3.6 0 6 2.2 6 5.2 0 2.4-1.2 3.8-3.2 4.8-1.4.8-1.8 1.3-1.8 2.4v.8h-3.8v-1c0-2.3.9-3.6 2.9-4.7 1.5-.8 2.1-1.4 2.1-2.3 0-1-.9-1.7-2.2-1.7-1.4 0-2.4.8-2.4 2.3H27zM30.7 37.4h4v-3.6h-4v3.6z" fill="#7a3e00" />
        <path d="M30 50c0-3.6 2.8-6.4 6.4-6.4h15.2c3.6 0 6.4 2.8 6.4 6.4v8.6c0 3.6-2.8 6.4-6.4 6.4h-1.4l.8 5.6-7.4-5.6h-7.2c-3.6 0-6.4-2.8-6.4-6.4V50z" fill="#fff6ea" />
        <path d="M46 51.4v10.4M46 67v.6" stroke="#2b4a8f" strokeWidth="4.6" strokeLinecap="round" />
        <path d="M55 8c.5 2.4 1.2 3.1 3.6 3.6-2.4.5-3.1 1.2-3.6 3.6-.5-2.4-1.2-3.1-3.6-3.6 2.4-.5 3.1-1.2 3.6-3.6z" fill="#ffffff" opacity="0.9" />
      </svg>
    );
  }
  if (icon === 'connect') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <rect x="6" y="8" width="52" height="48" rx="12" fill="#fff6ea" />
        <rect x="10.5" y="12.5" width="43" height="39" rx="8.5" fill="#16345f" opacity="0.9" />
        {[0, 1, 2, 3, 4, 5].map((r) =>
          [0, 1, 2, 3, 4, 5, 6].map((c) => {
            const row = r;
            const col = c;
            const isRed = row === 4 && col >= 1 && col <= 4;
            const isGreen = row === 4 && col === 5;
            const isFall = row === 2 && col === 5;
            return (
              <circle
                key={`${row}-${col}`}
                cx={14.4 + col * 5.86}
                cy={17 + row * 5.5}
                r="2.3"
                fill={isRed ? '#ff5a52' : isGreen || isFall ? '#3be0a3' : '#0d2244'}
              />
            );
          }),
        )}
        <rect x="27" y="37" width="22" height="6" rx="3" fill="#ffe08a" opacity="0.25" />
        <path d="M53 6c.5 2.3 1.2 3 3.5 3.5-2.3.5-3 1.2-3.5 3.5-.5-2.3-1.2-3-3.5-3.5 2.3-.5 3-1.2 3.5-3.5z" fill="#ffe08a" />
      </svg>
    );
  }
  // memory
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <g transform="rotate(-14 26 34)">
        <rect x="9" y="15" width="30" height="40" rx="7" fill="#e8453c" />
        <rect x="12.5" y="18.5" width="23" height="33" rx="4.5" fill="none" stroke="#ffd36b" strokeWidth="2" opacity="0.75" />
        <path d="M24 27c2.4-3.4 7-2 7 1.8 0 3.6-4.4 5.8-7 8.2-2.6-2.4-7-4.6-7-8.2 0-3.8 4.6-5.2 7-1.8z" fill="#fff6ea" />
      </g>
      <g transform="rotate(13 41 33)">
        <rect x="27" y="12" width="30" height="40" rx="7" fill="#fff6ea" />
        <rect x="30.5" y="15.5" width="23" height="33" rx="4.5" fill="none" stroke="#7fd0ff" strokeWidth="2" />
        <path d="M42 23l3 6.2 6.8.8-5 4.8 1.3 6.8-6.1-3.4-6.1 3.4L37.2 34.8l-5-4.8 6.8-.8L42 23z" fill="#ffd36b" stroke="#e39a2a" strokeWidth="1.4" strokeLinejoin="round" />
      </g>
      <path d="M56 50c.5 2.2 1.1 2.8 3.3 3.3-2.2.5-2.8 1.1-3.3 3.3-.5-2.2-1.1-2.8-3.3-3.3 2.2-.5 2.8-1.1 3.3-3.3z" fill="#ffffff" opacity="0.9" />
    </svg>
  );
}
