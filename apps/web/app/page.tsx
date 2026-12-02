import { CONFIG } from "@/engine/generated/config";
import Questionnaire, { type QuestionnaireConfig } from "@/components/Questionnaire";

export const dynamic = "force-static";

export default function Page() {
  const roles = [
    ...new Set(Object.values(CONFIG.calibration.maps).flatMap((byRole) => Object.keys(byRole))),
  ].sort();

  const config = {
    title: CONFIG.title,
    description: CONFIG.description,
    disclaimer: CONFIG.disclaimer,
    sections: CONFIG.sections,
    default_role: CONFIG.calibration.default_role,
    roles,
    questionnaire_version: CONFIG.questionnaire_version,
    engine_version: CONFIG.engine_version,
  } as unknown as QuestionnaireConfig;

  return <Questionnaire config={config} />;
}
