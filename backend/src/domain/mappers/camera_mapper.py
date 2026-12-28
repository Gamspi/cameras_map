from api.v1.schemas.cameras import (
    CameraDetailResponse,
    CameraFiltersResponse,
    CameraGroupItem,
    CameraListItem,
    FilterOptionItem,
)
from data.models.camera import Camera


def build_camera_feature(camera: Camera, videos_count: int) -> dict:
    """Build a GeoJSON Feature dict for a camera. Coordinate order is [lon, lat]."""
    count = int(videos_count)
    return {
        "type": "Feature",
        "properties": {
            "id": str(camera.id),
            "camera_id": camera.camera_id,
            "camera_name": camera.camera_name,
            "camera_place_cd": camera.camera_place_cd,
            "camera_place": camera.camera_place,
            "camera_type": camera.camera_type,
            "has_video": count > 0,
            "videos_count": count,
        },
        "geometry": {
            "type": "Point",
            "coordinates": [float(camera.longitude), float(camera.latitude)],
        },
    }


class CameraMapper:
    @staticmethod
    def to_list_item(camera: Camera, videos_count: int) -> CameraListItem:
        count = int(videos_count)
        return CameraListItem(
            id=camera.id,
            camera_id=camera.camera_id,
            camera_name=camera.camera_name,
            camera_class_cd=camera.camera_class_cd,
            camera_class=camera.camera_class,
            camera_type_cd=camera.camera_type_cd,
            camera_type=camera.camera_type,
            model=camera.model,
            serial_number=camera.serial_number,
            camera_place_cd=camera.camera_place_cd,
            camera_place=camera.camera_place,
            latitude=camera.latitude,
            longitude=camera.longitude,
            azimuth=camera.azimuth,
            videos_count=count,
            has_video=count > 0,
        )

    @staticmethod
    def to_detail(camera: Camera, videos_count: int) -> CameraDetailResponse:
        count = int(videos_count)
        return CameraDetailResponse(
            id=camera.id,
            camera_id=camera.camera_id,
            camera_name=camera.camera_name,
            camera_class_cd=camera.camera_class_cd,
            camera_class=camera.camera_class,
            camera_type_cd=camera.camera_type_cd,
            camera_type=camera.camera_type,
            model=camera.model,
            serial_number=camera.serial_number,
            camera_place_cd=camera.camera_place_cd,
            camera_place=camera.camera_place,
            latitude=camera.latitude,
            longitude=camera.longitude,
            azimuth=camera.azimuth,
            videos_count=count,
            has_video=count > 0,
            is_archived=camera.is_archived,
            process_dttm=camera.process_dttm,
        )

    @staticmethod
    def to_groups(items: list[CameraListItem]) -> list[CameraGroupItem]:
        grouped: dict[int, list[CameraListItem]] = {}
        for item in items:
            grouped.setdefault(item.camera_place_cd, []).append(item)

        groups: list[CameraGroupItem] = []
        for place_cd, cameras in grouped.items():
            first = cameras[0]
            total_videos = sum(cam.videos_count for cam in cameras)
            groups.append(
                CameraGroupItem(
                    camera_place_cd=place_cd,
                    camera_place=first.camera_place,
                    latitude=first.latitude,
                    longitude=first.longitude,
                    cameras_count=len(cameras),
                    videos_count=total_videos,
                    has_video=total_videos > 0,
                    cameras=cameras,
                )
            )
        return groups

    @staticmethod
    def to_filter_options(
        models: list[str],
        types: list[tuple[int, str]],
        classes: list[tuple[int, str]],
    ) -> CameraFiltersResponse:
        return CameraFiltersResponse(
            models=models,
            types=[FilterOptionItem(cd=cd, name=name) for cd, name in types],
            classes=[FilterOptionItem(cd=cd, name=name) for cd, name in classes],
        )
