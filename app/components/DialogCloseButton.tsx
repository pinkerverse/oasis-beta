export default function DialogCloseButton({
  label,
  onClose,
  busy = false,
}: {
  label: string;
  onClose: () => void;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={busy || undefined}
      onClick={busy ? undefined : onClose}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-5 w-5">
        <path d="m6 6 12 12M18 6 6 18" />
      </svg>
    </button>
  );
}
