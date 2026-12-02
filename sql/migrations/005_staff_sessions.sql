-- Session tokens are stored as hashes; raw tokens remain in browser cookies.
BEGIN;

CREATE TABLE public.staff_session (
  token_hash bytea PRIMARY KEY,
  staff_id bigint NOT NULL REFERENCES public.staff_user(staff_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at)
);

CREATE INDEX staff_session_staff_id_idx ON public.staff_session (staff_id);
CREATE INDEX staff_session_expires_at_idx ON public.staff_session (expires_at);

COMMIT;
