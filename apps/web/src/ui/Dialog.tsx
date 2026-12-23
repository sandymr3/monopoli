/**
 * A modal on the native <dialog>: focus stays inside, Escape or a click outside closes it, and
 * focus goes back to what opened it. On a phone it is a sheet from the bottom.
 */
import { X } from 'lucide-react';
import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

interface Props {
  title: string;
  /** Shown instead of the plain title. */
  heading?: ReactNode;
  /** A picture across the top, with the title in it. */
  cover?: ReactNode;
  id: string;
  width?: string;
  onClose: () => void;
  footer?: ReactNode;
  bare?: boolean;
  children: ReactNode;
}
export function Dialog({ title, heading, cover, id, width, onClose, footer, bare, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    el.showModal();
    return () => {
      el.close();
      opener?.focus?.();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet"
      style={{ '--w': width } as React.CSSProperties}
      aria-label={title}
      data-testid={id}
      onCancel={(e) => {
        e.preventDefault(); // React takes it away, not the browser
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sheet-body">
        {cover ? (
          <header className="relative mb-4 flex-none">
            {cover}
            <button type="button" className="icon-btn absolute top-5 right-3 bg-raised shadow-panel" onClick={onClose} aria-label="Close"><X /></button>
          </header>
        ) : (
          <header className="flex items-center gap-3 px-5 pt-4 pb-3">
            <div className="min-w-0 flex-1">{heading ?? <h2 className="text-xl">{title}</h2>}</div>
            <button type="button" className="icon-btn -mr-2" onClick={onClose} aria-label="Close"><X /></button>
          </header>
        )}
        <div className={bare ? 'min-h-0 flex-1 overflow-y-auto' : 'min-h-0 flex-1 overflow-y-auto px-5 pb-5'} tabIndex={0}>{children}</div>
        {footer && <footer className="hairline flex flex-wrap items-center justify-end gap-2 border-t bg-surface px-5 py-3">{footer}</footer>}
      </div>
    </dialog>
  );
}

/** On a radio group or tab list: arrows, Home and End move to a choice and pick it. */
export function arrowKeys(e: KeyboardEvent<HTMLElement>): void {
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]:not(:disabled), [role=tab]')];
  const i = all.indexOf(document.activeElement as HTMLElement);
  const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
  if (i < 0 || to === undefined) return;
  e.preventDefault();
  const el = all[(to + all.length) % all.length]!;
  el.focus();
  el.click();
}

export function Tabs<T extends string>({ label, tabs, at, onPick, className = '' }: { label: string; tabs: readonly { id: T; name: ReactNode }[]; at: T; onPick: (id: T) => void; className?: string }) {
  return (
    <div className={`flex gap-1 ${className}`} role="tablist" aria-label={label} onKeyDown={arrowKeys}>
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={at === t.id}
          tabIndex={at === t.id ? 0 : -1}
          className={`min-h-9 shrink-0 rounded-lg px-3 font-display text-[14px] font-medium transition-colors pointer-coarse:min-h-11 ${at === t.id ? 'bg-lift text-ink' : 'text-faint hover:text-ink'}`}
          onClick={() => onPick(t.id)}
        >
          {t.name}
        </button>
      ))}
    </div>
  );
}
export function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className="switch" onClick={() => onChange(!on)} />;
}
