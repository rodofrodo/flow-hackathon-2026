export const DEFAULT_LOCATION = {
  city: "Gliwice",
  lat: 50.2945,
  lng: 18.6714,
};

export const MAX_BIO_LENGTH = 500;
export const AUTH_QUICK_CITIES = ["Gliwice", "Katowice", "Zabrze", "Wrocław", "Kraków"];

export const ACCOUNT_TYPE_LABELS = {
  BUSINESS: "Firma / Warsztat (B2B)",
  PRIVATE: "Osoba prywatna",
};

export const VERIFICATION_STATUS_LABELS = {
  UNVERIFIED: "Niezweryfikowane",
  CONTACT_VERIFIED: "Zweryfikowany kontakt",
  BUSINESS_VERIFIED: "Zweryfikowana firma (NIP)",
};

export const TRUST_TIER_LABELS = {
  NEW: "Nowe konto",
  STANDARD: "Standardowe zaufanie",
  TRUSTED: "Zaufany kontrahent",
  VERIFIED_PARTNER: "Zweryfikowany partner",
  RESTRICTED: "Ograniczone zaufanie",
};

export const ERROR_MESSAGES = {
  ERR_VALIDATION_FAILED: "Sprawdź poprawność wypełnionych pól formularza.",
  ERR_AUTH_REQUIRED: "Wymagane jest zalogowanie do konta.",
  ERR_INVALID_CREDENTIALS: "Nieprawidłowy adres e-mail lub hasło.",
  ERR_TOKEN_INVALID: "Sesja jest nieprawidłowa. Zaloguj się ponownie.",
  ERR_TOKEN_EXPIRED: "Sesja wygasła. Zaloguj się ponownie.",
  ERR_REFRESH_MISSING: "Brak aktywnej sesji. Zaloguj się.",
  ERR_REFRESH_INVALID: "Sesja wygasła. Zaloguj się ponownie.",
  ERR_REFRESH_EXPIRED: "Sesja wygasła. Zaloguj się ponownie.",
  ERR_REFRESH_REUSE_DETECTED: "Sesja została unieważniona ze względów bezpieczeństwa.",
  ERR_USER_INACTIVE: "Konto użytkownika jest nieaktywne.",
  ERR_FORBIDDEN: "Brak uprawnień do wykonania tej operacji.",
  ERR_NOT_FOUND: "Nie znaleziono żądanego zasobu.",
  ERR_EMAIL_ALREADY_EXISTS: "Konto z takim adresem e-mail już istnieje.",
  ERR_NIP_INVALID: "Podany numer NIP ma nieprawidłową sumę kontrolną lub format.",
  ERR_NIP_ALREADY_EXISTS: "Konto z takim numerem NIP jest już zarejestrowane.",
};
