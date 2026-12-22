/** Sixteen small portraits, drawn from a few parts: no faces, just silhouettes with character. */
const SKIN = ['#f0c9a4', '#d9a066', '#a86b3c', '#6f452a', '#f5d8bd', '#c68a55', '#8a5631', '#e8b98f'];
type Hair = 'crop' | 'bob' | 'long' | 'bun' | 'curls' | 'side' | 'bald' | 'scarf' | 'turban' | 'fedora' | 'cap' | 'beanie' | 'afro' | 'mohawk' | 'braid' | 'topper';
interface Look {
  bg: string;
  skin: number;
  hair: Hair;
  ink: string;
  coat: string;
  shirt: string;
  extra?: 'glasses' | 'beard' | 'moustache' | 'shades' | 'pearls' | 'monocle';
}
export const AVATAR_LOOKS: Look[] = [
  { bg: '#23415f', skin: 0, hair: 'side', ink: '#3a2a20', coat: '#16263a', shirt: '#f8f7f2', extra: 'glasses' },
  { bg: '#5b3547', skin: 2, hair: 'curls', ink: '#1d1512', coat: '#c98500', shirt: '#f8f7f2', extra: 'pearls' },
  { bg: '#2b5a4b', skin: 1, hair: 'turban', ink: '#d4af37', coat: '#1c2c40', shirt: '#e9e3d2', extra: 'beard' },
  { bg: '#54466f', skin: 4, hair: 'bun', ink: '#8c3b24', coat: '#2f2748', shirt: '#f3d9d0' },
  { bg: '#7a4a2b', skin: 3, hair: 'bald', ink: '#1d1512', coat: '#f0e6d0', shirt: '#7d2f27', extra: 'beard' },
  { bg: '#31516b', skin: 5, hair: 'scarf', ink: '#199e70', coat: '#1d3a46', shirt: '#f8f7f2' },
  { bg: '#6b2f35', skin: 0, hair: 'fedora', ink: '#1f2937', coat: '#2a3448', shirt: '#f8f7f2', extra: 'moustache' },
  { bg: '#34604a', skin: 7, hair: 'bob', ink: '#1b1b22', coat: '#d55181', shirt: '#f8f7f2', extra: 'shades' },
  { bg: '#3e4a63', skin: 6, hair: 'afro', ink: '#17110f', coat: '#d95926', shirt: '#101827' },
  { bg: '#75602c', skin: 4, hair: 'long', ink: '#d6a84a', coat: '#23415f', shirt: '#f8f7f2' },
  { bg: '#295763', skin: 5, hair: 'cap', ink: '#c23a30', coat: '#334155', shirt: '#e2e8f0', extra: 'beard' },
  { bg: '#4b3a5d', skin: 3, hair: 'braid', ink: '#1a1210', coat: '#199e70', shirt: '#f8f7f2', extra: 'pearls' },
  { bg: '#5e4636', skin: 7, hair: 'crop', ink: '#8f959e', coat: '#101827', shirt: '#f8f7f2', extra: 'moustache' },
  { bg: '#2f4f7a', skin: 1, hair: 'beanie', ink: '#e2b62f', coat: '#64748b', shirt: '#101827', extra: 'glasses' },
  { bg: '#1f5e57', skin: 0, hair: 'mohawk', ink: '#9085e9', coat: '#1b1b22', shirt: '#94a3b8', extra: 'shades' },
  { bg: '#3a3348', skin: 4, hair: 'topper', ink: '#0f172a', coat: '#141c2c', shirt: '#f8f7f2', extra: 'monocle' },
];
const BACK: Partial<Record<Hair, string>> = {
  bob: 'M19 25a13 13 0 0 1 26 0v13q-3 3-6 1H25q-3 2-6-1z',
  long: 'M18 25a14 14 0 0 1 28 0v22q-4 4-8 1H26q-4 3-8-1z',
  afro: 'M32 6c12 0 18 9 17 18s-6 15-17 15-16-6-17-15S20 6 32 6z',
  curls: 'M20 17c-5 3-6 9-3 12-3 4 0 9 4 9h22c4 0 7-5 4-9 3-3 2-9-3-12z',
  scarf: 'M17 27a15 16 0 0 1 30 0c0 8 2 13 5 17-8 7-32 7-40 0 3-4 5-9 5-17z',
  braid: 'M43 24c6 6 6 17 2 28l-6-3c4-9 3-18 0-24z',
};
const FRONT: Record<Hair, string> = {
  crop: 'M21 24c-1-9 4-14 11-14s12 5 11 14c-1-4-3-6-5-7-4 2-9 2-12 0-2 1-4 3-5 7z',
  side: 'M21 25c-2-10 3-16 12-16 8 0 12 6 10 16-1-4-2-6-4-8-5 2-11 1-14-2-2 3-3 6-4 10z',
  bob: 'M21 27c-1-11 4-17 11-17s12 6 11 17c-1-5-3-8-5-9-5 1-9 0-12-2-2 3-4 6-5 11z',
  long: 'M21 27c-1-11 4-17 11-17s12 6 11 17c-2-6-5-9-11-12-5 3-9 6-11 12z',
  bun: 'M32 3a5 5 0 0 1 4 8c5 1 8 6 7 14-2-5-5-8-11-8s-9 3-11 8c-1-8 2-13 7-14a5 5 0 0 1 4-8z',
  curls: 'M21 25c-3-8 2-15 7-14 3-3 8-2 9 1 5 0 8 7 6 13-2-3-3-5-6-6-4 2-8 1-10-1-3 1-5 4-6 7z',
  bald: '',
  scarf: 'M20 27c-1-11 5-17 12-17s13 6 12 17c-1-6-5-11-12-11s-11 5-12 11z',
  turban: 'M18 22c-1-10 7-15 14-15s15 5 14 15c-4-4-9-6-14-6s-10 2-14 6z',
  fedora: 'M12 19c6 3 34 3 40 0-2-3-6-4-9-4-1-7-3-10-6-9-3 1-7 1-10 0s-5 2-6 9c-3 0-7 1-9 4z',
  cap: 'M20 21c-1-9 5-13 12-13s13 4 12 13l8 2c-3 2-9 2-12 0-6-2-14-2-20-2z',
  beanie: 'M20 22c0-9 5-14 12-14s12 5 12 14c-7-2-17-2-24 0z',
  afro: 'M22 22c2-6 6-8 10-8s8 2 10 8c-3-3-6-4-10-4s-7 1-10 4z',
  mohawk: 'M28 18c-1-6 0-13 4-15 4 2 5 9 4 15-2-1-6-1-8 0z',
  braid: 'M21 26c-1-10 4-16 11-16s12 6 11 16c-2-5-6-9-13-10-4 2-7 5-9 10z',
  topper: 'M16 18c6 3 26 3 32 0-1-2-3-3-6-3V3c-6-1-14-1-20 0v12c-3 0-5 1-6 3z',
};

export function Avatar({ n, size = '2.5rem', className = '' }: { n: number; size?: string; className?: string }) {
  const a = AVATAR_LOOKS[((n % 16) + 16) % 16]!;
  const skin = SKIN[a.skin]!;
  return (
    <svg viewBox="0 0 64 64" className={`avatar ${className}`} style={{ width: size, height: size }} aria-hidden>
      <rect width="64" height="64" fill={a.bg} />
      <circle cx="32" cy="27" r="25" fill="#fff" opacity=".07" />
      {BACK[a.hair] && <path d={BACK[a.hair]} fill={a.ink} />}
      <path d="M8 66c0-14 9-20 24-20s24 6 24 20z" fill={a.coat} />
      <path d="M24 46.5l8 12 8-12-8-2z" fill={a.shirt} />
      <path d="M27 36h10v10q-5 5-10 0z" fill={skin} />
      <path d="M27 40q5 4 10 0v3q-5 4-10 0z" fill="#000" opacity=".14" />
      <ellipse cx="32" cy="27" rx="10.5" ry="13" fill={skin} />
      {a.extra === 'beard' && <path d="M21.5 27c0 10 4 15 10.5 15s10.5-5 10.5-15c-2 5-5 6-10.5 6s-8.5-1-10.5-6z" fill={a.hair === 'turban' || a.hair === 'cap' ? '#2a1d16' : a.ink} />}
      {a.extra === 'moustache' && <path d="M26 33c3-3 5-2 6-1 1-1 3-2 6 1-2 2-5 1-6 0-1 1-4 2-6 0z" fill={a.hair === 'fedora' ? '#3a2a20' : a.ink} />}
      {FRONT[a.hair] && <path d={FRONT[a.hair]} fill={a.ink} />}
      {(a.hair === 'fedora' || a.hair === 'topper') && <path d="M21.5 13.5c6 2 15 2 21 0v2c-6 2-15 2-21 0z" fill={a.hair === 'topper' ? '#d4af37' : '#8d99ab'} />}
      {a.hair === 'turban' && <path d="M32 9l3 5-3 4-3-4z" fill="#101827" opacity=".55" />}
      {a.extra === 'glasses' && <path d="M23 26h7v4.5h-7zM34 26h7v4.5h-7zM30 27.5h4" fill="none" stroke="#101827" strokeWidth="1.4" />}
      {a.extra === 'shades' && <path d="M22 25.5h9v2q-1 4-4.5 4t-4.5-4zM33 25.5h9v2q-1 4-4.5 4t-4.5-4z" fill="#0b1220" />}
      {a.extra === 'monocle' && <path d="M37 24.5a3.6 3.6 0 1 0 .1 0M40 31l2 12" fill="none" stroke="#d4af37" strokeWidth="1.3" />}
      {a.extra === 'pearls' && <path d="M26 45q6 6 12 0" fill="none" stroke="#f8f7f2" strokeWidth="2.2" strokeDasharray=".1 2.7" strokeLinecap="round" />}
    </svg>
  );
}
