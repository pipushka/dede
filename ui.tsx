import { useEffect, type ReactNode } from "react";

export function Modal({
  title,
  kicker,
  children,
  footer,
  onClose,
  wide,
}: {
  title: string;
  kicker?: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className={`scroll-thin flex max-h-[92vh] w-full flex-col overflow-hidden border border-[#8a8a8a] bg-[#2b2b2b] shadow-2xl ${
          wide ? "max-w-[860px]" : "max-w-[620px]"
        }`}
        role="dialog"
      >
        <div className="flex items-start justify-between border-b border-[#555] px-5 py-3">
          <div>
            {kicker && <div className="text-[11px] uppercase tracking-[0.16em] text-[#ff8f8a]">{kicker}</div>}
            <div className="text-[22px] font-bold uppercase leading-tight">{title}</div>
          </div>
          <button className="btn btn-sm" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex items-center justify-between gap-2 border-t border-[#555] px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="lbl">{label}</label>
      {children}
    </div>
  );
}

export function Section({ children }: { children: ReactNode }) {
  return (
    <div className="col-span-full mb-1 mt-3 border-b border-[#4e4e4e] pb-1 text-[12px] font-bold uppercase tracking-[0.14em] text-[#d6a3a0] first:mt-0">
      {children}
    </div>
  );
}

export function NumberInput({
  value,
  onChange,
  min = 0,
  max = 100,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <input
      className="inp"
      type="number"
      min={min}
      max={max}
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || 0)))}
    />
  );
}
