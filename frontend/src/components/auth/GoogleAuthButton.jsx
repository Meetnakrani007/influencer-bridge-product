import { useState } from "react";
import { GoogleLogin } from "@react-oauth/google";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getApiErrorMessage } from "@/utils/formatters";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

export default function GoogleAuthButton({
  role = "business",
  onSuccess,
  onNeedsVerification,
}) {
  const { googleLogin } = useAuth();
  const [busy, setBusy] = useState(false);

  if (!GOOGLE_CLIENT_ID) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-center text-[11px] text-slate-500 dark:border-white/15 dark:bg-white/[0.03] dark:text-slate-400">
        Google Sign-In requires <code className="text-indigo-400">VITE_GOOGLE_CLIENT_ID</code> in <code className="text-indigo-400">frontend/.env</code>.
      </div>
    );
  }

  const handleCredential = async (credentialResponse) => {
    const idToken = credentialResponse?.credential;
    if (!idToken) {
      toast.error("Google did not return a sign-in token.");
      return;
    }

    setBusy(true);
    try {
      const result = await googleLogin({ idToken, role });
      if (result?.requiresEmailVerification) {
        onNeedsVerification?.(result);
        return;
      }
      onSuccess?.(result?.user);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Google sign-in failed."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="relative flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-1.5 backdrop-blur-md dark:border-white/12 dark:bg-white/[0.04]">
        {busy ? (
          <div className="flex h-10 items-center justify-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
            <span>Signing in with Google...</span>
          </div>
        ) : (
          <GoogleLogin
            onSuccess={handleCredential}
            onError={() => toast.error("Google sign-in was cancelled or failed.")}
            theme="filled_black"
            shape="pill"
            size="large"
            width="320"
            text="continue_with"
          />
        )}
      </div>
    </div>
  );
}
