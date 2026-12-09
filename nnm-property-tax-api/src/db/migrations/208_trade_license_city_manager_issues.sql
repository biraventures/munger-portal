-- The City Manager is now the issuing authority for trade licences; applications no longer go to the Deputy Municipal
-- Commissioner. Applications waiting at the DMC (already approved by the City Manager) go back to the City Manager,
-- whose approval now issues the licence and its number.
UPDATE trade_license_applications SET current_stage = 'city_manager'
 WHERE status = 'pending' AND current_stage = 'deputy_commissioner';
