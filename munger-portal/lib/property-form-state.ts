import type { FloorFormState } from "@/components/operator/floor-row";
import { exemptionFromProperty } from "@/lib/tax-exemption-api";

/** A loaded holding (API row + floors) as the property entry form's state - shared by the counter editor and the reverted-mutation correction. */
export function mapToFormState(property: Record<string, unknown>, floors: Record<string, unknown>[]) {
  const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  return {
    master: {
      ownerName: str(property.owner_name),
      relationType: str(property.relation_type),
      relationName: str(property.relation_name),
      mobileNo: str(property.mobile_no),
      areaSqft: str(property.area_sqft),
      address: str(property.address),
      ward: str(property.ward),
      zone: str(property.zone),
      pincode: str(property.pincode),
      assessmentYear: str(property.assessment_year),
      roadType: (property.road_type as "PMR" | "MR" | "OR") ?? "PMR",
      vacantAreaSqft: str(property.vacant_area_sqft),
      rainWaterHarvesting: Boolean(property.rain_water_harvesting),
      solidWasteChargeType: str(property.solid_waste_charge_type),
      solidWastePaidTillYear: str(property.solid_waste_paid_till_year || ""),
      isBwg: Boolean(property.is_bwg),
      isSlum: Boolean(property.is_slum),
      holdingCreationYear: str(property.holding_creation_year),
      taxPaidTillYear: str(property.tax_paid_till_year),
      miscCost: str(property.misc_cost),
      miscCostReason: str(property.misc_cost_reason),
      miscRebate: str(property.misc_rebate),
      miscRebateReason: str(property.misc_rebate_reason),
      oldHoldingNo: str(property.old_holding_no),
      oldPid: str(property.old_pid),
      khesraNo: str(property.khesra_no),
      surveySheetNo: str(property.survey_sheet_no),
      khataNo: str(property.khata_no),
      aadhaarNumber: str(property.aadhaar_number),
      presentHoldingName: str(property.present_holding_name),
      presentCategory: str(property.present_category),
      changeBasis: "",
      changeReference: "",
    },
    floors: floors.map((f, i): FloorFormState => ({
      key: `existing-${i}`,
      floorLabel: str(f.floor_label),
      buildupSqft: str(f.buildup_sqft),
      constType: (f.const_type as FloorFormState["constType"]) ?? "RCC",
      usageType: str(f.usage_type),
      occupancy: (f.occupancy as FloorFormState["occupancy"]) ?? "self",
      yearBuilt: str(f.year_built),
      closingYear: str(f.closing_year),
    })),
    existingArrears: {
      totalPending: str(property.pendingArrearsTotal),
      penalty: str(property.autoPenalty),
    },
    exemption: exemptionFromProperty(property),
  };
}
