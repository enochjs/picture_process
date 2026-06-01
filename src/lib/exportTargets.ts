import { stripExtension } from "@/lib/naming";
import {
  processedOutputFileName,
  resolveExtensionFromOperations,
} from "@/lib/outputFile";
import type { PreviewSelection } from "@/stores/imageStore";
import type { EditOperation, ImageEditState, ImageFile } from "@/types/image";
import type { ProcessedOutput } from "@/types/operationRecord";

export interface ExportTarget {
  sourcePath: string;
  operations: EditOperation[];
  outputName: string;
}

function buildOriginalTarget(
  file: ImageFile,
  editStates: Record<string, ImageEditState>,
): ExportTarget {
  const operations = editStates[file.id]?.appliedOperations ?? [];
  const outputName =
    operations.length > 0
      ? `${stripExtension(file.name)}.${resolveExtensionFromOperations(operations)}`
      : file.name;

  return {
    sourcePath: file.path,
    operations,
    outputName,
  };
}

function buildOutputTarget(output: ProcessedOutput): ExportTarget {
  return {
    sourcePath: output.previewPath,
    operations: [],
    outputName: processedOutputFileName(output),
  };
}

/** 有勾选 → 导出全部勾选；无勾选 → 仅导出当前预览视图 */
export function resolveExportTargets(input: {
  files: ImageFile[];
  outputs: ProcessedOutput[];
  batchCheckedOriginalIds: Record<string, boolean>;
  batchCheckedOutputIds: Record<string, boolean>;
  previewSelection: PreviewSelection | null;
  editStates: Record<string, ImageEditState>;
}): ExportTarget[] {
  const {
    files,
    outputs,
    batchCheckedOriginalIds,
    batchCheckedOutputIds,
    previewSelection,
    editStates,
  } = input;

  const checkedOriginals = files.filter((f) => batchCheckedOriginalIds[f.id]);
  const checkedOutputs = outputs.filter((o) => batchCheckedOutputIds[o.id]);

  if (checkedOriginals.length > 0 || checkedOutputs.length > 0) {
    return [
      ...checkedOriginals.map((f) => buildOriginalTarget(f, editStates)),
      ...checkedOutputs.map(buildOutputTarget),
    ];
  }

  if (previewSelection?.kind === "output") {
    const output = outputs.find((o) => o.id === previewSelection.outputId);
    return output ? [buildOutputTarget(output)] : [];
  }

  if (previewSelection?.kind === "file") {
    const file = files.find((f) => f.id === previewSelection.fileId);
    return file ? [buildOriginalTarget(file, editStates)] : [];
  }

  return [];
}
