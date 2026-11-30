-- STATS CHANGE (not applied): make win counts match the winners on the OSCARS slides. Paste into the Supabase SQL editor. Safe to re-run.
-- Each line only changes a row that still has the old number. Noms are not touched.
--   Spring 25: the stats counted one more win each than the slides show (Anthony, Dakarai, John Sampson, Kadin, Langston).
--   Fall 23:   Jonathan won 5 categories (counting Down Bad).

update public.past_stats p
set wins = v.wins
from (values
    ('Anthony', 'Spring 25', 6, 5),
    ('Dakarai', 'Spring 25', 4, 3),
    ('John Sampson', 'Spring 25', 7, 6),
    ('Kadin', 'Spring 25', 2, 1),
    ('Langston', 'Spring 25', 2, 1),
    ('Jonathan', 'Fall 23', 4, 5)
) as v(member_name, season_label, old_wins, wins)
join public.members m on lower(m.name) = lower(v.member_name)
where p.member_id = m.id and p.season_label = v.season_label and p.wins = v.old_wins and p.noms >= v.wins;
