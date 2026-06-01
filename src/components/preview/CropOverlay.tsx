import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  type CropHandle,
  type ImageLayout,
  computeImageLayout,
  imageRectToScreen,
  resizeCropByHandle,
  screenPointToSource,
  sourceRectToDisplayRect,
} from "@/lib/cropGeometry";
import { useImageStore } from "@/stores/imageStore";

interface CropOverlayProps {
  /** Intrinsic size of the preview image shown in the UI. */
  displayWidth: number;
  displayHeight: number;
  /** Full-resolution size used for crop/export coordinates. */
  sourceWidth: number;
  sourceHeight: number;
}

const HANDLE_HIT = 20;
const EDGE_THICKNESS = 10;

type HandleDef = {
  id: CropHandle;
  cursor: string;
  style: CSSProperties;
};

const CORNER_HANDLES: HandleDef[] = [
  {
    id: "nw",
    cursor: "nwse-resize",
    style: { left: 0, top: 0, width: HANDLE_HIT, height: HANDLE_HIT, transform: "translate(-50%, -50%)" },
  },
  {
    id: "ne",
    cursor: "nesw-resize",
    style: {
      left: "100%",
      top: 0,
      width: HANDLE_HIT,
      height: HANDLE_HIT,
      transform: "translate(-50%, -50%)",
    },
  },
  {
    id: "sw",
    cursor: "nesw-resize",
    style: {
      left: 0,
      top: "100%",
      width: HANDLE_HIT,
      height: HANDLE_HIT,
      transform: "translate(-50%, -50%)",
    },
  },
  {
    id: "se",
    cursor: "nwse-resize",
    style: {
      left: "100%",
      top: "100%",
      width: HANDLE_HIT,
      height: HANDLE_HIT,
      transform: "translate(-50%, -50%)",
    },
  },
];

const EDGE_HANDLES: HandleDef[] = [
  {
    id: "n",
    cursor: "ns-resize",
    style: {
      left: HANDLE_HIT / 2,
      top: 0,
      width: `calc(100% - ${HANDLE_HIT}px)`,
      height: EDGE_THICKNESS,
      transform: "translateY(-50%)",
    },
  },
  {
    id: "s",
    cursor: "ns-resize",
    style: {
      left: HANDLE_HIT / 2,
      top: "100%",
      width: `calc(100% - ${HANDLE_HIT}px)`,
      height: EDGE_THICKNESS,
      transform: "translateY(-50%)",
    },
  },
  {
    id: "w",
    cursor: "ew-resize",
    style: {
      left: 0,
      top: HANDLE_HIT / 2,
      width: EDGE_THICKNESS,
      height: `calc(100% - ${HANDLE_HIT}px)`,
      transform: "translateX(-50%)",
    },
  },
  {
    id: "e",
    cursor: "ew-resize",
    style: {
      left: "100%",
      top: HANDLE_HIT / 2,
      width: EDGE_THICKNESS,
      height: `calc(100% - ${HANDLE_HIT}px)`,
      transform: "translateX(-50%)",
    },
  },
];

const DRAG_HANDLES = [...EDGE_HANDLES, ...CORNER_HANDLES];

export function CropOverlay({
  displayWidth,
  displayHeight,
  sourceWidth,
  sourceHeight,
}: CropOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cropOverlay = useImageStore((state) => state.cropOverlay);
  const updateCropRect = useImageStore((state) => state.updateCropRect);
  const [layout, setLayout] = useState<ImageLayout | null>(null);
  const dragHandleRef = useRef<CropHandle | null>(null);

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    const updateLayout = () => {
      setLayout(
        computeImageLayout(
          element.clientWidth,
          element.clientHeight,
          displayWidth,
          displayHeight,
          16,
        ),
      );
    };

    updateLayout();
    const observer = new ResizeObserver(updateLayout);
    observer.observe(element);
    return () => observer.disconnect();
  }, [displayWidth, displayHeight]);

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      if (!dragHandleRef.current || !layout || !cropOverlay) {
        return;
      }

      const bounds = containerRef.current?.getBoundingClientRect();
      if (!bounds) {
        return;
      }

      const pointer = screenPointToSource(
        event.clientX - bounds.left,
        event.clientY - bounds.top,
        layout,
        displayWidth,
        displayHeight,
        sourceWidth,
        sourceHeight,
      );

      const next = resizeCropByHandle(
        {
          left: cropOverlay.left,
          top: cropOverlay.top,
          width: cropOverlay.width,
          height: cropOverlay.height,
        },
        dragHandleRef.current,
        pointer,
        sourceWidth,
        sourceHeight,
      );

      updateCropRect(next);
    };

    const onPointerUp = () => {
      dragHandleRef.current = null;
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [
    cropOverlay,
    displayHeight,
    displayWidth,
    layout,
    sourceHeight,
    sourceWidth,
    updateCropRect,
  ]);

  if (!cropOverlay || !layout) {
    return <div ref={containerRef} className="absolute inset-0 z-20 pointer-events-none" />;
  }

  const displayRect = sourceRectToDisplayRect(
    cropOverlay,
    sourceWidth,
    sourceHeight,
    displayWidth,
    displayHeight,
  );
  const screenRect = imageRectToScreen(displayRect, layout);

  return (
    <div ref={containerRef} className="absolute inset-0 z-20">
      <div
        className="absolute border-2 border-primary bg-primary/5"
        style={{
          left: screenRect.left,
          top: screenRect.top,
          width: screenRect.width,
          height: screenRect.height,
          boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.55)",
        }}
      >
        {DRAG_HANDLES.map((handle) => (
          <div
            key={handle.id}
            role="presentation"
            className="absolute touch-none"
            style={{
              cursor: handle.cursor,
              zIndex: handle.id.length === 1 ? 1 : 2,
              ...handle.style,
            }}
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              dragHandleRef.current = handle.id;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
          />
        ))}
      </div>
    </div>
  );
}
