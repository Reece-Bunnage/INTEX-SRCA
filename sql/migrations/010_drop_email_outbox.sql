-- Removes email_outbox. It was created on AWS from the draft schema in
-- docs/database (never from a migration), stayed empty, and the site
-- doesn't use it: staff write replies in Messages and send them from their
-- own email. Nothing refers to it. Safe to run twice.

DROP TABLE IF EXISTS public.email_outbox;
