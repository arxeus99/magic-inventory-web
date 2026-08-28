import { io, Socket } from "socket.io-client";
import type { MatchAction, MatchDTO } from "./api";
import { config } from "./config";

interface ServerToClientEvents {
  "match:state": (match: MatchDTO) => void;
  "match:error": (error: { message: string }) => void;
}

interface ClientToServerEvents {
  "match:join": (payload: { matchId: string }) => void;
  "match:leave": (payload: { matchId: string }) => void;
  "match:action": (payload: { matchId: string; action: MatchAction }) => void;
}

export type MatchSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * Conecta el socket de partidas en tiempo real, autenticado con el mismo JWT que la
 * API REST. Un socket por pestaña basta — cada componente de pantalla de partida se
 * suscribe a sus eventos y hace `match:join`/`match:leave` al entrar/salir.
 */
export function connectMatchSocket(token: string): MatchSocket {
  return io(config.apiBaseUrl, { auth: { token }, transports: ["websocket", "polling"] });
}
