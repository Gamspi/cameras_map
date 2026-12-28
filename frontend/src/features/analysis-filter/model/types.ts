import type { AnalysisStatus, AnalysisType } from "@entities/analysis";

export interface AnalysisAuthorOption {
  id: string;
  label: string;
}

export interface AnalysisFilterValues {
  type: AnalysisType[];
  status: AnalysisStatus[];
  date_from?: string;
  date_to?: string;
  author_id: string[];
  video_id?: number;
}

export const EMPTY_ANALYSIS_FILTERS: AnalysisFilterValues = {
  type: [],
  status: [],
  date_from: undefined,
  date_to: undefined,
  author_id: [],
  video_id: undefined,
};
