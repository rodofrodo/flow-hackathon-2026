from fastapi import status

ERR_VALIDATION_FAILED = "ERR_VALIDATION_FAILED"
ERR_AUTH_REQUIRED = "ERR_AUTH_REQUIRED"
ERR_INVALID_CREDENTIALS = "ERR_INVALID_CREDENTIALS"
ERR_TOKEN_INVALID = "ERR_TOKEN_INVALID"
ERR_TOKEN_EXPIRED = "ERR_TOKEN_EXPIRED"
ERR_REFRESH_MISSING = "ERR_REFRESH_MISSING"
ERR_REFRESH_INVALID = "ERR_REFRESH_INVALID"
ERR_REFRESH_EXPIRED = "ERR_REFRESH_EXPIRED"
ERR_REFRESH_REUSE_DETECTED = "ERR_REFRESH_REUSE_DETECTED"
ERR_USER_INACTIVE = "ERR_USER_INACTIVE"
ERR_FORBIDDEN = "ERR_FORBIDDEN"
ERR_NOT_FOUND = "ERR_NOT_FOUND"
ERR_EMAIL_ALREADY_EXISTS = "ERR_EMAIL_ALREADY_EXISTS"
ERR_NIP_INVALID = "ERR_NIP_INVALID"
ERR_NIP_ALREADY_EXISTS = "ERR_NIP_ALREADY_EXISTS"
ERR_HTTP_ERROR = "ERR_HTTP_ERROR"
ERR_DB_UNAVAILABLE = "ERR_DB_UNAVAILABLE"
ERR_INTERNAL_ERROR = "ERR_INTERNAL_ERROR"

# Stage 1: identity extensions, listings & media
ERR_CAPABILITY_NOT_FOUND = "ERR_CAPABILITY_NOT_FOUND"
ERR_VEHICLE_MAKE_NOT_FOUND = "ERR_VEHICLE_MAKE_NOT_FOUND"
ERR_VEHICLE_NOT_FOUND = "ERR_VEHICLE_NOT_FOUND"
ERR_VEHICLE_LIMIT_EXCEEDED = "ERR_VEHICLE_LIMIT_EXCEEDED"
ERR_LISTING_NOT_ACTIVE = "ERR_LISTING_NOT_ACTIVE"
ERR_LISTING_LOCKED = "ERR_LISTING_LOCKED"
ERR_MEDIA_INVALID_TYPE = "ERR_MEDIA_INVALID_TYPE"
ERR_MEDIA_TOO_LARGE = "ERR_MEDIA_TOO_LARGE"
ERR_MEDIA_LIMIT_EXCEEDED = "ERR_MEDIA_LIMIT_EXCEEDED"

# Stage 3: transactions & reputation
ERR_INVALID_TRANSITION = "ERR_INVALID_TRANSITION"
ERR_PROPOSAL_ALREADY_EXISTS = "ERR_PROPOSAL_ALREADY_EXISTS"
ERR_PROPOSAL_SELF_TARGET = "ERR_PROPOSAL_SELF_TARGET"
ERR_PROPOSAL_INVALID_SETTLEMENT = "ERR_PROPOSAL_INVALID_SETTLEMENT"
ERR_REVIEW_NOT_ALLOWED = "ERR_REVIEW_NOT_ALLOWED"
ERR_REVIEW_ALREADY_EXISTS = "ERR_REVIEW_ALREADY_EXISTS"
ERR_REVIEW_SAME_NIP = "ERR_REVIEW_SAME_NIP"


class AppError(Exception):
    """Domain/API exception serialized into a consistent error payload."""

    def __init__(
        self,
        status_code: int,
        error_code: str,
        detail: str,
        fields: dict[str, str] | None = None,
    ):
        super().__init__(detail)
        self.status_code = status_code
        self.error_code = error_code
        self.detail = detail
        self.fields = fields or {}


def bad_request(error_code: str, detail: str, fields: dict[str, str] | None = None) -> AppError:
    return AppError(status.HTTP_400_BAD_REQUEST, error_code, detail, fields)


def unauthorized(error_code: str, detail: str) -> AppError:
    return AppError(status.HTTP_401_UNAUTHORIZED, error_code, detail)


def forbidden(error_code: str = ERR_FORBIDDEN, detail: str = "Brak uprawnień.") -> AppError:
    return AppError(status.HTTP_403_FORBIDDEN, error_code, detail)


def not_found(error_code: str = ERR_NOT_FOUND, detail: str = "Nie znaleziono zasobu.") -> AppError:
    return AppError(status.HTTP_404_NOT_FOUND, error_code, detail)


def conflict(error_code: str, detail: str, fields: dict[str, str] | None = None) -> AppError:
    return AppError(status.HTTP_409_CONFLICT, error_code, detail, fields)


def unprocessable(
    error_code: str = ERR_VALIDATION_FAILED,
    detail: str = "Niepoprawne dane wejściowe.",
    fields: dict[str, str] | None = None,
) -> AppError:
    code = getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422)
    return AppError(code, error_code, detail, fields)
