-- P1 slice A (Analyser): what the user did with each idea. Additive and idempotent.
-- Apply with `npm run db:push`, or paste into the Neon SQL editor.

CREATE TABLE IF NOT EXISTS insights (
  user_id text NOT NULL,
  key text NOT NULL,
  status text NOT NULL,
  snoozed_until date,
  updated_at timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
