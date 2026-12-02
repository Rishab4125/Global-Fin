-- P1 slice E follow-up: which asset types the user invests in, for the Analyser's reference mix.
-- Additive and idempotent. Apply with `npm run db:push`, or paste into the Neon SQL editor.

ALTER TABLE risk_profiles ADD COLUMN IF NOT EXISTS buckets text;
