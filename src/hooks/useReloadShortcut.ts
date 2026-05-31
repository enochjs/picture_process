import { useEffect } from "react";

/**
 * Ctrl+R / Cmd+R 重新加载客户端（与浏览器刷新一致）
 */
export function useReloadShortcut(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) {
        return;
      }

      if (event.key.toLowerCase() !== "r") {
        return;
      }

      event.preventDefault();
      window.location.reload();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
