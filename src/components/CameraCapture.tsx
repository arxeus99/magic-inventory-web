import { createWorker, PSM } from "tesseract.js";
import { useEffect, useRef, useState } from "react";
import type { IdentifyCandidateDTO } from "../lib/api";
import { apiClient } from "../lib/apiClient";

export interface CameraRecognition {
  name: string;
  /** Mejor esfuerzo a partir de lo que el usuario recortó — puede venir vacío. */
  setCode?: string;
}

/** Recuadro de recorte, en porcentaje del contenedor (0-100) — independiente del tamaño real en píxeles. */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

type BoxKey = "name" | "setCode" | "card";

const DEFAULT_BOXES: Record<BoxKey, Box> = {
  name: { x: 8, y: 5, w: 84, h: 12 },
  setCode: { x: 5, y: 87, w: 26, h: 6 },
  // Proporción real de una carta (63:88) aplicada al ancho por defecto — el usuario la
  // reencuadra a ojo contra el vídeo, que sí muestra la carta en su proporción real.
  card: { x: 15, y: 3, w: 70, h: 88 },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Escala a una altura objetivo (el OCR rinde mucho mejor con texto más grande) y pasa a blanco y negro con contraste estirado. */
function preprocess(source: HTMLCanvasElement, targetHeight: number): HTMLCanvasElement {
  const scale = targetHeight / source.height;
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(source.width * scale));
  out.height = targetHeight;
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(source, 0, 0, out.width, out.height);

  const imageData = ctx.getImageData(0, 0, out.width, out.height);
  const data = imageData.data;
  const grays = new Uint8ClampedArray(out.width * out.height);
  let min = 255;
  let max = 0;
  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    grays[i / 4] = gray;
    if (gray < min) min = gray;
    if (gray > max) max = gray;
  }
  const range = Math.max(max - min, 1);
  for (let i = 0; i < data.length; i += 4) {
    const stretched = ((grays[i / 4] - min) / range) * 255;
    data[i] = data[i + 1] = data[i + 2] = stretched;
  }
  ctx.putImageData(imageData, 0, 0);
  return out;
}

function cropFrom(canvas: HTMLCanvasElement, box: Box): HTMLCanvasElement {
  const cropW = (box.w / 100) * canvas.width;
  const cropH = (box.h / 100) * canvas.height;
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(cropW));
  out.height = Math.max(1, Math.round(cropH));
  out
    .getContext("2d")!
    .drawImage(
      canvas,
      (box.x / 100) * canvas.width,
      (box.y / 100) * canvas.height,
      cropW,
      cropH,
      0,
      0,
      out.width,
      out.height,
    );
  return out;
}

/** El OCR crudo trae ruido del borde de la carta (comillas, paréntesis, el círculo del coste de maná...);
 * nos quedamos solo con lo que puede ser parte de un nombre real. */
function cleanRecognizedName(raw: string): string {
  return raw
    .replace(/[^\p{L}\s',-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanRecognizedSetCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

type Mode = "idle" | "live" | "review";

/**
 * Acceso a la cámara + OCR client-side (Tesseract.js corre en el propio navegador
 * vía WASM, sin mandar nada al servidor). En vez de analizar toda la foto (que
 * mezcla ilustración, texto de reglas, etc. y da resultados pésimos) o fiarse de
 * alinear la carta con una guía en vivo (poco preciso a pulso), se captura una
 * foto fija y el usuario ajusta dos recuadros — nombre y expansión — sobre esa
 * foto antes de leerlos: así el recorte es exacto y el OCR tiene la mejor
 * entrada posible.
 */
export function CameraCapture({
  onRecognized,
  onImageRecognized,
}: {
  onRecognized: (result: CameraRecognition) => void;
  /** Reconocimiento por imagen (hash perceptual, en el servidor) — recorta el recuadro
   * verde y lo manda tal cual, en vez de leer texto. Complementa al OCR, no lo sustituye:
   * solo encuentra cartas que ya estén cacheadas/indexadas localmente. */
  onImageRecognized: (candidates: IdentifyCandidateDTO[]) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const dragRef = useRef<{
    box: BoxKey;
    kind: "move" | "resize";
    startX: number;
    startY: number;
    startBox: Box;
  } | null>(null);

  const [mode, setMode] = useState<Mode>("idle");
  const [boxes, setBoxes] = useState<Record<BoxKey, Box>>(DEFAULT_BOXES);
  const [processing, setProcessing] = useState(false);
  const [recognizingImage, setRecognizingImage] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function stopStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  useEffect(() => stopStream, []);

  async function start() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      // El <video> está montado siempre (ver render), así que el ref ya existe aquí.
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setMode("live");
    } catch {
      setError("No se pudo acceder a la cámara. Revisa los permisos del navegador.");
    }
  }

  function capturePhoto() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")!.drawImage(video, 0, 0);

    stopStream();
    setBoxes(DEFAULT_BOXES);
    setError(null);
    setMode("review");
  }

  function retake() {
    setMode("idle");
    start();
  }

  function close() {
    stopStream();
    setMode("idle");
  }

  function onBoxPointerDown(box: BoxKey, kind: "move" | "resize") {
    return (e: React.PointerEvent) => {
      e.stopPropagation();
      (e.target as Element).setPointerCapture(e.pointerId);
      dragRef.current = { box, kind, startX: e.clientX, startY: e.clientY, startBox: boxes[box] };
    };
  }

  function onPointerMove(e: React.PointerEvent) {
    const drag = dragRef.current;
    const container = containerRef.current;
    if (!drag || !container) return;

    const rect = container.getBoundingClientRect();
    const dxPct = ((e.clientX - drag.startX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startY) / rect.height) * 100;
    const { startBox } = drag;

    const nextBox: Box =
      drag.kind === "move"
        ? {
            ...startBox,
            x: clamp(startBox.x + dxPct, 0, 100 - startBox.w),
            y: clamp(startBox.y + dyPct, 0, 100 - startBox.h),
          }
        : {
            ...startBox,
            w: clamp(startBox.w + dxPct, 6, 100 - startBox.x),
            h: clamp(startBox.h + dyPct, 3, 100 - startBox.y),
          };

    setBoxes((prev) => ({ ...prev, [drag.box]: nextBox }));
  }

  function onPointerUp() {
    dragRef.current = null;
  }

  async function readCard() {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setProcessing(true);
    setError(null);
    try {
      const nameCrop = preprocess(cropFrom(canvas, boxes.name), 100);
      const setCodeCrop = preprocess(cropFrom(canvas, boxes.setCode), 70);

      const worker = await createWorker("eng");
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });

      const nameResult = await worker.recognize(nameCrop);
      const setCodeResult = await worker.recognize(setCodeCrop);
      await worker.terminate();

      const name = cleanRecognizedName(nameResult.data.text);
      if (!name || name.length < 2) {
        setError("No se pudo leer el nombre. Ajusta el recuadro amarillo para que quede justo sobre el nombre y prueba de nuevo.");
        return;
      }

      const setCode = cleanRecognizedSetCode(setCodeResult.data.text);
      onRecognized({ name, setCode: setCode || undefined });
      close();
    } catch {
      setError("Falló el reconocimiento de texto. Prueba de nuevo.");
    } finally {
      setProcessing(false);
    }
  }

  async function recognizeByImage() {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setRecognizingImage(true);
    setError(null);
    try {
      const cardCrop = cropFrom(canvas, boxes.card);
      const blob = await new Promise<Blob | null>((resolve) => cardCrop.toBlob(resolve, "image/jpeg", 0.9));
      if (!blob) {
        setError("No se pudo capturar la imagen. Prueba de nuevo.");
        return;
      }
      const { candidates } = await apiClient.recognizeCardImage(blob);
      if (candidates.length === 0) {
        setError(
          "No se encontró ninguna carta parecida. Puede que esta carta todavía no esté indexada — prueba a buscarla por nombre.",
        );
        return;
      }
      onImageRecognized(candidates);
      close();
    } catch {
      setError("Falló el reconocimiento por imagen. Prueba de nuevo.");
    } finally {
      setRecognizingImage(false);
    }
  }

  return (
    <div className="camera-capture">
      {mode === "idle" && (
        <button type="button" className="btn btn-secondary" onClick={start}>
          Activar cámara
        </button>
      )}

      {/* Montados siempre (solo ocultos por CSS): si los desmontamos condicionalmente,
          sus refs no existen todavía en el momento en que las funciones los necesitan. */}
      <div style={{ display: mode === "live" ? "block" : "none" }}>
        <div className="camera-frame">
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video ref={videoRef} className="camera-video" muted playsInline />
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button type="button" className="btn" onClick={capturePhoto}>
            Capturar foto
          </button>
          <button type="button" className="btn btn-secondary" onClick={close}>
            Cerrar cámara
          </button>
        </div>
      </div>

      <div style={{ display: mode === "review" ? "block" : "none" }}>
        <div
          ref={containerRef}
          className="camera-frame"
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
        >
          <canvas ref={canvasRef} className="camera-video" />
          <div
            className="crop-box crop-box--card"
            style={{
              left: `${boxes.card.x}%`,
              top: `${boxes.card.y}%`,
              width: `${boxes.card.w}%`,
              height: `${boxes.card.h}%`,
            }}
            onPointerDown={onBoxPointerDown("card", "move")}
          >
            <span className="crop-box__label">Carta completa</span>
            <div className="crop-box__handle" onPointerDown={onBoxPointerDown("card", "resize")} />
          </div>
          <div
            className="crop-box crop-box--name"
            style={{
              left: `${boxes.name.x}%`,
              top: `${boxes.name.y}%`,
              width: `${boxes.name.w}%`,
              height: `${boxes.name.h}%`,
            }}
            onPointerDown={onBoxPointerDown("name", "move")}
          >
            <span className="crop-box__label">Nombre</span>
            <div className="crop-box__handle" onPointerDown={onBoxPointerDown("name", "resize")} />
          </div>
          <div
            className="crop-box crop-box--set"
            style={{
              left: `${boxes.setCode.x}%`,
              top: `${boxes.setCode.y}%`,
              width: `${boxes.setCode.w}%`,
              height: `${boxes.setCode.h}%`,
            }}
            onPointerDown={onBoxPointerDown("setCode", "move")}
          >
            <span className="crop-box__label">Set</span>
            <div className="crop-box__handle" onPointerDown={onBoxPointerDown("setCode", "resize")} />
          </div>
        </div>
        <p className="card-meta" style={{ marginTop: 6 }}>
          Para reconocer por imagen: ajusta el recuadro verde justo a los bordes de la carta (cuanto más
          ajustado, mejor funciona) y pulsa "Reconocer por imagen". Para leer el texto en su lugar: ajusta el
          amarillo sobre el nombre y el azul sobre el código de expansión (opcional) y pulsa "Leer carta".
        </p>
        <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn" onClick={recognizeByImage} disabled={recognizingImage}>
            {recognizingImage ? "Reconociendo…" : "🔎 Reconocer por imagen"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={readCard} disabled={processing}>
            {processing ? "Leyendo…" : "Leer carta (texto)"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={retake}>
            Repetir foto
          </button>
          <button type="button" className="btn btn-secondary" onClick={close}>
            Cerrar
          </button>
        </div>
      </div>

      {error && <p className="state-message state-message--error">{error}</p>}
    </div>
  );
}
