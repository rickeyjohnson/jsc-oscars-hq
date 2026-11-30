-- Run migration 20261130000300_award_claims.sql first (adds the verified column).
-- DATA CHANGE (not applied): second batch of trophy names, plus one stats fix. Paste into the Supabase SQL editor. Safe to re-run.

-- 1. Spring 25 live-voting winners, and Fall 25 Hook Line & Sinker goes to John Sampson (not Micah).
insert into public.trophy_awards (member_id, semester, award, verified)
select m.id, v.semester, v.award, true
from (values
    ('Dakarai', 'Spring 25', 'Most Cunty'),
    ('Kadin', 'Spring 25', 'Best Committee Member'),
    ('Kadin', 'Spring 25', 'MVP'),
    ('Langston', 'Spring 25', 'Chief Rules Officer'),
    ('John Sampson', 'Fall 25', 'Hook Line & Sinker')
) as v(member_name, semester, award)
join public.members m on lower(m.name) = lower(v.member_name)
where not exists (
    select 1 from public.trophy_awards t
    where t.member_id = m.id and t.semester = v.semester and t.award = v.award
);

-- 1b. Take Hook Line & Sinker off Micah's shelf (the first batch put it there by mistake).
delete from public.trophy_awards t
using public.members m
where t.member_id = m.id and lower(m.name) = 'micah' and t.semester = 'Fall 25' and t.award = 'Hook Line & Sinker';

-- 2. STATS CHANGE: Fall 23, Jonathan won 5 categories (counting "Down Bad"), not 4. Only changes the row if it still says 4.
update public.past_stats p
set wins = 5
from public.members m
where p.member_id = m.id and lower(m.name) = 'jonathan' and p.season_label = 'Fall 23' and p.wins = 4 and p.noms >= 5;
