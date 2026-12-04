-- P1 slice G (Analyser): return history summary of mutual funds, for ratings and peer lists. Additive and idempotent.
-- Holds the funds the user owns and the Direct Growth funds in their categories. Apply with `npm run db:push`,
-- or paste into the Neon SQL editor.

CREATE TABLE IF NOT EXISTS fund_returns (
  code text PRIMARY KEY,
  isins text NOT NULL DEFAULT '',
  name text NOT NULL,
  category text NOT NULL,
  r1 numeric,
  r3 numeric,
  r5 numeric,
  as_of date NOT NULL,
  first_nav date NOT NULL,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS fund_returns_category_idx ON fund_returns (category);
