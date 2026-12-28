import { getDatePresetRange, parseDurationInput, type DatePreset } from "@shared/lib";
import type { TimeOfDay, TracingStatus, VideoQueryParams } from "@entities/video";

export type VideoDatePreset = DatePreset | "custom";

export interface VideoFilterValues {
  datePreset: VideoDatePreset;
  dateFrom: string;
  dateTo: string;
  durationFrom: string;
  durationTo: string;
  tracingStatuses: TracingStatus[];
  timesOfDay: TimeOfDay[];
  authorIds: string[];
}

export const EMPTY_VIDEO_FILTERS: VideoFilterValues = {
  datePreset: "all",
  dateFrom: "",
  dateTo: "",
  durationFrom: "",
  durationTo: "",
  tracingStatuses: [],
  timesOfDay: [],
  authorIds: [],
};

export function toVideoQueryParams(values: VideoFilterValues): VideoQueryParams {
  const params: VideoQueryParams = {};

  if (values.datePreset === "custom") {
    if (values.dateFrom) params.date_from = values.dateFrom;
    if (values.dateTo) params.date_to = values.dateTo;
  } else {
    const range = getDatePresetRange(values.datePreset);
    if (range.date_from) params.date_from = range.date_from;
    if (range.date_to) params.date_to = range.date_to;
  }

  const durationFrom = parseDurationInput(values.durationFrom);
  if (durationFrom !== undefined) {
    params.duration_from = durationFrom;
  }

  const durationTo = parseDurationInput(values.durationTo);
  if (durationTo !== undefined) {
    params.duration_to = durationTo;
  }

  if (values.tracingStatuses.length > 0) {
    params.tracing_status = values.tracingStatuses;
  }

  if (values.timesOfDay.length > 0) {
    params.time_of_day = values.timesOfDay;
  }

  if (values.authorIds.length > 0) {
    params.author_id = values.authorIds;
  }

  return params;
}

export function countActiveVideoFilters(values: VideoFilterValues): number {
  let count = 0;
  if (
    values.datePreset !== "all" &&
    (values.datePreset !== "custom" || Boolean(values.dateFrom) || Boolean(values.dateTo))
  ) {
    count += 1;
  }
  if (values.durationFrom.trim() || values.durationTo.trim()) {
    count += 1;
  }
  count += values.tracingStatuses.length;
  count += values.timesOfDay.length;
  count += values.authorIds.length;
  return count;
}
