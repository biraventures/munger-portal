-- Mobile court notices are issued in the name of the APSWMO (also when the mobile court staff generate them);
-- encroachment notices stay in the name of the City Manager.
UPDATE mobile_court_notices SET issued_by_name = 'APSWMO' WHERE rectify_hours IS NOT NULL AND issued_by_name = 'City Manager';
