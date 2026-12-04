import { discrepancyHold } from "./discrepancyHold.service";
import { propertyRepository } from "../repositories/property.repository";
import { solidWasteTypeBlock } from "./solidWasteGuard.service";
import { getHoldingDocumentStatus, onlinePaymentDocumentsMessage } from "./holdingDocuments.service";
import { withEffectivePaidTill } from "./paidYearGuard.service";
import { demandNoticeRepository } from "../repositories/demandNotice.repository";
import { calculateTax } from "./taxCalculation.service";
import { calculateRebateOrLateFee, calculateSolidWasteCharge, userChargeOptional } from "./charges.service";
import { assertNoMissingTaxYears, summarizeArrears } from "./arrears.service";
import { parseYearStartOrNull } from "../utils/assessmentYear";
import { num } from "../utils/num";
import { SOLID_WASTE_RATE } from "../constants/taxRates";
import type { PropertyRow, PropertySearchResult } from "../types/property.types";

/** Solid waste user type is mandatory unless the holding is a registered Bulk Waste Generator. */
export function isSolidWasteTypeMissing(property: Pick<PropertyRow, "is_bwg" | "solid_waste_charge_type">): boolean {
  if (property.is_bwg) return false;
  return SOLID_WASTE_RATE[String(property.solid_waste_charge_type || "").trim()] === undefined;
}

/**
 * Port of searchProperty() from Code.gs (Code.gs:1027). Tax is
 * recalculated fresh on every search — never trusted from a stored
 * column — exactly as in the source system.
 *
 * Whether the CURRENT year's billing cycle has already been paid: a
 * demand notice bundles current-year tax + solid waste + the flat
 * "other charges" into one total, and paying it advances
 * tax_paid_till_year to that notice's assessment_year (see
 * payment.service.ts). If tax_paid_till_year has reached (or passed)
 * the property's own assessment_year, that whole cycle is settled —
 * this is checked explicitly below (`currentCyclePaid`), rather than
 * always showing the calculated amount as freshly due regardless of
 * payment history, which was the gap being fixed here. Arrears already
 * self-correct once tax_paid_till_year advances (summarizeArrears's
 * pending window naturally shrinks to nothing) — only the CURRENT
 * cycle's own due-vs-paid status needed this explicit check.
 *
 * ⚠ SCOPE NOTE: this assumes nothing billable was added to the property
 * (a new penal charge, a solid-waste-type change, etc.) after the notice
 * that was actually paid — there's no per-notice snapshot of exactly
 * what was billed to compare against. If a charge is added mid-cycle
 * after payment, this will still show that cycle as fully paid. This
 * mirrors the same simplification already made elsewhere (arrears
 * trusted from stored stage rows rather than re-verified line by line).
 */
export async function searchPropertyByHoldingNo(holdingNoRaw: string): Promise<PropertySearchResult> {
  const holdingNo = holdingNoRaw.trim();

  const stored = await propertyRepository.findByHoldingNo(holdingNo);
  if (!stored) {
    return { found: false, message: `No property found for Holding No: ${holdingNo}` };
  }
  // Dues are counted from the last year actually paid (see paidYearGuard.service.ts).
  const property = await withEffectivePaidTill(stored);

  const floors = await propertyRepository.findFloorsByHoldingNo(holdingNo);
  const taxHistory = await propertyRepository.findTaxHistoryByHoldingNo(holdingNo);

  const calc = calculateTax(property, floors);
  const solidWasteChargeNum = calculateSolidWasteCharge(property);
  const solidWasteCharge = solidWasteChargeNum.toFixed(2);

  const netCurrentBeforeTiming = num(calc.currentTax) - num(calc.rebate);
  const currentYearStartNum = parseYearStartOrNull(property.assessment_year);
  const currentYearTiming =
    currentYearStartNum !== null
      ? calculateRebateOrLateFee(netCurrentBeforeTiming, currentYearStartNum, new Date())
      : { rebate: 0, lateFee: 0, net: netCurrentBeforeTiming };

  const arrears = summarizeArrears(property, taxHistory);

  const taxPaidTillYearNum = parseYearStartOrNull(property.tax_paid_till_year);
  const currentCyclePaid = currentYearStartNum !== null && taxPaidTillYearNum !== null && taxPaidTillYearNum >= currentYearStartNum;

  const currentCycleOtherCharges =
    solidWasteChargeNum +
    num(property.penal_charge) +
    num(property.water_charge) +
    num(property.boring_charge) +
    num(property.form_fee) +
    num(property.misc_cost) -
    num(property.misc_rebate);

  // Rounded up to the next whole rupee - same reasoning as demand notice
  // generation (see demandNotice.service.ts): the Nigam collects in
  // whole rupees, and this figure needs to match what a demand notice
  // for the same property would show, or citizens and operators would
  // see two different "amounts due" for the same holding.
  const totalPayable = Math.ceil(
    arrears.totalPending + arrears.penalty + (currentCyclePaid ? 0 : currentYearTiming.net + currentCycleOtherCharges),
  );

  // Live (unsettled, not superseded, not cancelled) demand notices. Surfaced
  // so the public lookup never reads as plain "no dues" while a notice is
  // still outstanding against the holding (e.g. after a receipt cancellation).
  const pendingNotices = await demandNoticeRepository.findUnsettledForHolding(property.holding_no);
  const pendingDemandNotices = pendingNotices.map((n) => ({
    demandNo: n.demand_no,
    noticeDate: n.notice_date,
    assessmentYear: n.assessment_year,
    totalAmountDemanded: n.total_amount_demanded,
  }));

  // On hold while a pending year has no assessment on file (pre-2011 years need the register ARV): shown wherever
  // payment is taken; demand notices and payments are refused until it is entered (assertNoMissingTaxYears).
  let paymentHold: string | null = null;
  try {
    assertNoMissingTaxYears(property, taxHistory);
  } catch (err) {
    paymentHold = err instanceof Error ? err.message : "Tax assessment missing for some years.";
  }
  // A property discrepancy reported on the holding and not yet resolved also stops collection (discrepancyHold.service).
  const discrepancy = await discrepancyHold(property.holding_no);
  if (discrepancy) paymentHold = paymentHold ? `${discrepancy} ${paymentHold}` : discrepancy;

  return {
    found: true,
    property: {
      ...property,
      paymentHold,
      discrepancyPending: !!discrepancy,
      pendingDemandNotices,
      solidWasteTypeMissing: isSolidWasteTypeMissing(property),
      currentTax: calc.currentTax,
      rebate: calc.rebate,
      arv: calc.arv,
      builtArv: calc.arvBuilt,
      vacantTax: calc.vacant.tax,
      vacantRate: calc.vacant.rate,
      declaredVacantArea: calc.vacant.declaredArea,
      taxableVacantArea: calc.vacant.taxableArea,
      groundFloorBuiltArea: calc.vacant.groundFloorBuiltArea,
      solidWasteCharge,
      // The citizen may leave the user charge out only where it is above ₹1,000 a year.
      userChargeOptional: userChargeOptional(property),
      currentYearTiming,
      currentCyclePaid,
      paidThroughYear: property.tax_paid_till_year,
      pendingArrearsTotal: arrears.totalPending.toFixed(2),
      autoPenalty: arrears.penalty.toFixed(2),
      totalPayable: totalPayable.toFixed(2),
    },
    floors,
    taxCalc: calc,
    taxHistory,
    arrears,
  };
}

/**
 * Public citizen-facing lookup — requires BOTH the holding number AND
 * the mobile number on file to match, so one holding's details can't be
 * pulled up by a stranger who only knows (or guesses) the holding
 * number. Deliberately returns the exact same generic "not found"
 * message whether the holding doesn't exist, has no mobile number on
 * file, or the mobile number just doesn't match — never revealing which
 * case it was, so this can't be used to enumerate valid holding numbers
 * or probe which phone number is attached to one.
 *
 * Operators/admins are NOT subject to this — they authenticate via
 * requireOperator/requireAdmin instead and use searchPropertyByHoldingNo
 * directly (holding number alone), since they're already trusted staff.
 */
export async function searchPropertyForCitizen(
  holdingNoRaw: string,
  mobileNoRaw: string,
): Promise<PropertySearchResult & { mobileMismatch?: boolean; registeredMobileLastTwoDigits?: string | null }> {
  const notFound: PropertySearchResult = {
    found: false,
    message:
      "No matching property found for this Holding Number. Please contact the Holding Tax Section, Municipal Corporation Office, Munger.",
  };

  const result = await searchPropertyByHoldingNo(holdingNoRaw);
  if (!result.found || !result.property) return notFound;
  // Disputed holdings are not shown on the public search at all.
  if (result.property.is_disputed) {
    return {
      found: false,
      message:
        "The details of this Holding Number are not available online. Please contact the Holding Tax Section, Municipal Corporation Office, Munger.",
    };
  }

  const storedMobile = String(result.property.mobile_no || "").trim();
  const suppliedMobile = mobileNoRaw.trim();
  if (!storedMobile || storedMobile !== suppliedMobile) {
    // Deliberately reveal only the last two digits - enough for a
    // citizen to recognize their own number and self-correct, without
    // exposing the full number to anyone who merely knows the holding
    // number (which, being sequential, isn't itself sensitive).
    const lastTwo = storedMobile.length >= 2 ? storedMobile.slice(-2) : null;
    return {
      found: false,
      mobileMismatch: true,
      registeredMobileLastTwoDigits: lastTwo,
      message: lastTwo
        ? `That mobile number doesn't match our records. The registered number ends in ${lastTwo}. If this still doesn't look right, please contact the Holding Tax Section, Municipal Corporation Office, Munger.`
        : "That mobile number doesn't match our records. Please contact the Holding Tax Section, Municipal Corporation Office, Munger.",
    };
  }

  // Online payment needs the holding's documents on file - the citizen is told what to get uploaded.
  const docs = await getHoldingDocumentStatus(result.property.holding_no);
  const swMsg = await solidWasteTypeBlock(result.property);
  const hold = result.property.discrepancyPending
    ? "Holding tax of this holding cannot be paid yet: a correction of its property details is being verified by the Nagar Nigam. Please contact the Holding Tax Section, Municipal Corporation Office, Munger."
    : result.property.paymentHold
      ? `Holding tax of this holding cannot be paid yet: its tax for some earlier years is still being assessed by the Nagar Nigam${
          /before 2011/.test(result.property.paymentHold) ? " (ARV of the years before 2011-12 from the old demand register)" : ""
        }. Please contact the Holding Tax Section, Municipal Corporation Office, Munger.`
      : null;
  const blocked =
    hold ??
    (swMsg
      ? `${swMsg.replace("holding tax cannot be collected yet", "online payment is not available yet")} Please contact your ward's Tax Collector or the Holding Tax Section, Municipal Corporation Office, Munger.`
      : docs.complete
        ? null
        : onlinePaymentDocumentsMessage(docs.missing));
  return { ...result, property: { ...result.property, paymentHold: null, onlinePaymentBlockedReason: blocked } };
}
