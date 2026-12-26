import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  Camera,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  ShieldOff,
  Trash2,
  User,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { authService } from "@/services/auth.service";
import { ROLE_LABELS } from "@/constants/enums";
import { getApiErrorMessage, getInitials } from "@/utils/formatters";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import PhoneInput from "@/components/common/PhoneInput";
import { FadeUp } from "@/components/common/MotionPrimitives";

function compressImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function downloadBackupCodes(codes, email) {
  const content = [
    "InfluencerBridge — Two-Factor Backup Codes",
    `Account: ${email || ""}`,
    `Generated: ${new Date().toLocaleString()}`,
    "",
    "Each code can be used ONCE if you lose your authenticator app:",
    ...codes.map((c, idx) => `${idx + 1}. ${c}`),
  ].join("\n");
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "influencerbridge-backup-codes.txt";
  a.click();
  URL.revokeObjectURL(url);
}

export default function ProfileSettingsPage() {
  const { user, setUserData, setSession } = useAuth();
  const fileInputRef = useRef(null);

  // Account Details
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || "");
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);

  // 2FA Setup Modal
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupLoading, setSetupLoading] = useState(false);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState("");
  const [manualKey, setManualKey] = useState("");
  const [setupCode, setSetupCode] = useState("");
  const [verifyingSetup, setVerifyingSetup] = useState(false);
  const [backupCodes, setBackupCodes] = useState([]);

  // Disable / Regenerate Modals
  const [disableOpen, setDisableOpen] = useState(false);
  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [disableBusy, setDisableBusy] = useState(false);

  const [regenOpen, setRegenOpen] = useState(false);
  const [regenCode, setRegenCode] = useState("");
  const [regenBusy, setRegenBusy] = useState(false);

  // Change Password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPw, setChangingPw] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name || "");
    setPhone(user.phone || "");
    setAvatarUrl(user.avatarUrl || "");
  }, [user]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      toast.error("Please select a PNG, JPG, or WebP image.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Image must be smaller than 8MB.");
      return;
    }
    setProcessingPhoto(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setAvatarUrl(compressed);
      toast.success("Photo ready — click Save Changes to apply.");
    } catch (err) {
      toast.error(err.message || "Could not process image.");
    } finally {
      setProcessingPhoto(false);
      e.target.value = "";
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error("Full name must be at least 2 characters.");
      return;
    }
    if (phone.trim().length < 8) {
      toast.error("Please enter a valid phone number.");
      return;
    }
    setSaving(true);
    try {
      const data = await authService.updateMe({
        name: name.trim(),
        phone: phone.trim(),
        avatarUrl: avatarUrl || null,
      });
      if (data?.user) setUserData(data.user);
      toast.success("Profile settings saved!");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not update profile settings."));
    } finally {
      setSaving(false);
    }
  };

  const handleStart2FASetup = async () => {
    setSetupOpen(true);
    setSetupLoading(true);
    setBackupCodes([]);
    setSetupCode("");
    try {
      const data = await authService.setup2FA();
      setQrCodeDataUrl(data.qrCodeDataUrl);
      setManualKey(data.manualEntryKey);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not start 2FA setup."));
      setSetupOpen(false);
    } finally {
      setSetupLoading(false);
    }
  };

  const handleVerifySetup = async (e) => {
    e.preventDefault();
    setVerifyingSetup(true);
    try {
      const data = await authService.verifySetup2FA(setupCode.trim());
      setBackupCodes(data.backupCodes || []);
      if (data?.user) setUserData(data.user);
      toast.success("Google Authenticator enabled! Save your backup codes.");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Invalid 6-digit code."));
    } finally {
      setVerifyingSetup(false);
    }
  };

  const handleDisable2FA = async (e) => {
    e.preventDefault();
    setDisableBusy(true);
    try {
      const data = await authService.disable2FA({
        password: disablePassword,
        code: disableCode.trim(),
        isBackupCode: /[A-Za-z]/.test(disableCode),
      });
      if (data?.user) setUserData(data.user);
      setDisableOpen(false);
      setDisablePassword("");
      setDisableCode("");
      toast.success("Two-factor authentication disabled.");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not disable 2FA."));
    } finally {
      setDisableBusy(false);
    }
  };

  const handleRegenCodes = async (e) => {
    e.preventDefault();
    setRegenBusy(true);
    try {
      const data = await authService.regenerateBackupCodes(regenCode.trim());
      setBackupCodes(data.backupCodes || []);
      setRegenOpen(false);
      setRegenCode("");
      setSetupOpen(true);
      toast.success("Fresh backup codes generated!");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not regenerate codes."));
    } finally {
      setRegenBusy(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }
    setChangingPw(true);
    try {
      const data = await authService.changePassword({
        currentPassword,
        newPassword,
      });
      if (data?.accessToken && data?.user) {
        setSession(data);
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated successfully!");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not update password."));
    } finally {
      setChangingPw(false);
    }
  };

  const roleLabel = ROLE_LABELS[user?.role] || user?.role || "Member";

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 space-y-6">
      <FadeUp className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Profile &amp; Security Settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Update your display profile, Google Authenticator 2FA, and password.
        </p>
      </FadeUp>

      {/* Card 1: Account Details */}
      <form
        onSubmit={handleSave}
        className="space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-7"
      >
        <div className="flex flex-col items-start gap-5 border-b border-border pb-6 sm:flex-row sm:items-center">
          <div className="rounded-full bg-gradient-to-br from-indigo-500/70 via-violet-500/50 to-emerald-500/50 p-[3px] shrink-0">
            <Avatar className="h-20 w-20 border-2 border-card">
              <AvatarImage src={avatarUrl || undefined} alt={name || "Profile"} />
              <AvatarFallback className="bg-inset font-heading text-2xl font-bold text-primary">
                {getInitials(name || user?.name)}
              </AvatarFallback>
            </Avatar>
          </div>

          <div className="space-y-2.5">
            <div>
              <h2 className="font-heading text-sm font-semibold text-foreground">
                Profile Photo
              </h2>
              <p className="text-xs text-muted-foreground">
                Square-cropped &amp; compressed automatically (256×256 JPEG).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleFileChange}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={processingPhoto}
                onClick={() => fileInputRef.current?.click()}
              >
                {processingPhoto ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                {avatarUrl ? "Change Photo" : "Upload Photo"}
              </Button>

              {avatarUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAvatarUrl("")}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove Photo
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="profile-name">Full Name</Label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="profile-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className="pl-10"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-phone">Phone Number</Label>
            <PhoneInput
              id="profile-phone"
              value={phone}
              onChange={setPhone}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="profile-email">Email Address</Label>
              <Input
                id="profile-email"
                value={user?.email || ""}
                readOnly
                disabled
                className="bg-inset text-muted-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Account Role</Label>
              <div className="flex h-10 items-center rounded-xl border border-border bg-inset px-3.5">
                <Badge variant="secondary">{roleLabel}</Badge>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-border pt-5">
          <Button type="submit" variant="primary" size="lg" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save Changes
              </>
            )}
          </Button>
        </div>
      </form>

      {/* Card 2: Google Authenticator (2FA) */}
      <section className="space-y-4 rounded-2xl border border-border bg-card p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <h2 className="font-heading text-lg font-semibold text-foreground">
                Google Authenticator (2FA)
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Protect your account with a 6-digit app code on every sign in.
            </p>
          </div>
          <Badge variant={user?.twoFactorEnabled ? "success" : "secondary"}>
            {user?.twoFactorEnabled ? "Enabled" : "Not Enabled"}
          </Badge>
        </div>

        {user?.twoFactorEnabled ? (
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRegenOpen(true)}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Regenerate Backup Codes
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setDisableOpen(true)}
            >
              <ShieldOff className="h-3.5 w-3.5" />
              Disable 2FA
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="primary"
            size="default"
            onClick={handleStart2FASetup}
          >
            <KeyRound className="h-4 w-4" />
            Set Up Google Authenticator
          </Button>
        )}
      </section>

      {/* Card 3: Change Password */}
      <form
        onSubmit={handleChangePassword}
        className="space-y-4 rounded-2xl border border-border bg-card p-6 sm:p-7"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-primary" />
            <h2 className="font-heading text-lg font-semibold text-foreground">
              Change Password
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswords((p) => !p)}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {showPasswords ? (
              <>
                <EyeOff className="h-3.5 w-3.5" /> Hide
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" /> Show
              </>
            )}
          </button>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="cp-current" className="text-xs font-medium">
              Current Password
            </Label>
            <Input
              id="cp-current"
              type={showPasswords ? "text" : "password"}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cp-new" className="text-xs font-medium">
                New Password (min 8 chars)
              </Label>
              <Input
                id="cp-new"
                type={showPasswords ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cp-confirm" className="text-xs font-medium">
                Confirm New Password
              </Label>
              <Input
                id="cp-confirm"
                type={showPasswords ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <Button type="submit" variant="outline" disabled={changingPw}>
            {changingPw && <Loader2 className="h-4 w-4 animate-spin" />}
            Update Password
          </Button>
        </div>
      </form>

      {/* Setup 2FA / Backup Codes Modal */}
      <Dialog
        open={setupOpen}
        onOpenChange={(next) => {
          setSetupOpen(next);
          if (!next) {
            setQrCodeDataUrl("");
            setManualKey("");
            setSetupCode("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {backupCodes.length > 0
                ? "Save Your Backup Codes"
                : "Set Up Google Authenticator"}
            </DialogTitle>
            <DialogDescription>
              {backupCodes.length > 0
                ? "Each single-use code lets you sign in if you lose your phone. These are shown only once."
                : "Scan this QR code with Google Authenticator or enter the key manually."}
            </DialogDescription>
          </DialogHeader>

          {setupLoading ? (
            <div className="flex items-center justify-center py-10 text-xs text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
              Generating QR code...
            </div>
          ) : backupCodes.length > 0 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-inset p-4 font-mono text-sm font-bold text-foreground tabular-nums">
                {backupCodes.map((c) => (
                  <div key={c} className="rounded-lg bg-card px-2.5 py-1.5 text-center">
                    {c}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard?.writeText(backupCodes.join("\n"));
                    toast.success("All backup codes copied!");
                  }}
                >
                  <Copy className="h-4 w-4" />
                  Copy All
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => downloadBackupCodes(backupCodes, user?.email)}
                >
                  <Download className="h-4 w-4" />
                  Download .txt
                </Button>
              </div>
              <DialogFooter>
                <Button
                  variant="primary"
                  onClick={() => {
                    setBackupCodes([]);
                    setSetupOpen(false);
                  }}
                >
                  I Saved My Codes
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={handleVerifySetup} className="space-y-4">
              {qrCodeDataUrl && (
                <div className="mx-auto w-fit rounded-xl bg-white p-3 shadow-sm">
                  <img
                    src={qrCodeDataUrl}
                    alt="Google Authenticator QR Code"
                    className="h-44 w-44"
                  />
                </div>
              )}

              {manualKey && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-inset px-3 py-2 text-xs">
                  <span className="truncate font-mono text-foreground">{manualKey}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(manualKey);
                      toast.success("Secret key copied!");
                    }}
                    className="shrink-0 text-primary hover:underline"
                  >
                    Copy
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="totp-verify" className="text-xs font-medium">
                  Enter 6-digit code from the app
                </Label>
                <Input
                  id="totp-verify"
                  value={setupCode}
                  onChange={(e) =>
                    setSetupCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  className="text-center font-heading text-lg font-bold tracking-[0.25em] tabular-nums"
                  required
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSetupOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={verifyingSetup || setupCode.length !== 6}
                >
                  {verifyingSetup && <Loader2 className="h-4 w-4 animate-spin" />}
                  Verify &amp; Enable
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Disable 2FA Modal */}
      <Dialog open={disableOpen} onOpenChange={setDisableOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Disable Two-Factor Authentication</DialogTitle>
            <DialogDescription>
              Confirm your current password and a 6-digit authenticator code (or
              backup code).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDisable2FA} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Current Password</Label>
              <Input
                type="password"
                value={disablePassword}
                onChange={(e) => setDisablePassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">
                Authenticator or Backup Code
              </Label>
              <Input
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
                placeholder="123456 or XXXX-XXXX"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDisableOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={disableBusy}>
                {disableBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Disable 2FA
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Regenerate Backup Codes Modal */}
      <Dialog open={regenOpen} onOpenChange={setRegenOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Regenerate Backup Codes</DialogTitle>
            <DialogDescription>
              Enter your current 6-digit authenticator code to replace all old
              backup codes with 8 fresh ones.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRegenCodes} className="space-y-4">
            <Input
              value={regenCode}
              onChange={(e) =>
                setRegenCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              className="text-center font-heading text-lg font-bold tracking-[0.25em] tabular-nums"
              required
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRegenOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={regenBusy || regenCode.length !== 6}
              >
                {regenBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Generate Fresh Codes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
