import { createWorker, PSM } from "tesseract.js";
import { useEffect, useRef, useState } from "react";

export interface CameraRecognition {
  name: string;
  /** Mejor esfuerzo, puede venir vacío o equivocado — es solo una sugerencia. */
  setCodeGuess: string | null;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function cropCanvas(source: HTMLCanvasElement, rect: Rect): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(rect.w));
  out.height = Math.max(1, Math.round(rect.h));
  const ctx = out.getContext("2d")!;
  ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h, 0, 0, out.width, out.height);
  return out;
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

/** Busca un código de expansión plausible (3-4 letras/dígitos) en el pie de la carta. */
function guessSetCode(rawText: string): string | null {
  const tokens = rawText.toUpperCase().match(/\b[A-Z0-9]{3,4}\b/g) ?? [];
  const candidate = tokens.find((t) => t !== "EN" && t !== "ES" && /[A-Z]/.test(t));
  return candidate ?? null;
}

/**
 * Acceso a la cámara del navegador + OCR client-side (Tesseract.js, corre en el
 * propio navegador vía WASM, sin mandar nada al servidor). Solo se analizan dos
 * franjas recortadas — el nombre (arriba) y el pie de coleccionista (abajo a la
 * izquierda) — guiadas por el recuadro en pantalla, en vez de toda la foto: así el
 * OCR no se confunde con la ilustración ni el texto de reglas.
 */
export function CameraCapture({ onRecognized }: { onRecognized: (result: CameraRecognition) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [active, setActive] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function stop() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setActive(false);
  }

  useEffect(() => stop, []);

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
      setActive(true);
    } catch {
      setError("No se pudo acceder a la cámara. Revisa los permisos del navegador.");
    }
  }

  async function captureAndRead() {
    const video = videoRef.current;
    const guide = guideRef.current;
    if (!video || !guide || video.videoWidth === 0) return;

    setProcessing(true);
    setError(null);
    try {
      const videoRect = video.getBoundingClientRect();
      const guideRect = guide.getBoundingClientRect();
      const scaleX = video.videoWidth / videoRect.width;
      const scaleY = video.videoHeight / videoRect.height;

      const cardX = (guideRect.left - videoRect.left) * scaleX;
      const cardY = (guideRect.top - videoRect.top) * scaleY;
      const cardW = guideRect.width * scaleX;
      const cardH = guideRect.height * scaleY;

      const fullFrame = document.createElement("canvas");
      fullFrame.width = video.videoWidth;
      fullFrame.height = video.videoHeight;
      fullFrame.getContext("2d")!.drawImage(video, 0, 0);

      // Proporciones típicas del layout estándar de Magic: el nombre ocupa una
      // franja arriba, el texto de coleccionista (número/rareza/set/idioma) una
      // franja fina abajo a la izquierda.
      const nameRegion = preprocess(
        cropCanvas(fullFrame, {
          x: cardX + cardW * 0.06,
          y: cardY + cardH * 0.035,
          w: cardW * 0.82,
          h: cardH * 0.085,
        }),
        90,
      );
      const collectorRegion = preprocess(
        cropCanvas(fullFrame, {
          x: cardX + cardW * 0.03,
          y: cardY + cardH * 0.925,
          w: cardW * 0.4,
          h: cardH * 0.05,
        }),
        70,
      );

      const worker = await createWorker("eng");
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });

      const nameResult = await worker.recognize(nameRegion);
      const collectorResult = await worker.recognize(collectorRegion);
      await worker.terminate();

      const name = nameResult.data.text.replace(/\s+/g, " ").trim();
      if (!name || name.length < 2) {
        setError("No se pudo leer el nombre. Prueba a acercar más la carta, mejorar la luz o alinear mejor con el recuadro.");
        return;
      }

      onRecognized({ name, setCodeGuess: guessSetCode(collectorResult.data.text) });
    } catch {
      setError("Falló el reconocimiento de texto. Prueba de nuevo.");
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="camera-capture">
      {!active && (
        <button type="button" className="btn btn-secondary" onClick={start}>
          Activar cámara
        </button>
      )}

      {/* El contenedor y el <video> están montados siempre (solo ocultos por CSS):
          si los desmontamos cuando !active, sus refs no existen todavía en el
          momento en que start()/captureAndRead() los necesitan. */}
      <div style={{ display: active ? "block" : "none" }}>
        <div className="camera-frame">
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video ref={videoRef} className="camera-video" muted playsInline />
          <div ref={guideRef} className="camera-guide">
            <span className="camera-guide__label">Encaja la carta aquí</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button type="button" className="btn" onClick={captureAndRead} disabled={processing}>
            {processing ? "Leyendo…" : "Capturar y leer"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={stop}>
            Cerrar cámara
          </button>
        </div>
        <p className="card-meta" style={{ marginTop: 6 }}>
          Alinea el contorno de la carta completa con el recuadro (nombre arriba, pie de carta abajo) y captura con buena luz.
        </p>
      </div>

      {error && <p className="state-message state-message--error">{error}</p>}
    </div>
  );
}
