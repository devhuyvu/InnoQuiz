import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export default function BannerDialog({ title, busy, onClose, children, wide = false }: {
  title: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={heading}
      className={`fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 text-slate-950 backdrop:bg-slate-950/60 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:p-6 ${wide ? "max-w-5xl" : "max-w-md"}`}
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-700">
        <h2 id={heading} className="text-lg font-bold">{title}</h2>
        <button type="button" aria-label="Đóng" disabled={busy} onClick={onClose}
          className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:opacity-50 dark:hover:bg-slate-800">
          <X size={18} aria-hidden />
        </button>
      </div>
      {children}
    </dialog>
  );
}
