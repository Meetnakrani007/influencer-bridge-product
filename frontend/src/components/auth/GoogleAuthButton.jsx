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
    <div className="flex w-full items-center justify-center">
      {busy ? (
        <div className="flex h-10 w-[320px] max-w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.06] text-xs font-medium text-slate-200">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
          <span>Signing in with Google...</span>
        </div>
      ) : (
        <div
          className="gsi-button-wrap flex h-[40px] w-fit max-w-full items-center justify-center overflow-hidden rounded-full bg-transparent"
          style={{ colorScheme: "light" }}
        >
          <GoogleLogin
            onSuccess={handleCredential}
            onError={() => toast.error("Google sign-in was cancelled or failed.")}
            theme="filled_black"
            shape="pill"
            size="large"
            width="320"
            text="continue_with"
          />
        </div>
      )}
    </div>
  );
}
