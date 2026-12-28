import { apiRequest } from "@shared/api";
import type { AnalysisItem, AnalysisType } from "@entities/analysis";

export function runAnalysis(
  videoId: number,
  type: AnalysisType,
): Promise<AnalysisItem> {
  return apiRequest<AnalysisItem>(`/videos/${videoId}/analyses`, {
    method: "POST",
    body: { type },
  });
}
