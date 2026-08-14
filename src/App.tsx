import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { AddCardPage } from "./pages/AddCardPage";
import { CardDetailPage } from "./pages/CardDetailPage";
import { InventoryPage } from "./pages/InventoryPage";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<InventoryPage />} />
        <Route path="add" element={<AddCardPage />} />
        <Route path="cards/:id" element={<CardDetailPage />} />
      </Route>
    </Routes>
  );
}
