import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Ban, Clock, ShieldAlert } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";
import { tokenStorage } from "@/services/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function formatUnlockTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StrikePopupModal() {
  const { user, setUserData, logout } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();

  const [strike, setStrike] = useState(null);

  const handleIncomingStrike = (payload) => {
    if (!payload) return;
    setStrike(payload);

    if (payload.action === "PERMANENT_BAN") {
      // Clear local tokens immediately so banned users cannot keep interacting
      tokenStorage.clear();
      return;
    }

    if (user) {
      setUserData({
        ...user,
        strikeCount: payload.strikeCount ?? user.strikeCount,
        moderationStrikes: payload.strikeCount ?? user.moderationStrikes,
        chatTimeoutUntil: payload.timeoutUntil || user.chatTimeoutUntil,
        isChatSuspended: false,
      });
    }
  };

  useEffect(() => {
    if (!socket) return;
    const onSocketStrike = (payload) => handleIncomingStrike(payload);
    socket.on("moderation:strike", onSocketStrike);
    return () => {
      socket.off("moderation:strike", onSocketStrike);
    };
  });

  useEffect(() => {
    const onCustomStrike = (event) => {
      if (event?.detail) {
        handleIncomingStrike(event.detail);
      }
    };
    window.addEventListener("ib:moderation-strike", onCustomStrike);
    return () => {
      window.removeEventListener("ib:moderation-strike", onCustomStrike);
    };
  });

  const isBan = strike?.action === "PERMANENT_BAN" || (strike?.strikeCount || 0) >= 3;
  const isStrike2 = !isBan && strike?.strikeCount === 2;

  const handleClose = async () => {
    if (isBan) {
      setStrike(null);
      await logout().catch(() => {});
      tokenStorage.clear();
      navigate("/login", { replace: true });
      return;
    }
    setStrike(null);
  };

  if (!strike) return null;

  return (
    <Dialog
      open={Boolean(strike)}
      onOpenChange={(next) => {
        if (!next && !isBan) {
          setStrike(null);
        }
      }}
    >
      <DialogContent
        className="sm:max-w-md"
        showCloseButton={!isBan}
      >
        <DialogHeader>
          <div
            className={`mb-2 flex size-12 items-center justify-center rounded-2xl ${
              isBan
                ? "bg-red-500/20 text-red-500"
                : isStrike2
                ? "bg-orange-500/20 text-orange-400"
                : "bg-amber-500/20 text-amber-400"
            }`}
          >
            {isBan ? (
              <Ban className="h-6 w-6" />
            ) : isStrike2 ? (
              <AlertTriangle className="h-6 w-6" />
            ) : (
              <ShieldAlert className="h-6 w-6" />
            )}
          </div>
          <DialogTitle
            className={
              isBan
                ? "text-red-500 dark:text-red-400"
                : isStrike2
                ? "text-orange-500 dark:text-orange-300"
                : "text-amber-500 dark:text-amber-300"
            }
          >
            {strike.title || `Strike ${strike.strikeCount}/3`}
          </DialogTitle>
          <DialogDescription className="text-text-secondary leading-relaxed">
            {strike.message}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-xs">
          {strike.reason && (
            <div className="rounded-xl border border-border bg-inset p-3">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Violation Reason
              </p>
              <p className="mt-1 font-medium text-foreground">{strike.reason}</p>
            </div>
          )}

          {!isBan && strike.timeoutUntil && (
            <div className="flex items-center gap-2 rounded-xl border border-border bg-inset px-3 py-2.5 text-text-secondary">
              <Clock className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                All chats unlock automatically at{" "}
                <strong className="text-foreground">
                  {formatUnlockTime(strike.timeoutUntil)}
                </strong>
                .
              </span>
            </div>
          )}

          {isStrike2 && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/12 p-3 text-red-500 dark:text-red-300">
              <p className="font-semibold">
                Final Warning: One more strike (Strike 3) will permanently ban
                your account forever, and your email &amp; phone number will be
                blocked from registering again.
              </p>
            </div>
          )}

          {isBan && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/12 p-3 text-red-500 dark:text-red-300">
              <p className="font-medium">
                This email address and phone number are now permanently blocked
                from InfluencerBridge.
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant={isBan ? "destructive" : "primary"}
            className="w-full sm:w-auto"
            onClick={handleClose}
          >
            {isBan ? "Sign Out" : "I Understand"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
