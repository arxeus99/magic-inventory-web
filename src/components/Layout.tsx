import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { apiClient } from "../lib/apiClient";
import { useAuth } from "../lib/AuthContext";
import { formatEur } from "../lib/format";

export function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const valueQuery = useQuery({
    queryKey: ["inventory-value"],
    queryFn: () => apiClient.getInventoryValue(),
  });

  // Cierra el menú móvil cada vez que se navega a otra página.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  return (
    <div className="app-shell">
      <header className="top-nav">
        <NavLink to="/" className="top-nav__brand">
          <span className="top-nav__brand-mark">🧙</span>
          Magic Inventory
        </NavLink>

        <button
          type="button"
          className="top-nav__menu-btn"
          aria-label="Abrir menú"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? "✕" : "☰"}
        </button>

        <nav className={`top-nav__links${menuOpen ? " open" : ""}`}>
          <NavLink to="/" end>
            Inventario
          </NavLink>
          <NavLink to="/add">Agregar carta</NavLink>
          <NavLink to="/decks">Mazos</NavLink>
          <NavLink to="/multiplayer">Multijugador</NavLink>
          <NavLink to="/wishlist">Buscados</NavLink>
          {user?.isAdmin && <NavLink to="/admin">Administración</NavLink>}
          {valueQuery.data && (
            <span className="value-pill">
              Valor total: <strong>{formatEur(valueQuery.data.totalEur)}</strong>
            </span>
          )}
          <span className="value-pill">{user?.username}</span>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              logout();
              navigate("/login");
            }}
          >
            Cerrar sesión
          </button>
        </nav>
      </header>
      <Outlet />
    </div>
  );
}
