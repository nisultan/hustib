import { AppData } from "./types";
import { addDays } from "./dates";

/**
 * Streak freezes.
 *
 * A frozen day neither adds to the flame nor breaks it: the streak counts
 * straight through it. Five a calendar month, because a streak you can
 * protect without limit stops meaning anything, and one you can never protect
 * dies to a single flu day and is not restarted.
 *
 * Only today (a day off planned ahead) or yesterday (a miss noticed the next
 * morning) can be frozen. Further back would let anyone rebuild any streak
 * after the fact.
 */
export const FREEZES_PER_MONTH = 5;

export function isFrozen(data: AppData, date: string): boolean {
  return data.days.some((d) => d.date === date && d.frozen);
}

/** Freezes spent in the month containing `date` ("YYYY-MM-DD"). */
export function freezesUsed(data: AppData, date: string): number {
  const month = date.slice(0, 7);
  return data.days.filter((d) => d.frozen && d.date.slice(0, 7) === month).length;
}

export function freezesLeft(data: AppData, date: string): number {
  return Math.max(0, FREEZES_PER_MONTH - freezesUsed(data, date));
}

/** Why a day cannot be frozen, or null when it can. */
export function freezeBlocker(
  data: AppData,
  date: string,
  today: string,
  isActive: (data: AppData, date: string) => boolean,
): string | null {
  if (date !== today && date !== addDays(today, -1)) return "Only today or yesterday can be frozen.";
  if (isFrozen(data, date)) return "Already frozen.";
  if (isActive(data, date)) return "This day already counts toward the streak.";
  if (freezesLeft(data, date) === 0) return `All ${FREEZES_PER_MONTH} freezes for this month are used.`;
  return null;
}
