-- QA's contact check reads shipsite_contact_messages; the earlier
-- contact_messages name did not match the platform contract.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_contact_created ON shipsite_contact_messages (created_at);
