export const ROLES = {
  BUSINESS: "BUSINESS",
  INFLUENCER: "INFLUENCER",
  ADMIN: "ADMIN",
};

export const ROLE_LABELS = {
  BUSINESS: "User / Promoter",
  INFLUENCER: "Creator",
  ADMIN: "Admin",
};

export const PROMOTION_MODES = [
  { value: "ALL", label: "All Modes" },
  { value: "PHYSICAL_VISIT", label: "Physical Visit" },
  { value: "ONLINE", label: "Online Only" },
];

export const PROMOTION_MODE_LABELS = {
  "": "All Modes",
  ALL: "All Modes",
  PHYSICAL_VISIT: "Physical Visit",
  ONLINE: "Online Only",
};

export const SORT_OPTIONS = [
  { value: "followers_desc", label: "Most Followers" },
  { value: "price_asc", label: "Lowest Price" },
  { value: "fastest_response", label: "Fastest Response" },
  { value: "newest", label: "Newest Added" },
];

export const SORT_LABELS = Object.fromEntries(
  SORT_OPTIONS.map((item) => [item.value, item.label])
);

export const COLLAB_STATUS_META = {
  REQUESTED: { label: "Requested", variant: "secondary" },
  VIEWED: { label: "Viewed by creator", variant: "outline" },
  IN_DISCUSSION: { label: "In Discussion", variant: "default" },
  ACCEPTED: { label: "Accepted", variant: "success" },
  REJECTED: { label: "Declined", variant: "destructive" },
  DECLINED: { label: "Declined", variant: "destructive" },
  COMPLETED: { label: "Completed", variant: "success" },
  ARCHIVED: { label: "Archived", variant: "secondary" },
};

export const USER_PRIVATE_STATUS_OPTIONS = [
  { value: "IN_TALKS", label: "In Talks" },
  { value: "QUOTE_RECEIVED", label: "Quote Received" },
  { value: "BOOKED", label: "Booked" },
  { value: "NOT_AVAILABLE", label: "Not Available" },
  { value: "NO_LONGER_INTERESTED", label: "No Longer Interested" },
];

export const USER_PRIVATE_STATUS_LABELS = Object.fromEntries(
  USER_PRIVATE_STATUS_OPTIONS.map((item) => [item.value, item.label])
);

export const FAQ_CATEGORY_META = {
  ALL: { value: "ALL", label: "All Questions" },
  FOR_USERS: { value: "FOR_USERS", label: "For Users & Promoters" },
  FOR_INFLUENCERS: { value: "FOR_INFLUENCERS", label: "For Creators" },
  PAYMENTS_999: { value: "PAYMENTS_999", label: "₹999 Onboarding" },
  CHAT_SAFETY: { value: "CHAT_SAFETY", label: "Chat & Safety" },
};

export const LANGUAGE_LABELS = {
  gu: "Gujarati",
  hi: "Hindi",
  hinglish: "Hinglish",
  gujlish: "Gujlish",
  mr: "Marathi",
  ta: "Tamil",
  te: "Telugu",
  kn: "Kannada",
  ml: "Malayalam",
  bn: "Bengali",
  pa: "Punjabi",
  ar: "Arabic",
  es: "Spanish",
  fr: "French",
  de: "German",
};
