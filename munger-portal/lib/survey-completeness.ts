import type { AdminPropertyFormState } from "@/components/admin/property-details-form";

/** The details a survey must have before it is forwarded (measurements and the basics); empty when complete. */
export function basicSurveyProblems(form: AdminPropertyFormState): string[] {
  const p: string[] = [];
  if (!form.ownerName.trim()) p.push("Owner name");
  if (!form.address.trim()) p.push("Address");
  if (!form.ward.trim()) p.push("Ward");
  if (!(Number(form.areaSqft) > 0)) p.push("Total area (sq ft)");
  if (!form.assessmentYear) p.push("Assessment year");
  if (!form.holdingCreationYear) p.push("Holding creation year");
  form.floors.forEach((f, i) => {
    const name = f.floorLabel || `Floor ${i + 1}`;
    if (!(Number(f.buildupSqft) > 0)) p.push(`${name}: built-up area`);
    if (!f.usageType) p.push(`${name}: usage`);
  });
  return p;
}
