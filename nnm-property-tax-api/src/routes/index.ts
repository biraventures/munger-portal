import { Router } from "express";
import { agencyOperatorScope } from "../middleware/agencyOperatorScope";
import { staffKycGate } from "../middleware/staffKycGate";
import { gardenCounterScope } from "../middleware/gardenCounterScope";
import { gardenRouter, publicGardenRouter } from "./garden.routes";
import { crematoriumRouter, publicCrematoriumRouter } from "./crematorium.routes";
import { communityHallRouter, publicCommunityHallRouter } from "./communityHall.routes";
import { crematoriumCounterScope } from "../middleware/crematoriumCounterScope";
import { propertyRouter } from "./property.routes";
import { migRecordRouter } from "./migRecord.routes";
import { operatorRouter } from "./operator.routes";
import { shopRouter } from "./shop.routes";
import { shopRentalApplicationRouter } from "./shopRentalApplication.routes";
import { shopRentalPreferenceRouter } from "./shopRentalPreference.routes";
import { tradeLicenseApplicationRouter } from "./tradeLicenseApplication.routes";
import { verifyRouter } from "./verify.routes";
import { authRouter } from "./auth.routes";
import { paymentsRouter } from "./payments.routes";
import { adminAuthRouter } from "./adminAuth.routes";
import { adminRouter } from "./admin.routes";
import { getFormOptions } from "../controllers/formOptions.controller";
import { dashboardSummaryRouter } from "./dashboardSummary.routes";
import { attendanceRouter } from "./attendance.routes";
import { taxCollectorRouter } from "./taxCollector.routes";
import { streetlightRouter } from "./streetlight.routes";
import { pyauRouter } from "./pyau.routes";
import { projectRouter } from "./project.routes";
import { enforcementRouter, encroachmentRouter, mobileCourtRouter } from "./enforcement.routes";
import { publicDocumentRouter } from "./publicDocument.routes";
import { documentManagerRouter } from "./documentManager.routes";
import { whosWhoManagerRouter, whosWhoPublicRouter } from "./whosWho.routes";
import { websitePublicRouter } from "./websiteContent.routes";
import { publicMutationRouter } from "./publicMutation.routes";
import { publicBuildingPermitRouter } from "./publicBuildingPermit.routes";
import { publicNewHoldingRouter } from "./publicNewHolding.routes";
import { publicReportVerificationRouter } from "./publicReportVerification.routes";
import { publicSubmersibleRouter } from "./publicSubmersible.routes";
import { publicStreetlightRouter } from "./publicStreetlight.routes";

export const apiRouter = Router();

// The Agency Operator login (a private agency) may only reach an allowlist of routes - checked here, before every route.
apiRouter.use(agencyOperatorScope);
// Garden Counter logins: garden tickets only.
apiRouter.use(gardenCounterScope);
// Crematorium Counter logins: cremation tickets only.
apiRouter.use(crematoriumCounterScope);
// Collection staff whose identity documents are not approved yet (only with STAFF_KYC_REQUIRED on).
apiRouter.use(staffKycGate);

apiRouter.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

apiRouter.get("/form-options", getFormOptions);
apiRouter.use("/auth", authRouter);
apiRouter.use("/properties", propertyRouter);
apiRouter.use("/operator", operatorRouter);
// Old records (MIG) approvals - operator and admin logins (migration 189).
apiRouter.use("/mig-records", migRecordRouter);
apiRouter.use("/shops", shopRouter);
apiRouter.use("/shop-rental-applications", shopRentalApplicationRouter);
apiRouter.use("/shop-rental-preferences", shopRentalPreferenceRouter);
apiRouter.use("/trade-license-applications", tradeLicenseApplicationRouter);
apiRouter.use("/verify", verifyRouter);
apiRouter.use("/payments", paymentsRouter);
apiRouter.use("/tax-collectors", taxCollectorRouter);

apiRouter.use("/dashboard-summary", dashboardSummaryRouter);
// Fully separate module - its own auth, its own tables, nothing shared with the property tax / shop / trade license system above.
apiRouter.use("/attendance", attendanceRouter);
// City Manager encroachment removal and APSWMO mobile court (migration 122) - attendance login.
apiRouter.use("/enforcement", enforcementRouter);
apiRouter.use("/encroachment", encroachmentRouter);
apiRouter.use("/mobile-court", mobileCourtRouter);

// Street light monitoring module - reuses the attendance_users login
// system (new roles added there) for staff-facing endpoints, plus a
// genuinely public, unauthenticated endpoint for citizen grievances.
apiRouter.use("/streetlight", streetlightRouter);
// The old login-free "/streetlight-grievance" endpoint is no longer mounted: public complaints now go through
// /public/streetlights (holding + mobile) and the City Manager's verification (/public-reports) before any repair.

// Submersible pyau maintenance module - purely internal, no public
// channel, no repair deadline/SLA - just an issue-to-repair log with
// its own dedicated JE/AE/contractor roles (kept separate from the
// street light module's, per what was asked for).
apiRouter.use("/pyau", pyauRouter);
// Project monitoring - Commissioner, Yojana Prabhari and the JE / AE (Civil / Mechanical) logins (migration 171).
apiRouter.use("/projects", projectRouter);

// Documents/reports the Commissioner publishes on the public website - read-only and unauthenticated here; managed via /admin/public-documents.
apiRouter.use("/public-documents", publicDocumentRouter);
// Document upload + APSWMO approval for the admin / operator / attendance logins.
apiRouter.use("/document-manager", documentManagerRouter);
// Who's Who page: public read-only list + photos, and the operator -> City Manager -> DMC entry workflow.
apiRouter.use("/whos-who", whosWhoPublicRouter);
apiRouter.use("/website", websitePublicRouter);
apiRouter.use("/whos-who-manager", whosWhoManagerRouter);
// Online mutation applications from the public (migration 131).
apiRouter.use("/public/mutation", publicMutationRouter);
apiRouter.use("/public/building-permit", publicBuildingPermitRouter);
apiRouter.use("/public/new-holding", publicNewHoldingRouter);
apiRouter.use("/public/streetlights", publicStreetlightRouter);
apiRouter.use("/public/submersibles", publicSubmersibleRouter);
// Garden entry tickets: counter, gate, officers; public garden page and e-ticket.
apiRouter.use("/garden", gardenRouter);
apiRouter.use("/public/gardens", publicGardenRouter);
// Electric crematorium tickets; public check of a printed ticket.
apiRouter.use("/crematorium", crematoriumRouter);
apiRouter.use("/public/crematorium", publicCrematoriumRouter);
// Community hall bookings: office, and public applications / booking status.
apiRouter.use("/community-halls", communityHallRouter);
apiRouter.use("/public/community-halls", publicCommunityHallRouter);
// The City Manager verifies those public complaints before they go to the contractor (attendance login).
apiRouter.use("/public-reports", publicReportVerificationRouter);

// /admin/auth (public login) MUST be mounted before /admin (which
// requires an admin session for everything under it) - Express tries
// mounts in registration order, so the more specific path needs to win.
apiRouter.use("/admin/auth", adminAuthRouter);
apiRouter.use("/admin", adminRouter);
