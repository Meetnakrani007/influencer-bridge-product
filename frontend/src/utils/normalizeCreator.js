import { capitalizeWords } from "./formatters";

/**
 * Unwraps nested API envelopes and normalizes influencer profile documents
 * consistently across CreatorCard, CreatorProfilePage, BridgeBot, and Saved tabs.
 */
export function normalizeCreator(raw) {
  if (!raw || typeof raw !== "object") return null;

  const doc =
    raw.profile ||
    raw.influencer ||
    raw.data?.profile ||
    raw.data?.influencer ||
    raw.data ||
    raw;

  if (!doc || typeof doc !== "object") return null;

  const id = doc._id || doc.id || "";
  if (!id && !doc.displayName && !doc.name) return null;

  const userObj =
    doc.userId && typeof doc.userId === "object" ? doc.userId : null;

  const displayName =
    doc.displayName || userObj?.name || doc.name || "Creator";

  const avatarUrl =
    doc.avatarUrl || doc.profileImage || userObj?.avatarUrl || "";

  const cityRaw = doc.location?.city || doc.city || "";
  const stateRaw = doc.location?.state || doc.state || "";
  const serviceableRaw = Array.isArray(doc.location?.serviceableCities)
    ? doc.location.serviceableCities
    : Array.isArray(doc.serviceableCities)
    ? doc.serviceableCities
    : [];

  const city = String(cityRaw).trim();
  const state = String(stateRaw).trim();
  const serviceableCities = serviceableRaw
    .map((c) => String(c || "").trim())
    .filter(Boolean);

  const platforms = Array.isArray(doc.platforms)
    ? doc.platforms.map((p) => ({
        name: String(p?.name || p?.platform || "").toLowerCase(),
        platform: String(p?.name || p?.platform || "").toLowerCase(),
        handle: String(p?.handle || "").trim().replace(/^@+/, ""),
        followers: Number(p?.followers || 0),
        profileUrl: p?.profileUrl || null,
      }))
    : [];

  const computedMax = platforms.reduce(
    (max, p) => Math.max(max, Number(p.followers || 0)),
    0
  );
  const maxFollowers =
    Number(doc.maxFollowers || 0) > 0
      ? Number(doc.maxFollowers)
      : computedMax;

  const rawContact = doc.contact || doc.directContacts || doc.contactLinks || {};
  const contact = {
    whatsappNumber:
      rawContact.whatsappNumber || rawContact.whatsapp || doc.whatsapp || null,
    phoneNumber:
      rawContact.phoneNumber || rawContact.phone || doc.phoneNumber || null,
    businessEmail:
      rawContact.businessEmail || rawContact.email || doc.businessEmail || null,
    instagramDmUrl:
      rawContact.instagramDmUrl ||
      rawContact.instagramUrl ||
      doc.instagramDmUrl ||
      null,
    managerContact: rawContact.managerContact || doc.managerContact || null,
  };

  const niches = Array.isArray(doc.niches)
    ? doc.niches.map((n) => String(n || "").trim()).filter(Boolean)
    : [];

  const promotionModes = Array.isArray(doc.promotionModes)
    ? doc.promotionModes.filter(Boolean)
    : [];

  const chatUnlockMode =
    doc.chatSettings?.mode || doc.chatUnlockMode || "AFTER_ACCEPT";

  const avgResponseHours =
    doc.responseStats?.avgResponseHours ?? null;
  const typicalResponseLabel =
    doc.responseStats?.typicalResponseLabel ||
    doc.typicalResponseLabel ||
    "New on platform";

  return {
    ...doc,
    _id: id,
    id,
    displayName,
    avatarUrl,
    bio: doc.bio || "",
    niches,
    platforms,
    maxFollowers,
    location: {
      city,
      state,
      serviceableCities,
    },
    city,
    state,
    serviceableCities,
    promotionModes,
    contact,
    chatSettings: { mode: chatUnlockMode },
    chatUnlockMode,
    responseStats: {
      ...(doc.responseStats || {}),
      avgResponseHours,
      typicalResponseLabel,
    },
    ratingStats: {
      average: Number(doc.ratingStats?.average || 0),
      count: Number(doc.ratingStats?.count || 0),
    },
    typicalResponseLabel,
    isVerified: Boolean(doc.isVerified),
    isActive: doc.isActive !== false,
    registrationSource: doc.registrationSource || "PAID_999",
  };
}

export function formatLocationLabel(city, state) {
  const c = capitalizeWords(city || "");
  const s = capitalizeWords(state || "");
  if (c && s) return `${c}, ${s}`;
  return c || s || "India";
}
