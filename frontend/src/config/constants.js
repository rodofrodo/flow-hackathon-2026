export const DEFAULT_LOCATION = {
  label: "Gliwice",
  lat: 50.2945,
  lng: 18.6714,
};

export const SKILL_WEIGHT_ALPHA = 0.22;
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export const MAX_BIO_LENGTH = 280;
export const MAX_DESCRIPTION_LENGTH = 400;
export const MAX_PROPOSAL_NOTE_LENGTH = 300;
export const MAX_MESSAGE_LENGTH = 500;

export const PILLARS = [
  { id: "wszystkie", label: "Wszystkie" },
  { id: "przedmioty", label: "Przedmioty" },
  { id: "uslugi", label: "Usługi" },
  { id: "spolecznosc", label: "Społeczność" },
];

export const PILLAR_LABELS = {
  przedmioty: "Przedmioty",
  uslugi: "Usługi",
  spolecznosc: "Społeczność",
};

export const PILLAR_OPTIONS = [
  { id: "przedmioty", label: "📦 Przedmioty i plony" },
  { id: "uslugi", label: "🛠️ Usługi" },
  { id: "spolecznosc", label: "🤝 Społeczność" },
];

export const TIME_FILTERS = [
  { id: "ALL", label: "Wszystkie terminy" },
  { id: "FLEXIBLE", label: "Elastyczny termin" },
  { id: "STRICT", label: "Okno czasowe" },
];

export const CATALOG_TYPE_LABELS = {
  SKILL: "Umiejętność",
  PRODUCE: "Plony i żywność",
  PRODUCT: "Produkt",
  COMMUNITY: "Społeczność",
};

export const CATALOG_TYPE_FILTERS = [
  { id: "ALL", label: "Wszystkie" },
  { id: "SKILL", label: "Umiejętności" },
  { id: "PRODUCE", label: "Plony" },
  { id: "PRODUCT", label: "Produkty" },
];

export const WEIGHT_OPTIONS = [
  { value: 1.0, label: "Standardowy" },
  { value: 1.25, label: "Ważny" },
  { value: 1.5, label: "Kluczowy" },
];

export const LISTING_STATUS_OPTIONS = [
  { id: "ACTIVE", label: "Aktywne" },
  { id: "PAUSED", label: "Wstrzymane" },
  { id: "CLOSED", label: "Zakończone" },
];

export const LISTING_STATUS_META = {
  ACTIVE: { label: "Aktywne", className: "pill-green" },
  PAUSED: { label: "Wstrzymane", className: "pill-amber" },
  CLOSED: { label: "Zakończone", className: "pill-gray" },
};

export const PROPOSAL_STATUS_META = {
  PENDING: {
    label: "Oczekuje na odpowiedź",
    ownerLabel: "Oczekuje na decyzję",
    shortLabel: "✓ Propozycja wysłana",
    className: "pill-amber",
    cardClass: "status-pending",
  },
  ACCEPTED: {
    label: "Zaakceptowana",
    ownerLabel: "Zaakceptowana",
    shortLabel: "✓ Zaakceptowana",
    className: "pill-green",
    cardClass: "status-accepted",
  },
  REJECTED: {
    label: "Odrzucona",
    ownerLabel: "Odrzucona",
    shortLabel: "Odrzucona",
    className: "pill-red",
    cardClass: "status-rejected",
  },
  WITHDRAWN: {
    label: "Wycofana",
    ownerLabel: "Wycofana",
    shortLabel: "Wycofana",
    className: "pill-gray",
    cardClass: "status-withdrawn",
  },
  COMPLETED: {
    label: "Zakończona",
    ownerLabel: "Wymiana zakończona",
    shortLabel: "✓ Wymiana zakończona",
    className: "pill-blue",
    cardClass: "status-completed",
  },
};

export const LEVEL_DESCRIPTIONS = {
  1: "1 — Podstawowa pomoc",
  2: "2 — Podstawowe zlecenia",
  3: "3 — Samodzielna realizacja",
  4: "4 — Zaawansowane zadania",
  5: "5 — Poziom ekspercki",
};

export const QUICK_CITIES = [
  "Gliwice",
  "Zabrze",
  "Katowice",
  "Bytom",
  "Rybnik",
  "Pyskowice",
];

export const AUTH_QUICK_CITIES = ["Gliwice", "Katowice", "Kraków"];

export const BIO_TEMPLATES = [
  {
    label: "🔧 Majsterkowanie i naprawy",
    text: "Pomagam w drobnych naprawach domowych, elektryce i montażu. Chętnie wymienię się za świeże produkty lokalne lub pomoc w ogrodzie.",
  },
  {
    label: "🚐 Transport i pomoc",
    text: "Dysponuję autem z większym bagażnikiem i mogę pomóc w transporcie lub przeprowadzce na terenie okolicy.",
  },
  {
    label: "🌱 Ogród i lokalne produkty",
    text: "Uwielbiam prace w ogrodzie oraz lokalne przetwory. Szukam narzędzi lub wsparcia technicznego w zamian za pomoc.",
  },
  {
    label: "💻 IT i korepetycje",
    text: "Tworzę proste strony WWW i udzielam korepetycji z matematyki. W zamian chętnie przyjmę lokalne wyroby lub sprzęt.",
  },
];

export const QUICK_PROPOSAL_NOTES = [
  {
    label: "👋 Pasuje mi termin",
    text: "Cześć! Podany termin bardzo mi odpowiada, możemy dogadać szczegóły.",
  },
  {
    label: "📍 Mogę podjechać na miejsce",
    text: "Mogę podjechać osobiście w dogodnej godzinie i odebrać na miejscu.",
  },
  {
    label: "🤝 Chętnie rozliczę usługą",
    text: "Chętnie pomogę swoimi umiejętnościami z profilu w ramach wymiany.",
  },
];

export const QUICK_CANDIDATE_REPLIES = [
  {
    label: "👋 Czy oferta jest aktualna?",
    text: "Cześć! Chciałem dopytać, czy ogłoszenie nadal jest aktualne?",
  },
  {
    label: "🕒 Mogę dopasować godzinę",
    text: "Jestem elastyczny co do godziny odbioru — daj znać, kiedy Ci pasuje.",
  },
  {
    label: "📍 Gdzie najlepiej się spotkać?",
    text: "Gdzie dokładnie możemy się spotkać lub przekazać rzeczy?",
  },
  {
    label: "🤝 Potwierdzam wymianę!",
    text: "Super, potwierdzam wszystkie ustalenia i widzimy się na wymianie!",
  },
];

export const QUICK_AUTHOR_REPLIES = [
  {
    label: "👍 Pasuje, zapraszam!",
    text: "Cześć! Propozycja bardzo mi odpowiada, chętnie umówię szczegóły wymiany.",
  },
  {
    label: "🕒 Zaproponuj inną godzinę",
    text: "Chętnie się wymienię, ale pasuje mi nieco inna godzina — daj znać, kiedy możesz.",
  },
  {
    label: "📍 Dogadajmy miejsce odbioru",
    text: "Wstępnie super! Potwierdźmy jeszcze dokładny punkt odbioru w Gliwicach.",
  },
  {
    label: "🙏 Dziękuję, tym razem pasuję",
    text: "Dziękuję za wiadomość, ale na ten moment wybieram inną propozycję.",
  },
];
