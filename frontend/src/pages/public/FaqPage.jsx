import { Navigate } from "react-router-dom";
import { HelpCircle, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ROLES } from "@/constants/enums";
import { BUSINESS_USER_FAQS, INFLUENCER_FAQS } from "@/data/faqData";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { FadeUp } from "@/components/common/MotionPrimitives";
import LegalFooter from "@/components/common/LegalFooter";

export default function FaqPage() {
  const { user } = useAuth();

  if (user?.role === ROLES.ADMIN) {
    return <Navigate to="/admin" replace />;
  }

  const isInfluencer = user?.role === ROLES.INFLUENCER;
  const faqs = isInfluencer ? INFLUENCER_FAQS : BUSINESS_USER_FAQS;
  const badgeLabel = isInfluencer
    ? "Creator Help Center"
    : "Brand & User Help Center";
  const BadgeIcon = isInfluencer ? ShieldCheck : Users;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <FadeUp className="space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/12 px-3 py-1 text-xs font-semibold text-indigo-300">
          <BadgeIcon className="h-3.5 w-3.5" />
          <span>{badgeLabel}</span>
        </div>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Frequently Asked Questions
        </h1>
        <p className="text-sm text-muted-foreground">
          {isInfluencer
            ? "Everything you need to know about your ₹999/month subscription, Insights deal tracking, and verified brand reviews."
            : "Everything you need to know about discovering active verified creators, sending briefs, and leaving verified reviews."}
        </p>
      </FadeUp>

      <div className="rounded-2xl border border-slate-200 bg-white px-6 py-2 shadow-sm dark:border-white/10 dark:bg-white/[0.03] dark:backdrop-blur-xl">
        <Accordion className="w-full">
          {faqs.map((item) => (
            <AccordionItem
              key={item.id}
              value={item.id}
              className="border-slate-200/80 dark:border-white/10"
            >
              <AccordionTrigger className="py-4 text-left font-heading text-sm font-semibold text-foreground hover:no-underline">
                <span className="inline-flex items-center gap-2.5">
                  <HelpCircle className="h-4 w-4 shrink-0 text-indigo-400" />
                  <span>{item.question}</span>
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-4 pl-6 text-sm leading-relaxed text-muted-foreground">
                {item.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>

      <LegalFooter />
    </div>
  );
}
