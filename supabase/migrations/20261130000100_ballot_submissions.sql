-- DB CHANGE (not applied): remember when a member submitted a ballot, so voting stickers follow them across devices.
-- Until now a submission only lived in the browser. Own rows only; the committee can read all.

create table if not exists public.ballot_submissions (
  ballot_id uuid not null references public.ballots (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  submitted_at timestamptz not null default now(),
  primary key (ballot_id, user_id)
);

alter table public.ballot_submissions enable row level security;
revoke all on public.ballot_submissions from anon, authenticated;
grant select, insert on public.ballot_submissions to authenticated;

create policy "ballot_submissions_select" on public.ballot_submissions
  for select to authenticated using (user_id = (select auth.uid()) or public.is_committee());

create policy "ballot_submissions_insert_own" on public.ballot_submissions
  for insert to authenticated with check (user_id = (select auth.uid()) and public.ballot_is_open(ballot_id));
