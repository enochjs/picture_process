import { useCallback, useRef, useState } from "react";
import { importFiles } from "@/lib/tauri";
import { IMPORT_EXTENSIONS } from "@/lib/asset";
import { useImageStore } from "@/stores/imageStore";

export function useFileImport() {
  const createRecordWithFiles = useImageStore((s) => s.createRecordWithFiles);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const importInFlightRef = useRef(false);

  const importFromPaths = useCallback(
    async (paths: string[]) => {
      const uniquePaths = [...new Set(paths)];

      if (importInFlightRef.current || uniquePaths.length === 0) {
        return;
      }

      importInFlightRef.current = true;
      setIsImporting(true);
      setError(null);

      try {
        const files = await importFiles(uniquePaths);
        if (files.length > 0) {
          createRecordWithFiles(files);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "导入失败");
      } finally {
        importInFlightRef.current = false;
        setIsImporting(false);
      }
    },
    [createRecordWithFiles],
  );

  const pickFiles = useCallback(async () => {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const selected = await open({
      multiple: true,
      filters: [{ name: "Images and PDF", extensions: [...IMPORT_EXTENSIONS] }],
    });

    if (!selected) {
      return;
    }

    const paths = Array.isArray(selected) ? selected : [selected];
    await importFromPaths(paths);
  }, [importFromPaths]);

  return {
    importFromPaths,
    pickFiles,
    isImporting,
    error,
    clearError: () => setError(null),
  };
}
