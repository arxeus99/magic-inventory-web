import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ColorPips } from "../components/ColorPips";
import { ErrorState, LoadingState } from "../components/LoadingState";
import { RarityBadge } from "../components/RarityBadge";
import { SetIcon } from "../components/SetIcon";
import { apiClient } from "../lib/apiClient";
import { formatDate, formatEur, formatUsd } from "../lib/format";

export function CardDetailPage() {
  const { id } = useParams<{ id: string }>();

  const cardQuery = useQuery({
    queryKey: ["card", id],
    queryFn: () => apiClient.getCard(id!),
    enabled: Boolean(id),
  });

  const historyQuery = useQuery({
    queryKey: ["price-history", id],
    queryFn: () => apiClient.getPriceHistory(id!, 90),
    enabled: Boolean(id),
  });

  if (cardQuery.isLoading) return <LoadingState label="Cargando carta…" />;
  if (cardQuery.isError || !cardQuery.data) return <ErrorState message="No se pudo cargar la carta." />;

  const { card, latestPrice } = cardQuery.data;
  const chartData = (historyQuery.data?.history ?? []).map((snapshot) => ({
    date: formatDate(snapshot.date),
    eur: snapshot.eur,
  }));

  return (
    <div>
      <p>
        <Link to="/">← Volver al inventario</Link>
      </p>

      <div className="card-detail">
        {card.images.normal && <img className="card-thumb--lg" src={card.images.normal} alt={card.name} />}

        <div className="card-detail__info">
          <h1 style={{ marginBottom: 4 }}>{card.name}</h1>
          <p className="card-meta" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <SetIcon setCode={card.setCode} title={card.setName} />
            {card.setName} ({card.setCode.toUpperCase()}) · #{card.collectorNumber} · {card.manaCost}
          </p>
          <div style={{ display: "flex", gap: 8, alignItems: "center", margin: "0.5rem 0" }}>
            <RarityBadge rarity={card.rarity} />
            <ColorPips colors={card.colors} />
          </div>
          <p className="card-meta">{card.typeLine}</p>
          {card.oracleText && <p style={{ whiteSpace: "pre-wrap" }}>{card.oracleText}</p>}

          <div className="price-grid">
            <div className="price-tile">
              <div className="price-tile__label">EUR</div>
              <div className="price-tile__value">{formatEur(latestPrice?.eur)}</div>
            </div>
            <div className="price-tile">
              <div className="price-tile__label">EUR Foil</div>
              <div className="price-tile__value">{formatEur(latestPrice?.eurFoil)}</div>
            </div>
            <div className="price-tile">
              <div className="price-tile__label">USD</div>
              <div className="price-tile__value">{formatUsd(latestPrice?.usd)}</div>
            </div>
            <div className="price-tile">
              <div className="price-tile__label">Tix</div>
              <div className="price-tile__value">{formatUsd(latestPrice?.tix)}</div>
            </div>
          </div>

          {chartData.length > 1 ? (
            <div className="card-surface" style={{ padding: "1rem", height: 260 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} width={50} />
                  <Tooltip formatter={(value) => formatEur(Number(value))} />
                  <Line type="monotone" dataKey="eur" stroke="var(--accent)" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="card-meta">
              Todavía no hay suficiente historial de precio para graficar la tendencia — se acumula un punto
              por día a partir de hoy.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
