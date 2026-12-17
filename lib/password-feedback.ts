const passwordShakes = new WeakMap<HTMLInputElement, Animation>();

export function focusPasswordError(field: HTMLInputElement | null) {
  if (!field) return;
  field.focus();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !field.animate) return;

  passwordShakes.get(field)?.cancel();
  passwordShakes.set(field, field.animate(
    { transform: ["translateX(0)", "translateX(-5px)", "translateX(4px)", "translateX(-2px)", "translateX(0)"] },
    { duration: 280, easing: "ease-out" }
  ));
}
