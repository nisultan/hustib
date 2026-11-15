"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import type { Task } from "@/lib/types";
import { EmptyState, Input, PageHeader, Segmented } from "@/components/ui";
import { courseColor } from "@/lib/appearance";
import { TaskList } from "@/components/TaskItem";
import { AddTaskButton } from "@/components/TaskDialog";

type View = "all" | "today" | "weekend" | "completed";

const VIEWS: { id: View; label: string }[] = [
  { id: "all", label: "All" },
  { id: "today", label: "Today" },
  { id: "weekend", label: "Weekend" },
  { id: "completed", label: "Done" },
];

/** Saturday and Sunday of this weekend: the one we are in, or the next one. */
function weekendOf(today: string): [string, string] {
  const dow = fromISO(today).getDay(); // 0 = Sun, 6 = Sat
  if (dow === 6) return [today, addDays(today, 1)];
  if (dow === 0) return [addDays(today, -1), today];
  const sat = addDays(today, 6 - dow);
  return [sat, addDays(sat, 1)];
}

export default function TasksPage() {
  return (
    <Suspense fallback={<div className="h-64" />}>
      <TasksInner />
    </Suspense>
  );
}

/** Not a real id, so it can never collide with one. */
const UNCATEGORISED = "none";

/** `/tasks` stays the clean URL; every other state is spelled out in the query. */
function href(view: View, category: string | null): string {
  const params = new URLSearchParams();
  if (view !== "all") params.set("view", view);
  if (category) params.set("category", category);
  const query = params.toString();
  return query ? `/tasks?${query}` : "/tasks";
}

function CategoryChip({
  active,
  color,
  onClick,
  children,
}: {
  active: boolean;
  color?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
        active
          ? "border-accent/40 bg-accent-soft text-accent-text"
          : "border-line text-ink-2 hover:border-line-strong hover:bg-panel-2 hover:text-ink"
      }`}
    >
      {color && (
        <span aria-hidden className="size-1.5 rounded-full" style={{ background: color }} />
      )}
      {children}
    </button>
  );
}

function TasksInner() {
  const store = useStore();
  const router = useRouter();
  const params = useSearchParams();

  // Old links (?view=upcoming, by course…) land on All rather than nowhere.
  const raw = params.get("view");
  const view: View = VIEWS.some((v) => v.id === raw) ? (raw as View) : "all";
  const category = params.get("category");
  const [query, setQuery] = useState(params.get("q") ?? "");
  const today = todayISO();

  const setView = (v: View) => router.replace(href(v, category));
  const setCategory = (c: string | null) => router.replace(href(view, c));

  const unfiled = store.tasks.filter(
    (t) => t.categoryId == null && t.status !== "completed",
  ).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return store.tasks.filter(
      (t) =>
        (category == null ||
          (category === UNCATEGORISED ? t.categoryId == null : t.categoryId === category)) &&
        (q.length === 0 ||
          t.title.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q) ||
          (t.lesson ?? "").toLowerCase().includes(q)),
    );
  }, [store.tasks, query, category]);

  const open = filtered.filter((t) => t.status !== "completed");

  const scoped = useMemo<Task[]>(() => {
    switch (view) {
      case "today":
        return open.filter((t) => t.dueDate != null && t.dueDate <= today);
      case "weekend": {
        const [sat, sun] = weekendOf(today);
        return open.filter((t) => t.dueDate != null && t.dueDate >= sat && t.dueDate <= sun);
      }
      case "completed":
        return filtered.filter((t) => t.status === "completed");
      default:
        return filtered.filter((t) => t.status !== "completed");
    }
  }, [view, open, filtered, today]);

  const emptyFor = (v: View) => {
    const map: Record<View, string> = {
      all: "No open tasks",
      today: "Nothing due today",
      weekend: "Nothing due this weekend",
      completed: "Nothing completed yet",
    };
    return (
      <EmptyState
        title={query.trim().length > 0 ? `Nothing matches “${query}”` : map[v]}
        hint={
          query.trim().length > 0
            ? "Try a shorter search term."
            : "Tasks and notes live together here — capture anything you would otherwise put in a separate app."
        }
        action={query.trim().length === 0 ? <AddTaskButton variant="secondary" /> : undefined}
      />
    );
  };

  // Without this the first paint (store still loading) renders a misleading
  // "No tasks yet" empty state before the saved data arrives.
  if (!store.ready) return <div className="h-64" aria-busy="true" />;

  return (
    <div className="page-in">
      <PageHeader
        title="Tasks & Notes"
        subtitle="Everything you need to do, with the notes attached to it."
        action={<AddTaskButton />}
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Segmented options={VIEWS} value={view} onChange={setView} label="Task views" />

        {/* Only worth the row once there is more than one part of life to
            separate; a single category filters nothing. */}
        {store.categories.length > 1 && (
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Category"
          >
            <CategoryChip active={category == null} onClick={() => setCategory(null)}>
              All
            </CategoryChip>
            {store.categories.map((c) => (
              <CategoryChip
                key={c.id}
                active={category === c.id}
                color={courseColor(c.color)}
                onClick={() => setCategory(category === c.id ? null : c.id)}
              >
                {c.name}
              </CategoryChip>
            ))}

            {/* Without this, a task with no category is invisible under every
                chip and can only be found by clearing the filter — which is
                how work goes missing. */}
            {unfiled > 0 && (
              <CategoryChip
                active={category === UNCATEGORISED}
                onClick={() => setCategory(category === UNCATEGORISED ? null : UNCATEGORISED)}
              >
                Unfiled · {unfiled}
              </CategoryChip>
            )}
          </div>
        )}

        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter tasks…"
          className="h-9 w-full sm:w-52"
        />
      </div>

      <TaskList tasks={scoped} empty={emptyFor(view)} />
    </div>
  );
}
