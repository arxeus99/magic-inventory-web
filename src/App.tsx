import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { AddCardPage } from "./pages/AddCardPage";
import { CardDetailPage } from "./pages/CardDetailPage";
import { DeckDetailPage } from "./pages/DeckDetailPage";
import { DecksPage } from "./pages/DecksPage";
import { InventoryPage } from "./pages/InventoryPage";
import { WishlistPage } from "./pages/WishlistPage";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<InventoryPage />} />
        <Route path="add" element={<AddCardPage />} />
        <Route path="cards/:id" element={<CardDetailPage />} />
        <Route path="decks" element={<DecksPage />} />
        <Route path="decks/:id" element={<DeckDetailPage />} />
        <Route path="wishlist" element={<WishlistPage />} />
      </Route>
    </Routes>
  );
}
