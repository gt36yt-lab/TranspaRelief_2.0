import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Navbar } from "./components/layout/Navbar";
import { Footer } from "./components/layout/Footer";
import { WalletProvider } from "./context/WalletContext";
import { DonationProvider } from "./context/DonationContext";
import { AuthProvider } from "./context/AuthContext";
import { FamilyRegistryProvider } from "./context/FamilyRegistryContext";
import DashboardPage from "./pages/DashboardPage";
import FamiliesPage from "./pages/FamiliesPage";
import LedgerPage from "./pages/LedgerPage";
import AdminPage from "./pages/AdminPage";
import DonatePage from "./pages/DonatePage";
import NotFoundPage from "./pages/NotFoundPage";
import LoginPage from "./pages/LoginPage";
import HelpPage from "./pages/HelpPage";
import { HelpRequestProvider } from "./context/HelpRequestContext";
import { PayoutApprovalProvider } from "./context/PayoutApprovalContext";
import { MessageProvider } from "./context/MessageContext";
import { DisasterProvider } from "./context/DisasterContext";
import { FocusModeProvider } from "./context/FocusModeContext";
import DisasterDetailPage from "./pages/DisasterDetailPage";
import { ToastViewport } from "./components/ui/ToastViewport";
import { useAuth } from "./context/AuthContext";
import { SupportChatbotWidget } from "./components/SupportChatbotWidget";
import { SystemGovernanceProvider } from "./context/SystemGovernanceContext";
import SystemAdminPage from "./pages/SystemAdminPage";
import { DemoDisclaimerModal } from "./components/DemoDisclaimerModal";

const HOME_PATH = "/";
const DISASTER_FOCUS_PATH = "/disaster/:disasterId";

function RegisteredHouseholdHelpRoute() {
  const { user } = useAuth();
  if (user?.role === "family") return <HelpPage />;
  if (user?.role === "public") return <Navigate to="/" replace />;
  return <Navigate to="/login" state={{ from: "/help", prompt: "registered_household" }} replace />;
}

function SystemAdminRoute() {
  const { user } = useAuth();
  if (user?.role === "super_admin") return <SystemAdminPage />;
  return <Navigate to={user ? "/" : "/login"} replace />;
}

function AgencyPortalRoute() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" state={{ from: "/admin" }} replace />;
  if (user.role === "public") return <Navigate to="/" replace />;
  if (user.role !== "lgu" && user.role !== "super_admin") {
    return <Navigate to="/login" state={{ from: "/admin" }} replace />;
  }
  return <AdminPage />;
}

export default function App() {
  const location = useLocation();
  const isNavyRoute = location.pathname === HOME_PATH || location.pathname === "/help";
  const rootTheme = isNavyRoute ? "theme-navy-grid" : "theme-white-grid theme-operational";

  return (
    <WalletProvider>
      <AuthProvider>
        <SystemGovernanceProvider>
        <FamilyRegistryProvider>
          <DisasterProvider>
          <MessageProvider>
          <DonationProvider>
          <HelpRequestProvider>
          <PayoutApprovalProvider>
          <FocusModeProvider>
        <div className={`${rootTheme} box-border flex min-h-screen w-full max-w-full min-w-0 flex-col overflow-x-hidden`}>
          <DemoDisclaimerModal />
          <Navbar />
          <main className="w-full max-w-full min-w-0 flex-1">
            <Routes>
              <Route path={HOME_PATH} element={<DashboardPage />} />
              <Route path="/families" element={<FamiliesPage />} />
              <Route path="/ledger" element={<LedgerPage />} />
              <Route path="/admin" element={<AgencyPortalRoute />} />
              <Route path="/system-admin" element={<SystemAdminRoute />} />
              <Route path="/donate" element={<DonatePage />} />
              <Route path="/help" element={<RegisteredHouseholdHelpRoute />} />
              <Route path={DISASTER_FOCUS_PATH} element={<DisasterDetailPage />} />
                <Route path="/login" element={<LoginPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </main>
          <Footer />
          <ToastViewport />
          <SupportChatbotWidget />
        </div>
          </FocusModeProvider>
          </PayoutApprovalProvider>
          </HelpRequestProvider>
          </DonationProvider>
          </MessageProvider>
          </DisasterProvider>
        </FamilyRegistryProvider>
        </SystemGovernanceProvider>
      </AuthProvider>
    </WalletProvider>
  );
}
