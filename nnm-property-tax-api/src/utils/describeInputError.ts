import type { ZodError } from "zod";

// Plain names for the property form's fields, so a rejected entry says which field is wrong (not just "Invalid input").
const FIELD_LABELS: Record<string, string> = {
  discrepancyNotes: "What you found",
  ownerName: "Owner name",
  relationType: "Relation (S/O, W/O ...)",
  relationName: "Father / husband name",
  mobileNo: "Mobile number",
  aadhaarNumber: "Aadhaar number",
  areaSqft: "Total area",
  vacantAreaSqft: "Vacant area",
  address: "Address",
  ward: "Ward",
  assessmentYear: "Assessment year",
  roadType: "Road type",
  holdingCreationYear: "Holding creation year",
  taxPaidTillYear: "Tax paid till",
  solidWastePaidTillYear: "Solid waste paid till",
  solidWasteMonths: "Solid waste months",
  floors: "Floors",
  floorLabel: "floor name",
  buildupSqft: "built-up area",
  constType: "construction type",
  usageType: "usage type",
  occupancy: "self / rented",
  yearBuilt: "year built",
  closingYear: "closing year",
  floorChange: "Floor change",
  effectiveYear: "effective year",
  removed: "a floor no longer there",
  change: "how the change applies",
  kind: "choose how it applies",
  reason: "reason",
  gpsLat: "GPS location",
  gpsLng: "GPS location",
  notes: "Notes",
};

/** "Floor 2, construction type: Invalid enum value ..." - the first problem in a rejected request, in plain words. */
export function describeInputError(error: ZodError, fallback = "Invalid input"): string {
  const issue = error.issues[0];
  if (!issue) return fallback;
  const parts: string[] = [];
  const path = issue.path.filter((p) => p !== "proposedData" && p !== "editedData");
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    if (p === "floors" && typeof path[i + 1] === "number") {
      parts.push(`Floor ${(path[i + 1] as number) + 1}`);
      i++;
    } else if (typeof p === "string") {
      parts.push(FIELD_LABELS[p] ?? p);
    }
  }
  const where = parts.join(", ");
  return where ? `${where}: ${issue.message}` : issue.message || fallback;
}
