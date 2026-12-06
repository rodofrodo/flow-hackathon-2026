const STORAGE_PREFIX = "autocore_seen_proposals_v1_";

export function getProposalFingerprint(proposal) {
  if (!proposal) return "";
  const messages = Array.isArray(proposal.messages) ? proposal.messages : [];
  const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null;
  return [
    proposal.status || "",
    proposal.updated_at || proposal.created_at || "",
    messages.length,
    lastMsg?.id || 0,
    proposal.author_confirmed_at || "",
    proposal.proposer_confirmed_at || "",
    proposal.cash_adjustment_grosze ?? 0,
    proposal.offered_summary || "",
  ].join("|");
}

export function loadSeenProposalsMap(userId) {
  if (!userId) return {};
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSeenProposalsMap(userId, map) {
  if (!userId) return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(map || {}));
  } catch {
    // Ignore storage quota or private browsing errors cleanly.
  }
}

export function isProposalUnread(proposal, currentUserId, seenMap = {}) {
  if (!proposal || !currentUserId) return false;
  const fp = getProposalFingerprint(proposal);
  const seenFp = seenMap?.[String(proposal.id)];
  if (seenFp === fp) return false;
  if (seenFp !== undefined) return true;

  const messages = Array.isArray(proposal.messages) ? proposal.messages : [];
  const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null;
  if (proposal.proposer_id !== currentUserId) return true;
  if (lastMsg && lastMsg.sender_id !== currentUserId) return true;
  if (proposal.status && proposal.status !== "PENDING") return true;
  return false;
}

export function getProposalLastActivityTs(proposal) {
  if (!proposal) return 0;
  const messages = Array.isArray(proposal.messages) ? proposal.messages : [];
  const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null;
  const iso = lastMsg?.created_at || proposal.updated_at || proposal.created_at;
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export function formatSystemMessageBody(body) {
  if (!body) return "";
  return String(body)
    .replaceAll("BARTER_WITH_CASH", "wymiana z dopłatą")
    .replaceAll("BARTER_ONLY", "czysta wymiana")
    .replaceAll("CASH_ONLY", "płatność gotówką")
    .replaceAll("LISTING_AUTHOR", "właściciel ogłoszenia")
    .replaceAll("PROPOSER", "składający propozycję");
}

export function getProposalOfferLabel(proposal, capabilityLabels = {}) {
  if (!proposal) return "";
  if (proposal.offered_listing?.title) return proposal.offered_listing.title;
  if (proposal.offered_capability_code) {
    return capabilityLabels[proposal.offered_capability_code] || proposal.offered_capability_code;
  }
  if (proposal.settlement_mode === "CASH_ONLY" && !proposal.offered_summary) {
    return "Płatność gotówką (PLN)";
  }
  return proposal.offered_summary || "Propozycja wymiany";
}
