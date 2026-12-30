import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import MainLayout from "@/layouts/MainLayout";
import AuthLayout from "@/layouts/AuthLayout";
import ProtectedRoute from "@/routes/ProtectedRoute";
import RoleRoute from "@/routes/RoleRoute";
import GuestOrBusinessRoute from "@/routes/GuestOrBusinessRoute";
import HomePage from "@/pages/public/HomePage";
import ExplorePage from "@/pages/public/ExplorePage";
import BotChatPage from "@/pages/public/BotChatPage";
import CreatorProfilePage from "@/pages/public/CreatorProfilePage";
import FaqPage from "@/pages/public/FaqPage";
import LoginPage from "@/pages/public/LoginPage";
import JoinPage from "@/pages/public/JoinPage";
import RegisterUserPage from "@/pages/public/RegisterUserPage";
import VerifyEmailSentPage from "@/pages/public/VerifyEmailSentPage";
import VerifyEmailPage from "@/pages/public/VerifyEmailPage";
import ForgotPasswordPage from "@/pages/public/ForgotPasswordPage";
import NotFoundPage from "@/pages/public/NotFoundPage";
import TermsPage from "@/pages/legal/TermsPage";
import PrivacyPage from "@/pages/legal/PrivacyPage";
import RefundPolicyPage from "@/pages/legal/RefundPolicyPage";
import ContactPage from "@/pages/legal/ContactPage";
import CollaborationsPage from "@/pages/business/CollaborationsPage";
import SavedCreatorsPage from "@/pages/business/SavedCreatorsPage";
import MessagesPage from "@/pages/business/MessagesPage";
import NotificationsPage from "@/pages/business/NotificationsPage";
import ProfileSettingsPage from "@/pages/common/ProfileSettingsPage";
import InfluencerRegisterPage from "@/pages/influencer/InfluencerRegisterPage";
import InfluencerRequestsPage from "@/pages/influencer/InfluencerRequestsPage";
import InfluencerProfileEditPage from "@/pages/influencer/InfluencerProfileEditPage";
import SubscriptionPage from "@/pages/influencer/SubscriptionPage";
import InsightsPage from "@/pages/influencer/InsightsPage";
import AdminDashboardPage from "@/pages/admin/AdminDashboardPage";
import AdminCreatorLogsPage from "@/pages/admin/AdminCreatorLogsPage";
import AdminInfluencersPage from "@/pages/admin/AdminInfluencersPage";
import AdminCsvImportPage from "@/pages/admin/AdminCsvImportPage";
import AdminModerationPage from "@/pages/admin/AdminModerationPage";

function ThemedToaster() {
  return (
    <Toaster
      position="top-right"
      containerStyle={{ top: 68 }}
      toastOptions={{
        duration: 3500,
        style: {
          background: "#111827",
          color: "#F8FAFC",
          fontSize: "13px",
          borderRadius: "12px",
          border: "1px solid rgba(255,255,255,0.1)",
          boxShadow: "0 12px 32px -8px rgba(0,0,0,0.6)",
        },
      }}
    />
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Minimal Centered Auth Shell */}
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route path="/register" element={<RegisterUserPage />} />
          <Route path="/verify-email-sent" element={<VerifyEmailSentPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route
            path="/influencer/register"
            element={<InfluencerRegisterPage />}
          />
        </Route>

        {/* Side-by-Side Push Hover Sidebar App Shell */}
        <Route element={<MainLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route
            path="/explore"
            element={
              <GuestOrBusinessRoute>
                <ExplorePage />
              </GuestOrBusinessRoute>
            }
          />
          <Route
            path="/search"
            element={
              <GuestOrBusinessRoute>
                <ExplorePage />
              </GuestOrBusinessRoute>
            }
          />
          <Route path="/bot" element={<BotChatPage />} />
          <Route path="/ai-chat" element={<Navigate to="/bot" replace />} />
          <Route path="/creators/:id" element={<CreatorProfilePage />} />
          <Route path="/influencers/:id" element={<CreatorProfilePage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/faqs" element={<FaqPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/refund-policy" element={<RefundPolicyPage />} />
          <Route path="/contact" element={<ContactPage />} />

          {/* Shared Authenticated Routes */}
          <Route
            path="/saved"
            element={
              <ProtectedRoute>
                <SavedCreatorsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/collaborations"
            element={
              <ProtectedRoute>
                <CollaborationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages"
            element={
              <ProtectedRoute>
                <MessagesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages/:conversationId"
            element={
              <ProtectedRoute>
                <MessagesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute allowExpiredSubscription>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute allowExpiredSubscription>
                <ProfileSettingsPage />
              </ProtectedRoute>
            }
          />

          {/* Influencer Portal (INFLUENCER only) */}
          <Route
            path="/subscription/activate"
            element={
              <RoleRoute allowedRoles={["INFLUENCER"]} allowExpiredSubscription>
                <SubscriptionPage />
              </RoleRoute>
            }
          />
          <Route
            path="/subscription"
            element={<Navigate to="/subscription/activate" replace />}
          />
          <Route
            path="/insights"
            element={
              <RoleRoute allowedRoles={["INFLUENCER"]}>
                <InsightsPage />
              </RoleRoute>
            }
          />
          <Route
            path="/influencer/dashboard"
            element={
              <RoleRoute allowedRoles={["INFLUENCER"]}>
                <Navigate to="/insights" replace />
              </RoleRoute>
            }
          />
          <Route
            path="/influencer/requests"
            element={
              <RoleRoute allowedRoles={["INFLUENCER"]}>
                <InfluencerRequestsPage />
              </RoleRoute>
            }
          />
          <Route
            path="/influencer/profile"
            element={
              <RoleRoute allowedRoles={["INFLUENCER"]}>
                <InfluencerProfileEditPage />
              </RoleRoute>
            }
          />

          {/* Admin Portal (ADMIN only) */}
          <Route
            path="/admin"
            element={
              <RoleRoute allowedRoles={["ADMIN"]}>
                <AdminDashboardPage />
              </RoleRoute>
            }
          />
          <Route
            path="/admin/logs"
            element={
              <RoleRoute allowedRoles={["ADMIN"]}>
                <AdminCreatorLogsPage />
              </RoleRoute>
            }
          />
          <Route
            path="/admin/influencers"
            element={
              <RoleRoute allowedRoles={["ADMIN"]}>
                <AdminInfluencersPage />
              </RoleRoute>
            }
          />
          <Route
            path="/admin/import"
            element={
              <RoleRoute allowedRoles={["ADMIN"]}>
                <AdminCsvImportPage />
              </RoleRoute>
            }
          />
          <Route
            path="/admin/moderation"
            element={
              <RoleRoute allowedRoles={["ADMIN"]}>
                <AdminModerationPage />
              </RoleRoute>
            }
          />

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      <ThemedToaster />
    </BrowserRouter>
  );
}
