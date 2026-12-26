import { useState } from "react";
import toast from "react-hot-toast";
import {
  AtSign,
  BadgeCheck,
  Bookmark,
  Clock,
  ExternalLink,
  Link2,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Send,
  UserCheck,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { outreachService } from "@/services/outreach.service";
import {
  buildWhatsAppUrl,
  capitalizeWords,
  formatFollowers,
  formatINR,
  getInitials,
} from "@/utils/formatters";
import SendRequestModal from "@/components/chat/SendRequestModal";

export default function InfluencerDetailPanel({
  influencer,
  isSaved,
  onToggleSave,
  searchQuery,
}) {
  const [requestModalOpen, setRequestModalOpen] = useState(false);

  if (!influencer) {
    return (
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-white p-8 text-center">
        <Users className="h-10 w-10 text-muted-foreground/50" />
        <h3 className="mt-3 text-base font-semibold text-foreground">
          Select a creator to view details
        </h3>
        <p className="mt-1 max-w-xs text-xs text-muted-foreground">
          Click any creator card on the left to inspect their platforms, pricing,
          response speed, and direct reachout options.
        </p>
      </div>
    );
  }

  const contact = influencer.contact || {};
  const waUrl = buildWhatsAppUrl(contact.whatsappNumber, influencer.displayName);
  const responseLabel =
    influencer?.responseStats?.typicalResponseLabel || "New on platform";

  const handleDirectOutreach = (channel, href) => {
    outreachService.logClick({
      influencerId: influencer._id,
      channel,
      searchQuery,
    });
    if (href) {
      window.open(href, "_blank", "noopener,noreferrer");
    }
  };

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/influencers/${influencer._id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Creator profile link copied!");
    } catch {
      toast.error("Could not copy link");
    }
  };

  const serviceableList = [
    influencer?.location?.city,
    ...(influencer?.location?.serviceableCities || []),
  ]
    .filter(Boolean)
    .filter((c, i, arr) => arr.indexOf(c) === i);

  return (
    <div className="rounded-xl border border-border bg-white p-5 sm:p-6 shadow-xs space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <Avatar className="h-14 w-14 border border-border shrink-0">
            <AvatarImage
              src={influencer?.avatarUrl || undefined}
              alt={influencer?.displayName}
            />
            <AvatarFallback className="bg-primary/10 text-primary text-lg font-bold">
              {getInitials(influencer?.displayName)}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5">
              <h2 className="text-xl font-bold tracking-tight text-foreground truncate">
                {influencer.displayName}
              </h2>
              {influencer.isVerified && (
                <BadgeCheck className="h-5 w-5 shrink-0 text-primary" />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {capitalizeWords(influencer?.location?.city)},{" "}
                {capitalizeWords(influencer?.location?.state)}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                <Clock className="h-3.5 w-3.5" />
                {responseLabel}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => onToggleSave?.(influencer._id)}
            aria-label={isSaved ? "Remove bookmark" : "Bookmark creator"}
            className={isSaved ? "border-primary/40 bg-primary/5 text-primary" : ""}
          >
            <Bookmark
              className="h-4 w-4"
              fill={isSaved ? "currentColor" : "none"}
            />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleCopyShareLink}
            aria-label="Copy profile link"
          >
            <Link2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-border bg-background p-3">
        <div>
          <p className="text-[11px] text-muted-foreground">Max Reach</p>
          <p className="text-base font-bold text-foreground tabular-nums">
            {formatFollowers(influencer.maxFollowers)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-muted-foreground">Starting Price</p>
          <p className="text-base font-bold text-foreground tabular-nums">
            {formatINR(influencer.startingPriceINR)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-muted-foreground">Chat Mode</p>
          <p className="text-xs font-semibold text-foreground mt-0.5">
            {influencer?.chatSettings?.mode === "INSTANT"
              ? "Instant Chat"
              : "Unlocks on Accept"}
          </p>
        </div>
      </div>

      {/* Primary CTA */}
      <Button
        type="button"
        className="w-full h-11 text-sm font-semibold"
        onClick={() => setRequestModalOpen(true)}
      >
        <Send className="mr-2 h-4 w-4" />
        Send Promotion Request
      </Button>

      {/* 1-Click Direct Reachout Strip (Only renders shared channels) */}
      {(waUrl ||
        contact.phoneNumber ||
        contact.businessEmail ||
        contact.instagramDmUrl ||
        contact.managerContact) && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Direct Reachout
          </p>
          <div className="flex flex-wrap gap-2">
            {waUrl && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100"
                onClick={() => handleDirectOutreach("WHATSAPP", waUrl)}
              >
                <MessageCircle className="mr-1.5 h-4 w-4" />
                WhatsApp
              </Button>
            )}

            {contact.phoneNumber && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  handleDirectOutreach("PHONE", `tel:${contact.phoneNumber}`)
                }
              >
                <Phone className="mr-1.5 h-4 w-4" />
                Call
              </Button>
            )}

            {contact.businessEmail && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  handleDirectOutreach(
                    "EMAIL",
                    `mailto:${contact.businessEmail}`
                  )
                }
              >
                <Mail className="mr-1.5 h-4 w-4" />
                Email
              </Button>
            )}

            {contact.instagramDmUrl && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  handleDirectOutreach("INSTAGRAM_DM", contact.instagramDmUrl)
                }
              >
                <AtSign className="mr-1.5 h-4 w-4" />
                Instagram DM
              </Button>
            )}

            {contact.managerContact && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  outreachService.logClick({
                    influencerId: influencer._id,
                    channel: "MANAGER",
                    searchQuery,
                  });
                  navigator.clipboard?.writeText(contact.managerContact);
                  toast.success(`Manager contact copied: ${contact.managerContact}`);
                }}
              >
                <UserCheck className="mr-1.5 h-4 w-4" />
                Manager: {contact.managerContact}
              </Button>
            )}
          </div>
        </div>
      )}

      <Separator />

      {/* Bio */}
      <div className="space-y-1.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          About Creator
        </h3>
        <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-line">
          {influencer.bio}
        </p>
      </div>

      {/* Platforms */}
      {influencer.platforms?.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Social Platforms
          </h3>
          <div className="space-y-2">
            {influencer.platforms.map((plat, idx) => (
              <a
                key={`${plat.name}-${idx}`}
                href={plat.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-xs transition-colors hover:border-primary/40 hover:bg-muted/40"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Badge variant="secondary" className="capitalize text-[11px]">
                    {plat.name}
                  </Badge>
                  <span className="truncate font-medium text-foreground">
                    {plat.handle}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-semibold tabular-nums text-foreground">
                    {formatFollowers(plat.followers)}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                </div>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Niches, Modes & Serviceable Cities */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Promotion Modes
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {(influencer.promotionModes || []).map((mode) => (
              <Badge key={mode} variant="outline" className="text-xs">
                {mode === "PHYSICAL_VISIT" ? "Physical Visit" : "Online"}
              </Badge>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Serviceable Cities
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {serviceableList.map((city) => (
              <Badge
                key={city}
                variant="secondary"
                className="text-xs capitalize"
              >
                {city}
              </Badge>
            ))}
          </div>
        </div>
      </div>

      {influencer.niches?.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Niches
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {influencer.niches.map((niche) => (
              <Badge
                key={niche}
                variant="secondary"
                className="rounded-full text-xs capitalize"
              >
                {niche}
              </Badge>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        <MessageSquare className="h-3.5 w-3.5 shrink-0" />
        <span>
          {influencer?.chatSettings?.mode === "INSTANT"
            ? "Instant Chat enabled: message immediately after sending a request."
            : "Accept-gated chat: creator reviews your campaign brief first."}
        </span>
      </div>

      <SendRequestModal
        open={requestModalOpen}
        onOpenChange={setRequestModalOpen}
        influencer={influencer}
      />
    </div>
  );
}
