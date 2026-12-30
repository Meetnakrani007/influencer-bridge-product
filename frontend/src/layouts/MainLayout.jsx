import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Bookmark,
  Bot,
  Briefcase,
  ChevronDown,
  ClipboardList,
  Compass,
  CreditCard,
  FileSpreadsheet,
  HelpCircle,
  Home,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Pin,
  PinOff,
  Settings,
  ShieldAlert,
  TrendingUp,
  Users,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";
import { ROLE_LABELS, ROLES } from "@/constants/enums";
import { getInitials } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import FloatingAiBot from "@/components/ai/FloatingAiBot";
import NotificationPopover from "@/components/notifications/NotificationPopover";
import StrikePopupModal from "@/components/moderation/StrikePopupModal";

const PAGE_TITLES = [
  { match: (p) => p === "/", title: "Home" },
  { match: (p) => p.startsWith("/explore"), title: "Explore Creators" },
  {
    match: (p) => p.startsWith("/bot") || p.startsWith("/ai-chat"),
    title: "BridgeBot",
  },
  {
    match: (p) => p.startsWith("/creators/") || p.startsWith("/influencers/"),
    title: "Creator Profile",
  },
  { match: (p) => p.startsWith("/saved"), title: "Saved Creators" },
  { match: (p) => p.startsWith("/collaborations"), title: "Collaborations" },
  { match: (p) => p.startsWith("/messages"), title: "Messages" },
  { match: (p) => p.startsWith("/notifications"), title: "Notifications" },
  { match: (p) => p.startsWith("/profile"), title: "Profile Settings" },
  { match: (p) => p.startsWith("/faq"), title: "Help & FAQs" },
  { match: (p) => p.startsWith("/terms"), title: "Terms & Conditions" },
  { match: (p) => p.startsWith("/privacy"), title: "Privacy Policy" },
  { match: (p) => p.startsWith("/refund-policy"), title: "Refund Policy" },
  { match: (p) => p.startsWith("/contact"), title: "Contact Us" },
  { match: (p) => p.startsWith("/insights"), title: "Insights & Notes" },
  { match: (p) => p.startsWith("/subscription"), title: "Subscription" },
  { match: (p) => p === "/influencer/dashboard", title: "Insights & Notes" },
  { match: (p) => p === "/influencer/requests", title: "Incoming Requests" },
  { match: (p) => p === "/influencer/profile", title: "Edit Creator Profile" },
  { match: (p) => p === "/admin", title: "Admin Overview" },
  { match: (p) => p === "/admin/logs", title: "Creator Logs" },
  { match: (p) => p === "/admin/influencers", title: "Manage Creators" },
  { match: (p) => p === "/admin/import", title: "Bulk CSV Import" },
  { match: (p) => p === "/admin/moderation", title: "Moderation Logs" },
];

function SidebarNavItem({
  to,
  icon: Icon,
  label,
  expanded,
  badgeCount,
  badgeTone = "indigo",
  onlineDot = false,
  locked = false,
  end = false,
  activeMatch,
  onClick,
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      aria-label={label}
      className={({ isActive }) => {
        const active = activeMatch !== undefined ? activeMatch : isActive;
        return cn(
          "group relative flex h-10 items-center gap-3 overflow-hidden whitespace-nowrap rounded-xl px-3 text-sm font-medium transition-none",
          !expanded && "justify-center px-0",
          active
            ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-2xs"
            : "text-muted-foreground hover:bg-muted/70 hover:text-foreground hover:transition-colors"
        );
      }}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" />
      {expanded && (
        <>
          <span className="flex-1 truncate whitespace-nowrap">{label}</span>
          {locked ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-medium text-amber-400">
              <Lock className="h-2.5 w-2.5" />
              Locked
            </span>
          ) : (
            onlineDot && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-medium text-emerald-500 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Live
              </span>
            )
          )}
          {badgeCount > 0 && (
            <span
              className={cn(
                "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums text-white",
                badgeTone === "red" ? "bg-red-500" : "bg-primary"
              )}
            >
              {badgeCount > 99 ? "99+" : badgeCount}
            </span>
          )}
        </>
      )}
      {!expanded && badgeCount > 0 && (
        <span
          className={cn(
            "absolute right-2.5 top-2 h-2 w-2 rounded-full",
            badgeTone === "red" ? "bg-red-500" : "bg-primary"
          )}
        />
      )}
      {!expanded && locked && (
        <span className="absolute right-2.5 top-2 h-2 w-2 rounded-full bg-amber-400 ring-2 ring-sidebar" />
      )}
      {!expanded && !locked && onlineDot && (
        <span className="absolute right-2.5 top-2 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-sidebar" />
      )}
    </NavLink>
  );
}

function SidebarContent({
  expanded = true,
  pinned = false,
  onTogglePin,
  showPinButton = false,
  onNavigate,
}) {
  const { user, isAuthenticated, isSubscriptionLocked, logout } = useAuth();
  const { unreadNotificationCount, unreadMessageCount } = useSocket();
  const navigate = useNavigate();

  const roleLabel = ROLE_LABELS[user?.role] || user?.role || "Member";

  const handleLogout = async () => {
    await logout();
    onNavigate?.();
    navigate("/");
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Brand Header */}
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b border-sidebar-border px-3.5",
          expanded ? "justify-between" : "justify-center px-0"
        )}
      >
        <Link
          to="/"
          onClick={onNavigate}
          className="flex min-w-0 items-center"
        >
          <BrandLogo size="md" showWordmark={expanded} />
        </Link>

        {showPinButton && expanded && (
          <button
            type="button"
            onClick={onTogglePin}
            aria-label={pinned ? "Unpin sidebar" : "Pin sidebar open"}
            className={cn(
              "inline-flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors",
              pinned
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {pinned ? (
              <PinOff className="h-3.5 w-3.5" />
            ) : (
              <Pin className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-6">
        <div className="space-y-1">
          {expanded && (
            <p className="whitespace-nowrap px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {user?.role === ROLES.ADMIN
                ? "Admin Portal"
                : user?.role === ROLES.INFLUENCER
                ? "Creator Studio"
                : "Discover"}
            </p>
          )}
          <div className="space-y-1">
            {(!isAuthenticated || user?.role === ROLES.BUSINESS) && (
              <>
                <SidebarNavItem
                  to="/"
                  end
                  icon={Home}
                  label="Home"
                  expanded={expanded}
                  onClick={onNavigate}
                />
                <SidebarNavItem
                  to="/explore"
                  icon={Compass}
                  label="Explore Creators"
                  expanded={expanded}
                  onClick={onNavigate}
                />
              </>
            )}

            {!isAuthenticated && (
              <SidebarNavItem
                to="/join"
                icon={CreditCard}
                label="Pricing"
                expanded={expanded}
                onClick={onNavigate}
              />
            )}

            <SidebarNavItem
              to="/bot"
              icon={Bot}
              label="BridgeBot"
              onlineDot={
                !(user?.role === ROLES.INFLUENCER && isSubscriptionLocked)
              }
              locked={user?.role === ROLES.INFLUENCER && isSubscriptionLocked}
              expanded={expanded}
              onClick={onNavigate}
            />

            {user?.role !== ROLES.ADMIN && (
              <SidebarNavItem
                to="/faq"
                icon={HelpCircle}
                label="FAQ"
                expanded={expanded}
                onClick={onNavigate}
              />
            )}
          </div>
        </div>

        {/* Role-Aware Workspace Section */}
        <div className="space-y-1">
          {expanded && (
            <p className="whitespace-nowrap px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {user?.role === ROLES.ADMIN
                ? "Controls"
                : user?.role === ROLES.INFLUENCER
                ? "Manage"
                : "Workspace"}
            </p>
          )}

          {isAuthenticated ? (
            <div className="space-y-1">
              {user?.role === ROLES.BUSINESS && (
                <>
                  <SidebarNavItem
                    to="/saved"
                    icon={Bookmark}
                    label="Saved"
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                  <SidebarNavItem
                    to="/collaborations"
                    icon={Briefcase}
                    label="Collaborations"
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                  <SidebarNavItem
                    to="/messages"
                    icon={MessageSquare}
                    label="Messages"
                    badgeCount={unreadMessageCount}
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                  <SidebarNavItem
                    to="/notifications"
                    icon={Bell}
                    label="Notifications"
                    badgeCount={unreadNotificationCount}
                    badgeTone="red"
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                </>
              )}

              {user?.role === ROLES.INFLUENCER && (
                <>
                  <SidebarNavItem
                    to="/insights"
                    icon={TrendingUp}
                    label="Insights & Notes"
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                  <SidebarNavItem
                    to="/influencer/requests"
                    icon={Inbox}
                    label="Incoming Requests"
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                  <SidebarNavItem
                    to="/messages"
                    icon={MessageSquare}
                    label="Messages"
                    badgeCount={unreadMessageCount}
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                  <SidebarNavItem
                    to="/notifications"
                    icon={Bell}
                    label="Notifications"
                    badgeCount={unreadNotificationCount}
                    badgeTone="red"
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                  <SidebarNavItem
                    to="/subscription/activate"
                    icon={CreditCard}
                    label="Subscription"
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                </>
              )}

              {user?.role === ROLES.ADMIN && (
                <>
                  <SidebarNavItem
                    to="/admin"
                    end
                    icon={LayoutDashboard}
                    label="Admin Dashboard"
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                  <SidebarNavItem
                    to="/admin/logs"
                    icon={ClipboardList}
                    label="Creator Logs"
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                  <SidebarNavItem
                    to="/admin/influencers"
                    icon={Users}
                    label="Manage Creators"
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                  <SidebarNavItem
                    to="/admin/import"
                    icon={FileSpreadsheet}
                    label="Bulk CSV Import"
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                  <SidebarNavItem
                    to="/admin/moderation"
                    icon={ShieldAlert}
                    label="Moderation Logs"
                    expanded={expanded}
                    onClick={onNavigate}
                  />
                </>
              )}
            </div>
          ) : expanded ? (
            <Link
              to="/login"
              onClick={onNavigate}
              className="flex items-start gap-2.5 rounded-xl border border-dashed border-border bg-inset/60 p-3 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
            >
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="leading-relaxed">
                Log in to unlock Collaborations, Messages & Notifications.
              </span>
            </Link>
          ) : (
            <SidebarNavItem
              to="/login"
              icon={Lock}
              label="Log in"
              expanded={false}
              onClick={onNavigate}
            />
          )}
        </div>
      </div>

      {/* Footer Area */}
      <div className="shrink-0 space-y-2.5 border-t border-sidebar-border p-3">
        {!isAuthenticated ? (
          expanded ? (
            <div className="space-y-2 pt-1">
              <Link
                to="/register?role=influencer"
                onClick={onNavigate}
                className="block rounded-xl border border-primary/25 bg-gradient-to-br from-indigo-500/12 to-violet-500/10 p-3 transition-colors hover:border-primary/45"
              >
                <p className="whitespace-nowrap text-xs font-semibold text-foreground">
                  Join as Creator
                </p>
                <p className="mt-0.5 whitespace-nowrap text-[11px] text-muted-foreground">
                  ₹999/month verified listing
                </p>
              </Link>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/login"
                  onClick={onNavigate}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Log In
                </Link>
                <Link
                  to="/register"
                  onClick={onNavigate}
                  className={buttonVariants({ variant: "primary", size: "sm" })}
                >
                  Sign Up
                </Link>
              </div>
            </div>
          ) : null
        ) : !expanded ? (
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Log out"
            className="mx-auto flex size-9 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
          >
            <LogOut className="h-4 w-4" />
          </button>
        ) : (
          <div className="space-y-2.5 rounded-xl border border-border bg-inset p-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar className="h-9 w-9 shrink-0 border border-border">
                <AvatarImage src={user?.avatarUrl || undefined} alt={user?.name} />
                <AvatarFallback className="bg-primary/15 text-xs font-bold text-primary">
                  {getInitials(user?.name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-foreground">
                  {user?.name}
                </p>
                <Badge variant="secondary" className="mt-0.5 h-4 px-1.5 text-[10px]">
                  {roleLabel}
                </Badge>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log out
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function MainLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isExpanded = pinned || hovered;
  const roleLabel = ROLE_LABELS[user?.role] || user?.role || "Member";

  const isFullHeightChatRoute =
    pathname.startsWith("/messages") ||
    pathname.startsWith("/bot") ||
    pathname.startsWith("/ai-chat");

  const handleTopLogout = async () => {
    await logout();
    navigate("/");
  };

  const pageTitle =
    PAGE_TITLES.find((item) => item.match(pathname))?.title ||
    "InfluencerBridge";

  useEffect(() => {
    document.title =
      pageTitle === "InfluencerBridge"
        ? "InfluencerBridge — Creator Discovery Marketplace"
        : `${pageTitle} | InfluencerBridge`;
  }, [pageTitle]);

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {/* True Side-by-Side Push Hover Sidebar (Desktop `lg:`+) */}
      <aside
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={cn(
          "hidden lg:flex lg:flex-col sticky top-0 h-screen shrink-0 overflow-hidden border-r border-sidebar-border bg-sidebar z-30 transition-none",
          isExpanded ? "w-64" : "w-[72px]"
        )}
      >
        <SidebarContent
          expanded={isExpanded}
          pinned={pinned}
          showPinButton
          onTogglePin={() => setPinned((prev) => !prev)}
        />
      </aside>

      {/* Mobile / Tablet Slide-Out Sidebar Sheet */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          className="border-sidebar-border bg-sidebar p-0"
          showCloseButton={false}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation Menu</SheetTitle>
          </SheetHeader>
          <SidebarContent
            expanded
            onNavigate={() => setMobileOpen(false)}
          />
        </SheetContent>
      </Sheet>

      {/* Main Workspace Glides Smoothly Side-by-Side (zero clipping) */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Slim Frosted-Glass Sticky Top Navbar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/75 px-4 backdrop-blur-xl sm:px-6 dark:border-white/[0.08] dark:bg-[#0B0E20]/70 dark:shadow-[inset_0_-1px_0_rgba(255,255,255,0.03)]">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/[0.08]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h2 className="truncate font-heading text-sm font-semibold tracking-tight text-foreground sm:text-base">
              {pageTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <>
                {/* Glassy Logged-In Role Pill (Left of Bell Icon) */}
                <span
                  className={cn(
                    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold tracking-wide backdrop-blur-xl select-none",
                    "shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]",
                    user?.role === ROLES.ADMIN
                      ? "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:border-amber-400/30 dark:bg-gradient-to-b dark:from-amber-400/[0.16] dark:to-amber-500/[0.06] dark:text-amber-200 dark:shadow-[0_4px_14px_rgba(245,158,11,0.18),inset_0_1px_0_rgba(255,255,255,0.24)]"
                      : user?.role === ROLES.INFLUENCER
                      ? "border-indigo-500/35 bg-indigo-500/12 text-indigo-700 dark:border-indigo-400/35 dark:bg-gradient-to-b dark:from-indigo-400/[0.18] dark:to-violet-500/[0.08] dark:text-indigo-200 dark:shadow-[0_4px_14px_rgba(99,102,241,0.22),inset_0_1px_0_rgba(255,255,255,0.24)]"
                      : "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/30 dark:bg-gradient-to-b dark:from-emerald-400/[0.16] dark:to-emerald-500/[0.06] dark:text-emerald-200 dark:shadow-[0_4px_14px_rgba(16,185,129,0.18),inset_0_1px_0_rgba(255,255,255,0.24)]"
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      user?.role === ROLES.ADMIN
                        ? "bg-amber-500 dark:bg-amber-400"
                        : user?.role === ROLES.INFLUENCER
                        ? "bg-indigo-500 dark:bg-indigo-400"
                        : "bg-emerald-500 dark:bg-emerald-400"
                    )}
                  />
                  <span>{roleLabel}</span>
                </span>

                <NotificationPopover />

                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label="Account menu"
                    className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200/80 bg-white/70 pl-1.5 pr-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/[0.08]"
                  >
                    <Avatar className="h-6 w-6 border border-border">
                      <AvatarImage
                        src={user?.avatarUrl || undefined}
                        alt={user?.name}
                      />
                      <AvatarFallback className="bg-primary/15 text-[10px] font-bold text-primary">
                        {getInitials(user?.name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden max-w-[110px] truncate sm:inline">
                      {user?.name}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                  </DropdownMenuTrigger>

                  <DropdownMenuContent
                    align="end"
                    sideOffset={8}
                    className="w-56 rounded-xl border border-slate-200/80 bg-white/90 p-1.5 shadow-xl shadow-slate-900/10 backdrop-blur-xl dark:border-white/10 dark:bg-[#111528]/90 dark:shadow-2xl dark:shadow-black/50"
                  >
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="px-2.5 py-2 space-y-1">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {user?.name}
                        </p>
                        <p className="truncate text-[11px] font-normal text-muted-foreground">
                          {user?.email}
                        </p>
                        <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                          {roleLabel}
                        </Badge>
                      </DropdownMenuLabel>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => navigate("/profile")}
                      className="cursor-pointer rounded-lg px-2.5 py-2 text-xs font-medium"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Profile Settings
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={handleTopLogout}
                      className="cursor-pointer rounded-lg px-2.5 py-2 text-xs font-medium"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Log Out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <button
                  type="button"
                  onClick={handleTopLogout}
                  aria-label="Log out"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/70 px-3 text-xs font-semibold text-muted-foreground transition-colors hover:border-destructive/35 hover:bg-destructive/10 hover:text-destructive dark:border-white/10 dark:bg-white/[0.04]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Log Out</span>
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2.5">
                <Link
                  to="/login"
                  className="inline-flex h-9 items-center justify-center rounded-xl border border-border bg-card/80 px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
                >
                  Log In
                </Link>
                <Link
                  to="/register"
                  className={buttonVariants({ variant: "primary", size: "default" })}
                >
                  Sign Up Free
                </Link>
              </div>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main
          className={cn(
            "min-w-0 flex-1",
            isFullHeightChatRoute &&
              "h-[calc(100vh-3.5rem)] max-h-[calc(100vh-3.5rem)] overflow-hidden"
          )}
        >
          <Outlet />
        </main>
      </div>

      {/* Global Glassy Draggable BridgeBot */}
      <FloatingAiBot />

      {/* Global Real-Time 3-Strike Moderation Popup */}
      <StrikePopupModal />
    </div>
  );
}
