from fastapi import APIRouter, Response, status

from api.dependencies import AuthServiceDep, CurrentUserDep
from api.v1.schemas.auth import (
    LoginRequest,
    LogoutRequest,
    MeResponse,
    RefreshRequest,
    RegisterRequest,
    TokenPairResponse,
    UserResponse,
)
from api.v1.schemas.errors import error_responses

router = APIRouter(tags=["auth"])


@router.post(
    "/auth/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    responses=error_responses({409: "Email уже зарегистрирован"}),
)
async def register(
    payload: RegisterRequest,
    auth_service: AuthServiceDep,
) -> UserResponse:
    return await auth_service.register(
        email=str(payload.email),
        full_name=payload.full_name,
        password=payload.password,
        organization=payload.organization,
    )


@router.post(
    "/auth/login",
    response_model=TokenPairResponse,
    status_code=status.HTTP_200_OK,
    responses=error_responses({401: "Неверный email или пароль"}),
)
async def login(
    payload: LoginRequest,
    auth_service: AuthServiceDep,
) -> TokenPairResponse:
    return await auth_service.login(
        email=str(payload.email),
        password=payload.password,
    )


@router.post(
    "/auth/refresh",
    response_model=TokenPairResponse,
    status_code=status.HTTP_200_OK,
    responses=error_responses({401: "Недействительный или отозванный refresh-токен"}),
)
async def refresh(
    payload: RefreshRequest,
    auth_service: AuthServiceDep,
) -> TokenPairResponse:
    return await auth_service.refresh(payload.refresh_token)


@router.post(
    "/auth/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=error_responses({401: "Требуется авторизация или неверный refresh-токен"}),
)
async def logout(
    payload: LogoutRequest,
    current_user: CurrentUserDep,
    auth_service: AuthServiceDep,
) -> Response:
    await auth_service.logout(payload.refresh_token, current_user_id=current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/me",
    response_model=MeResponse,
    status_code=status.HTTP_200_OK,
    responses=error_responses({401: "Требуется авторизация"}),
)
async def get_me(
    current_user: CurrentUserDep,
    auth_service: AuthServiceDep,
) -> MeResponse:
    return await auth_service.get_me(current_user)
