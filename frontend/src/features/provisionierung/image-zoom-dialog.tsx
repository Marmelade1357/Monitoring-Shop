import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";
import { MinusIcon, PlusIcon, RotateCcwIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const MIN_SCALE = 1;
const MAX_SCALE = 6;
const STEP = 0.5;
const PAN_KEY_STEP = 60;

interface Point {
  x: number;
  y: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

interface ZoomStageProps {
  src: string;
  alt: string;
  caption?: string;
  onClose: () => void;
}

/**
 * Zoom-Fläche samt Werkzeugleiste. Steckt in einer eigenen Komponente, damit der
 * Zoom-Zustand mit dem Dialog entsteht und vergeht - jedes Öffnen startet bei 100 %.
 */
function ZoomStage({ src, alt, caption, onClose }: ZoomStageProps) {
  const [scale, setScale] = useState(MIN_SCALE);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  // Aktive Zeiger: ab zwei Fingern wird gepincht, mit einem gezogen.
  const pointers = useRef(new Map<number, Point>());
  const pinchStart = useRef<{ distance: number; scale: number } | null>(null);
  const dragStart = useRef<{ pointer: Point; offset: Point } | null>(null);

  // Tastatur-Zoom soll sofort greifen, ohne erst durch die Werkzeugleiste zu tabben.
  useEffect(() => {
    viewportRef.current?.focus();
  }, []);

  const reset = useCallback(() => {
    setScale(MIN_SCALE);
    setOffset({ x: 0, y: 0 });
  }, []);

  /** Das Bild darf nur so weit wandern, dass es die Fläche nicht ganz verlässt. */
  const clampOffset = useCallback((next: Point, forScale: number): Point => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return next;
    const maxX = (rect.width * (forScale - 1)) / 2;
    const maxY = (rect.height * (forScale - 1)) / 2;
    return { x: clamp(next.x, -maxX, maxX), y: clamp(next.y, -maxY, maxY) };
  }, []);

  /** Neuer Zoom-Faktor; mit `origin` bleibt der Punkt unter Maus/Fingern stehen. */
  const applyScale = useCallback(
    (next: number, origin?: Point) => {
      setScale((prev) => {
        const target = clamp(next, MIN_SCALE, MAX_SCALE);
        setOffset((prevOffset) => {
          if (target === MIN_SCALE) return { x: 0, y: 0 };
          const rect = viewportRef.current?.getBoundingClientRect();
          if (!rect || !origin) return clampOffset(prevOffset, target);
          const cx = origin.x - rect.left - rect.width / 2;
          const cy = origin.y - rect.top - rect.height / 2;
          const ratio = target / prev;
          return clampOffset(
            { x: cx - (cx - prevOffset.x) * ratio, y: cy - (cy - prevOffset.y) * ratio },
            target
          );
        });
        return target;
      });
    },
    [clampOffset]
  );

  function onWheel(e: ReactWheelEvent<HTMLDivElement>) {
    if (e.ctrlKey || e.metaKey) return;
    applyScale(scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15), { x: e.clientX, y: e.clientY });
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchStart.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), scale };
      dragStart.current = null;
      setDragging(false);
      return;
    }
    if (scale === MIN_SCALE) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStart.current = { pointer: { x: e.clientX, y: e.clientY }, offset };
    setDragging(true);
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const pinch = pinchStart.current;
    if (pointers.current.size === 2 && pinch && pinch.distance > 0) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      applyScale(pinch.scale * (distance / pinch.distance), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      return;
    }

    const start = dragStart.current;
    if (!start) return;
    setOffset(
      clampOffset(
        {
          x: start.offset.x + (e.clientX - start.pointer.x),
          y: start.offset.y + (e.clientY - start.pointer.y),
        },
        scale
      )
    );
  }

  function endPointer(e: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchStart.current = null;
    if (pointers.current.size === 0) {
      dragStart.current = null;
      setDragging(false);
    }
  }

  function onKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") applyScale(scale + STEP);
    else if (e.key === "-") applyScale(scale - STEP);
    else if (e.key === "0") reset();
    else if (e.key === "ArrowLeft") setOffset((o) => clampOffset({ ...o, x: o.x + PAN_KEY_STEP }, scale));
    else if (e.key === "ArrowRight") setOffset((o) => clampOffset({ ...o, x: o.x - PAN_KEY_STEP }, scale));
    else if (e.key === "ArrowUp") setOffset((o) => clampOffset({ ...o, y: o.y + PAN_KEY_STEP }, scale));
    else if (e.key === "ArrowDown") setOffset((o) => clampOffset({ ...o, y: o.y - PAN_KEY_STEP }, scale));
    else return;
    e.preventDefault();
  }

  const zoomed = scale > MIN_SCALE;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-b p-4">
        <div className="min-w-0">
          <DialogTitle className="truncate leading-snug">Provisionierung</DialogTitle>
          <DialogDescription className="text-sm">
            {caption ? `${caption} · ` : ""}Zoom: + / − · Verschieben: Pfeiltasten oder Ziehen · Zurücksetzen:
            0
          </DialogDescription>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-lg"
                onClick={() => applyScale(scale - STEP)}
                disabled={scale <= MIN_SCALE}
              >
                <MinusIcon />
                <span className="sr-only">Verkleinern</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Verkleinern (−)</TooltipContent>
          </Tooltip>
          <span className="w-14 text-center text-sm tabular-nums text-muted-foreground" aria-live="polite">
            {Math.round(scale * 100)} %
          </span>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-lg"
                onClick={() => applyScale(scale + STEP)}
                disabled={scale >= MAX_SCALE}
              >
                <PlusIcon />
                <span className="sr-only">Vergrößern</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Vergrößern (+)</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-lg" onClick={reset} disabled={!zoomed}>
                <RotateCcwIcon />
                <span className="sr-only">Zoom zurücksetzen</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Zurücksetzen (0)</TooltipContent>
          </Tooltip>
          <Button variant="outline" size="lg" onClick={onClose}>
            Schließen
          </Button>
        </div>
      </div>

      {/* role="application": die Fläche bringt eigene Tasten mit (+ − 0, Pfeile) und muss
          deshalb fokussierbar sein - die a11y-Regeln kennen die Rolle nicht als interaktiv. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        ref={viewportRef}
        role="application"
        /* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */
        tabIndex={0}
        aria-label="Provisionierungs-Bild - mit Plus und Minus zoomen, mit den Pfeiltasten verschieben"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onDoubleClick={(e) => applyScale(zoomed ? MIN_SCALE : 2, { x: e.clientX, y: e.clientY })}
        onKeyDown={onKeyDown}
        className={cn(
          // overflow-hidden: ohne das wuerde das per CSS-Transform hochskalierte Bild beim
          // Reinzoomen ueber den eigenen Grid-Bereich hinaus in die Werkzeugleiste darueber
          // hineinragen und sie optisch verdecken (Grid-Zeilen clippen Overflow nicht von
          // selbst).
          "relative touch-none overflow-hidden overscroll-contain bg-muted/30 outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50",
          zoomed ? (dragging ? "cursor-grabbing" : "cursor-grab") : "cursor-zoom-in"
        )}
      >
        <img
          src={src}
          alt={alt}
          draggable={false}
          style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})` }}
          className={cn(
            "absolute inset-0 m-auto max-h-full max-w-full object-contain select-none",
            !dragging && "transition-transform duration-150 motion-reduce:transition-none"
          )}
        />
      </div>
    </>
  );
}

interface ImageZoomDialogProps {
  src: string;
  alt: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Zusatzzeile im Kopf, z. B. "Stand 02.09.2026, 14:05". */
  caption?: string;
}

/**
 * Vollbild-Ansicht des Provisionierungs-Bildes: Zoom per Mausrad, Pinch, Doppelklick
 * oder Tasten (+ / − / 0), Verschieben durch Ziehen bzw. mit den Pfeiltasten.
 */
export function ImageZoomDialog({ src, alt, open, onOpenChange, caption }: ImageZoomDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        // Randlos über den ganzen Viewport - ohne 100vw, das auf Desktop die Scrollbar mitzählt.
        className="top-0 left-0 grid h-dvh max-h-none w-full max-w-none translate-x-0 translate-y-0 grid-rows-[auto_minmax(0,1fr)] gap-0 rounded-none p-0 ring-0 sm:max-w-none"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <ZoomStage src={src} alt={alt} caption={caption} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
