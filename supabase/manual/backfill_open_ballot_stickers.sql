-- DATA CHANGE (not applied): give a voting sticker to everyone who has already voted on a ballot that is open right now.
-- Needs the ballot_submissions table (migration 20261130000100). Uses each person's last vote time as the time they voted.
-- Skips Live Voting ballots and committee rounds. Safe to re-run: someone already recorded is left alone.

insert into public.ballot_submissions (ballot_id, user_id, submitted_at)
select v.ballot_id, v.voter_id, max(v.updated_at)
from public.votes v
join public.ballots b on b.id = v.ballot_id
where b.status = 'open'
  and b.round in ('main', 'tiebreak')
  and b.name !~* 'live voting'
  and b.opens_at <= now()
  and b.closes_at > now()
group by v.ballot_id, v.voter_id
on conflict (ballot_id, user_id) do nothing;
