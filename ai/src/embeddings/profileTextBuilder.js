/**
 * Builds a deterministic, rich natural-language paragraph for semantic embedding.
 * @param {object} profile
 * @returns {string}
 */
export function buildProfileEmbeddingText(profile) {
  const name = profile.displayName || "Creator";
  const niches = Array.isArray(profile.niches) && profile.niches.length > 0
    ? profile.niches.join(", ")
    : "general lifestyle";
  const city = profile.location?.city || "";
  const state = profile.location?.state || "";
  const serviceable =
    Array.isArray(profile.location?.serviceableCities) &&
    profile.location.serviceableCities.length > 0
      ? profile.location.serviceableCities.join(", ")
      : city;

  const platformParts = Array.isArray(profile.platforms)
    ? profile.platforms.map(
        (p) => `${p.name} (${p.handle}, ${Number(p.followers || 0).toLocaleString("en-IN")} followers)`
      )
    : [];

  const modePhrases = [];
  if (Array.isArray(profile.promotionModes)) {
    if (profile.promotionModes.includes("PHYSICAL_VISIT")) {
      modePhrases.push("available for physical store visits and local events");
    }
    if (profile.promotionModes.includes("ONLINE")) {
      modePhrases.push("online promotions and digital brand collaborations");
    }
  }

  const pricePart =
    typeof profile.startingPriceINR === "number" && profile.startingPriceINR > 0
      ? `Starting collaboration price is INR ${profile.startingPriceINR}.`
      : "";

  const responseLabel = profile.responseStats?.typicalResponseLabel
    ? `Response speed: ${profile.responseStats.typicalResponseLabel}.`
    : "";

  const parts = [
    `${name} is an influencer specializing in ${niches}.`,
    profile.bio ? `Bio: ${profile.bio}` : "",
    city && state ? `Based in ${city}, ${state}.` : "",
    serviceable ? `Serviceable cities: ${serviceable}.` : "",
    platformParts.length > 0
      ? `Social platforms: ${platformParts.join("; ")}. Max reach: ${Number(profile.maxFollowers || 0).toLocaleString("en-IN")} followers.`
      : "",
    modePhrases.length > 0
      ? `Promotion modes: ${modePhrases.join(" and ")}.`
      : "",
    pricePart,
    responseLabel,
  ];

  return parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}
