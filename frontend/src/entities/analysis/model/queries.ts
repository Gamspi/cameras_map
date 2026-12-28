import { useQuery } from "@tanstack/react-query";
import { fetchCameraAnalyses } from "../api/analysisApi";
import type { AnalysisQueryParams } from "../model/types";

export const analysisKeys = {
  all: ["analyses"] as const,
  cameraLists: (cameraId: string) =>
    [...analysisKeys.all, "camera", cameraId] as const,
  cameraList: (cameraId: string, params: AnalysisQueryParams) =>
    [...analysisKeys.cameraLists(cameraId), params] as const,
};

export function useCameraAnalysesQuery(
  cameraId: string | undefined,
  params: AnalysisQueryParams = {},
  enabled = true,
) {
  return useQuery({
    queryKey: analysisKeys.cameraList(cameraId ?? "", params),
    queryFn: ({ signal }) => fetchCameraAnalyses(cameraId!, params, signal),
    enabled: enabled && Boolean(cameraId),
  });
}
