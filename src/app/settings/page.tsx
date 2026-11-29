"use client";

import { withThemeTransition } from "@/lib/theme-transition";
import { ReactNode, useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { Button, Field, Input, PageHeader, Panel, SectionTitle } from "@/components/ui";
import { ACCENTS, DENSITIES, MOTION_KEY, THEMES, Theme, applyReducedMotion } from "@/lib/appearance";
import { useAppearance } from "@/lib/use-appearance";
import { useSound } from "@/lib/sound";
import { openTour } from "@/components/Tour";
import { PasswordSection } from "@/components/PasswordSection";
import { MemorySection } from "@/components/MemorySection";
import { CategorySection } from "@/components/CategorySection";
import { AccountSection } from "@/components/AccountSection";
import { TelegramSection } from "@/components/TelegramSection";
import { MY_BIRTHDAY_TITLE, myBirthday } from "@/lib/birthdays";

/** The page's sections, in order — drives both the jump list and scroll-spy. */
const SECTIONS = [
  { id: "profile", label: "Profile" },
  { id: "appearance", label: "Appearance" },
  { id: "shortcuts", label: "Shortcuts" },
  { id: "telegram", label: "Telegram" },
  { id: "categories", label: "Categories" },
  { id: "memory", label: "Memory" },
  { id: "security", label: "Security" },
  { id: "data", label: "Your data" },
  { id: "help", label: "Help" },
] as const;

const LAST_EXPORT_KEY = "iblearner.lastExport";

export default function SettingsPage() {
  const store = useStore();
  const cloud = store.backend === "cloud";
  const [name, setName] = useState("");
  const { theme, setTheme, accent, setAccent, density, setDensity } = useAppearance();
  const [sound, setSound] = useSound();
  const [calm, setCalm] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [lastExport, setLastExport] = useState<string | null>(null);
  const [pending, setPending] = useState<{ name: string; text: string } | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState<string>(SECTIONS[0].id);

  useEffect(() => {
    if (store.ready) setName(store.profile.name);
  }, [store.ready, store.profile.name]);

  useEffect(() => {
    try {
      setCalm(localStorage.getItem(MOTION_KEY) === "1");
      setLastExport(localStorage.getItem(LAST_EXPORT_KEY));
    } catch {
      // Storage blocked: defaults stand.
    }
  }, []);

  // Scroll-spy: the jump list marks the section nearest the top of the view.
  useEffect(() => {
    if (!store.ready) return;
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => el != null,
    );
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length === 0) return;
        visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        setCurrent(visible[0].target.id);
      },
      { rootMargin: "-15% 0px -70% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [store.ready]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const json = store.ready ? store.exportJSON() : "";

  const download = () => {
    const blob = new Blob([store.exportJSON()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `locked-in-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    const now = new Date().toISOString();
    setLastExport(now);
    try {
      localStorage.setItem(LAST_EXPORT_KEY, now);
    } catch {
      // ignore
    }
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setPending({ name: file.name, text });
  };

  const restore = () => {
    if (!pending) return;
    const ok = store.importJSON(pending.text);
    setNotice(
      ok
        ? { tone: "ok", text: `Restored from ${pending.name}.` }
        : { tone: "bad", text: `${pending.name} is not a Lock In backup — nothing was changed.` },
    );
    setPending(null);
  };

  const toggleCalm = (on: boolean) => {
    setCalm(on);
    applyReducedMotion(on);
    try {
      if (on) localStorage.setItem(MOTION_KEY, "1");
      else localStorage.removeItem(MOTION_KEY);
    } catch {
      // ignore
    }
  };

  if (!store.ready) return <div className="h-64" aria-busy="true" />;

  const counts = [
    [store.tasks.length, "tasks"],
    [store.plan.length, "plan blocks"],
    [store.courses.length, "courses"],
    [store.grades.length, "grades"],
    [store.habits.length, "habits"],
    [store.goals.length, "goals"],
    [store.days.length, "journal days"],
    [store.universities.length, "universities"],
  ] as const;

  return (
    <div className="page-in flex gap-10">
      <div className="min-w-0 max-w-2xl flex-1">
        <PageHeader title="Settings" />

        {/* ---------------------------------------------------------------- */}
        <Section id="profile" title="Profile">
          <Panel className="px-4 py-4">
            <Field label="Your name" hint="Used in the dashboard greeting.">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => store.updateProfile({ name: name.trim() || "there" })}
                placeholder="Sultan"
              />
            </Field>
            <div className="mt-4">
              <Field label="Your birthday" hint="On the day, the site throws you a party when you open it.">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="date"
                    value={myBirthday(store.importantDays, store.profile.name)?.date ?? ""}
                    onChange={(e) => {
                      const date = e.target.value;
                      const mine = myBirthday(store.importantDays, store.profile.name);
                      if (!date) {
                        if (mine) store.deleteImportantDay(mine.id);
                      } else if (mine) {
                        store.updateImportantDay(mine.id, { date, repeatsYearly: true });
                      } else {
                        store.addImportantDay({
                          title: MY_BIRTHDAY_TITLE,
                          date,
                          kind: "birthday",
                          note: "",
                          repeatsYearly: true,
                        });
                      }
                    }}
                    className="max-w-[200px]"
                  />
                  <Button size="sm" onClick={() => window.dispatchEvent(new Event("lockin:birthday-preview"))}>
                    Preview the party
                  </Button>
                </div>
              </Field>
            </div>
          </Panel>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="appearance" title="Appearance">
          <Panel className="grid gap-5 px-4 py-4">
            <div>
              <p className="mb-2 text-xs font-medium text-ink-2">Theme</p>
              <div className="flex gap-2">
                {THEMES.map((t: Theme) => (
                  <button
                    key={t}
                    onClick={(e) => withThemeTransition(() => setTheme(t), { x: e.clientX, y: e.clientY })}
                    aria-pressed={theme === t}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium capitalize transition-colors ${
                      theme === t
                        ? "border-accent bg-accent-soft text-accent-text"
                        : "border-line text-ink-2 hover:bg-panel-2"
                    }`}
                  >
                    <ThemeSwatch theme={t} />
                    {t === "system" ? "Match system" : t}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-ink-3">
                &ldquo;Match system&rdquo; follows your device. The header has a quick toggle too.
              </p>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-ink-2">Accent colour</p>
              <div className="flex flex-wrap gap-2">
                {ACCENTS.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => setAccent(a.id)}
                    aria-pressed={accent === a.id}
                    title={a.label}
                    aria-label={a.label}
                    className={`grid size-9 place-items-center rounded-lg border transition-colors ${
                      accent === a.id ? "border-accent" : "border-line hover:bg-panel-2"
                    }`}
                  >
                    <span className="grid size-5 place-items-center rounded-full" style={{ background: a.light[0] }}>
                      {accent === a.id && (
                        <svg viewBox="0 0 16 16" aria-hidden className="size-3 text-white">
                          <path
                            d="m4 8.5 2.5 2.5L12 5.5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </span>
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-ink-3">
                Only the accent changes. Priority, trend and status keep their own colours, because those
                carry meaning.
              </p>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-ink-2">Block size</p>
              <div className="flex gap-2">
                {DENSITIES.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setDensity(d.id)}
                    aria-pressed={density === d.id}
                    className={`flex-1 rounded-lg border px-3 py-2 text-left transition-colors ${
                      density === d.id ? "border-accent bg-accent-soft" : "border-line hover:bg-panel-2"
                    }`}
                  >
                    <span
                      className={`block text-sm font-medium ${density === d.id ? "text-accent-text" : "text-ink-2"}`}
                    >
                      {d.label}
                    </span>
                    <span className="block text-xs text-ink-3">{d.hint}</span>
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-ink-3">Resizes every card, row and gutter in the app at once.</p>
            </div>

            <div className="grid gap-2">
              {/*
                Off until asked for. A hub that starts making noises on a shared
                laptop is one someone silences at the operating system, and then
                never hears again.
              */}
              <Toggle
                on={sound}
                onChange={setSound}
                title="Sound"
                hint="A quiet note when you finish something, and when the assistant answers."
              />
              <Toggle
                on={calm}
                onChange={toggleCalm}
                title="Reduce motion"
                hint="Turns off slides, fades and springs across the app. Your device setting is respected either way."
              />
            </div>
          </Panel>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="shortcuts" title="Keyboard shortcuts">
          <Panel className="divide-y divide-[var(--border)] px-4 py-1">
            {SHORTCUTS.map((s) => (
              <div key={s.what} className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-sm text-ink-2">{s.what}</span>
                <span className="flex shrink-0 items-center gap-1">
                  {s.keys.map((k, i) => (
                    <kbd
                      key={i}
                      className="nums min-w-[22px] rounded-md border border-line bg-panel-2 px-1.5 py-0.5 text-center text-[11.5px] font-semibold text-ink-2 shadow-[0_1px_0_var(--border)]"
                    >
                      {k}
                    </kbd>
                  ))}
                </span>
              </div>
            ))}
          </Panel>
        </Section>

        <Section id="telegram" title="Telegram">
          <TelegramSection />
        </Section>

        <section id="categories" className="mb-8 scroll-mt-6">
          <CategorySection />
        </section>

        <section id="memory" className="mb-8 scroll-mt-6">
          <MemorySection />
        </section>

        <Section id="security" title={cloud ? "Account" : "Password"}>
          {cloud ? <AccountSection /> : <PasswordSection />}
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="data" title="Your data">
          <Panel className="px-4 py-4">
            <p className="text-sm text-ink-2">
              {cloud
                ? "Everything is stored in your account and synced as you go, so it survives clearing this browser and follows you to any device you sign in on."
                : "Everything lives in this browser — nothing is uploaded. That makes it private, but clearing site data removes it, so keep a backup if it matters."}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {counts.map(([n, what]) => (
                <div key={what} className="rounded-lg bg-panel-2 px-3 py-2">
                  <div className="nums text-lg font-semibold leading-tight text-ink">{n}</div>
                  <div className="text-[11.5px] text-ink-3">{what}</div>
                </div>
              ))}
            </div>
            <p className="nums mt-2 text-xs text-ink-3">
              Backup size {formatBytes(new Blob([json]).size)} ·{" "}
              {lastExport ? `last exported ${relative(lastExport)}` : "never exported from this browser"}
            </p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-line p-3">
                <p className="text-sm font-medium text-ink">Back up</p>
                <p className="mt-0.5 text-xs text-ink-3">Download everything as one JSON file.</p>
                <Button className="mt-3" onClick={download}>
                  Export backup
                </Button>
              </div>

              <div className="rounded-lg border border-line p-3">
                <p className="text-sm font-medium text-ink">Restore</p>
                <p className="mt-0.5 text-xs text-ink-3">Replace what is here with a backup file.</p>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    void pick(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                {pending ? (
                  <div className="mt-3 grid gap-2">
                    <p className="text-xs text-[var(--urgent)]">
                      Replace everything with <span className="font-semibold">{pending.name}</span>? What is here
                      now will be gone.
                    </p>
                    <div className="flex gap-2">
                      <Button variant="danger" size="sm" onClick={restore}>
                        Yes, restore
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setPending(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button className="mt-3" onClick={() => fileRef.current?.click()}>
                    Import backup…
                  </Button>
                )}
              </div>
            </div>

            {notice && (
              <p
                role="status"
                className="mt-3 rounded-md px-2.5 py-1.5 text-xs font-medium"
                style={{
                  color: notice.tone === "ok" ? "var(--accent-text)" : "var(--urgent)",
                  background:
                    notice.tone === "ok"
                      ? "var(--accent-soft)"
                      : "color-mix(in srgb, var(--urgent) 12%, transparent)",
                }}
              >
                {notice.text}
              </p>
            )}

            {/* Danger zone, set apart so it is never clicked on the way to something else. */}
            <div className="mt-6 rounded-lg border border-[color-mix(in_srgb,var(--urgent)_35%,transparent)] p-3">
              <p className="text-sm font-medium text-[var(--urgent)]">Danger zone</p>
              <p className="mt-0.5 text-xs text-ink-3">
                Export a backup first — neither of these can be undone.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button onClick={() => store.resetToSample()}>Load sample data</Button>
                {confirmClear ? (
                  <>
                    <Button
                      variant="danger"
                      onClick={() => {
                        store.clearAll();
                        setConfirmClear(false);
                      }}
                    >
                      Yes, delete everything
                    </Button>
                    <Button variant="ghost" onClick={() => setConfirmClear(false)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button variant="danger" onClick={() => setConfirmClear(true)}>
                    Clear all data
                  </Button>
                )}
              </div>
            </div>
          </Panel>
        </Section>

        {/* ---------------------------------------------------------------- */}
        <Section id="help" title="Help">
          <Panel className="grid gap-4 px-4 py-4 text-sm leading-relaxed text-ink-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p>A walkthrough of what each page is for and how the pieces fit together.</p>
              <Button onClick={openTour}>Replay the tour</Button>
            </div>
            <div className="border-t border-line pt-4">
              <p className="mb-1 text-xs font-medium text-ink-2">Syncing across devices</p>
              {cloud ? (
                <p>
                  Sync is on. Every change is written to your account as you make it, so signing in on a phone
                  or another laptop shows the same courses, tasks and grades.
                </p>
              ) : (
                <p>
                  This build stores data in the browser only. Adding{" "}
                  <code className="rounded bg-panel-2 px-1 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                  <code className="rounded bg-panel-2 px-1 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
                  turns on accounts and multi-device sync, and whatever is already in this browser is carried
                  up on your first sign in.
                </p>
              )}
            </div>
          </Panel>
        </Section>
      </div>

      {/*
        The jump list. The page is long and most visits are to change one
        thing; the wide empty margin on the right is where that index fits.
      */}
      <nav aria-label="Settings sections" className="sticky top-6 hidden h-max w-44 shrink-0 pt-16 xl:block">
        <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wide text-ink-3">On this page</p>
        <ul className="grid gap-px border-l border-line">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                  setCurrent(s.id);
                }}
                aria-current={current === s.id ? "true" : undefined}
                className={`-ml-px block border-l-2 py-1 pl-3 text-[13px] transition-colors ${
                  current === s.id
                    ? "border-accent font-medium text-accent-text"
                    : "border-transparent text-ink-3 hover:text-ink"
                }`}
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="mb-8 scroll-mt-6">
      <SectionTitle>{title}</SectionTitle>
      {children}
    </section>
  );
}

/** A row-sized on/off switch with a title and a line of explanation. */
function Toggle({
  on,
  onChange,
  title,
  hint,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  title: string;
  hint: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      onClick={() => onChange(!on)}
      aria-checked={on}
      className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
        on ? "border-accent bg-accent-soft" : "border-line hover:bg-panel-2"
      }`}
    >
      <span>
        <span className={`block text-sm font-medium ${on ? "text-accent-text" : "text-ink-2"}`}>{title}</span>
        <span className="block text-xs text-ink-3">{hint}</span>
      </span>
      <span
        aria-hidden
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
          on ? "bg-accent" : "bg-[var(--border-strong)]"
        }`}
      >
        <span
          className={`absolute top-0.5 size-4 rounded-full bg-white shadow-sm transition-[left] duration-200 ease-[var(--ease-out)] ${
            on ? "left-[18px]" : "left-0.5"
          }`}
        />
      </span>
    </button>
  );
}

/** A tiny preview of each theme, so the choice is seen rather than read. */
function ThemeSwatch({ theme }: { theme: Theme }) {
  const half = (bg: string, line: string) => (
    <span className="flex h-full flex-1 flex-col justify-center gap-[2px] px-[2px]" style={{ background: bg }}>
      <span className="h-[2px] w-3/4 rounded-full" style={{ background: line }} />
      <span className="h-[2px] w-1/2 rounded-full" style={{ background: line }} />
    </span>
  );
  return (
    <span aria-hidden className="flex h-4 w-6 overflow-hidden rounded-[4px] border border-line">
      {theme !== "dark" && half("#ffffff", "#d6d2cc")}
      {theme !== "light" && half("#1e1e1e", "#4a4a4a")}
    </span>
  );
}

// Fixed rather than sniffed: the page is server-rendered, and a key label that
// differs between server and browser is a hydration mismatch. ⌘ works on a Mac.
const MOD = "Ctrl";

const SHORTCUTS: { what: string; keys: string[] }[] = [
  { what: "Search everything", keys: [MOD, "K"] },
  { what: "Ask the assistant", keys: [MOD, "J"] },
  { what: "Insert a block in notes", keys: ["/"] },
  { what: "Add the line you are typing", keys: ["Enter"] },
  { what: "Cancel, close a dialog", keys: ["Esc"] },
];

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function relative(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "some time ago";
  const min = Math.round(ms / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}
