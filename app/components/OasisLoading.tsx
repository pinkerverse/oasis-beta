import styles from "./oasis-loading.module.css";

export default function OasisLoading({ label, page = false }: { label: string; page?: boolean }) {
  const indicator = (
    <div role="status" className="flex min-h-44 flex-col items-center justify-center gap-3 px-4 py-8 text-center">
      <div className={styles.icon} aria-hidden="true">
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
