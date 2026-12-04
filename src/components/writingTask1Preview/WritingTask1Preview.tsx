import { useEffect, useRef, useState } from "react";
import { Loader2, X, ZoomIn } from "lucide-react";
import { ModalCard, ModalTitle } from "@/components/ui/ModalCard";
import { isPdfSrc as isPdf } from "@/lib/loadImageForPdf";
import { cn } from "@/lib/utils";
import type { ChartStatus } from "@/lib/task1Chart";
import { Button } from "@/components/ui/Button";

interface Task1 {
  image: string;
  report: string;
}

interface Props {
  task1: Task1;
  /**
   * Where the chart is on its way from the database (useTask1ChartState). Leave
   * it out when the image is already in hand, as in Relax mode.
   */
  chartStatus?: ChartStatus;
  onRetryChart?: () => void;
  /** Mock Exam: the question set as on the exam paper, with no box round it. */
  paper?: boolean;
  /** Click the chart to see it large. Not for Mock Exam: the real test has no zoom. */
  zoomable?: boolean;
}

// Pictures that have already been drawn once this visit. The question picker comes
// back round to the same chart, and the loader should not flash over one the
// browser already has. These are the same strings task1Chart.ts caches, so
// this holds references, not copies.
const drawn = new Set<string>();

// The frame is the same box before, during and after the picture arrives, so
// the question text above it never jumps. 3:2 is the shape the <img> already
// reserves through its width and height.
function ChartFrame({ src, zoomable, onBroken }: { src: string; zoomable: boolean; onBroken: () => void }) {
  const pdf = src !== "" && isPdf(src);
  // A PDF has no load event to wait for; once it is in hand it shows.
  const [painted, setPaintedState] = useState(() => pdf || drawn.has(src));
  const imgRef = useRef<HTMLImageElement>(null);
  const [zoomed, setZoomed] = useState(false);
  const canZoom = zoomable && !pdf && src !== "" && painted;

  const markPainted = () => {
    drawn.add(src);
    setPaintedState(true);
  };

  // A picture that finished before React attached onLoad would leave the loader up for good.
  useEffect(() => {
    if (imgRef.current?.complete) {
      drawn.add(src);
      setPaintedState(true);
    }
  }, [src]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-gray-200 dark:border-neutral-800 bg-white">
      {src === "" ? (
        <div className="aspect-[3/2] w-full" />
      ) : pdf ? (
        <object data={src} type="application/pdf" title="Task 1 chart" className="w-full h-[520px]">
          <iframe src={src} className="w-full h-[520px] border-0" title="Task 1 chart" />
        </object>
      ) : (
        // A chart that cannot be drawn swaps the frame for "Try again", not a spinner for ever.
        <img
          ref={imgRef}
          src={src}
          alt="Task 1 chart or diagram"
          width={1200}
          height={800}
          decoding="async"
          onLoad={markPainted}
          onError={onBroken}
          className="w-full h-auto object-contain"
        />
      )}
      {canZoom && (
        <>
          {/* Over the whole picture, so a click anywhere on the chart opens it. */}
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label="Enlarge the chart"
            title="Enlarge the chart"
            className="group absolute inset-0 flex cursor-zoom-in items-start justify-end p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue-500"
          >
            <span className="flex size-8 items-center justify-center rounded-md border border-gray-200 bg-white/90 text-gray-600 opacity-70 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <ZoomIn aria-hidden="true" className="size-4" />
            </span>
          </button>
          <ModalCard open={zoomed} onClose={() => setZoomed(false)}>
            {/* A click beside the picture closes it, like any lightbox. */}
            <div className="flex size-full items-center justify-center" onClick={() => setZoomed(false)}>
              <div className="relative max-h-full max-w-[1400px] overflow-auto rounded-xl bg-white p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <ModalTitle className="sr-only">Task 1 chart, enlarged</ModalTitle>
                <img src={src} alt="Task 1 chart or diagram, enlarged" className="block max-h-[calc(100dvh-4rem)] w-auto max-w-full object-contain" />
                <button
                  type="button"
                  onClick={() => setZoomed(false)}
                  aria-label="Close"
                  className="absolute right-3 top-3 flex size-9 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-700 shadow-sm hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue-500"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </div>
            </div>
          </ModalCard>
        </>
      )}
      <span role="status" className="sr-only">{painted ? "" : "Loading chart…"}</span>
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-0 flex items-center justify-center bg-gray-100 dark:bg-neutral-800 transition-opacity duration-300",
          painted && "pointer-events-none opacity-0",
        )}
      >
        <div className="absolute inset-0 animate-pulse bg-gray-200/70 dark:bg-neutral-700/40 motion-reduce:animate-none" />
        <span className="relative inline-flex items-center gap-2 text-xs font-medium text-gray-500 dark:text-neutral-400">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          Loading chart…
        </span>
      </div>
    </div>
  );
}

function ChartError({ onRetry }: { onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 dark:border-neutral-800 bg-gray-50 dark:bg-neutral-950 px-4 py-10 text-center"
    >
      <div>
        <p className="text-sm font-semibold text-gray-900 dark:text-neutral-100">The chart did not load.</p>
        <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">Check your connection, then try again. Your writing is safe.</p>
      </div>
      {onRetry && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export default function WritingTask1Preview({ task1, chartStatus, onRetryChart, paper = false, zoomable = false }: Props) {
  // The picture that arrived but would not draw (a damaged file). Trying again fetches it afresh.
  const [broken, setBroken] = useState<string | null>(null);
  const status: ChartStatus = broken !== null && broken === task1.image ? "error" : (chartStatus ?? (task1.image ? "ready" : "none"));
  const retry = onRetryChart && (() => {
    setBroken(null);
    onRetryChart();
  });
  return (
    <div className={cn("space-y-4", paper ? "text-base" : "text-sm")}>
      <div className={cn("font-bold text-gray-900 dark:text-neutral-100 leading-relaxed", !paper && "border border-gray-200 dark:border-neutral-800 p-4")}>
        <p className="mb-4">{task1.report}</p>
        <p>Summarise the information by selecting and reporting the main features, and make comparisons where relevant.</p>
      </div>
      {status === "error" ? (
        <ChartError onRetry={retry} />
      ) : status !== "none" ? (
        // Keyed by the picture, so a new chart starts with the loader up again.
        <ChartFrame key={task1.image} src={task1.image} zoomable={zoomable} onBroken={() => setBroken(task1.image)} />
      ) : null}
    </div>
  );
}
