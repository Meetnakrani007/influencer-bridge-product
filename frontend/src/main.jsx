import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { AuthProvider } from "@/context/AuthContext";
import { BridgeBotProvider } from "@/context/BridgeBotContext";
import { SocketProvider } from "@/context/SocketContext";
import ErrorBoundary from "@/components/common/ErrorBoundary";
import "./index.css";
import App from "./App.jsx";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <ErrorBoundary>
        <AuthProvider>
          <BridgeBotProvider>
            <SocketProvider>
              <App />
            </SocketProvider>
          </BridgeBotProvider>
        </AuthProvider>
      </ErrorBoundary>
    </GoogleOAuthProvider>
  </StrictMode>
);
