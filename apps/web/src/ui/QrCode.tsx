import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/** A link to scan, with the link itself under it. `name` says what it is. */
export function QrCode({ text, name }: { text: string; name: string }) {
  const path = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 2} ${r + 2}h1v1h-1z`;
    return { d, size: n + 4 };
  }, [text]);
  return (
    <div className="qr">
      <svg viewBox={`0 0 ${path.size} ${path.size}`} role="img" aria-label={`${name} QR code`} shapeRendering="crispEdges">
        <rect width={path.size} height={path.size} fill="#fff" />
        <path d={path.d} fill="#101827" />
      </svg>
      <input className="field w-full !text-[13px]" readOnly value={text} onFocus={(e) => e.currentTarget.select()} aria-label={name} />
    </div>
  );
}
