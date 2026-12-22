/** The engraving in the middle of the board: a globe of meridians inside guilloche rosettes, as on a banknote. */
function rosette(cx: number, cy: number, r: number, amp: number, lobes: number, phase: number): string {
  let d = '';
  const n = 240;
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2;
    const q = r + amp * Math.sin(lobes * a + phase);
    d += `${k ? 'L' : 'M'}${(cx + q * Math.cos(a)).toFixed(1)} ${(cy + q * Math.sin(a)).toFixed(1)}`;
  }
  return `${d}Z`;
}
const RINGS = Array.from({ length: 12 }, (_, k) => rosette(200, 200, 172, 13, 24, (k * Math.PI) / 6));
const INNER = Array.from({ length: 6 }, (_, k) => rosette(200, 200, 146, 6, 36, (k * Math.PI) / 3));
const LONG = [18, 46, 72, 95, 113];
const LAT = [28, 58, 86, 108];

export function Globe({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} fill="none" stroke="currentColor" aria-hidden>
      <g strokeWidth=".5" opacity=".75">{RINGS.map((d) => <path key={d.slice(0, 24)} d={d} />)}</g>
      <g strokeWidth=".45" opacity=".6">{INNER.map((d) => <path key={d.slice(0, 24)} d={d} />)}</g>
      <g strokeWidth=".9" transform="rotate(-18 200 200)">
        <circle cx="200" cy="200" r="124" />
        <circle cx="200" cy="200" r="128" strokeWidth=".4" />
        {LONG.map((rx) => <ellipse key={rx} cx="200" cy="200" rx={rx} ry="124" strokeWidth=".6" />)}
        <path d="M200 62v276" strokeWidth="1.6" />
        <path d="M76 200h248" strokeWidth="1.1" />
        {LAT.map((y) => {
          const w = Math.sqrt(124 * 124 - y * y);
          return <path key={y} d={`M${200 - w} ${200 - y}q${w} ${y * 0.16} ${w * 2} 0M${200 - w} ${200 + y}q${w} ${-y * 0.16} ${w * 2} 0`} strokeWidth=".55" />;
        })}
        <circle cx="200" cy="60" r="3.5" fill="currentColor" />
        <circle cx="200" cy="340" r="3.5" fill="currentColor" />
      </g>
    </svg>
  );
}

/** The mark: a globe crossed by its prime meridian. */
export function Mark({ size = '1.75rem', className = '' }: { size?: string; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" style={{ width: size, height: size }} className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
      <g transform="rotate(-18 16 16)">
        <circle cx="16" cy="16" r="10.5" />
        <ellipse cx="16" cy="16" rx="5" ry="10.5" strokeWidth="1.1" />
        <path d="M5.5 16h21" strokeWidth="1.1" />
        <path d="M16 1.5v29" strokeWidth="2.4" />
      </g>
    </svg>
  );
}
