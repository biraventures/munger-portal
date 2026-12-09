-- Home-page content the Municipal Commissioner manages from the admin login: the dignitaries' photos (PM, CM, Union
-- MoHUA Minister, State UDHD Minister, ...), the gallery of photos of important events, and the links to other
-- government websites at the bottom.

CREATE TABLE IF NOT EXISTS website_dignitaries (
  id          serial PRIMARY KEY,
  name_hi     text,
  name_en     text NOT NULL,
  post_hi     text,
  post_en     text NOT NULL,
  photo       bytea,
  photo_mime  text,
  sort_order  integer NOT NULL DEFAULT 0,
  active      boolean NOT NULL DEFAULT true,
  updated_by  text,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS website_gallery (
  id          serial PRIMARY KEY,
  caption_hi  text,
  caption_en  text NOT NULL,
  event_date  date,
  photo       bytea NOT NULL,
  photo_mime  text NOT NULL,
  active      boolean NOT NULL DEFAULT true,
  updated_by  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS website_gallery_order_idx ON website_gallery (event_date DESC NULLS LAST, id DESC);

CREATE TABLE IF NOT EXISTS website_links (
  id          serial PRIMARY KEY,
  title_hi    text,
  title_en    text NOT NULL,
  url         text NOT NULL,
  sort_order  integer NOT NULL DEFAULT 0,
  active      boolean NOT NULL DEFAULT true,
  updated_by  text,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- A starting set; the Commissioner adds the photos and can change or remove any of these.
INSERT INTO website_dignitaries (name_hi, name_en, post_hi, post_en, sort_order)
SELECT * FROM (VALUES
  ('श्री नरेन्द्र मोदी', 'Shri Narendra Modi', 'माननीय प्रधानमंत्री, भारत सरकार', 'Hon''ble Prime Minister, Government of India', 1),
  ('श्री सम्राट चौधरी', 'Shri Samrat Choudhary', 'माननीय मुख्यमंत्री, बिहार सरकार', 'Hon''ble Chief Minister, Government of Bihar', 2),
  ('श्री मनोहर लाल', 'Shri Manohar Lal', 'माननीय मंत्री, आवासन और शहरी कार्य मंत्रालय, भारत सरकार', 'Hon''ble Minister, Ministry of Housing & Urban Affairs, Government of India', 3),
  ('श्री नीतीश मिश्रा', 'Shri Nitish Mishra', 'माननीय मंत्री, नगर विकास एवं आवास विभाग, बिहार सरकार', 'Hon''ble Minister, Urban Development & Housing Department, Government of Bihar', 4)
) v
WHERE NOT EXISTS (SELECT 1 FROM website_dignitaries);

INSERT INTO website_links (title_hi, title_en, url, sort_order)
SELECT * FROM (VALUES
  ('भारत का राष्ट्रीय पोर्टल', 'National Portal of India', 'https://www.india.gov.in', 1),
  ('आवासन और शहरी कार्य मंत्रालय', 'Ministry of Housing & Urban Affairs', 'https://mohua.gov.in', 2),
  ('बिहार सरकार', 'Government of Bihar', 'https://state.bihar.gov.in', 3),
  ('नगर विकास एवं आवास विभाग, बिहार', 'Urban Development & Housing Department, Bihar', 'https://state.bihar.gov.in/urban', 4),
  ('यूपयोग बिहार', 'UPYOG Bihar', 'https://upyog.bihar.gov.in', 5),
  ('जिला मुंगेर', 'District Munger', 'https://munger.nic.in', 6)
) v
WHERE NOT EXISTS (SELECT 1 FROM website_links);
