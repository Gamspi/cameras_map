from core.exceptions import ConflictException, UnauthorizedException


class EmailAlreadyRegisteredException(ConflictException):
    def __init__(self, message: str = "Email уже зарегистрирован"):
        super().__init__(message=message, code="EMAIL_ALREADY_EXISTS")


class InvalidCredentialsException(UnauthorizedException):
    def __init__(self, message: str = "Неверный email или пароль"):
        super().__init__(message=message, code="INVALID_CREDENTIALS")


class InvalidTokenException(UnauthorizedException):
    def __init__(self, message: str = "Недействительный или просроченный токен"):
        super().__init__(message=message, code="INVALID_TOKEN")


class TokenRevokedException(UnauthorizedException):
    def __init__(self, message: str = "Токен отозван"):
        super().__init__(message=message, code="TOKEN_REVOKED")
