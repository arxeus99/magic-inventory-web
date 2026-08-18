import { useQuery } from "@tanstack/react-query";
import { NavLink, Outlet } from "react-router-dom";
import { apiClient } from "../lib/apiClient";
import { formatUsd } from "../lib/format";

export function Layout() {
  const valueQuery = useQuery({
    queryKey: ["inventory-value"],
    queryFn: () => apiClient.getInventoryValue(),
  });

  return (
    <div className="app-shell">
      <header className="top-nav">
        <NavLink to="/" className="top-nav__brand">
          🧙 Magic Inventory
        </NavLink>
        <nav className="top-nav__links">
          <NavLink to="/" end>
            Inventario
          </NavLink>
          <NavLink to="/add">Agregar carta</NavLink>
          <NavLink to="/decks">Mazos</NavLink>
          <NavLink to="/wishlist">Buscados</NavLink>
          {valueQuery.data && (
            <span className="value-pill">
              Valor total: <strong>{formatUsd(valueQuery.data.totalUsd)}</strong>
            </span>
          )}
        </nav>
      </header>
      <Outlet />
    </div>
  );
}
