from enum import StrEnum


class UserRole(StrEnum):
    USER = "USER"
    ADMIN = "ADMIN"


class AccountType(StrEnum):
    BUSINESS = "BUSINESS"
    PRIVATE = "PRIVATE"


class VerificationStatus(StrEnum):
    UNVERIFIED = "UNVERIFIED"
    CONTACT_VERIFIED = "CONTACT_VERIFIED"
    BUSINESS_VERIFIED = "BUSINESS_VERIFIED"


class TrustTier(StrEnum):
    NEW = "NEW"
    STANDARD = "STANDARD"
    TRUSTED = "TRUSTED"
    VERIFIED_PARTNER = "VERIFIED_PARTNER"
    RESTRICTED = "RESTRICTED"
