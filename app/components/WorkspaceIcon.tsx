const artwork = {
  learner: "/learner-intelligence-brain.png",
  classroom: "/classroom-insights-eye.png",
  attainment: "/class-attainment-icon.png",
} as const;

export default function WorkspaceIcon({
  icon,
  className = "h-5 w-5",
}: {
  icon: keyof typeof artwork;
  className?: string;
}) {
  const mask = `url("${artwork[icon]}") center / contain no-repeat`;

  return (
    <span
      aria-hidden="true"
      className={`block shrink-0 bg-current forced-color-adjust-none ${className}`}
      style={{ mask, WebkitMask: mask }}
    />
  );
}
