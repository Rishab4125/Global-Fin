-- P1 slice E (Analyser): the user's saved risk profile. Additive and idempotent.
-- Apply with `npm run db:push`, or paste into the Neon SQL editor.

CREATE TABLE IF NOT EXISTS risk_profiles (
  user_id text PRIMARY KEY,
  profile text NOT NULL,
  score integer,
  method text NOT NULL,
  taken_on date NOT NULL DEFAULT current_date
);
