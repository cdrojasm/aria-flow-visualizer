import { ClassificationMetricsSection } from "@/components/ClassificationMetricsSection";
import type { ClassificationMetrics } from "@/lib/api/testing.functions";

import type { RunDetailTab } from "./RunDetailTabs";

export function classificationMetricsTab(
  analystAgreement: ClassificationMetrics | null,
  groundTruth: ClassificationMetrics | null,
): RunDetailTab | null {
  if (!analystAgreement && !groundTruth) return null;

  return {
    key: "classification",
    label: "Resultados de clasificación",
    content: (
      <ClassificationMetricsSection analystAgreement={analystAgreement} groundTruth={groundTruth} />
    ),
  };
}
