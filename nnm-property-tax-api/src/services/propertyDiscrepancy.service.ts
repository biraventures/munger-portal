import { pool } from "../config/db";
import { discrepancyPhotoNeeds, missingDiscrepancyPhotos } from "./discrepancyPhotoRules";
import { taxEffect } from "./taxPreview.service";
import type { PropertySaveInput as TaxEffectInput } from "../types/propertySave.types";
import fs from "node:fs";
import path from "node:path";
import { propertyDiscrepancyRepository } from "../repositories/propertyDiscrepancy.repository";
import { propertyRepository } from "../repositories/property.repository";
import { applyPropertySave } from "./propertySave.service";
import { renameHoldingTo } from "./propertyRenumber.service";
import { getNextFinalizedMigratedHoldingNo } from "./holdingNumberSeries.service";
import { migratedHoldingSurveyRepository } from "../repositories/migratedHoldingSurvey.repository";
import { MIGRATED_HOLDING_NO_PREFIX } from "../constants/taxRates";
import { entryRevertEventRepository } from "../repositories/entryRevertEvent.repository";
import { nextPropertyDiscrepancyStage, discrepancyStagesFor } from "../types/admin.types";
import { env } from "../config/env";
import { assertFloorChangeStated } from "./floorChange.service";
import { ApiError } from "../utils/ApiError";
import type { PropertyDiscrepancyRequestRow, PropertyDiscrepancyStatus } from "../types/propertyDiscrepancy.types";
import type { PropertySaveInput } from "../types/propertySave.types";
import type { AdminRole, AdminTokenPayload } from "../types/admin.types";
import { photoOrDocumentExt } from "../utils/uploadLimits";

const DOCUMENT_KINDS = new Set(["aadhaar", "receipt"]);

/** The desk whose approval applies the request: the Deputy Commissioner, or the Commissioner for an old MUNG-MIG- holding. */
function finalStageFor(holdingNo: string): AdminRole {
  const order = discrepancyStagesFor(holdingNo);
  return order[order.length - 1]!;
}


/** Saves a photo to PHOTO_UPLOAD_DIR (same shared storage as the Jamadar daily-photo flow), returns the relative path to store. Returns null when no photo was given. `kind` (holding/receipt/aadhaar) keeps the three photos on one request distinct on disk. */
async function saveDiscrepancyPhoto(
  holdingNo: string,
  kind: string,
  base64Data: string | undefined,
  mimeType: string | undefined,
): Promise<string | null> {
  if (!base64Data || !mimeType) return null;
  const buffer = Buffer.from(base64Data, "base64");
  // Documents (Aadhaar, previous receipt, land papers, register page) may be a PDF; photos of the site may not.
  const ext = photoOrDocumentExt(mimeType, buffer, DOCUMENT_KINDS.has(kind));

  const relativePath = path.join("discrepancy-photos", `${holdingNo}-${kind}-${Date.now()}.${ext}`);
  const fullPath = path.join(env.PHOTO_UPLOAD_DIR, relativePath);
  await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.promises.writeFile(fullPath, buffer);
  return relativePath;
}

export interface DiscrepancyPhotoInputs {
  gpsLat: number | null;
  gpsLng: number | null;
  photoBase64Data: string | undefined;
  photoMimeType: string | undefined;
  previousReceiptPhotoBase64Data: string | undefined;
  previousReceiptPhotoMimeType: string | undefined;
  aadhaarPhotoBase64Data: string | undefined;
  aadhaarPhotoMimeType: string | undefined;
  ownerPhotoBase64Data?: string | undefined;
  ownerPhotoMimeType?: string | undefined;
}

async function saveAllDiscrepancyPhotos(holdingNo: string, photos: DiscrepancyPhotoInputs) {
  return {
    photoPath: await saveDiscrepancyPhoto(holdingNo, "holding", photos.photoBase64Data, photos.photoMimeType),
    previousReceiptPhotoPath: await saveDiscrepancyPhoto(
      holdingNo,
      "receipt",
      photos.previousReceiptPhotoBase64Data,
      photos.previousReceiptPhotoMimeType,
    ),
    aadhaarPhotoPath: await saveDiscrepancyPhoto(holdingNo, "aadhaar", photos.aadhaarPhotoBase64Data, photos.aadhaarPhotoMimeType),
    ownerPhotoPath: await saveDiscrepancyPhoto(holdingNo, "owner", photos.ownerPhotoBase64Data, photos.ownerPhotoMimeType),
  };
}

/**
 * A Tax Collector, during field collection, submits the complete
 * corrected property details for a holding whose recorded details
 * don't match what they found, along with the holding's GPS
 * coordinates and a photo. Only one pending discrepancy request per
 * holding at a time, same as the mutation change-request chain. The
 * submission itself becomes the first entry in the audit trail (see
 * propertyDiscrepancyRepository.create).
 */
/**
 * An old (MUNG-MIG-) holding can be entered by a Tax Collector only while nobody else is on it: not already surveyed,
 * not handed out through the assignment route (City Manager / DMC -> Tax Daroga -> Tax Surveyor), and no entry of
 * another collector sent back for correction.
 */
async function assertOldHoldingOpenForEntry(holdingNo: string): Promise<void> {
  const survey = await migratedHoldingSurveyRepository.findByHoldingNo(holdingNo);
  if (survey?.status === "finalized") throw ApiError.badRequest("This old holding has already been surveyed and approved.");
  if (survey && survey.status !== "pending_assignment") {
    const who = survey.assigned_to_tax_surveyor_display_name || survey.assigned_to_tax_daroga_display_name || "an officer";
    throw ApiError.badRequest(`This old holding is already being surveyed through the assignment route (with ${who}).`);
  }
  const { rows } = await pool.query<{ reported_by_display_name: string }>(
    `SELECT reported_by_display_name FROM property_discrepancy_requests WHERE holding_no = $1 AND status = 'reverted' LIMIT 1`,
    [holdingNo],
  );
  if (rows[0]) throw ApiError.badRequest(`${rows[0].reported_by_display_name}'s entry for this holding was sent back for correction - it is being redone.`);
}

/**
 * The year tax was paid till as on record stands. A report may set it only where the record has none, or on an old
 * holding survey with the old receipt (the surveyor states the year from it); otherwise it is left as it is.
 */
function keepPaidTillWithoutReceipt(
  proposedData: PropertySaveInput,
  oldHolding: boolean,
  hasReceipt: boolean,
  recordedPaidTill: string | null | undefined,
): void {
  const fromReceipt = oldHolding && hasReceipt && !proposedData.receiptRefused;
  const recordEmpty = !String(recordedPaidTill ?? "").trim();
  if (!fromReceipt && !recordEmpty) delete proposedData.taxPaidTillYear;
  if (proposedData.taxPaidTillYear != null && !/^\d{4}-\d{4}$/.test(String(proposedData.taxPaidTillYear))) {
    throw ApiError.badRequest("Tax paid till: choose the year from the list.");
  }
}

export async function reportPropertyDiscrepancy(
  holdingNo: string,
  admin: AdminTokenPayload,
  discrepancyNotes: string,
  proposedData: PropertySaveInput,
  photos: DiscrepancyPhotoInputs,
): Promise<PropertyDiscrepancyRequestRow> {
  const property = await propertyRepository.findByHoldingNo(holdingNo);
  if (!property) throw ApiError.notFound("Holding not found.");
  if (!proposedData.aadhaarNumber?.trim() && !proposedData.ownerDeceased && !proposedData.aadhaarRefused) {
    throw ApiError.badRequest("The holding owner's Aadhaar number is required (or tick that the owner has died / does not agree to give Aadhaar).");
  }
  // A floor change must say whether it applies from a year (past kept) or is a correction.
  assertFloorChangeStated(property, await propertyRepository.findFloorsByHoldingNo(holdingNo), proposedData);

  const existingPending = await propertyDiscrepancyRepository.findPendingForHolding(holdingNo);
  if (existingPending) throw ApiError.badRequest("This holding already has a discrepancy report pending review.");
  if (holdingNo.startsWith(MIGRATED_HOLDING_NO_PREFIX)) await assertOldHoldingOpenForEntry(holdingNo);

  const oldHolding = holdingNo.startsWith(MIGRATED_HOLDING_NO_PREFIX);
  const needs = discrepancyPhotoNeeds(property, await propertyRepository.findFloorsByHoldingNo(holdingNo), proposedData);
  const missing = missingDiscrepancyPhotos(
    needs,
    {
      site: !!photos.photoBase64Data,
      aadhaar: !!photos.aadhaarPhotoBase64Data,
      owner: !!photos.ownerPhotoBase64Data,
      receipt: !!photos.previousReceiptPhotoBase64Data,
    },
    proposedData,
    oldHolding,
  );
  if (missing) throw ApiError.badRequest(missing);
  keepPaidTillWithoutReceipt(proposedData, oldHolding, !!photos.previousReceiptPhotoBase64Data, property.tax_paid_till_year as string | null);

  const savedPhotos = await saveAllDiscrepancyPhotos(holdingNo, photos);

  return propertyDiscrepancyRepository.create({
    holdingNo,
    reportedByUsername: admin.username,
    reportedByDisplayName: admin.displayName,
    discrepancyNotes: discrepancyNotes.trim(),
    proposedData,
    gpsLat: photos.gpsLat,
    gpsLng: photos.gpsLng,
    ...savedPhotos,
  });
}

export async function listDiscrepancyRequests(status?: PropertyDiscrepancyStatus, myStageOnly?: AdminRole) {
  return propertyDiscrepancyRepository.list({ status, stage: myStageOnly });
}

/** A Tax Collector's own worklist - their submissions, including any reverted back to them awaiting correction. */
export async function listMyReportedDiscrepancies(username: string) {
  return propertyDiscrepancyRepository.listReportedBy(username);
}

export async function getDiscrepancyRequestDetail(id: number) {
  const request = await propertyDiscrepancyRepository.findById(id);
  if (!request) throw ApiError.notFound("Discrepancy request not found");

  const currentProperty = await propertyRepository.findByHoldingNo(request.holding_no);
  const currentFloors = await propertyRepository.findFloorsByHoldingNo(request.holding_no);
  const approvalHistory = await propertyDiscrepancyRepository.listApprovalsFor(id);

  return {
    request,
    currentProperty,
    currentFloors,
    approvalHistory,
    baseline: (request as unknown as { baseline_data?: unknown }).baseline_data ?? null,
    taxEffect: taxEffect(currentProperty, currentFloors, request.proposed_data as unknown as TaxEffectInput),
  };
}

/**
 * The Tax Surveyor and the Tax Daroga hold concurrent power over a report waiting at the Tax Surveyor: either may act
 * on it, so it does not wait for one of them. A Tax Daroga acting there also covers his own stage - an approval moves
 * the report straight on to the City Manager.
 */
function darogaInPlaceOfSurveyor(request: PropertyDiscrepancyRequestRow, admin: AdminTokenPayload): boolean {
  return request.current_stage === "tax_surveyor" && admin.role === "tax_daroga";
}

/** The stage an action is recorded under - the Tax Daroga's own, when he acts at the Tax Surveyor's stage. */
function actingStage(request: PropertyDiscrepancyRequestRow, admin: AdminTokenPayload): AdminRole {
  return darogaInPlaceOfSurveyor(request, admin) ? "tax_daroga" : request.current_stage;
}

function assertActionable(request: PropertyDiscrepancyRequestRow, admin: AdminTokenPayload) {
  // The first check (the Tax Surveyor's stage, where a Tax Daroga may also act) is by someone other than the officer who
  // entered the details - an old holding's details can be entered by a Tax Surveyor or Tax Daroga too.
  if (request.current_stage === "tax_surveyor" && request.reported_by_username === admin.username)
    throw new ApiError(403, "You entered these details - another officer must do the first check.");
  if (request.status !== "pending") {
    throw ApiError.badRequest(`This request has already been ${request.status}.`);
  }
  if (darogaInPlaceOfSurveyor(request, admin)) return;
  if (admin.role !== request.current_stage) {
    throw new ApiError(403, `This request is currently with ${request.current_stage.replace(/_/g, " ")} - it isn't at your stage.`);
  }
  // Once the Tax Daroga has given it to a surveyor, only that surveyor (or a Tax Daroga) can act on it.
  const assigned = request.assigned_surveyor_username;
  if (request.current_stage === "tax_surveyor" && assigned && assigned !== admin.username) {
    throw new ApiError(403, "This remeasurement request is assigned to another Tax Surveyor.");
  }
}

/**
 * Approves the request at whatever stage it's currently sitting at -
 * every request walks the same fixed chain (Tax Surveyor -> Tax
 * Daroga -> City Manager -> Deputy Commissioner). If `editedData` is
 * given, the stage corrected something before forwarding it (logged
 * as 'edited_and_forwarded' rather than a plain 'approved', and the
 * request's proposed_data is updated to match what was actually
 * forwarded) - this is how a Tax Surveyor rectifies a Tax Collector's
 * entries directly rather than reverting for a full redo. Only the
 * approval that lands on the final stage (Deputy Commissioner)
 * actually applies the corrected data to the property.
 */
export async function approveDiscrepancyAtCurrentStage(
  id: number,
  admin: AdminTokenPayload,
  notes: string | undefined,
  editedInput: PropertySaveInput | undefined,
): Promise<PropertyDiscrepancyRequestRow> {
  const request = await propertyDiscrepancyRepository.findById(id);
  if (!request) throw ApiError.notFound("Discrepancy request not found");
  assertActionable(request, admin);
  // A reviewer's edit form does not carry the tax paid till year the surveyor took from the old receipt: keep it.
  const surveyed = request.proposed_data as PropertySaveInput;
  const editedData: PropertySaveInput | undefined =
    editedInput && editedInput.taxPaidTillYear === undefined && surveyed?.taxPaidTillYear !== undefined
      ? { ...editedInput, taxPaidTillYear: surveyed.taxPaidTillYear, receiptRefused: surveyed.receiptRefused }
      : editedInput;

  const dataForwarded = editedData ?? request.proposed_data;
  const decision = editedData ? "edited_and_forwarded" : "approved";

  const stage = actingStage(request, admin);
  const inPlace = stage !== request.current_stage;
  await propertyDiscrepancyRepository.recordApprovalLogEntry(
    id,
    stage,
    decision,
    admin.username,
    admin.displayName,
    inPlace ? `Verified by the Tax Daroga directly (in place of the Tax Surveyor).${notes ? ` ${notes}` : ""}` : (notes ?? null),
    dataForwarded,
  );

  const atFinalStage = stage === finalStageFor(request.holding_no);

  if (!atFinalStage) {
    const next = nextPropertyDiscrepancyStage(stage, request.holding_no);
    if (!next) {
      throw ApiError.badRequest("This request has no further stage to advance to - please contact support.");
    }
    const advanced = editedData
      ? await propertyDiscrepancyRepository.updateProposedDataAndAdvance(id, request.current_stage, next, editedData)
      : await propertyDiscrepancyRepository.advanceStage(id, request.current_stage, next);
    if (!advanced) {
      throw ApiError.badRequest("This request moved on before your approval could be recorded - please refresh.");
    }
    return advanced;
  }

  // Deputy Commissioner's approval - apply the corrected data, under
  // the ORIGINAL TAX COLLECTOR's name, so property_history's audit
  // trail correctly shows who made the change; this request's own
  // log separately records the full approval chain actually used,
  // including every edit along the way.
  await applyPropertySave(request.holding_no, dataForwarded, request.reported_by_display_name, false);

  const finalized = editedData
    ? await propertyDiscrepancyRepository.updateProposedDataAndFinalize(id, request.current_stage, editedData)
    : await propertyDiscrepancyRepository.finalize(id, request.current_stage, "approved");
  if (!finalized) {
    throw ApiError.badRequest("This request was already finalized by someone else, but the change was applied.");
  }

  // A house found in the MUNG-MIG- data and now fully verified becomes a
  // regular surveyed holding: mark its old survey record finalized and
  // move it to a fresh MNN- number, exactly as the older survey workflow
  // does on its final approval.
  if (request.holding_no.startsWith(MIGRATED_HOLDING_NO_PREFIX)) {
    const survey = await migratedHoldingSurveyRepository.finalizeViaCollectorChain(
      request.holding_no,
      admin.username,
      admin.displayName,
      request.reported_by_display_name,
      admin.role,
    );
    if (survey) {
      const newHoldingNo = await getNextFinalizedMigratedHoldingNo();
      await renameHoldingTo(request.holding_no, newHoldingNo, admin.displayName);
      await migratedHoldingSurveyRepository.logRenumberEvent(request.holding_no, newHoldingNo, admin.displayName);
      return { ...finalized, holding_no: newHoldingNo };
    }
  }
  return finalized;
}

/** Rejecting at any stage stops the chain - it does not move on, and nothing is applied. */
export async function rejectDiscrepancyAtCurrentStage(
  id: number,
  admin: AdminTokenPayload,
  notes: string,
): Promise<PropertyDiscrepancyRequestRow> {
  const request = await propertyDiscrepancyRepository.findById(id);
  if (!request) throw ApiError.notFound("Discrepancy request not found");
  assertActionable(request, admin);

  await propertyDiscrepancyRepository.recordApprovalLogEntry(
    id,
    actingStage(request, admin),
    "rejected",
    admin.username,
    admin.displayName,
    notes,
    request.proposed_data,
  );

  const finalized = await propertyDiscrepancyRepository.finalize(id, request.current_stage, "rejected");
  if (!finalized) {
    throw ApiError.badRequest("This request was already reviewed by someone else.");
  }
  return finalized;
}

/**
 * Any stage may send the request back to the Tax Collector for
 * correction instead of approving, rejecting, or editing it
 * themselves - for errors substantial enough that the Collector
 * should redo the field visit rather than have someone else patch
 * their entries. Logged both in this request's own audit trail and
 * in the unified entry_revert_events table (Commissioner's
 * cross-workflow revert log).
 */
export async function revertDiscrepancyToCollector(
  id: number,
  admin: AdminTokenPayload,
  comment: string,
): Promise<PropertyDiscrepancyRequestRow> {
  const request = await propertyDiscrepancyRepository.findById(id);
  if (!request) throw ApiError.notFound("Discrepancy request not found");
  assertActionable(request, admin);
  if (!comment.trim()) throw ApiError.badRequest("A comment is required explaining what needs to be corrected.");

  await propertyDiscrepancyRepository.recordApprovalLogEntry(
    id,
    actingStage(request, admin),
    "reverted",
    admin.username,
    admin.displayName,
    comment.trim(),
    request.proposed_data,
  );

  const reverted = await propertyDiscrepancyRepository.revert(id, request.current_stage, admin.displayName, admin.role, comment.trim());
  if (!reverted) throw ApiError.badRequest("This request moved on before it could be reverted - please refresh.");

  await entryRevertEventRepository.create({
    entryType: "property_discrepancy",
    entryId: id,
    referenceNo: request.holding_no,
    originallyRequestedBy: request.reported_by_display_name,
    revertedBy: admin.displayName,
    revertedByRole: admin.role,
    revertedFromStage: request.current_stage,
    comment: comment.trim(),
  });

  return reverted;
}

/**
 * The Tax Collector corrects and resubmits a request that was
 * reverted back to them - re-enters the chain from Tax Surveyor.
 * Same request id throughout, so its full history (including the
 * original submission and whatever got it reverted) stays on one
 * audit trail.
 */
export async function resubmitDiscrepancyAfterRevert(
  id: number,
  admin: AdminTokenPayload,
  discrepancyNotes: string,
  proposedData: PropertySaveInput,
  photos: DiscrepancyPhotoInputs,
): Promise<PropertyDiscrepancyRequestRow> {
  const request = await propertyDiscrepancyRepository.findById(id);
  if (!request) throw ApiError.notFound("Discrepancy request not found");
  if (request.status !== "reverted") throw ApiError.badRequest("This request isn't currently awaiting correction.");
  if (request.reported_by_username !== admin.username)
    throw new ApiError(403, "Only the officer who originally entered this can resubmit it.");
  if (!proposedData.aadhaarNumber?.trim() && !proposedData.ownerDeceased && !proposedData.aadhaarRefused) {
    throw ApiError.badRequest("The holding owner's Aadhaar number is required (or tick that the owner has died / does not agree to give Aadhaar).");
  }
  {
    const current = await propertyRepository.findByHoldingNo(request.holding_no);
    if (current) {
      const floors = await propertyRepository.findFloorsByHoldingNo(request.holding_no);
      assertFloorChangeStated(current, floors, proposedData);
      // A photo already on the request counts - it is kept unless a new one is attached.
      const missing = missingDiscrepancyPhotos(
        discrepancyPhotoNeeds(current, floors, proposedData),
        {
          site: !!photos.photoBase64Data || !!request.photo_path,
          aadhaar: !!photos.aadhaarPhotoBase64Data || !!request.aadhaar_photo_path,
          owner: !!photos.ownerPhotoBase64Data || !!request.owner_photo_path,
          receipt: !!photos.previousReceiptPhotoBase64Data || !!request.previous_receipt_photo_path,
        },
        proposedData,
        request.holding_no.startsWith(MIGRATED_HOLDING_NO_PREFIX),
      );
      if (missing) throw ApiError.badRequest(missing);
    }
  }
  {
    const current = await propertyRepository.findByHoldingNo(request.holding_no);
    keepPaidTillWithoutReceipt(
      proposedData,
      request.holding_no.startsWith(MIGRATED_HOLDING_NO_PREFIX),
      !!photos.previousReceiptPhotoBase64Data || !!request.previous_receipt_photo_path,
      (current?.tax_paid_till_year as string | null) ?? null,
    );
  }

  // A photo not re-attached on resubmission keeps whatever was on file from the original submission.
  const savedPhotos = await saveAllDiscrepancyPhotos(request.holding_no, photos);
  const photoPath = savedPhotos.photoPath ?? request.photo_path;
  const previousReceiptPhotoPath = savedPhotos.previousReceiptPhotoPath ?? request.previous_receipt_photo_path;
  const aadhaarPhotoPath = savedPhotos.aadhaarPhotoPath ?? request.aadhaar_photo_path;
  const ownerPhotoPath = savedPhotos.ownerPhotoPath ?? request.owner_photo_path;

  const resubmitted = await propertyDiscrepancyRepository.resubmitWithCorrections(id, {
    discrepancyNotes: discrepancyNotes.trim(),
    proposedData,
    gpsLat: photos.gpsLat,
    gpsLng: photos.gpsLng,
    photoPath,
    previousReceiptPhotoPath,
    aadhaarPhotoPath,
    ownerPhotoPath,
  });
  if (!resubmitted) throw ApiError.badRequest("This request is no longer awaiting correction.");

  await propertyDiscrepancyRepository.recordApprovalLogEntry(
    id,
    admin.role,
    "submitted",
    admin.username,
    admin.displayName,
    discrepancyNotes.trim(),
    proposedData,
  );
  await entryRevertEventRepository.markResubmitted("property_discrepancy", id);

  return resubmitted;
}
