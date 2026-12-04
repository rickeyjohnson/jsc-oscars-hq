-- Removes every live ballot made while testing (and its categories, options and votes). Run after 20261204000100_live_ballots.sql.
-- Nothing real has been added to results yet, so this is safe. Check the list first, then run the delete.
select id, name, status, created_at from public.live_ballots order by created_at;

delete from public.live_ballots;
