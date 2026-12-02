-- Surveys saved as they go: a surveyor starts a survey of a holding, and whatever is entered - photos and GPS on the
-- spot, measurements later in the office - is saved at once. When everything is complete it is forwarded, becoming the
-- usual discrepancy report / old holding survey entry (kind 'discrepancy') or resurvey (kind 'resurvey').

CREATE TABLE IF NOT EXISTS survey_drafts (
  id               serial PRIMARY KEY,
  kind             text NOT NULL CHECK (kind IN ('discrepancy', 'resurvey')),
  holding_no       text NOT NULL,
  created_by       text NOT NULL,
  created_by_role  text NOT NULL,
  form_data        jsonb NOT NULL DEFAULT '{}'::jsonb,
  gps_lat          double precision,
  gps_lng          double precision,
  gps_at           timestamptz,
  status           text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'forwarded', 'discarded')),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  closed_at        timestamptz
);
-- One open survey of a holding per surveyor and kind (picked up again from any device with the same login).
CREATE UNIQUE INDEX IF NOT EXISTS survey_drafts_open_uq ON survey_drafts (created_by, holding_no, kind) WHERE status = 'draft';
CREATE INDEX IF NOT EXISTS survey_drafts_owner_idx ON survey_drafts (created_by, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS survey_draft_photos (
  draft_id    integer NOT NULL REFERENCES survey_drafts (id) ON DELETE CASCADE,
  slot        text NOT NULL CHECK (slot IN ('site', 'receipt', 'aadhaar', 'owner', 'premises')),
  data        bytea NOT NULL,
  mime        text NOT NULL,
  file_name   text,
  gps_lat     double precision,
  gps_lng     double precision,
  taken_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (draft_id, slot)
);
