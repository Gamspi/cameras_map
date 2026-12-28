import { apiRequest } from "@shared/api";
import type { MeResponse } from "../model/types";

export function fetchMe(signal?: AbortSignal): Promise<MeResponse> {
  return apiRequest<MeResponse>("/me", { signal });
}
