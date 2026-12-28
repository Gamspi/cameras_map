export type AnalysisType = "traffic" | "speed";

export type AnalysisStatus = "queued" | "run" | "done" | "error";

export interface AnalysisAuthorRef {
  id: string;
  full_name: string;
  short_name: string;
  email: string;
}

export interface TrafficResult {
  total: number;
  by_class: Record<string, number>;
}

export interface SpeedResult {
  avg_speed_kmh: number;
  max_speed_kmh: number;
  min_speed_kmh: number;
  unit: string;
  samples: number;
}

export type AnalysisResultPayload = TrafficResult | SpeedResult | Record<string, unknown>;

export interface AnalysisItem {
  id: number;
  video_id: number;
  video_name: string;
  type: AnalysisType;
  status: AnalysisStatus;
  author: AnalysisAuthorRef;
  result: AnalysisResultPayload | null;
  error: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface AnalysisListResponse {
  items: AnalysisItem[];
  total: number;
  offset: number;
  limit: number;
}

export interface AnalysisQueryParams {
  type?: AnalysisType[];
  status?: AnalysisStatus[];
  date_from?: string;
  date_to?: string;
  author_id?: string[];
  video_id?: number;
  offset?: number;
  limit?: number;
}
