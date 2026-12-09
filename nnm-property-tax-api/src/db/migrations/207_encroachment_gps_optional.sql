-- Encroachment cases (and so their notices) no longer need a GPS location; when one is captured it is still kept.
-- Fines recorded on an encroachment case copy its location, so theirs may be empty too. Mobile court is unchanged.
ALTER TABLE encroachment_cases ALTER COLUMN latitude DROP NOT NULL, ALTER COLUMN longitude DROP NOT NULL;
ALTER TABLE enforcement_fines ALTER COLUMN latitude DROP NOT NULL, ALTER COLUMN longitude DROP NOT NULL;
