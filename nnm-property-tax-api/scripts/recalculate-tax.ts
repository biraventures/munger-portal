import { pool } from "../src/config/db";
import { USE_TYPE_MULTIPLIER } from "../src/constants/taxRates";
import { recalculateHoldingsWithUsage } from "../src/services/taxRecalculation.service";

/**
 * Recalculates the stored tax figures (floor ARV / tax, holding ARV / annual tax / amount due, system-generated tax
 * history) of every holding with a floor of the given usage types, after a usage factor change.
 *   npm run recalculate-tax -- "<usage type>" ["<usage type>" ...]
 *   npm run recalculate-tax -- --factor-revision-2026-12     (the three types revised in Dec 2026)
 */
const REVISION_2026_12 = [
  "Hotel, bar, club, healthclub, marriage hall",
  "commercial office, financial institutions, banks, insurance office, pvt hospitaland nursing home",
  "state and central govt offices, other than commercial undertakings",
];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const types = args.includes("--factor-revision-2026-12") ? REVISION_2026_12 : args;
  if (types.length === 0) {
    console.log('Usage: npm run recalculate-tax -- "<usage type>" ... | --factor-revision-2026-12');
    process.exit(1);
  }
  const unknown = types.filter((t) => !(t in USE_TYPE_MULTIPLIER));
  if (unknown.length) {
    console.log(`Unknown usage type(s): ${unknown.join(" | ")}`);
    process.exit(1);
  }
  for (const t of types) console.log(`  ${t}: factor ${USE_TYPE_MULTIPLIER[t]!.factor}`);
  const r = await recalculateHoldingsWithUsage(types, "Usage factor revision (recalculated)", "System (usage factor revision)");
  console.log(`Holdings with these usage types: ${r.holdings}; recalculated: ${r.updated}; failed: ${r.failed.length}.`);
  r.failed.slice(0, 30).forEach((f) => console.log(` - ${f.holdingNo}: ${f.message}`));
  await pool.end();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
