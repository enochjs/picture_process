import { useEffect, useState } from "react";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

export function useDragDrop(onDrop: (paths: string[]) => void) {
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    let disposed = false;

    const promise = getCurrentWebviewWindow().onDragDropEvent((event) => {
      if (disposed) {
        return;
      }

      const { type } = event.payload;

      if (type === "enter" || type === "over") {
        setIsDragging(true);
        return;
      }

      if (type === "leave") {
        setIsDragging(false);
        return;
      }

      if (type === "drop") {
        setIsDragging(false);
        onDrop(event.payload.paths);
      }
    });

    return () => {
      disposed = true;
      setIsDragging(false);
      void promise.then((unlisten) => unlisten());
    };
  }, [onDrop]);

  return { isDragging };
}
