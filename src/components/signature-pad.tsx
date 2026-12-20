"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/error-banner";

type SignaturePadProps = {
  isSaving?: boolean;
  onSave: (dataUrl: string) => Promise<void>;
  onCancel?: () => void;
};

export function SignaturePad({ isSaving = false, onSave, onCancel }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [hasInk, setHasInk] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setupCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, rect.width, rect.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#0f172a";
  }, []);

  useEffect(() => {
    setupCanvas();
  }, [setupCanvas]);

  function getPoint(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    const point = getPoint(event);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!point || !canvas || !ctx) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    lastPointRef.current = point;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 1.25, 0, Math.PI * 2);
    ctx.fillStyle = "#0f172a";
    ctx.fill();
    setHasInk(true);
    setError(null);
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const point = getPoint(event);
    const last = lastPointRef.current;
    const ctx = canvasRef.current?.getContext("2d");
    if (!point || !last || !ctx) return;
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    lastPointRef.current = point;
  }

  function handlePointerUp() {
    drawingRef.current = false;
    lastPointRef.current = null;
  }

  function handleClear() {
    setupCanvas();
    setHasInk(false);
    setError(null);
  }

  async function handleSave() {
    if (!hasInk || !canvasRef.current) {
      setError("Draw your signature in the box before saving.");
      return;
    }
    setError(null);
    const dataUrl = canvasRef.current.toDataURL("image/png");
    await onSave(dataUrl);
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-600">
        Sign inside the box below using your finger or mouse.
      </p>
      <div className="overflow-hidden rounded-lg border-2 border-dashed border-slate-300 bg-white">
        <canvas
          aria-label="Signature pad"
          className="h-44 w-full touch-none cursor-crosshair"
          onPointerCancel={handlePointerUp}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          ref={canvasRef}
        />
      </div>
      {error ? <ErrorBanner message={error} tone="warning" /> : null}
      <div className="flex flex-wrap justify-between gap-2">
        <Button onClick={handleClear} size="small" type="button" variant="secondary">
          Clear
        </Button>
        <div className="flex flex-wrap gap-2">
          {onCancel ? (
            <Button onClick={onCancel} size="small" type="button" variant="ghost">
              Cancel
            </Button>
          ) : null}
          <Button isLoading={isSaving} onClick={handleSave} size="small" type="button">
            Save signature
          </Button>
        </div>
      </div>
    </div>
  );
}
