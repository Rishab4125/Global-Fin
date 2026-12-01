-- P0 (Analyser release): market prices and manual values. Additive and idempotent.
-- Apply with `npm run db:push`, or paste into the Neon SQL editor.

CREATE TABLE IF NOT EXISTS prices (
  key text PRIMARY KEY,
  price numeric(24,8) NOT NULL,
  prev_price numeric(24,8),
  as_of date NOT NULL,
  prev_as_of date,
  source text NOT NULL,
  name text NOT NULL DEFAULT '',
  category text,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS manual_values (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  asset_id uuid NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  value numeric(20,4) NOT NULL,
  as_of date NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS manual_values_user_idx ON manual_values (user_id);
CREATE INDEX IF NOT EXISTS manual_values_asset_idx ON manual_values (asset_id);
CREATE UNIQUE INDEX IF NOT EXISTS manual_values_asset_day_uq ON manual_values (asset_id, as_of);
