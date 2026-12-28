-- Shipsite session, order and entitlement tables for this site.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT NOT NULL,
  user_email TEXT NOT NULL,
  user_name TEXT,
  user_picture TEXT,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shipsite_orders (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  mode TEXT NOT NULL,
  tier TEXT NOT NULL,
  buyer_sub TEXT,
  buyer_email TEXT,
  amount_total INTEGER,
  currency TEXT,
  amount_usd REAL,
  stripe_session_id TEXT UNIQUE,
  stripe_subscription_id TEXT,
  stripe_event_id TEXT,
  status TEXT NOT NULL DEFAULT 'paid',
  granted_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shipsite_entitlements (
  id TEXT PRIMARY KEY,
  buyer_sub TEXT NOT NULL,
  buyer_email TEXT,
  tier TEXT NOT NULL,
  order_id TEXT,
  subscription INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  granted_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shipsite_relay_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at_ms INTEGER NOT NULL
);
