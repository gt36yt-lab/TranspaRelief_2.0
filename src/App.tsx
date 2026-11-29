import { Route, Routes } from "react-router-dom";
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

export default function App() {
  return (
    <WalletProvider>
      <AuthProvider>
        <FamilyRegistryProvider>
          <DisasterProvider>
          <MessageProvider>
          <DonationProvider>
          <HelpRequestProvider>
          <PayoutApprovalProvider>
        <div className="flex min-h-screen flex-col">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/families" element={<FamiliesPage />} />
              <Route path="/ledger" element={<LedgerPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/donate" element={<DonatePage />} />
              <Route path="/help" element={<HelpPage />} />
              <Route path="/disaster/:disasterId" element={<DisasterDetailPage />} />
                <Route path="/login" element={<LoginPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </main>
          <Footer />
          <ToastViewport />
        </div>
          </PayoutApprovalProvider>
          </HelpRequestProvider>
          </DonationProvider>
          </MessageProvider>
          </DisasterProvider>
        </FamilyRegistryProvider>
      </AuthProvider>
    </WalletProvider>
  );
}
