-- STATS CHANGE (not applied): better nomination counts for Fall 23 and Fall 24. Paste into the Supabase SQL editor. Safe to re-run.
-- Those two semesters were counted from slides, which only showed 3 nominees, so noms ran low. These counts take the top 3 vote-getters per
-- category from the vote sheets and never go below the old slide count. Wins are not touched. Only raises a number, never lowers it.

update public.past_stats p
set noms = v.noms
from (values
    ('Anthony', 'Fall 23', 9),
    ('Dakarai', 'Fall 23', 16),
    ('Evan', 'Fall 23', 7),
    ('Jonathan', 'Fall 23', 12),
    ('Justin', 'Fall 23', 5),
    ('Kadin', 'Fall 23', 6),
    ('Langston', 'Fall 23', 4),
    ('Micah', 'Fall 23', 6),
    ('Nick', 'Fall 23', 4),
    ('Rickey', 'Fall 23', 12),
    ('TJ', 'Fall 23', 2),
    ('Anthony', 'Fall 24', 8),
    ('Dakarai', 'Fall 24', 6),
    ('Evan', 'Fall 24', 6),
    ('John Sampson', 'Fall 24', 6),
    ('Jonathan', 'Fall 24', 12),
    ('Justin', 'Fall 24', 3),
    ('Kadin', 'Fall 24', 4),
    ('Langston', 'Fall 24', 7),
    ('Micah', 'Fall 24', 14),
    ('Nick', 'Fall 24', 4),
    ('Rickey', 'Fall 24', 14),
    ('TJ', 'Fall 24', 3)
) as v(member_name, season_label, noms)
join public.members m on lower(m.name) = lower(v.member_name)
where p.member_id = m.id and p.season_label = v.season_label and p.noms < v.noms and p.wins <= v.noms;
