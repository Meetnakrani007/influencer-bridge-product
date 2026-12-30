import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/context/AuthContext";
import { ROLES } from "@/constants/enums";
import { botService } from "@/services/bot.service";
import { getApiErrorMessage } from "@/utils/formatters";

export const BRIDGEBOT_ROLE_CONFIG = {
  admin: {
    badge: "Admin Intelligence Mode",
    badgeCls:
      "border-amber-500/35 bg-amber-500/15 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
    instruction:
      "You have full Admin Power. Ask BridgeBot about creator status, renewals, review-based performance scores, revenue, or custom pricing recommendations.",
    hints: [
      "Give me all influencers who live in Surat",
      "Give me all influencers who are expired",
      "Who deserves a fee hike next month?",
      "How much subscription revenue have we collected?",
    ],
  },
  influencer_active: {
    badge: "Creator Assistant Mode",
    badgeCls:
      "border-indigo-500/35 bg-indigo-500/15 text-indigo-700 dark:border-indigo-400/35 dark:bg-indigo-500/15 dark:text-indigo-300",
    instruction:
      "Ask about your Razorpay receipts & expiry, inbound brand approaches, public reviews, private deal notes, or get help drafting a reply to a brand.",
    hints: [
      "What is my expiry date, days left, and Razorpay receipt history?",
      "Do I have any new incoming campaign requests?",
      "Check my unread brand messages and active chats",
      "Summarize my insights dashboard, 6-month trend, and deal notes",
    ],
  },
  influencer_expired: {
    badge: "Renewal Help Mode",
    badgeCls:
      "border-amber-500/35 bg-amber-500/15 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
    instruction:
      "Your creator pass is currently inactive. Ask about your exact renewal amount, Razorpay payment options, or past billing receipts.",
    hints: [
      "What is my exact renewal amount and how do I reactivate?",
      "Show my past Razorpay billing receipts",
    ],
  },
  business: {
    badge: "Brand Discovery Mode",
    badgeCls:
      "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300",
    instruction:
      "Your Brand Discovery Assistant. Ask BridgeBot to find active verified creators, understand campaign briefs and inbox rules, or track your approaches and reviews.",
    hints: [
      "Find verified creators in Surat with over 50k reach",
      "Show top-rated creators available for in-person shoots",
      "Summarize my sent collaboration briefs, saved creators, and chats",
      "How do campaign briefs, 24-hour chat rules, and verified reviews work?",
    ],
  },
};

const BridgeBotContext = createContext(null);

export function BridgeBotProvider({ children }) {
  const { user, isAuthenticated, isSubscriptionLocked } = useAuth();
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const epochRef = useRef(0);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const userIdentityKey = isAuthenticated
    ? `${user?._id || user?.id || user?.email || "auth"}:${user?.role || "USER"}:${
        user?.role === ROLES.INFLUENCER && isSubscriptionLocked ? "locked" : "ok"
      }`
    : "guest";

  const prevIdentityRef = useRef(userIdentityKey);

  // Clear conversation automatically when logging out or switching accounts
  useEffect(() => {
    if (prevIdentityRef.current !== userIdentityKey) {
      prevIdentityRef.current = userIdentityKey;
      epochRef.current += 1;
      setMessages([]);
      setIsLoading(false);
    }
  }, [userIdentityKey]);

  const roleKey = useMemo(() => {
    if (user?.role === ROLES.ADMIN) return "admin";
    if (user?.role === ROLES.INFLUENCER) {
      return isSubscriptionLocked ? "influencer_expired" : "influencer_active";
    }
    return "business";
  }, [user?.role, isSubscriptionLocked]);

  const roleConfig = BRIDGEBOT_ROLE_CONFIG[roleKey];

  const clearChat = useCallback(() => {
    epochRef.current += 1;
    setMessages([]);
    setIsLoading(false);
  }, []);

  const sendMessage = useCallback(
    async (queryText) => {
      const clean = String(queryText || "").trim();
      if (
        !isAuthenticated ||
        (user?.role === ROLES.INFLUENCER && isSubscriptionLocked) ||
        clean.length < 1 ||
        isLoading
      ) {
        return;
      }

      const currentEpoch = epochRef.current;
      const history = messagesRef.current
        .filter((m) => (m.role === "user" || m.role === "assistant") && m.text)
        .slice(-6)
        .map((m) => ({
          role: m.role,
          content: String(m.text).slice(0, 1500),
        }));

      setMessages((prev) => [
        ...prev,
        {
          id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: "user",
          text: clean,
          createdAt: Date.now(),
        },
      ]);
      setIsLoading(true);

      try {
        const data = await botService.query({ query: clean, topK: 5, history });
        if (epochRef.current !== currentEpoch) return;

        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            role: "assistant",
            text:
              data?.answer ||
              "I do not have any matching information available for your account scope.",
            sources: Array.isArray(data?.sources) ? data.sources : [],
            creators: Array.isArray(data?.creators) ? data.creators : [],
            createdAt: Date.now(),
          },
        ]);
      } catch (err) {
        if (epochRef.current !== currentEpoch) return;

        setMessages((prev) => [
          ...prev,
          {
            id: `e_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            role: "assistant",
            text: getApiErrorMessage(
              err,
              "I could not complete that query right now. Please try again."
            ),
            sources: [],
            creators: [],
            createdAt: Date.now(),
          },
        ]);
      } finally {
        if (epochRef.current === currentEpoch) {
          setIsLoading(false);
        }
      }
    },
    [isAuthenticated, isLoading, isSubscriptionLocked, user?.role]
  );

  const value = useMemo(
    () => ({
      messages,
      isLoading,
      sendMessage,
      clearChat,
      roleKey,
      roleConfig,
    }),
    [messages, isLoading, sendMessage, clearChat, roleKey, roleConfig]
  );

  return (
    <BridgeBotContext.Provider value={value}>
      {children}
    </BridgeBotContext.Provider>
  );
}

export function useBridgeBot() {
  const ctx = useContext(BridgeBotContext);
  if (!ctx) {
    throw new Error("useBridgeBot must be used within a BridgeBotProvider");
  }
  return ctx;
}
