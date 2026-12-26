/**
 * Post-generation anti-hallucination verifier.
 * Ensures any @handle, email, or phone number mentioned in an assistantMessage
 * exists verbatim in the retrieved MongoDB candidates array.
 */
export function verifyGroundedResponse({ assistantMessage, candidates }) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return {
      verified: false,
      reason: "ZERO_CANDIDATES_MUST_USE_FIXED_TEMPLATE",
    };
  }

  if (!assistantMessage || typeof assistantMessage !== "string") {
    return { verified: false, reason: "EMPTY_ASSISTANT_MESSAGE" };
  }

  const allowedHandles = new Set();
  const allowedEmails = new Set();
  const allowedPhones = new Set();

  for (const c of candidates) {
    if (Array.isArray(c.platforms)) {
      for (const p of c.platforms) {
        if (p.handle) {
          allowedHandles.add(String(p.handle).toLowerCase().replace(/^@/, ""));
        }
      }
    }
    if (c.contact?.businessEmail) {
      allowedEmails.add(String(c.contact.businessEmail).toLowerCase());
    }
    for (const phoneField of [c.contact?.whatsappNumber, c.contact?.phoneNumber]) {
      if (phoneField) {
        allowedPhones.add(String(phoneField).replace(/[^0-9]/g, ""));
      }
    }
  }

  // 1. Check @handles
  const handleMatches = assistantMessage.match(/@[a-z0-9._-]+/gi) || [];
  for (const h of handleMatches) {
    const clean = h.slice(1).toLowerCase();
    if (!allowedHandles.has(clean)) {
      return {
        verified: false,
        reason: `UNGROUNDED_HANDLE:${h}`,
      };
    }
  }

  // 2. Check emails
  const emailMatches =
    assistantMessage.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) || [];
  for (const e of emailMatches) {
    if (!allowedEmails.has(e.toLowerCase())) {
      return {
        verified: false,
        reason: `UNGROUNDED_EMAIL:${e}`,
      };
    }
  }

  // 3. Check 10+ digit phone numbers
  const phoneMatches = assistantMessage.match(/(?:\+?\d[\d\s-]{8,15}\d)/g) || [];
  for (const ph of phoneMatches) {
    const digits = ph.replace(/[^0-9]/g, "");
    if (digits.length >= 10 && !allowedPhones.has(digits)) {
      return {
        verified: false,
        reason: `UNGROUNDED_PHONE:${ph}`,
      };
    }
  }

  return { verified: true, reason: null };
}
