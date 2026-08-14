import { createWorker, PSM } from "tesseract.js";
import { useEffect, useRef, useState } from "react";

export interface CameraRecognition {
  name: string;
}

/** Recuadro de recorte, en porcentaje del contenedor (0-100) — independiente del tamaño real en píxeles. */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const DEFAULT_BOX: Box = { x: 8, y: 5, w: 84, h: 12 };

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

/** El OCR crudo trae ruido del borde de la carta (comillas, paréntesis, el círculo del coste de maná...);
 * nos quedamos solo con lo que puede ser parte de un nombre real. */
function cleanRecognizedName(raw: string): string {
  return raw
    .replace(/[^\p{L}\s',-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type Mode = "idle" | "live" | "review";

/**
 * Acceso a la cámara + OCR client-side (Tesseract.js corre en el propio navegador
 * vía WASM, sin mandar nada al servidor). En vez de analizar toda la foto (que
 * mezcla ilustración, texto de reglas, etc. y da resultados pésimos) o fiarse de
 * alinear la carta con una guía en vivo (poco preciso a pulso), se captura una
 * foto fija y el usuario ajusta un recuadro sobre el nombre antes de leerlo — así
 * el recorte es exacto y el OCR tiene la mejor entrada posible.
 */
export function CameraCapture({ onRecognized }: { onRecognized: (result: CameraRecognition) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const dragRef = useRef<{ kind: "move" | "resize"; startX: number; startY: number; startBox: Box } | null>(null);

  const [mode, setMode] = useState<Mode>("idle");
  const [box, setBox] = useState<Box>(DEFAULT_BOX);
  const [processing, setProcessing] = useState(false);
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
    setBox(DEFAULT_BOX);
    setError(null);
    setMode("review");
  }

  function retake() {
    setMode("idle");
    start();
  }

  function onBoxPointerDown(kind: "move" | "resize") {
    return (e: React.PointerEvent) => {
      e.stopPropagation();
      (e.target as Element).setPointerCapture(e.pointerId);
      dragRef.current = { kind, startX: e.clientX, startY: e.clientY, startBox: box };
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

    if (drag.kind === "move") {
      setBox({
        ...startBox,
        x: clamp(startBox.x + dxPct, 0, 100 - startBox.w),
        y: clamp(startBox.y + dyPct, 0, 100 - startBox.h),
      });
    } else {
      setBox({
        ...startBox,
        w: clamp(startBox.w + dxPct, 8, 100 - startBox.x),
        h: clamp(startBox.h + dyPct, 4, 100 - startBox.y),
      });
    }
  }

  function onPointerUp() {
    dragRef.current = null;
  }

  async function readName() {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    setProcessing(true);
    setError(null);
    try {
      // El <canvas> ocupa el 100% del contenedor y define su tamaño (ver CSS), así
      // que un porcentaje del contenedor es directamente el mismo porcentaje de la
      // resolución nativa del canvas — no hace falta ningún factor de escala extra.
      const cropCanvas = document.createElement("canvas");
      const cropW = (box.w / 100) * canvas.width;
      const cropH = (box.h / 100) * canvas.height;
      cropCanvas.width = Math.max(1, Math.round(cropW));
      cropCanvas.height = Math.max(1, Math.round(cropH));
      cropCanvas
        .getContext("2d")!
        .drawImage(
          canvas,
          (box.x / 100) * canvas.width,
          (box.y / 100) * canvas.height,
          cropW,
          cropH,
          0,
          0,
          cropCanvas.width,
          cropCanvas.height,
        );

      const processed = preprocess(cropCanvas, 100);

      const worker = await createWorker("eng");
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
      const { data } = await worker.recognize(processed);
      await worker.terminate();

      const name = cleanRecognizedName(data.text);
      if (!name || name.length < 2) {
        setError("No se pudo leer texto ahí. Ajusta el recuadro para que quede justo sobre el nombre y prueba de nuevo.");
        return;
      }
      onRecognized({ name });
    } catch {
      setError("Falló el reconocimiento de texto. Prueba de nuevo.");
    } finally {
      setProcessing(false);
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
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              stopStream();
              setMode("idle");
            }}
          >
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
            className="crop-box"
            style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%` }}
            onPointerDown={onBoxPointerDown("move")}
          >
            <div className="crop-box__handle" onPointerDown={onBoxPointerDown("resize")} />
          </div>
        </div>
        <p className="card-meta" style={{ marginTop: 6 }}>
          Arrastra y redimensiona el recuadro hasta que quede justo sobre el nombre de la carta.
        </p>
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button type="button" className="btn" onClick={readName} disabled={processing}>
            {processing ? "Leyendo…" : "Leer nombre"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={retake}>
            Repetir foto
          </button>
        </div>
      </div>

      {error && <p className="state-message state-message--error">{error}</p>}
    </div>
  );
}
