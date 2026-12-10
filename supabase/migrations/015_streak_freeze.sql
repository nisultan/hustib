-- Streak freezes: one flag per day on the journal row, like the gym square.
--
-- A frozen day keeps the flame alive without counting toward it. The
-- five-a-month limit is enforced by the app; this only records which days.
alter table days add column if not exists frozen boolean not null default false;
