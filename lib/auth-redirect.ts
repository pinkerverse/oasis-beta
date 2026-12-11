/** Keep email authentication redirects on this application’s origin. */
export function safeAuthNextPath(value: string | null, fallback: string) {
  if (!value?.startsWith("/") || value.startsWith("//")) return fallback;

  // URL parsing normalises backslashes and strips some control characters.
  // Reject them before resolving the path so they cannot disguise an authority.
  if (
    value.includes("\\") ||
    Array.from(value).some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    })
  ) {
    return fallback;
  }

  const origin = "https://auth-redirect.invalid";
  try {
    const target = new URL(value, origin);
    return target.origin === origin ? value : fallback;
  } catch {
    return fallback;
  }
}
