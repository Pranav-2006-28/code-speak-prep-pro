import { useEffect, useRef, useState } from "react";

interface Props {
  stream: MediaStream | null;
  active: boolean;
  className?: string;
}

/**
 * Live microphone waveform + level meter driven by the Web Audio API.
 * Renders a real oscilloscope of the incoming mic audio while `active` is true.
 */
export default function VoiceWaveform({ stream, active, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const [level, setLevel] = useState(0);

  useEffect(() => {
    if (!active || !stream) {
      cleanup();
      setLevel(0);
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const audioCtx = new AC();
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;
    const source = audioCtx.createMediaStreamSource(stream);
    source.connect(analyser);
    ctxRef.current = audioCtx;
    analyserRef.current = analyser;
    sourceRef.current = source;

    const canvas = canvasRef.current;
    const bufferLength = analyser.fftSize;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      rafRef.current = requestAnimationFrame(draw);
      analyser.getByteTimeDomainData(dataArray);

      // level meter (RMS)
      let sum = 0;
      for (let i = 0; i < bufferLength; i++) {
        const v = (dataArray[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / bufferLength);
      setLevel(Math.min(1, rms * 3));

      if (!canvas) return;
      const c = canvas.getContext("2d");
      if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth * dpr;
      const h = canvas.clientHeight * dpr;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      c.clearRect(0, 0, w, h);

      // stroke uses the current CSS color so it themes with light/dark
      const styles = getComputedStyle(canvas);
      c.lineWidth = 2 * dpr;
      c.strokeStyle = styles.color || "#facc15";
      c.beginPath();
      const sliceWidth = w / bufferLength;
      let x = 0;
      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const y = (v * h) / 2;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
        x += sliceWidth;
      }
      c.lineTo(w, h / 2);
      c.stroke();
    };
    draw();

    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, stream]);

  function cleanup() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    try { sourceRef.current?.disconnect(); } catch { /* noop */ }
    try { analyserRef.current?.disconnect(); } catch { /* noop */ }
    if (ctxRef.current && ctxRef.current.state !== "closed") {
      ctxRef.current.close().catch(() => { /* noop */ });
    }
    ctxRef.current = null;
    analyserRef.current = null;
    sourceRef.current = null;
  }

  return (
    <div className={className}>
      <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-2 text-primary">
        <canvas ref={canvasRef} className="w-full h-16 block" />
        <div className="h-1.5 w-full rounded-full bg-border overflow-hidden">
          <div
            className="h-full bg-primary transition-[width] duration-75 ease-out"
            style={{ width: `${Math.round(level * 100)}%` }}
          />
        </div>
      </div>
    </div>
  );
}