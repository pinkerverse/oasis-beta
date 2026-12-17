import styles from "./onboarding-progress.module.css";

export default function OnboardingProgress({ step, total, name }: {
  step: number;
  total: number;
  name: string;
}) {
  return (
    <div className="mt-4">
      <p aria-live="polite" aria-atomic="true" className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span key={`${step}/${total}`} className={`${styles.step} font-semibold tabular-nums text-cyan-800`}>
          Step {step}/{total}
        </span>
        <span className="text-slate-600">{name}</span>
      </p>
      <div
        role="progressbar"
        aria-label="Onboarding progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={step}
        aria-valuetext={`Step ${step} of ${total}, ${name}`}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className="h-full rounded-full bg-cyan-600 motion-safe:transition-[width] motion-safe:duration-500 motion-safe:ease-out"
          style={{ width: `${(step / total) * 100}%` }}
        />
      </div>
    </div>
  );
}
