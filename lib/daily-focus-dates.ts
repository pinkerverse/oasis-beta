import { localDateKey } from "./observation-inbox.ts";

export function dailyFocusDates(now: Date) {
  const tomorrow = new Date(now);
  tomorrow.setHours(0, 0, 0, 0);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const unlock = new Date(now);
  unlock.setHours(15, 0, 0, 0);
  const tomorrowAvailable = now >= unlock;

  return {
    today: localDateKey(now),
    tomorrow: localDateKey(tomorrow),
    tomorrowAvailable,
    nextChangeAt: (tomorrowAvailable ? tomorrow : unlock).getTime(),
  };
}
