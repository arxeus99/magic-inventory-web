import { lazy, Suspense, type ReactElement } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { LoadingState } from "./components/LoadingState";
import { useAuth } from "./lib/AuthContext";

// Carga diferida por página: la mayoría de rutas no necesitan pagar el coste de
// las páginas con dependencias pesadas (recharts en la ficha de carta,
// tesseract.js en la cámara de "Agregar carta") solo por abrir el inventario.
const InventoryPage = lazy(() => import("./pages/InventoryPage").then((m) => ({ default: m.InventoryPage })));
const AddCardPage = lazy(() => import("./pages/AddCardPage").then((m) => ({ default: m.AddCardPage })));
const CardDetailPage = lazy(() => import("./pages/CardDetailPage").then((m) => ({ default: m.CardDetailPage })));
const DecksPage = lazy(() => import("./pages/DecksPage").then((m) => ({ default: m.DecksPage })));
const DeckDetailPage = lazy(() => import("./pages/DeckDetailPage").then((m) => ({ default: m.DeckDetailPage })));
const PlaytestPage = lazy(() => import("./pages/PlaytestPage").then((m) => ({ default: m.PlaytestPage })));
const MultiplayerLobbyPage = lazy(() =>
  import("./pages/MultiplayerLobbyPage").then((m) => ({ default: m.MultiplayerLobbyPage })),
);
const MatchPage = lazy(() => import("./pages/MatchPage").then((m) => ({ default: m.MatchPage })));
const WishlistPage = lazy(() => import("./pages/WishlistPage").then((m) => ({ default: m.WishlistPage })));
const AdminPage = lazy(() => import("./pages/AdminPage").then((m) => ({ default: m.AdminPage })));
const LoginPage = lazy(() => import("./pages/LoginPage").then((m) => ({ default: m.LoginPage })));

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
    <Suspense fallback={<LoadingState label="Cargando…" />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<Navigate to="/login" replace />} />
        <Route path="/verify-email" element={<Navigate to="/login" replace />} />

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
          <Route path="decks/:id/playtest" element={<PlaytestPage />} />
          <Route path="multiplayer" element={<MultiplayerLobbyPage />} />
          <Route path="multiplayer/:id" element={<MatchPage />} />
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
    </Suspense>
  );
}
