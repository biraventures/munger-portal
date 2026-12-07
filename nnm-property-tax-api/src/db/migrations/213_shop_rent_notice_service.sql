-- Shop rent notices served by the Stall Prabhari (Dec 2026). He generates the rent demand notice for each shop (printed
-- two to an A4 sheet - the shop's copy and the receiving copy), serves it and records what happened:
--   served        - the signed receiving copy is uploaded (photo or PDF);
--   refused       - the allottee refused to accept the notice / pay;
--   disputed      - the amount is disputed;
--   shop_closed   - the shop was found closed;
--   other_person  - someone other than the allottee was sitting in the shop (a photo is required).
-- Any outcome other than "served" generates a follow-up notice for that situation, printed the same way, whose own
-- receiving copy is uploaded in turn. Every attempt is kept (a notice may be taken for service more than once).
CREATE TABLE IF NOT EXISTS shop_rent_notice_services (
  id                          BIGSERIAL PRIMARY KEY,
  demand_no                   VARCHAR(32)  NOT NULL REFERENCES shop_rent_demands(demand_no),
  shop_no                     VARCHAR(32)  NOT NULL REFERENCES shops(shop_no),
  outcome                     VARCHAR(16)  NOT NULL CHECK (outcome IN ('served', 'refused', 'disputed', 'shop_closed', 'other_person')),
  photo_path                  TEXT,
  other_person_name           VARCHAR(255),
  notes                       TEXT,
  served_on                   DATE         NOT NULL DEFAULT CURRENT_DATE,
  recorded_by_username        VARCHAR(64)  NOT NULL,
  recorded_by_name            VARCHAR(255) NOT NULL,
  recorded_at                 TIMESTAMPTZ  NOT NULL DEFAULT now(),
  followup_notice_no          VARCHAR(64)  UNIQUE,
  followup_receiving_path     TEXT,
  followup_receiving_by       VARCHAR(255),
  followup_receiving_at       TIMESTAMPTZ,
  CONSTRAINT shop_rent_service_photo CHECK (outcome NOT IN ('served', 'other_person') OR photo_path IS NOT NULL),
  CONSTRAINT shop_rent_service_followup CHECK ((outcome = 'served') = (followup_notice_no IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_shop_rent_notice_services_demand ON shop_rent_notice_services (demand_no);
CREATE INDEX IF NOT EXISTS idx_shop_rent_notice_services_shop ON shop_rent_notice_services (shop_no);
