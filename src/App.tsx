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
import DisasterDetailPage from "./pages/DisasterDetailPage";
import { ToastViewport } from "./components/ui/ToastViewport";
import { useAuth } from "./context/AuthContext";
import { SupportChatbotWidget } from "./components/SupportChatbotWidget";
import { SystemGovernanceProvider } from "./context/SystemGovernanceContext";
import SystemAdminPage from "./pages/SystemAdminPage";
import { DemoDisclaimerModal } from "./components/DemoDisclaimerModal";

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

export default function App() {
  const location = useLocation();
  const isNavyRoute = location.pathname === "/" || location.pathname === "/help";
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
        <div className={`${rootTheme} flex min-h-screen flex-col`}>
          <DemoDisclaimerModal />
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/families" element={<FamiliesPage />} />
              <Route path="/ledger" element={<LedgerPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/system-admin" element={<SystemAdminRoute />} />
              <Route path="/donate" element={<DonatePage />} />
              <Route path="/help" element={<RegisteredHouseholdHelpRoute />} />
              <Route path="/disaster/:disasterId" element={<DisasterDetailPage />} />
                <Route path="/login" element={<LoginPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </main>
          <Footer />
          <ToastViewport />
          <SupportChatbotWidget />
        </div>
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
