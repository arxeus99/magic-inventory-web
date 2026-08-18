# 🧙 Magic Inventory Web

Cliente web (**React + Vite + TypeScript**) de **Magic Inventory**: inventario personal
de cartas de *Magic: The Gathering*, con reconocimiento de cartas por cámara, lista de
deseos, construcción de mazos (Standard y Commander), importación de mazos
preconstruidos de Commander y seguimiento de precio en euros.

🔗 **Web en producción:** [magic-inventory-web.vercel.app](https://magic-inventory-web.vercel.app)
🔗 **Repo de la API:** [magic-inventory-api](https://github.com/arxeus99/magic-inventory-api)

---

## 📑 Índice

- [✨ Funcionalidades](#-funcionalidades)
- [🚀 Puesta en marcha local](#-puesta-en-marcha-local)
- [🗂️ Estructura del proyecto](#️-estructura-del-proyecto)
- [📦 Sobre `lib/api/`](#-sobre-libapi)
- [🎨 Diseño y responsive](#-diseño-y-responsive)
- [☁️ Deploy](#️-deploy)
- [🗺️ Próximos pasos](#️-próximos-pasos)

---

## ✨ Funcionalidades

- 📦 **Inventario**: alta, edición y baja de cartas, con búsqueda por nombre, filtros
  por color/rareza/expansión (con icono de expansión), orden configurable, agrupación
  por tipo de carta (criaturas, instantáneos, tierras…) y paginación.
- 📷 **Reconocimiento por cámara**: captura una foto de la carta física y recórtala
  manualmente (nombre + código de expansión) para que OCR en el propio navegador
  (`tesseract.js`, sin servidor) la identifique.
- 🔍 **Selector de edición**: elige la impresión/expansión exacta de cada carta, tanto
  al agregarla como al editar un ítem ya existente.
- 💶 **Precios en euros**: valor de mercado por carta y valor total de la colección,
  con gráfico de tendencia de precio en la ficha de cada carta.
- ⭐ **Marca de foil**: las copias foil llevan una estrellita sobre la miniatura, sin
  ocupar una columna aparte en la tabla.
- 🃏 **Mazos**: construye mazos de **Standard** o **Commander** con validación de
  legalidad en vivo (tamaño, copias, identidad de color, comandante, cartas baneadas).
  Si una carta del mazo no está en tu colección, te pregunta si añadirla al inventario
  o a la lista de deseos.
- 🧾 **Lista de deseos ("buscados")**: cartas que quieres tener pero todavía no posees,
  con un botón para moverlas al inventario en cuanto las consigas.
- 🏛️ **Mazos preconstruidos de Commander**: busca e importa un precon oficial completo
  de una sola vez, resolviendo en bloque qué cartas te faltan.
- 🖼️ **Vista previa al pasar el ratón**: en escritorio, pasar el cursor por cualquier
  miniatura muestra la carta en grande al lado, sin recortarse dentro de modales.
- 📱 **Responsive**: pensado para usarse igual de bien desde el móvil que desde el
  escritorio, con menú de hamburguesa y tablas que se convierten en tarjetas.

---

## 🚀 Puesta en marcha local

Requiere la [API](https://github.com/arxeus99/magic-inventory-api) corriendo (por
defecto en `http://localhost:3000`).

```bash
cp .env.example .env   # ajustar VITE_API_BASE_URL / VITE_API_KEY si hace falta
npm install
npm run dev
```

Abre en `http://localhost:5173`.

---

## 🗂️ Estructura del proyecto

```
src/
  lib/
    api/
      types.ts        # DTOs que devuelve la API (mismo shape que el backend)
      client.ts        # MagicInventoryApiClient — wrapper sobre fetch, sin React
    apiClient.ts        # Instancia única del cliente, usada por toda la app
    config.ts            # Lee VITE_API_BASE_URL / VITE_API_KEY
    format.ts             # Formato de moneda (EUR/USD) y fecha
    cardType.ts            # Agrupación de cartas por tipo principal

  components/            # Piezas de UI reutilizables
    CardThumb.tsx          → miniatura + vista previa al pasar el ratón (con portal)
    CameraCapture.tsx        → captura de foto + recorte manual + OCR
    PrintingPicker.tsx        → selector de edición/impresión
    SetFilterDropdown.tsx      → selector de expansión con icono
    PreconDeckImportPanel.tsx   → buscar/previsualizar/importar un precon

  pages/
    InventoryPage.tsx      # Inventario: filtros, búsqueda, agrupación, paginación
    AddCardPage.tsx          # Identificar carta (texto o cámara) y agregarla
    CardDetailPage.tsx        # Detalle de carta + gráfico de tendencia de precio
    DecksPage.tsx               # Lista de mazos + creación + importar precon
    DeckDetailPage.tsx            # Editor de un mazo + validación de legalidad
    WishlistPage.tsx                # Lista de deseos
```

---

## 📦 Sobre `lib/api/`

Ese directorio es intencionalmente independiente de React — son tipos + un cliente
HTTP basado en `fetch`. La idea es que cuando se arranque la futura app **React
Native**, estos dos archivos (`types.ts`, `client.ts`) se puedan copiar tal cual (o
extraerse a un paquete npm si conviene en ese momento) y reusarse sin cambios, ya
que `fetch` está disponible igual en React Native.

---

## 🎨 Diseño y responsive

- Paleta violeta/índigo definida como tokens CSS en `src/index.css`, tipografía
  [Inter](https://fonts.google.com/specimen/Inter).
- Menú de navegación con hamburguesa en móvil (`Layout.tsx`).
- Las tablas (inventario, buscados, mazo) usan una técnica solo-CSS para convertirse
  en tarjetas apiladas por debajo de 760px, sin duplicar marcado: cada `<td>` lleva
  un atributo `data-label` que se muestra como etiqueta vía `::before` en móvil.
- El *preview* de carta al pasar el ratón se renderiza con un portal directo a
  `document.body`, para no quedar recortado dentro de modales u otros contenedores
  con `overflow`/`backdrop-filter`.

---

## ☁️ Deploy

La web se despliega en **Vercel** (tier gratuito). A diferencia de la API en Render,
Vercel **no** está conectado al repo de GitHub para auto-deploy — hay que publicar
manualmente:

```bash
vercel --prod --yes
```

`vercel.json` incluye el *rewrite* necesario para que las rutas de cliente (`/add`,
`/decks/:id`, etc.) no den 404 al recargar la página directamente.

---

## 🗺️ Próximos pasos

- App **React Native** reutilizando `src/lib/api/` sin cambios.
- Más formatos de mazo si hace falta más adelante.
- Dominio propio si se quiere dejar atrás el subdominio gratuito de Vercel.
