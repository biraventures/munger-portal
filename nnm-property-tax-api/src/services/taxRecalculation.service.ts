import { pool } from "../config/db";
import { propertyRepository } from "../repositories/property.repository";
import { propertySaveRepository } from "../repositories/propertySave.repository";
import { calculateTax } from "./taxCalculation.service";
import { regenerateAutomaticTaxHistoryStages } from "./automaticTaxHistory.service";
import { backfillStoredTaxFigures } from "./propertyBulkImport.service";

/**
 * After a rate change (e.g. a usage factor): brings the stored figures of the holdings that have floors of the given
 * usage types in line with the current rates - each floor's ARV and tax, the holding's ARV / vacant ARV / annual tax /
 * amount due, and its system-generated tax history (arrears). Tax history entered by hand (overrides, periods before
 * 2011) and payments are left as they are. Each holding gets a history entry naming the reason.
 */
export async function recalculateHoldingsWithUsage(
  usageTypes: string[],
  reason: string,
  actor: string,
): Promise<{ holdings: number; updated: number; failed: { holdingNo: string; message: string }[] }> {
  const { rows } = await pool.query<{ holding_no: string }>(
    "SELECT DISTINCT holding_no FROM floors WHERE usage_type = ANY($1::text[]) ORDER BY holding_no",
    [usageTypes],
  );
  const failed: { holdingNo: string; message: string }[] = [];
  const done: string[] = [];

  for (const { holding_no: holdingNo } of rows) {
    try {
      const property = await propertyRepository.findByHoldingNo(holdingNo);
      if (!property) continue;
      const floors = await propertyRepository.findFloorsByHoldingNo(holdingNo);
      const calc = calculateTax(property, floors);

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        for (const [i, f] of floors.entries()) {
          const b = calc.breakdown[i];
          if (!b || b.demolished || b.floorArv == null) continue;
          await client.query("UPDATE floors SET floor_arv = $2::numeric, floor_tax = $3::numeric WHERE id = $1", [
            f.id,
            b.floorArv,
            b.floorTax,
          ]);
        }
        await client.query(
          "UPDATE properties SET arv = $2::numeric, vacant_arv = $3::numeric, tax_payable = $4::numeric WHERE holding_no = $1",
          [holdingNo, calc.arvBuilt, calc.vacant.arv, calc.currentTax],
        );
        const version = await propertySaveRepository.nextHistoryVersion(holdingNo);
        await propertySaveRepository.insertHistory(
          holdingNo,
          version,
          "Updated",
          reason,
          null,
          actor,
          { recalculated: true, taxCalc: calc },
          client,
        );
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      const fresh = (await propertyRepository.findByHoldingNo(holdingNo))!;
      await regenerateAutomaticTaxHistoryStages(holdingNo, fresh, floors, actor);
      done.push(holdingNo);
    } catch (err) {
      failed.push({ holdingNo, message: err instanceof Error ? err.message : String(err) });
    }
  }

  // Amount due (arrears + this year) as shown on the property report, now from the new history.
  const backfill = await backfillStoredTaxFigures(done);
  return { holdings: rows.length, updated: done.length, failed: [...failed, ...backfill.failed] };
}
