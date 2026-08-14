# Magic Inventory Web

Cliente web (React + Vite + TypeScript) para [magic-inventory-api](https://github.com/) —
inventario de cartas de Magic: The Gathering con clasificación por color/rareza/expansión,
tendencia de precio y valor total estimado de la colección.

Pensado para compartir la mayor parte de su lógica (tipos + cliente de API) con una
futura app en React Native, sin necesidad de que ambos repos estén en un monorepo.

## Setup

Requiere la [API](https://github.com/) corriendo (local por defecto en `http://localhost:3000`).

```bash
cp .env.example .env   # ajustar VITE_API_BASE_URL / VITE_API_KEY si hace falta
npm install
npm run dev
```

Abre en `http://localhost:5173`.

## Estructura

```
src/
  lib/
    api/
      types.ts     # DTOs que devuelve la API (mismo shape que apps/api/src/infrastructure/http/serializers.ts)
      client.ts     # MagicInventoryApiClient — wrapper sobre fetch, sin dependencias de React
    config.ts       # Lee VITE_API_BASE_URL / VITE_API_KEY
    apiClient.ts     # Instancia única del cliente, usada por toda la app
    format.ts        # Helpers de formato (moneda, fecha)
  components/         # Piezas de UI reutilizables (badges, pips de color, layout)
  pages/
    InventoryPage.tsx  # Lista + filtros (color/rareza/expansión) + orden + valor total
    AddCardPage.tsx     # Identificar carta por texto (mismo endpoint que usará el OCR
                         # de la cámara en la app móvil) y agregarla al inventario
    CardDetailPage.tsx  # Detalle de carta + gráfico de tendencia de precio
```

### Sobre `lib/api/`

Ese directorio es intencionalmente independiente de React — son tipos + un cliente
HTTP basado en `fetch`. La idea es que cuando se arranque la app React Native, estos
dos archivos (`types.ts`, `client.ts`) se puedan copiar tal cual (o extraerse a un
paquete npm publicado si conviene en ese momento) y reusarse sin cambios, ya que
`fetch` está disponible igual en React Native.

## Deploy

Por ahora la web corre solo en local. Cuando la API esté deployada (ver
`magic-inventory-api/DEPLOY.md`), alcanza con apuntar `VITE_API_BASE_URL` a la URL
pública de Render. Para deployar la web en sí, Vercel o Netlify tienen tiers
gratuitos permanentes para sitios estáticos — queda pendiente para cuando se quiera
sacar del entorno local.
