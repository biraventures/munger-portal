-- Dec 2026: every mutation approval (owner change, change of use / back-dated floor change) ends with the City Manager -
-- no DMC / Commissioner stage (APPROVAL_STAGE_ORDER, USE_CHANGE_STAGE_ORDER, TIER_FINAL_STAGE). Requests already in the
-- chain now finish with the City Manager; any waiting with the DMC or Commissioner moves to the City Manager.
-- New holding requests are approved (and the holding created) by the DMC: any waiting with the Commissioner moves back
-- to the DMC.

UPDATE property_change_requests
   SET final_stage = 'city_manager'
 WHERE status = 'pending'
   AND approval_tier IN ('mutation', 'use_change');

UPDATE property_change_requests
   SET current_stage = 'city_manager'
 WHERE status = 'pending'
   AND approval_tier IN ('mutation', 'use_change')
   AND current_stage IN ('deputy_commissioner', 'commissioner');

UPDATE new_holding_requests
   SET status = 'at_dmc'
 WHERE status = 'at_commissioner';
