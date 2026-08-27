import type { CardDTO } from "./api";

export type ZoneName = "library" | "hand" | "battlefield" | "graveyard" | "exile" | "command";

export interface CardInstance {
  instanceId: string;
  card: CardDTO;
  tapped: boolean;
  /** Contadores +1/+1, independientes de los contadores genéricos. */
  plusOneCounters: number;
  /** Contadores genéricos (de números "sin más" — lealtad, veneno, carga, lo que sea). */
  genericCounters: number;
  /** Posición libre en el campo de batalla, en % del contenedor. Solo tiene sentido ahí. */
  x?: number;
  y?: number;
}

export interface PlaytestState {
  zones: Record<ZoneName, CardInstance[]>;
  life: number;
  turn: number;
  mulligans: number;
  /** instanceId del comandante durante toda la partida, esté en la zona que esté. */
  commanderInstanceId: string | null;
  /** Veces que el comandante ya se ha lanzado desde el mando: cada lanzamiento añade {2} al siguiente (impuesto del comandante). */
  commanderCastCount: number;
}

export interface PlaytestDeckInput {
  entries: { card: CardDTO | null; quantity: number }[];
  commanderCard: CardDTO | null;
  startingLife: number;
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

let instanceCounter = 0;
function nextInstanceId(): string {
  instanceCounter += 1;
  return `inst-${instanceCounter}`;
}

function newInstance(card: CardDTO): CardInstance {
  return { instanceId: nextInstanceId(), card, tapped: false, plusOneCounters: 0, genericCounters: 0 };
}

/** Posición de respaldo cuando una carta entra al campo sin coordenadas explícitas (botones, no arrastre): en cascada para no apilarlas todas en el mismo punto. */
function cascadePosition(battlefieldSize: number): { x: number; y: number } {
  const p = 4 + ((battlefieldSize * 9) % 70);
  return { x: p, y: p };
}

function buildLibrary(entries: PlaytestDeckInput["entries"]): CardInstance[] {
  const cards: CardInstance[] = [];
  for (const entry of entries) {
    if (!entry.card) continue;
    for (let i = 0; i < entry.quantity; i++) {
      cards.push(newInstance(entry.card));
    }
  }
  return shuffle(cards);
}

export function createInitialState(input: PlaytestDeckInput): PlaytestState {
  const library = buildLibrary(input.entries);
  const hand = library.splice(0, Math.min(7, library.length));
  const commanderInstance = input.commanderCard ? newInstance(input.commanderCard) : null;
  const command: CardInstance[] = commanderInstance ? [commanderInstance] : [];
  return {
    zones: { library, hand, battlefield: [], graveyard: [], exile: [], command },
    life: input.startingLife,
    turn: 1,
    mulligans: 0,
    commanderInstanceId: commanderInstance?.instanceId ?? null,
    commanderCastCount: 0,
  };
}

export type PlaytestAction =
  | { type: "draw"; count?: number }
  | { type: "mulligan" }
  | { type: "move"; instanceId: string; from: ZoneName; to: ZoneName; toTop?: boolean; position?: { x: number; y: number } }
  | { type: "playWithMana"; instanceId: string; from: ZoneName; tapInstanceIds: string[]; position?: { x: number; y: number } }
  | { type: "toggleTap"; instanceId: string }
  | { type: "untapAll" }
  | { type: "shuffleLibrary" }
  | { type: "lifeDelta"; amount: number }
  | { type: "nextTurn" }
  | { type: "createToken"; card: CardDTO }
  | { type: "adjustCounter"; instanceId: string; kind: "plusOne" | "generic"; delta: number }
  | { type: "reposition"; instanceId: string; x: number; y: number }
  | {
      type: "resolveLookAtTop";
      peekedIds: string[];
      decisions: Record<string, "top" | "bottom" | "graveyard">;
    }
  | { type: "reset"; input: PlaytestDeckInput };

/** Reducer puro: todo el estado de una partida de playtest vive en el navegador. */
export function playtestReducer(state: PlaytestState, action: PlaytestAction): PlaytestState {
  switch (action.type) {
    case "draw": {
      const count = action.count ?? 1;
      const library = [...state.zones.library];
      const drawn = library.splice(0, count);
      return { ...state, zones: { ...state.zones, library, hand: [...state.zones.hand, ...drawn] } };
    }
    case "mulligan": {
      const library = shuffle([...state.zones.library, ...state.zones.hand]);
      const hand = library.splice(0, Math.min(7, library.length));
      return { ...state, zones: { ...state.zones, library, hand }, mulligans: state.mulligans + 1 };
    }
    case "move": {
      const source = state.zones[action.from];
      const idx = source.findIndex((c) => c.instanceId === action.instanceId);
      if (idx === -1) return state;
      const card = source[idx];
      const newSource = [...source.slice(0, idx), ...source.slice(idx + 1)];
      const dest = [...state.zones[action.to]];
      // Al entrar al campo, a la mano o al mando, la carta llega siempre enderezada.
      // Y al salir del campo de batalla, sus contadores (y su posición libre) desaparecen (regla real de Magic).
      const enteringBattlefield = action.to === "battlefield";
      const battlefieldPosition = enteringBattlefield
        ? (action.position ?? cascadePosition(state.zones.battlefield.length))
        : undefined;
      const movedCard: CardInstance = {
        ...card,
        tapped:
          action.to === "battlefield" || action.to === "hand" || action.to === "command" ? false : card.tapped,
        plusOneCounters: action.from === "battlefield" ? 0 : card.plusOneCounters,
        genericCounters: action.from === "battlefield" ? 0 : card.genericCounters,
        x: battlefieldPosition?.x,
        y: battlefieldPosition?.y,
      };
      if (action.to === "library" && action.toTop) {
        dest.unshift(movedCard);
      } else {
        dest.push(movedCard);
      }
      // Lanzar el comandante desde el mando aumenta su impuesto para la próxima vez (regla real de Magic).
      const castingCommander = action.from === "command" && enteringBattlefield && action.instanceId === state.commanderInstanceId;
      return {
        ...state,
        zones: { ...state.zones, [action.from]: newSource, [action.to]: dest },
        commanderCastCount: castingCommander ? state.commanderCastCount + 1 : state.commanderCastCount,
      };
    }
    case "playWithMana": {
      const source = state.zones[action.from];
      const idx = source.findIndex((c) => c.instanceId === action.instanceId);
      if (idx === -1) return state;
      const card = source[idx];
      const newSource = [...source.slice(0, idx), ...source.slice(idx + 1)];
      const tapSet = new Set(action.tapInstanceIds);
      const battlefield = state.zones.battlefield.map((c) =>
        tapSet.has(c.instanceId) ? { ...c, tapped: true } : c,
      );
      const position = action.position ?? cascadePosition(state.zones.battlefield.length);
      battlefield.push({ ...card, tapped: false, x: position.x, y: position.y });
      const castingCommanderWithMana = action.from === "command" && action.instanceId === state.commanderInstanceId;
      return {
        ...state,
        zones: { ...state.zones, [action.from]: newSource, battlefield },
        commanderCastCount: castingCommanderWithMana ? state.commanderCastCount + 1 : state.commanderCastCount,
      };
    }
    case "toggleTap": {
      const battlefield = state.zones.battlefield.map((c) =>
        c.instanceId === action.instanceId ? { ...c, tapped: !c.tapped } : c,
      );
      return { ...state, zones: { ...state.zones, battlefield } };
    }
    case "untapAll": {
      const battlefield = state.zones.battlefield.map((c) => ({ ...c, tapped: false }));
      return { ...state, zones: { ...state.zones, battlefield } };
    }
    case "shuffleLibrary":
      return { ...state, zones: { ...state.zones, library: shuffle(state.zones.library) } };
    case "lifeDelta":
      return { ...state, life: state.life + action.amount };
    case "nextTurn": {
      const library = [...state.zones.library];
      const drawn = library.splice(0, 1);
      return {
        ...state,
        turn: state.turn + 1,
        zones: {
          ...state.zones,
          library,
          hand: [...state.zones.hand, ...drawn],
          battlefield: state.zones.battlefield.map((c) => ({ ...c, tapped: false })),
        },
      };
    }
    case "createToken": {
      const position = cascadePosition(state.zones.battlefield.length);
      const battlefield = [...state.zones.battlefield, { ...newInstance(action.card), ...position }];
      return { ...state, zones: { ...state.zones, battlefield } };
    }
    case "adjustCounter": {
      const key = action.kind === "plusOne" ? "plusOneCounters" : "genericCounters";
      const battlefield = state.zones.battlefield.map((c) =>
        c.instanceId === action.instanceId ? { ...c, [key]: Math.max(0, c[key] + action.delta) } : c,
      );
      return { ...state, zones: { ...state.zones, battlefield } };
    }
    case "reposition": {
      const battlefield = state.zones.battlefield.map((c) =>
        c.instanceId === action.instanceId ? { ...c, x: action.x, y: action.y } : c,
      );
      return { ...state, zones: { ...state.zones, battlefield } };
    }
    case "resolveLookAtTop": {
      const peekedSet = new Set(action.peekedIds);
      const peekedInOrder = action.peekedIds
        .map((id) => state.zones.library.find((c) => c.instanceId === id))
        .filter((c): c is CardInstance => c !== undefined);
      const rest = state.zones.library.filter((c) => !peekedSet.has(c.instanceId));
      const keepOnTop = peekedInOrder.filter((c) => (action.decisions[c.instanceId] ?? "top") === "top");
      const toBottom = peekedInOrder.filter((c) => action.decisions[c.instanceId] === "bottom");
      const toGraveyard = peekedInOrder.filter((c) => action.decisions[c.instanceId] === "graveyard");
      return {
        ...state,
        zones: {
          ...state.zones,
          library: [...keepOnTop, ...rest, ...toBottom],
          graveyard: [...state.zones.graveyard, ...toGraveyard],
        },
      };
    }
    case "reset":
      return createInitialState(action.input);
    default:
      return state;
  }
}
