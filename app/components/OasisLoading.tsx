import styles from "./oasis-loading.module.css";

export default function OasisLoading({ label, page = false, compact = false }: {
  label: string;
  page?: boolean;
  compact?: boolean;
}) {
  const indicator = (
    <div role="status" className={compact
      ? "flex items-center gap-3 py-3"
      : "flex min-h-44 flex-col items-center justify-center gap-3 px-4 py-8 text-center"}>
      <div className={compact ? `${styles.icon} ${styles.compact}` : styles.icon} aria-hidden="true">
        <span className={styles.track} />
        <span className={styles.liquid} />
      </div>
      <p className="text-sm font-medium text-slate-600">{label}</p>
    </div>
  );

  return page ? (
    <main className="grid min-h-[calc(100svh-6rem)] place-items-center bg-slate-50">
      {indicator}
    </main>
  ) : indicator;
}
