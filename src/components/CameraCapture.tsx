import { createWorker } from "tesseract.js";
import { useEffect, useRef, useState } from "react";

/**
 * Acceso a la cámara del navegador + OCR client-side (Tesseract.js, corre en el
 * propio browser vía WASM, sin mandar nada al servidor). El texto reconocido se
 * pasa tal cual a `onTextRecognized`, que lo enchufa al mismo flujo de
 * `/cards/identify` que ya usa la búsqueda manual por texto — es la misma idea
 * que va a usar la futura app móvil, solo que ahí el OCR corre nativo.
 */
export function CameraCapture({ onTextRecognized }: { onTextRecognized: (text: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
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
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    setProcessing(true);
    setError(null);
    try {
      const worker = await createWorker("eng");
      const {
        data: { text },
      } = await worker.recognize(canvas);
      await worker.terminate();

      const firstLine = text
        .split("\n")
        .map((line) => line.trim())
        .find((line) => line.length > 2);

      if (!firstLine) {
        setError("No se pudo leer texto en la imagen. Prueba a acercar más la carta o mejorar la luz.");
        return;
      }
      onTextRecognized(firstLine);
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

      {/* Montado siempre (solo oculto por CSS): si lo desmontamos cuando !active,
          el ref no existe todavía en el momento en que start() necesita usarlo. */}
      <div style={{ display: active ? "block" : "none" }}>
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <video ref={videoRef} className="camera-video" muted playsInline />
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button type="button" className="btn" onClick={captureAndRead} disabled={processing}>
            {processing ? "Leyendo…" : "Capturar y leer"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={stop}>
            Cerrar cámara
          </button>
        </div>
        <p className="card-meta" style={{ marginTop: 6 }}>
          Encuadra el nombre de la carta (arriba a la izquierda) y captura.
        </p>
      </div>

      {error && <p className="state-message state-message--error">{error}</p>}
      <canvas ref={canvasRef} style={{ display: "none" }} />
    </div>
  );
}
