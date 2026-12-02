import { NextResponse } from "next/server";

import { CONFIG } from "@/engine/generated/config";

export const dynamic = "force-static";

export function GET() {
  const roles = [
    ...new Set(Object.values(CONFIG.calibration.maps).flatMap((byRole) => Object.keys(byRole))),
  ].sort();

  return NextResponse.json(
    {
      questionnaire_version: CONFIG.questionnaire_version,
      engine_version: CONFIG.engine_version,
      title: CONFIG.title,
      description: CONFIG.description,
      scale: CONFIG.scale,
      sections: CONFIG.sections,
      groups: CONFIG.groups,
      thresholds: CONFIG.thresholds,
      coverage_floor: CONFIG.coverage_floor,
      neutral_coefficient: CONFIG.neutral_coefficient,
      protection_cap: CONFIG.protection_cap,
      alerts: CONFIG.alerts,
      roles,
      default_role: CONFIG.calibration.default_role,
      disclaimer: CONFIG.disclaimer,
    },
    { headers: { "cache-control": "public, max-age=300" } },
  );
}
