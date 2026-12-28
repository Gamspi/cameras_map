export interface CameraFilterValues {
  videos_from?: number;
  videos_to?: number;
  model: string[];
  camera_type_cd: number[];
  camera_class_cd: number[];
}

export const EMPTY_CAMERA_FILTERS: CameraFilterValues = {
  videos_from: undefined,
  videos_to: undefined,
  model: [],
  camera_type_cd: [],
  camera_class_cd: [],
};
