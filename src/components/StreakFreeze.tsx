"use client";

import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { addDays, todayISO } from "@/lib/dates";
import { active, productivity } from "@/lib/productivity";
import { FREEZES_PER_MONTH, freezeBlocker, freezesLeft, isFrozen } from "@/lib/freeze";

/**
 * Spending a streak freeze.
 *
 * Two moments it is for: the morning after a missed day, when the flame has
 * just gone out (freeze yesterday and it comes back), and a day off planned
 * ahead (freeze today). Everything else is quiet — the five dots say how many
 * are left this month, and that is enough to know they exist.
 */
export function StreakFreeze({ compact = false }: { compact?: boolean }) {
  const store = useStore();
  const today = todayISO();
  const yesterday = addDays(today, -1);

  const state = useMemo(() => {
    const left = freezesLeft(store, today);
    const todayFrozen = isFrozen(store, today);
    const yesterdayFrozen = isFrozen(store, yesterday);
    // What the flame would be if yesterday were frozen: the run that ended
    // the day before it. Worth offering only if there is one to save.
    const saved = (() => {
      if (active(store, yesterday) || yesterdayFrozen) return 0;
      const probe = { ...store, days: [...store.days, { date: yesterday, weight: null, reflection: [], habitsDone: [], frozen: true }] };
      return productivity(probe, today).streak;
    })();
    return {
      left,
      todayFrozen,
      yesterdayFrozen,
      saved,
      canYesterday: freezeBlocker(store, yesterday, today, active) == null,
      todayBlocker: freezeBlocker(store, today, today, active),
    };
  }, [store, today, yesterday]);

  const freeze = (date: string) => store.setDay(date, { frozen: true });
  const thaw = (date: string) => store.setDay(date, { frozen: false });

  const rescue = state.saved > 0 && state.canYesterday;

  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${
        rescue
          ? "border-[color-mix(in_srgb,#38bdf8_45%,transparent)] bg-[color-mix(in_srgb,#38bdf8_9%,transparent)]"
          : "border-line bg-panel"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
          <Snowflake />
          Streak freeze
        </span>
        <span
          className="flex items-center gap-1"
          title={`${state.left} of ${FREEZES_PER_MONTH} left this month`}
          aria-label={`${state.left} of ${FREEZES_PER_MONTH} freezes left this month`}
        >
          {Array.from({ length: FREEZES_PER_MONTH }, (_, i) => (
            <span
              key={i}
              className="size-2 rounded-full transition-colors"
              style={{ background: i < state.left ? "#38bdf8" : "var(--border-strong)" }}
            />
          ))}
        </span>
      </div>

      <p className="mt-1 text-[11.5px] leading-snug text-ink-3">
        {rescue ? (
          <>
            Yesterday was missed and the flame went out. Freeze it to keep your{" "}
            <span className="font-semibold text-ink">{state.saved}-day</span> streak.
          </>
        ) : state.todayFrozen ? (
          "Today is frozen — take the day off, the flame will be waiting."
        ) : state.yesterdayFrozen ? (
          "Yesterday is frozen, so the streak carries on."
        ) : compact ? (
          `${state.left} of ${FREEZES_PER_MONTH} left this month. Keeps the flame through a day off.`
        ) : (
          `A frozen day keeps the flame alive without counting toward it. ${state.left} of ${FREEZES_PER_MONTH} left this month; today or yesterday only.`
        )}
      </p>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {rescue && (
          <button
            type="button"
            onClick={() => freeze(yesterday)}
            className="rounded-md px-2.5 py-1 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
            style={{ background: "#0ea5e9" }}
          >
            Freeze yesterday
          </button>
        )}
        {state.todayFrozen ? (
          <button
            type="button"
            onClick={() => thaw(today)}
            className="rounded-md border border-line px-2.5 py-1 text-[12px] font-medium text-ink-2 transition-colors hover:bg-panel-2"
          >
            Unfreeze today
          </button>
        ) : (
          <button
            type="button"
            onClick={() => freeze(today)}
            disabled={state.todayBlocker != null}
            title={state.todayBlocker ?? "Plan a day off without losing the streak"}
            className="rounded-md border border-line px-2.5 py-1 text-[12px] font-medium text-ink-2 transition-colors hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Freeze today
          </button>
        )}
      </div>
    </div>
  );
}

function Snowflake() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="size-3.5" style={{ color: "#38bdf8" }}>
      <path
        d="M8 1.5v13M2.4 4.75l11.2 6.5M13.6 4.75 2.4 11.25M8 1.5 6.6 2.9M8 1.5l1.4 1.4M8 14.5l-1.4-1.4M8 14.5l1.4-1.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
