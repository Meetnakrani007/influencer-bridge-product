import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { HelpCircle } from "lucide-react";
import { faqService } from "@/services/faq.service";
import { FAQ_CATEGORY_META } from "@/constants/enums";
import { getApiErrorMessage } from "@/utils/formatters";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Skeleton } from "@/components/ui/skeleton";
import { FadeUp } from "@/components/common/MotionPrimitives";
import LegalFooter from "@/components/common/LegalFooter";

export default function FaqPage() {
  const [category, setCategory] = useState("ALL");
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    faqService
      .list(category)
      .then((data) => {
        if (!active) return;
        setFaqs(data?.items || []);
      })
      .catch((err) => {
        if (!active) return;
        toast.error(getApiErrorMessage(err, "Failed to load FAQs"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [category]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <FadeUp className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-primary">
          <HelpCircle className="h-3.5 w-3.5" />
          Help Center
        </div>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Frequently Asked Questions
        </h1>
        <p className="text-sm text-muted-foreground">
          Everything you need to know about discovering creators, ₹999 creator
          onboarding, and safe business-only chat.
        </p>
      </FadeUp>

      <Tabs value={category} onValueChange={setCategory}>
        <TabsList className="flex h-auto flex-wrap gap-1 rounded-xl border border-border bg-card p-1">
          {Object.values(FAQ_CATEGORY_META).map((cat) => (
            <TabsTrigger
              key={cat.value}
              value={cat.value}
              className="rounded-lg px-3 py-1.5 text-xs"
            >
              {cat.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-2xl" />
          ))}
        </div>
      ) : faqs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center text-sm text-muted-foreground">
          No FAQs found for this category yet.
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card px-6 py-2">
          <Accordion className="w-full">
            {faqs.map((item) => (
              <AccordionItem key={item._id} value={item._id}>
                <AccordionTrigger className="py-4 text-left font-heading text-sm font-semibold text-foreground hover:no-underline">
                  {item.question}
                </AccordionTrigger>
                <AccordionContent className="pb-4 text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
                  {item.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      )}

      <LegalFooter />
    </div>
  );
}
