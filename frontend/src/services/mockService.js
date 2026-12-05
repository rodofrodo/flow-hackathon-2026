import { CATALOG_ITEMS } from "../data/catalogItems";
import { mockListings } from "../mockListings";

const STORAGE_KEY = "barter_frontend_state_v3";
const SKILL_WEIGHT_ALPHA = 0.22;

const DEFAULT_USER = {
  id: 1,
  email: "marek@barter.local",
  name: "Marek Nowak",
  username: "marek_k",
  bio: "",
  avatar_url: "",
  location: {
    lat: 50.2945,
    lng: 18.6714,
    label: "Gliwice",
  },
  reputation_score: 4.8,
};

const DEFAULT_SKILLS = [
  { catalog_item_id: 201, proficiency_level: 4, is_active: true },
  { catalog_item_id: 203, proficiency_level: 5, is_active: true },
  { catalog_item_id: 205, proficiency_level: 3, is_active: true },
];

const catalogMap = new Map(CATALOG_ITEMS.map((item) => [item.id, item]));

let memoryState = null;

function buildDefaultState() {
  const now = Date.now();
  const strictStartIso = new Date(now + 24 * 60 * 60 * 1000).toISOString();
  const strictEndIso = new Date(now + 28 * 60 * 60 * 1000).toISOString();

  const seededFeedListings = mockListings.map((listing, idx) => ({
    ...listing,
    status: "ACTIVE",
    location: listing.location || { label: "Gliwice" },
    author: {
      ...listing.author,
      id: listing.author?.id ?? 100 + idx,
    },
    offering: listing.offering.map((item) => ({ ...item })),
    wanting: listing.wanting.map((item) => ({ ...item })),
    partner_boost: listing.partner_boost ? { ...listing.partner_boost } : null,
    score_breakdown: listing.score_breakdown ? { ...listing.score_breakdown } : null,
  }));

  const ownSeedListings = [
    {
      id: 1001,
      title: "Naprawa drobnej elektryki i montaż gniazdek",
      description:
        "Pomogę w podłączeniu gniazdek, lamp, włączników lub drobnych naprawach w mieszkaniu na terenie Gliwic.",
      pillar: "uslugi",
      status: "ACTIVE",
      location: { lat: 50.2945, lng: 18.6714, label: "Gliwice" },
      author: {
        id: DEFAULT_USER.id,
        name: DEFAULT_USER.name,
        reputation_score: DEFAULT_USER.reputation_score,
        distance_km: 0.2,
      },
      availability_mode: "FLEXIBLE",
      available_from: null,
      available_until: null,
      available_from_iso: null,
      available_until_iso: null,
      offering: [
        {
          id: 201,
          name: "Serwis elektryki / drobne naprawy",
          quantity: "2 godz.",
          quantity_value: 2,
          unit: "godz.",
          type: "SKILL",
          weight: 1.0,
        },
      ],
      wanting: [
        {
          id: 211,
          name: "Miód lipowy",
          quantity: "2 słoik",
          quantity_value: 2,
          unit: "słoik",
          type: "PRODUCE",
          weight: 1.5,
        },
        {
          id: 101,
          name: "Świeże maliny",
          quantity: "4 kg",
          quantity_value: 4,
          unit: "kg",
          type: "PRODUCE",
          weight: 1.0,
        },
      ],
      partner_boost: null,
      match_score: 88,
      score_breakdown: {
        items_points: 48,
        passive_skills_points: 40,
        sponsor_bonus: 0,
        time_factor: 1.0,
        geo_factor: 1.0,
        matched_skills: [],
      },
    },
    {
      id: 1002,
      title: "Wiertarko-wkrętarka 18V na weekendowy remont",
      description:
        "Udostępnię sprawną wkrętarkę z dwoma akumulatorami i walizką bitów na czas prac weekendowych.",
      pillar: "przedmioty",
      status: "ACTIVE",
      location: { lat: 50.2945, lng: 18.6714, label: "Gliwice" },
      author: {
        id: DEFAULT_USER.id,
        name: DEFAULT_USER.name,
        reputation_score: DEFAULT_USER.reputation_score,
        distance_km: 0.2,
      },
      availability_mode: "STRICT",
      available_from: formatStrictWindowLabel(strictStartIso),
      available_until: formatStrictWindowLabel(strictEndIso),
      available_from_iso: strictStartIso,
      available_until_iso: strictEndIso,
      offering: [
        {
          id: 102,
          name: "Wiertarko-wkrętarka 18V",
          quantity: "1 szt.",
          quantity_value: 1,
          unit: "szt.",
          type: "PRODUCT",
          weight: 1.0,
        },
      ],
      wanting: [
        {
          id: 205,
          name: "Prace ogrodowe",
          quantity: "3 godz.",
          quantity_value: 3,
          unit: "godz.",
          type: "SKILL",
          weight: 1.5,
        },
        {
          id: 206,
          name: "Ziemniaki lub warzywa sezonowe",
          quantity: "10 kg",
          quantity_value: 10,
          unit: "kg",
          type: "PRODUCE",
          weight: 1.0,
        },
      ],
      partner_boost: null,
      match_score: 82,
      score_breakdown: {
        items_points: 42,
        passive_skills_points: 40,
        sponsor_bonus: 0,
        time_factor: 0.95,
        geo_factor: 1.0,
        matched_skills: [],
      },
    },
  ];

  return {
    currentUser: { ...DEFAULT_USER },
    userSkills: DEFAULT_SKILLS.map((skill) => ({ ...skill })),
    listings: [...ownSeedListings, ...seededFeedListings],
    matches: [
      {
        id: 501,
        listing_id: 3,
        listing_title: "Postawienie prostej strony WWW / wizytówki",
        author_name: "Kacper Zieliński",
        candidate_user_id: 1,
        offered_items: [
          {
            catalog_item_id: 206,
            name: "Ziemniaki lub warzywa sezonowe",
            quantity: 10,
            unit: "kg",
          },
        ],
        auto_included_skills: [
          {
            catalog_item_id: 205,
            name: "Prace ogrodowe",
            proficiency_level: 3,
            points: 30,
          },
        ],
        note: "Mogę pomóc z pracami w ogrodzie w ten weekend i dorzucić warzywa.",
        messages: [],
        match_score: 75,
        score_breakdown: {
          items_points: 50,
          passive_skills_points: 30,
          sponsor_bonus: 0,
          time_factor: 1.0,
          geo_factor: 0.92,
          matched_skills: ["Prace ogrodowe (poziom 3/5)"],
        },
        status: "PENDING",
        created_at: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 502,
        listing_id: 2,
        listing_title: "Wiertarko-wkrętarka udarowa 18V + zestaw bitów",
        author_name: "Anna Nowak",
        candidate_user_id: 1,
        offered_items: [],
        auto_included_skills: [
          {
            catalog_item_id: 203,
            name: "Korepetycje z matematyki",
            proficiency_level: 5,
            points: 55,
          },
        ],
        note: "Mogę udzielić 3 godzin korepetycji z matematyki na poziomie liceum w tym tygodniu.",
        messages: [
          {
            id: 5021,
            sender: "author",
            sender_name: "Anna Nowak",
            text: "Cześć Marek! Korepetycje z matematyki bardzo się przydadzą — kiedy możemy się umówić na przekazanie wkrętarki?",
            created_at: new Date(now - 90 * 60 * 1000).toISOString(),
          },
        ],
        match_score: 86,
        score_breakdown: {
          items_points: 40,
          passive_skills_points: 32,
          sponsor_bonus: 14,
          time_factor: 1.0,
          geo_factor: 1.0,
          matched_skills: ["Korepetycje z matematyki (poziom 5/5)"],
        },
        status: "ACCEPTED",
        created_at: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 503,
        listing_id: 4,
        listing_title: "Wspólne porządkowanie parku i ognisko sąsiedzkie",
        author_name: "Stowarzyszenie Sąsiedzi",
        candidate_user_id: 1,
        offered_items: [
          {
            catalog_item_id: 208,
            name: "Narzędzia ogrodowe (grabie)",
            quantity: 1,
            unit: "szt.",
          },
        ],
        auto_included_skills: [
          {
            catalog_item_id: 205,
            name: "Prace ogrodowe",
            proficiency_level: 3,
            points: 30,
          },
        ],
        note: "Chętnie dołączę z własnymi grabiami w niedzielę rano!",
        messages: [
          {
            id: 5031,
            sender: "author",
            sender_name: "Stowarzyszenie Sąsiedzi",
            text: "Dziękujemy za super pomoc podczas porządków!",
            created_at: new Date(now - 20 * 60 * 60 * 1000).toISOString(),
          },
        ],
        match_score: 71,
        score_breakdown: {
          items_points: 20,
          passive_skills_points: 51,
          sponsor_bonus: 0,
          time_factor: 0.95,
          geo_factor: 1.0,
          matched_skills: ["Prace ogrodowe (poziom 3/5)"],
        },
        status: "COMPLETED",
        created_at: new Date(now - 26 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 601,
        listing_id: 1001,
        listing_title: "Naprawa drobnej elektryki i montaż gniazdek",
        author_name: DEFAULT_USER.name,
        candidate_user_id: 201,
        candidate_name: "Karolina Wiśniewska",
        candidate_reputation: 4.9,
        candidate_distance_km: 2.3,
        offered_items: [
          {
            catalog_item_id: 211,
            name: "Miód lipowy",
            quantity: 2,
            unit: "słoik",
          },
          {
            catalog_item_id: 101,
            name: "Świeże maliny",
            quantity: 3,
            unit: "kg",
          },
        ],
        auto_included_skills: [
          {
            catalog_item_id: 205,
            name: "Prace ogrodowe",
            proficiency_level: 4,
            points: 40,
          },
        ],
        note: "Cześć! Mam świeży miód lipowy i maliny z własnego ogrodu. Potrzebuję podłączyć 3 gniazdka w kuchni.",
        messages: [],
        match_score: 91,
        score_breakdown: {
          items_points: 55,
          passive_skills_points: 40,
          sponsor_bonus: 0,
          time_factor: 1.0,
          geo_factor: 0.96,
          matched_skills: ["Prace ogrodowe (poziom 4/5)"],
        },
        status: "PENDING",
        created_at: new Date(now - 45 * 60 * 1000).toISOString(),
      },
      {
        id: 602,
        listing_id: 1001,
        listing_title: "Naprawa drobnej elektryki i montaż gniazdek",
        author_name: DEFAULT_USER.name,
        candidate_user_id: 202,
        candidate_name: "Tomasz Lewandowski",
        candidate_reputation: 4.6,
        candidate_distance_km: 4.8,
        offered_items: [
          {
            catalog_item_id: 210,
            name: "Jaja wiejskie",
            quantity: 30,
            unit: "szt.",
          },
          {
            catalog_item_id: 211,
            name: "Miód lipowy",
            quantity: 1,
            unit: "słoik",
          },
        ],
        auto_included_skills: [],
        note: "Mogę podjechać w piątek po południu, zależy mi na sprawdzeniu bezpiecznika.",
        messages: [],
        match_score: 78,
        score_breakdown: {
          items_points: 82,
          passive_skills_points: 0,
          sponsor_bonus: 0,
          time_factor: 1.0,
          geo_factor: 0.95,
          matched_skills: [],
        },
        status: "PENDING",
        created_at: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 603,
        listing_id: 1002,
        listing_title: "Wiertarko-wkrętarka 18V na weekendowy remont",
        author_name: DEFAULT_USER.name,
        candidate_user_id: 203,
        candidate_name: "Piotr Majewski",
        candidate_reputation: 4.8,
        candidate_distance_km: 1.9,
        offered_items: [
          {
            catalog_item_id: 206,
            name: "Ziemniaki lub warzywa sezonowe",
            quantity: 10,
            unit: "kg",
          },
        ],
        auto_included_skills: [
          {
            catalog_item_id: 205,
            name: "Prace ogrodowe",
            proficiency_level: 4,
            points: 40,
          },
        ],
        note: "Chętnie pomogę w ogrodzie w sobotę rano w zamian za pożyczenie wkrętarki.",
        messages: [
          {
            id: 6031,
            sender: "author",
            sender_name: DEFAULT_USER.name,
            text: "Świetnie, w sobotę od 9:00 jestem na miejscu. Zapraszam!",
            created_at: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
          },
          {
            id: 6032,
            sender: "candidate",
            sender_name: "Piotr Majewski",
            text: "Super, potwierdzam sobotę na 9:00.",
            created_at: new Date(now - 4 * 60 * 60 * 1000).toISOString(),
          },
        ],
        match_score: 86,
        score_breakdown: {
          items_points: 50,
          passive_skills_points: 40,
          sponsor_bonus: 0,
          time_factor: 0.98,
          geo_factor: 0.98,
          matched_skills: ["Prace ogrodowe (poziom 4/5)"],
        },
        status: "ACCEPTED",
        created_at: new Date(now - 6 * 60 * 60 * 1000).toISOString(),
      },
    ],
  };
}

function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = buildDefaultState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      memoryState = initial;
      return initial;
    }
    const parsed = JSON.parse(raw);
    memoryState = parsed;
    return parsed;
  } catch {
    if (!memoryState) {
      memoryState = buildDefaultState();
    }
    return memoryState;
  }
}

function saveState(nextState) {
  memoryState = nextState;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    // Fallback to in-memory state when localStorage is unavailable
  }
}

export function resetMockState() {
  const fresh = buildDefaultState();
  saveState(fresh);
  return fresh;
}

function wait(ms = 140) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createError(status, message, details = null) {
  const err = new Error(message);
  err.status = status;
  err.details = details;
  return err;
}

function parseBody(options) {
  if (!options?.body) return {};
  if (typeof options.body === "string") {
    return JSON.parse(options.body);
  }
  return options.body;
}

function enrichSkills(userSkills) {
  return userSkills.map((entry) => {
    const catalogItem = catalogMap.get(Number(entry.catalog_item_id));
    return {
      catalog_item_id: Number(entry.catalog_item_id),
      proficiency_level: Number(entry.proficiency_level),
      is_active: entry.is_active !== false,
      name: catalogItem?.name || `Umiejętność #${entry.catalog_item_id}`,
      type: catalogItem?.type || "SKILL",
      defaultUnit: catalogItem?.defaultUnit || "godz.",
      base_market_points: catalogItem?.base_market_points || 50,
    };
  });
}

function formatStrictWindowLabel(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function recalculateListingScore(listing, userSkills, offeredItems = []) {
  const wantingIds = new Set((listing.wanting || []).map((item) => Number(item.id)));
  const activeSkills = (userSkills || []).filter((skill) => skill.is_active !== false);

  let itemsPoints = 0;
  if (offeredItems.length > 0) {
    for (const offered of offeredItems) {
      const cat = catalogMap.get(Number(offered.catalog_item_id));
      const qty = Math.max(1, Number(offered.quantity) || 1);
      const base = (cat?.base_market_points || 20) * qty;
      itemsPoints += wantingIds.has(Number(offered.catalog_item_id)) ? Math.min(base, 80) : Math.min(base * 0.25, 30);
    }
    itemsPoints = Math.round(itemsPoints);
  } else {
    itemsPoints = listing.score_breakdown?.items_points ?? 25;
  }

  let passiveSkillsPoints = 0;
  const matchedSkills = [];
  const autoIncludedSkills = [];

  for (const skill of activeSkills) {
    const skillId = Number(skill.catalog_item_id);
    if (!wantingIds.has(skillId)) continue;
    const cat = catalogMap.get(skillId);
    const level = Number(skill.proficiency_level) || 1;
    const basePoints = cat?.base_market_points || 50;
    const pts = Math.round(basePoints * level * SKILL_WEIGHT_ALPHA);
    passiveSkillsPoints += pts;
    const labelName = cat?.name || `Umiejętność #${skillId}`;
    matchedSkills.push(`${labelName} (poziom ${level}/5)`);
    autoIncludedSkills.push({
      catalog_item_id: skillId,
      name: labelName,
      proficiency_level: level,
      points: pts,
    });
  }

  const multiplier = listing.partner_boost?.is_sponsored
    ? Number(listing.partner_boost.point_multiplier) || 1.0
    : 1.0;
  const timeFactor = listing.score_breakdown?.time_factor ?? (listing.availability_mode === "FLEXIBLE" ? 1.0 : 0.95);
  const geoFactor = listing.score_breakdown?.geo_factor ?? 0.96;

  const subtotal = itemsPoints + passiveSkillsPoints;
  const sponsorBonus = multiplier > 1 ? Math.round(subtotal * (multiplier - 1)) : 0;
  const matchScore = Math.max(0, Math.round((subtotal + sponsorBonus) * timeFactor * geoFactor));

  return {
    match_score: matchScore,
    auto_included_skills: autoIncludedSkills,
    score_breakdown: {
      items_points: itemsPoints,
      passive_skills_points: passiveSkillsPoints,
      sponsor_bonus: sponsorBonus,
      time_factor: timeFactor,
      geo_factor: geoFactor,
      matched_skills: matchedSkills,
    },
  };
}

export async function handleMockRequest(path, options = {}) {
  await wait();
  const method = (options.method || "GET").toUpperCase();
  const url = new URL(path, "http://mock.local");
  const pathname = url.pathname;
  const state = loadState();

  if (pathname === "/api/v1/auth/login" && method === "POST") {
    const body = parseBody(options);
    const identifier = (body.email || body.username || "").trim();
    if (!identifier || !body.password) {
      throw createError(422, "Podaj e-mail lub nazwę użytkownika oraz hasło.");
    }
    const isEmail = identifier.includes("@");
    const isDefaultDemo =
      identifier.toLowerCase() === DEFAULT_USER.email.toLowerCase() ||
      identifier.toLowerCase() === DEFAULT_USER.username.toLowerCase();

    const nextUser = isDefaultDemo
      ? { ...DEFAULT_USER }
      : {
          ...DEFAULT_USER,
          email: isEmail ? identifier : `${identifier}@barter.local`,
          username: isEmail ? identifier.split("@")[0] : identifier,
          name: isEmail ? identifier.split("@")[0] : identifier,
        };
    state.currentUser = nextUser;
    saveState(state);
    return nextUser;
  }

  if (pathname === "/api/v1/auth/register" && method === "POST") {
    const body = parseBody(options);
    if (!body.email?.trim() || !body.password) {
      throw createError(422, "Adres e-mail i hasło są wymagane.");
    }
    const fullName = body.full_name?.trim() || body.name?.trim();
    const username = body.username?.trim() || body.email.trim().split("@")[0];
    const nextUser = {
      ...DEFAULT_USER,
      id: Date.now(),
      email: body.email.trim(),
      name: fullName || username || "Nowy użytkownik",
      username,
      bio: "",
      avatar_url: "",
      location: body.location?.label ? body.location : DEFAULT_USER.location,
      reputation_score: 5.0,
    };
    state.currentUser = nextUser;
    state.userSkills = Array.isArray(body.skills)
      ? body.skills.map((skill) => ({
          catalog_item_id: Number(skill.catalog_item_id),
          proficiency_level: Math.min(5, Math.max(1, Number(skill.proficiency_level) || 3)),
          is_active: skill.is_active !== false,
        }))
      : [];
    saveState(state);
    return nextUser;
  }

  if (pathname === "/api/v1/auth/logout" && method === "POST") {
    state.currentUser = null;
    saveState(state);
    return { status: "ok" };
  }

  if (pathname === "/api/v1/users/me" && method === "GET") {
    if (!state.currentUser) {
      throw createError(401, "Użytkownik nie jest zalogowany.");
    }
    return state.currentUser;
  }

  if (pathname === "/api/v1/users/me" && method === "PUT") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby zaktualizować profil.");
    }
    const body = parseBody(options);
    const updatedUser = {
      ...state.currentUser,
      name: typeof body.name === "string" && body.name.trim() ? body.name.trim() : state.currentUser.name,
      username:
        typeof body.username === "string" && body.username.trim()
          ? body.username.trim()
          : state.currentUser.username,
      bio: typeof body.bio === "string" ? body.bio.trim().slice(0, 280) : state.currentUser.bio || "",
      avatar_url:
        typeof body.avatar_url === "string" ? body.avatar_url : state.currentUser.avatar_url || "",
      location: body.location?.label ? body.location : state.currentUser.location,
    };
    state.currentUser = updatedUser;
    saveState(state);
    return updatedUser;
  }

  if (pathname === "/api/v1/catalog-items" && method === "GET") {
    const typeFilter = url.searchParams.get("type");
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();
    return CATALOG_ITEMS.filter((item) => {
      if (typeFilter && item.type !== typeFilter) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  if (pathname === "/api/v1/users/me/skills" && method === "GET") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby zobaczyć swoje umiejętności.");
    }
    return enrichSkills(state.userSkills);
  }

  if (pathname === "/api/v1/users/me/skills" && method === "PUT") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby zapisać umiejętności.");
    }
    const body = parseBody(options);
    const incoming = Array.isArray(body) ? body : body.skills;
    if (!Array.isArray(incoming)) {
      throw createError(422, "Oczekiwano listy umiejętności.");
    }

    const seen = new Set();
    const sanitized = [];
    for (const entry of incoming) {
      const id = Number(entry.catalog_item_id);
      const level = Number(entry.proficiency_level);
      if (!Number.isInteger(level) || level < 1 || level > 5) {
        throw createError(422, "Poziom biegłości musi mieścić się w zakresie 1–5.");
      }
      if (seen.has(id)) continue;
      seen.add(id);
      sanitized.push({
        catalog_item_id: id,
        proficiency_level: level,
        is_active: entry.is_active !== false,
      });
    }

    state.userSkills = sanitized;
    saveState(state);
    return enrichSkills(state.userSkills);
  }

  if (pathname === "/api/v1/listings/feed" && method === "GET") {
    const skills = state.currentUser ? state.userSkills : [];
    return state.listings
      .filter((listing) => (listing.status || "ACTIVE") === "ACTIVE")
      .map((listing) => {
        const computed = recalculateListingScore(listing, skills);
        return {
          ...listing,
          match_score: computed.match_score,
          score_breakdown: computed.score_breakdown,
        };
      })
      .sort((a, b) => b.match_score - a.match_score);
  }

  if (pathname === "/api/v1/listings/mine" && method === "GET") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby wyświetlić swoje ogłoszenia.");
    }
    return state.listings
      .filter((listing) => listing.author?.id === state.currentUser.id)
      .sort((a, b) => b.id - a.id);
  }

  if (pathname === "/api/v1/listings" && method === "POST") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby dodać ogłoszenie.");
    }
    const body = parseBody(options);
    if (!body.title?.trim()) {
      throw createError(422, "Tytuł ogłoszenia jest wymagany.");
    }

    const items = Array.isArray(body.items) ? body.items : [];
    const offeringItems = items.filter((item) => item.direction === "OFFERING");
    const wantingItems = items.filter((item) => item.direction === "WANTING");
    if (offeringItems.length === 0 || wantingItems.length === 0) {
      throw createError(
        422,
        "Dodaj co najmniej jedną pozycję w sekcji „Co oferujesz” oraz „Czego oczekujesz”.",
      );
    }

    const mode = body.availability_mode === "STRICT" ? "STRICT" : "FLEXIBLE";
    let availableFromLabel = null;
    let availableUntilLabel = null;

    if (mode === "STRICT") {
      const fromDate = body.available_from ? new Date(body.available_from) : null;
      const untilDate = body.available_until ? new Date(body.available_until) : null;
      if (!fromDate || !untilDate || Number.isNaN(fromDate.getTime()) || Number.isNaN(untilDate.getTime())) {
        throw createError(422, "Podaj poprawne daty początku i końca okna czasowego.");
      }
      if (fromDate.getTime() < Date.now() - 60_000) {
        throw createError(422, "Okno czasowe nie może zaczynać się w przeszłości.");
      }
      if (untilDate.getTime() <= fromDate.getTime()) {
        throw createError(422, "Data końca okna musi być późniejsza niż data rozpoczęcia.");
      }
      availableFromLabel = formatStrictWindowLabel(body.available_from);
      availableUntilLabel = formatStrictWindowLabel(body.available_until);
    }

    const mapToCardItem = (entry) => {
      const cat = catalogMap.get(Number(entry.catalog_item_id));
      const unit = entry.unit || cat?.defaultUnit || "szt.";
      const qtyVal = Math.max(1, Number(entry.quantity) || 1);
      return {
        id: Number(entry.catalog_item_id),
        name: cat?.name || `Zasób #${entry.catalog_item_id}`,
        quantity: `${qtyVal} ${unit}`,
        quantity_value: qtyVal,
        unit,
        type: cat?.type || "PRODUCT",
        weight: Number(entry.weight) || 1.0,
      };
    };

    const newListing = {
      id: Date.now(),
      title: body.title.trim(),
      description: body.description?.trim() || "Ogłoszenie dodane przez użytkownika.",
      pillar: body.pillar || "przedmioty",
      status: "ACTIVE",
      location: body.location?.label ? body.location : state.currentUser.location,
      author: {
        id: state.currentUser.id,
        name: state.currentUser.name || state.currentUser.email,
        reputation_score: state.currentUser.reputation_score || 5.0,
        distance_km: 0.2,
      },
      availability_mode: mode,
      available_from: availableFromLabel,
      available_until: availableUntilLabel,
      available_from_iso: mode === "STRICT" ? body.available_from : null,
      available_until_iso: mode === "STRICT" ? body.available_until : null,
      offering: offeringItems.map(mapToCardItem),
      wanting: wantingItems.map(mapToCardItem),
      partner_boost: null,
      match_score: 0,
      score_breakdown: {
        items_points: 20,
        passive_skills_points: 0,
        sponsor_bonus: 0,
        time_factor: mode === "FLEXIBLE" ? 1.0 : 0.95,
        geo_factor: 1.0,
        matched_skills: [],
      },
    };

    const computed = recalculateListingScore(newListing, state.userSkills);
    newListing.match_score = computed.match_score;
    newListing.score_breakdown = computed.score_breakdown;

    state.listings.unshift(newListing);
    saveState(state);
    return newListing;
  }

  const listingIdRegex = pathname.match(/^\/api\/v1\/listings\/(\d+)$/);
  if (listingIdRegex && method === "PUT") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby edytować ogłoszenie.");
    }
    const listingId = Number(listingIdRegex[1]);
    const idx = state.listings.findIndex((item) => item.id === listingId);
    if (idx === -1) {
      throw createError(404, "Nie znaleziono ogłoszenia.");
    }
    const existing = state.listings[idx];
    if (existing.author?.id !== state.currentUser.id) {
      throw createError(403, "Możesz edytować tylko własne ogłoszenia.");
    }

    const body = parseBody(options);
    const allowedStatuses = new Set(["ACTIVE", "PAUSED", "CLOSED"]);
    const nextStatus = allowedStatuses.has(body.status) ? body.status : existing.status || "ACTIVE";

    const nextTitle =
      typeof body.title === "string" ? body.title.trim() : existing.title;
    if (!nextTitle || nextTitle.length < 4) {
      throw createError(422, "Tytuł ogłoszenia musi mieć co najmniej 4 znaki.");
    }

    const nextDescription =
      typeof body.description === "string" ? body.description.trim() : existing.description;
    const nextPillar = body.pillar || existing.pillar;
    const nextLocation = body.location?.label ? body.location : existing.location;

    let nextOffering = existing.offering;
    let nextWanting = existing.wanting;
    if (Array.isArray(body.items)) {
      const offeringItems = body.items.filter((item) => item.direction === "OFFERING");
      const wantingItems = body.items.filter((item) => item.direction === "WANTING");
      if (offeringItems.length === 0 || wantingItems.length === 0) {
        throw createError(
          422,
          "Dodaj co najmniej jedną pozycję w sekcji „Co oferujesz” oraz „Czego oczekujesz”.",
        );
      }
      const mapToCardItem = (entry) => {
        const cat = catalogMap.get(Number(entry.catalog_item_id));
        const unit = entry.unit || cat?.defaultUnit || "szt.";
        const qtyVal = Math.max(1, Number(entry.quantity) || 1);
        return {
          id: Number(entry.catalog_item_id),
          name: cat?.name || `Zasób #${entry.catalog_item_id}`,
          quantity: `${qtyVal} ${unit}`,
          quantity_value: qtyVal,
          unit,
          type: cat?.type || "PRODUCT",
          weight: Number(entry.weight) || 1.0,
        };
      };
      nextOffering = offeringItems.map(mapToCardItem);
      nextWanting = wantingItems.map(mapToCardItem);
    }

    const nextMode =
      body.availability_mode !== undefined
        ? body.availability_mode === "STRICT"
          ? "STRICT"
          : "FLEXIBLE"
        : existing.availability_mode;

    let availableFromLabel = existing.available_from;
    let availableUntilLabel = existing.available_until;
    let availableFromIso = existing.available_from_iso || null;
    let availableUntilIso = existing.available_until_iso || null;

    if (nextMode === "FLEXIBLE") {
      availableFromLabel = null;
      availableUntilLabel = null;
      availableFromIso = null;
      availableUntilIso = null;
    } else if (body.available_from !== undefined || body.available_until !== undefined) {
      const fromDate = body.available_from ? new Date(body.available_from) : null;
      const untilDate = body.available_until ? new Date(body.available_until) : null;
      if (!fromDate || !untilDate || Number.isNaN(fromDate.getTime()) || Number.isNaN(untilDate.getTime())) {
        throw createError(422, "Podaj poprawne daty początku i końca okna czasowego.");
      }
      if (fromDate.getTime() < Date.now() - 60_000) {
        throw createError(422, "Okno czasowe nie może zaczynać się w przeszłości.");
      }
      if (untilDate.getTime() <= fromDate.getTime()) {
        throw createError(422, "Data końca okna musi być późniejsza niż data rozpoczęcia.");
      }
      availableFromLabel = formatStrictWindowLabel(body.available_from);
      availableUntilLabel = formatStrictWindowLabel(body.available_until);
      availableFromIso = body.available_from;
      availableUntilIso = body.available_until;
    }

    const updatedListing = {
      ...existing,
      title: nextTitle,
      description: nextDescription || "Ogłoszenie zaktualizowane przez użytkownika.",
      pillar: nextPillar,
      status: nextStatus,
      location: nextLocation,
      availability_mode: nextMode,
      available_from: availableFromLabel,
      available_until: availableUntilLabel,
      available_from_iso: availableFromIso,
      available_until_iso: availableUntilIso,
      offering: nextOffering,
      wanting: nextWanting,
    };

    const computed = recalculateListingScore(updatedListing, state.userSkills);
    updatedListing.match_score = computed.match_score;
    updatedListing.score_breakdown = computed.score_breakdown;

    state.listings[idx] = updatedListing;
    state.matches = state.matches.map((match) =>
      match.listing_id === listingId ? { ...match, listing_title: nextTitle } : match,
    );
    saveState(state);
    return updatedListing;
  }

  if (listingIdRegex && method === "DELETE") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby usunąć ogłoszenie.");
    }
    const listingId = Number(listingIdRegex[1]);
    const existing = state.listings.find((item) => item.id === listingId);
    if (!existing) {
      throw createError(404, "Nie znaleziono ogłoszenia.");
    }
    if (existing.author?.id !== state.currentUser.id) {
      throw createError(403, "Możesz usunąć tylko własne ogłoszenie.");
    }

    state.listings = state.listings.filter((item) => item.id !== listingId);
    state.matches = state.matches.filter((match) => match.listing_id !== listingId);
    saveState(state);
    return { status: "deleted", id: listingId };
  }

  if (pathname === "/api/v1/matches" && method === "GET") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby wyświetlić swoje propozycje.");
    }
    return state.matches.filter((match) => match.candidate_user_id === state.currentUser.id);
  }

  if (pathname === "/api/v1/matches/incoming" && method === "GET") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby zobaczyć otrzymane propozycje.");
    }
    const myListingIds = new Set(
      state.listings
        .filter((listing) => listing.author?.id === state.currentUser.id)
        .map((listing) => listing.id),
    );
    const statusPriority = { PENDING: 0, ACCEPTED: 1, COMPLETED: 2, REJECTED: 3 };
    return state.matches
      .filter(
        (match) =>
          myListingIds.has(match.listing_id) && match.candidate_user_id !== state.currentUser.id,
      )
      .sort((a, b) => {
        const diff = (statusPriority[a.status] ?? 9) - (statusPriority[b.status] ?? 9);
        if (diff !== 0) return diff;
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      });
  }

  const respondRegex = pathname.match(/^\/api\/v1\/matches\/(\d+)\/respond$/);
  if (respondRegex && method === "POST") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby odpowiedzieć na propozycję.");
    }
    const matchId = Number(respondRegex[1]);
    const matchIdx = state.matches.findIndex((item) => item.id === matchId);
    if (matchIdx === -1) {
      throw createError(404, "Nie znaleziono propozycji wymiany.");
    }
    const match = state.matches[matchIdx];
    const listing = state.listings.find((item) => item.id === match.listing_id);
    if (!listing || listing.author?.id !== state.currentUser.id) {
      throw createError(403, "Tylko autor ogłoszenia może odpowiadać na tę propozycję.");
    }

    const body = parseBody(options);
    const action = String(body.action || "").toUpperCase();
    const textMessage = typeof body.message === "string" ? body.message.trim().slice(0, 500) : "";

    let nextStatus = match.status;
    if (action === "ACCEPT") {
      if (match.status !== "PENDING") {
        throw createError(422, "Można zaakceptować tylko oczekującą propozycję.");
      }
      nextStatus = "ACCEPTED";
    } else if (action === "REJECT") {
      if (match.status !== "PENDING" && match.status !== "ACCEPTED") {
        throw createError(422, "Nie można odrzucić tej propozycji na obecnym etapie.");
      }
      nextStatus = "REJECTED";
    } else if (action === "COMPLETE") {
      if (match.status !== "ACCEPTED") {
        throw createError(422, "Najpierw zaakceptuj propozycję, zanim oznaczysz ją jako zakończoną.");
      }
      nextStatus = "COMPLETED";
    } else if (action === "REPLY") {
      if (!textMessage) {
        throw createError(422, "Wpisz treść wiadomości przed wysłaniem odpowiedzi.");
      }
    } else {
      throw createError(422, "Nieznana akcja dla propozycji wymiany.");
    }

    const existingMessages = Array.isArray(match.messages) ? match.messages : [];
    const nextMessages = textMessage
      ? [
          ...existingMessages,
          {
            id: Date.now(),
            sender: "author",
            sender_name: state.currentUser.name || "Autor ogłoszenia",
            text: textMessage,
            created_at: new Date().toISOString(),
          },
        ]
      : existingMessages;

    const updatedMatch = {
      ...match,
      status: nextStatus,
      messages: nextMessages,
    };
    state.matches[matchIdx] = updatedMatch;
    saveState(state);
    return updatedMatch;
  }

  const proposeRegex = pathname.match(/^\/api\/v1\/matches\/(\d+)\/propose$/);
  if (proposeRegex && method === "POST") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby wysłać propozycję wymiany.");
    }
    const listingId = Number(proposeRegex[1]);
    const listing = state.listings.find((item) => item.id === listingId);
    if (!listing) {
      throw createError(404, "Nie znaleziono ogłoszenia.");
    }
    if (listing.author?.id === state.currentUser.id) {
      throw createError(422, "Nie możesz wysłać propozycji wymiany do własnego ogłoszenia.");
    }

    const existing = state.matches.find(
      (match) =>
        match.listing_id === listingId &&
        match.candidate_user_id === state.currentUser.id &&
        (match.status === "PENDING" || match.status === "ACCEPTED"),
    );
    if (existing) {
      throw createError(422, "Masz już aktywną propozycję wymiany dla tego ogłoszenia.");
    }

    const body = parseBody(options);
    const offeredItemsInput = Array.isArray(body.offered_items) ? body.offered_items : [];
    const offeredItems = offeredItemsInput.map((entry) => {
      const cat = catalogMap.get(Number(entry.catalog_item_id));
      return {
        catalog_item_id: Number(entry.catalog_item_id),
        name: cat?.name || `Zasób #${entry.catalog_item_id}`,
        quantity: Math.max(1, Number(entry.quantity) || 1),
        unit: cat?.defaultUnit || "szt.",
      };
    });

    const computed = recalculateListingScore(listing, state.userSkills, offeredItems);
    if (offeredItems.length === 0 && computed.auto_included_skills.length === 0) {
      throw createError(
        422,
        "Wybierz co najmniej jeden zasób do wymiany lub aktywuj pasującą umiejętność w profilu.",
      );
    }

    const proposal = {
      id: Date.now(),
      listing_id: listing.id,
      listing_title: listing.title,
      author_name: listing.author?.name || "Autor ogłoszenia",
      candidate_user_id: state.currentUser.id,
      offered_items: offeredItems,
      auto_included_skills: computed.auto_included_skills,
      note: body.note?.trim() || "",
      messages: [],
      match_score: computed.match_score,
      score_breakdown: computed.score_breakdown,
      status: "PENDING",
      created_at: new Date().toISOString(),
    };

    state.matches.unshift(proposal);
    saveState(state);
    return proposal;
  }

  const candidateMatchRegex = pathname.match(/^\/api\/v1\/matches\/(\d+)$/);
  if (candidateMatchRegex && method === "PUT") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby zmodyfikować propozycję wymiany.");
    }
    const matchId = Number(candidateMatchRegex[1]);
    const matchIdx = state.matches.findIndex((item) => item.id === matchId);
    if (matchIdx === -1) {
      throw createError(404, "Nie znaleziono propozycji wymiany.");
    }
    const match = state.matches[matchIdx];
    if (match.candidate_user_id !== state.currentUser.id) {
      throw createError(403, "Możesz edytować tylko własne wysłane propozycje.");
    }
    if (match.status !== "PENDING") {
      throw createError(422, "Można edytować wyłącznie propozycję oczekującą na decyzję.");
    }

    const listing = state.listings.find((item) => item.id === match.listing_id);
    if (!listing) {
      throw createError(404, "Powiązane ogłoszenie nie istnieje.");
    }

    const body = parseBody(options);
    const offeredItemsInput = Array.isArray(body.offered_items) ? body.offered_items : [];
    const offeredItems = offeredItemsInput.map((entry) => {
      const cat = catalogMap.get(Number(entry.catalog_item_id));
      return {
        catalog_item_id: Number(entry.catalog_item_id),
        name: cat?.name || `Zasób #${entry.catalog_item_id}`,
        quantity: Math.max(1, Number(entry.quantity) || 1),
        unit: cat?.defaultUnit || entry.unit || "szt.",
      };
    });

    const computed = recalculateListingScore(listing, state.userSkills, offeredItems);
    if (offeredItems.length === 0 && computed.auto_included_skills.length === 0) {
      throw createError(
        422,
        "Wybierz co najmniej jeden zasób do wymiany lub aktywuj pasującą umiejętność w profilu.",
      );
    }

    const updatedMatch = {
      ...match,
      offered_items: offeredItems,
      auto_included_skills: computed.auto_included_skills,
      note: typeof body.note === "string" ? body.note.trim().slice(0, 300) : match.note || "",
      match_score: computed.match_score,
      score_breakdown: computed.score_breakdown,
      updated_at: new Date().toISOString(),
    };
    state.matches[matchIdx] = updatedMatch;
    saveState(state);
    return updatedMatch;
  }

  if (candidateMatchRegex && method === "DELETE") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby usunąć propozycję z historii.");
    }
    const matchId = Number(candidateMatchRegex[1]);
    const match = state.matches.find((item) => item.id === matchId);
    if (!match) {
      throw createError(404, "Nie znaleziono propozycji wymiany.");
    }
    if (match.candidate_user_id !== state.currentUser.id) {
      throw createError(403, "Możesz usunąć tylko własną propozycję.");
    }
    if (match.status === "PENDING" || match.status === "ACCEPTED") {
      throw createError(422, "Najpierw wycofaj aktywną propozycję, zanim usuniesz ją z listy.");
    }

    state.matches = state.matches.filter((item) => item.id !== matchId);
    saveState(state);
    return { status: "deleted", id: matchId };
  }

  const candidateMessageRegex = pathname.match(/^\/api\/v1\/matches\/(\d+)\/message$/);
  if (candidateMessageRegex && method === "POST") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby wysłać wiadomość.");
    }
    const matchId = Number(candidateMessageRegex[1]);
    const matchIdx = state.matches.findIndex((item) => item.id === matchId);
    if (matchIdx === -1) {
      throw createError(404, "Nie znaleziono propozycji wymiany.");
    }
    const match = state.matches[matchIdx];
    if (match.candidate_user_id !== state.currentUser.id) {
      throw createError(403, "Brak uprawnień do wysłania wiadomości w tej propozycji.");
    }
    if (match.status !== "PENDING" && match.status !== "ACCEPTED") {
      throw createError(422, "Wątek wiadomości jest zamknięty dla tego statusu propozycji.");
    }

    const body = parseBody(options);
    const textMessage = typeof body.message === "string" ? body.message.trim().slice(0, 500) : "";
    if (!textMessage) {
      throw createError(422, "Wpisz treść wiadomości przed wysłaniem.");
    }

    const existingMessages = Array.isArray(match.messages) ? match.messages : [];
    const updatedMatch = {
      ...match,
      messages: [
        ...existingMessages,
        {
          id: Date.now(),
          sender: "candidate",
          sender_name: state.currentUser.name || "Ty",
          text: textMessage,
          created_at: new Date().toISOString(),
        },
      ],
    };
    state.matches[matchIdx] = updatedMatch;
    saveState(state);
    return updatedMatch;
  }

  const withdrawRegex = pathname.match(/^\/api\/v1\/matches\/(\d+)\/withdraw$/);
  if (withdrawRegex && method === "POST") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby wycofać propozycję.");
    }
    const matchId = Number(withdrawRegex[1]);
    const matchIdx = state.matches.findIndex((item) => item.id === matchId);
    if (matchIdx === -1) {
      throw createError(404, "Nie znaleziono propozycji wymiany.");
    }
    const match = state.matches[matchIdx];
    if (match.candidate_user_id !== state.currentUser.id) {
      throw createError(403, "Możesz wycofać tylko własną propozycję.");
    }
    if (match.status !== "PENDING" && match.status !== "ACCEPTED") {
      throw createError(422, "Nie można wycofać propozycji w bieżącym statusie.");
    }

    const updatedMatch = { ...match, status: "WITHDRAWN" };
    state.matches[matchIdx] = updatedMatch;
    saveState(state);
    return updatedMatch;
  }

  const completeRegex = pathname.match(/^\/api\/v1\/matches\/(\d+)\/complete$/);
  if (completeRegex && method === "POST") {
    if (!state.currentUser) {
      throw createError(401, "Zaloguj się, aby potwierdzić zakończenie wymiany.");
    }
    const matchId = Number(completeRegex[1]);
    const matchIdx = state.matches.findIndex((item) => item.id === matchId);
    if (matchIdx === -1) {
      throw createError(404, "Nie znaleziono propozycji wymiany.");
    }
    const match = state.matches[matchIdx];
    if (match.candidate_user_id !== state.currentUser.id) {
      throw createError(403, "Brak uprawnień do aktualizacji tej propozycji.");
    }
    if (match.status !== "ACCEPTED") {
      throw createError(422, "Można zakończyć tylko zaakceptowaną wymianę.");
    }

    const updatedMatch = { ...match, status: "COMPLETED" };
    state.matches[matchIdx] = updatedMatch;
    saveState(state);
    return updatedMatch;
  }

  throw createError(404, `Nieobsługiwany endpoint mock API: ${method} ${pathname}`);
}
