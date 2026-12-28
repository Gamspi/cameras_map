import { apiRequest } from "@shared/api";
import type { AnalysisListResponse, AnalysisQueryParams } from "../model/types";

export function fetchCameraAnalyses(
  cameraId: string,
  params: AnalysisQueryParams = {},
  signal?: AbortSignal,
): Promise<AnalysisListResponse> {
  return apiRequest<AnalysisListResponse>(
    `/cameras/${encodeURIComponent(cameraId)}/analyses`,
    {
      query: {
        type: params.type,
        status: params.status,
        date_from: params.date_from,
        date_to: params.date_to,
        author_id: params.author_id,
        video_id: params.video_id,
        offset: params.offset,
        limit: params.limit,
      },
      signal,
    },
  );
}
