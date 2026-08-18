import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { LoadingState } from "./components/LoadingState";
import { AddCardPage } from "./pages/AddCardPage";
import { AdminPage } from "./pages/AdminPage";
import { CardDetailPage } from "./pages/CardDetailPage";
import { DeckDetailPage } from "./pages/DeckDetailPage";
import { DecksPage } from "./pages/DecksPage";
import { InventoryPage } from "./pages/InventoryPage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { VerifyEmailPage } from "./pages/VerifyEmailPage";
import { WishlistPage } from "./pages/WishlistPage";
import { useAuth } from "./lib/AuthContext";
import type { ReactElement } from "react";

function RequireAuth({ children }: { children: ReactElement }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <LoadingState label="Cargando…" />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function RequireAdmin({ children }: { children: ReactElement }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <LoadingState label="Cargando…" />;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.isAdmin) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />

      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<InventoryPage />} />
        <Route path="add" element={<AddCardPage />} />
        <Route path="cards/:id" element={<CardDetailPage />} />
        <Route path="decks" element={<DecksPage />} />
        <Route path="decks/:id" element={<DeckDetailPage />} />
        <Route path="wishlist" element={<WishlistPage />} />
        <Route
          path="admin"
          element={
            <RequireAdmin>
              <AdminPage />
            </RequireAdmin>
          }
        />
      </Route>
    </Routes>
  );
}
