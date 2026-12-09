import { Router } from "express";
import rateLimit from "express-rate-limit";
import type { NextFunction, Request, Response } from "express";
import * as c from "../controllers/buildingPermit.controller";
import { env } from "../config/env";

/** Public building plan permit window - no login. Rate-limited so applications cannot be stepped through. */
export const publicBuildingPermitRouter = Router();

const base = { standardHeaders: true, legacyHeaders: false } as const;
const createLimit = rateLimit({ ...base, windowMs: 60 * 60 * 1000, max: 10, message: { error: "Too many applications from this connection. Please try again later." } });
const uploadLimit = rateLimit({ ...base, windowMs: 60 * 60 * 1000, max: 150, message: { error: "Too many uploads. Please try again later." } });
// Only misses count, so the application number + mobile pair cannot be guessed.
const lookupLimit = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  max: 20,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (_req, res) => res.statusCode < 400,
  message: { error: "Too many attempts. Please wait 15 minutes." },
});

/**
 * The module is offline - building plan permits are now provided through the departmental portal. New applications
 * (and finishing an unsubmitted draft) are refused; earlier applicants can still check status, pay and download the
 * permit. Set BUILDING_PERMIT_ONLINE=true to reopen.
 */
function newApplicationsClosed(_req: Request, res: Response, next: NextFunction) {
  if (env.BUILDING_PERMIT_ONLINE) return next();
  res.status(410).json({
    error: "Building plan permits are no longer applied for on this portal - please apply on the departmental portal.",
  });
}

publicBuildingPermitRouter.get("/fee-rates", c.getFeeRates);
publicBuildingPermitRouter.post("/calculate", c.postCalculate);
publicBuildingPermitRouter.post("/applications", createLimit, newApplicationsClosed, c.postCreate);
publicBuildingPermitRouter.put("/applications/:id", uploadLimit, newApplicationsClosed, c.putDetails);
publicBuildingPermitRouter.post("/applications/:id/documents", uploadLimit, newApplicationsClosed, c.postDocument);
publicBuildingPermitRouter.get("/applications/:id/documents", uploadLimit, c.getDocuments);
publicBuildingPermitRouter.delete("/applications/:id/documents/:docId", uploadLimit, newApplicationsClosed, c.deleteDocument);
publicBuildingPermitRouter.post("/applications/:id/submit", uploadLimit, newApplicationsClosed, c.postSubmit);
publicBuildingPermitRouter.post("/status", lookupLimit, c.postStatus);
publicBuildingPermitRouter.post("/permit-letter", lookupLimit, c.postPermitLetter);
publicBuildingPermitRouter.post("/permit-file", lookupLimit, c.postPermitFile);
publicBuildingPermitRouter.post("/pay/initiate", lookupLimit, c.postPayInitiate);
publicBuildingPermitRouter.post("/pay/callback", c.postPayCallback);
