import {
  isOutputEditSourceId,
  parseOutputEditSourceId,
} from "@/lib/outputEditSource";
import type { PreviewSelection } from "@/types/preview";
import type { ImageFile } from "@/types/image";
import type { ProcessedOutput } from "@/types/operationRecord";

function resolveOriginalTargetIds(
  recordFiles: ImageFile[],
  batchCheckedOriginalIds: Record<string, boolean>,
  previewFileId: string,
): string[] {
  const checked = recordFiles.filter((file) => batchCheckedOriginalIds[file.id]);
  if (checked.length >= 2) {
    return checked.map((file) => file.id);
  }
  if (checked.length === 1) {
    return [checked[0]!.id];
  }
  return [previewFileId];
}

export type EditTargetContext =
  | { kind: "original"; targetIds: string[] }
  | { kind: "output"; targets: ProcessedOutput[] };

/** 勾选原图优先于预览中的操作后结果 */
export function resolveEditTargetContext(input: {
  recordFiles: ImageFile[];
  recordOutputs: ProcessedOutput[];
  batchCheckedOriginalIds: Record<string, boolean>;
  batchCheckedOutputIds: Record<string, boolean>;
  previewSelection: PreviewSelection | null;
  editorFileId: string;
}): EditTargetContext {
  const {
    recordFiles,
    recordOutputs,
    batchCheckedOriginalIds,
    batchCheckedOutputIds,
    previewSelection,
    editorFileId,
  } = input;

  const checkedOriginals = recordFiles.filter((file) => batchCheckedOriginalIds[file.id]);
  if (checkedOriginals.length > 0) {
    return {
      kind: "original",
      targetIds: resolveOriginalTargetIds(
        recordFiles,
        batchCheckedOriginalIds,
        previewSelection?.kind === "file"
          ? previewSelection.fileId
          : recordFiles[0]?.id ?? editorFileId,
      ),
    };
  }

  const checkedOutputs = recordOutputs.filter((output) => batchCheckedOutputIds[output.id]);
  if (checkedOutputs.length > 0) {
    return {
      kind: "output",
      targets: checkedOutputs.length >= 2 ? checkedOutputs : [checkedOutputs[0]!],
    };
  }

  if (previewSelection?.kind === "file") {
    return { kind: "original", targetIds: [previewSelection.fileId] };
  }

  if (previewSelection?.kind === "output") {
    const output = recordOutputs.find((item) => item.id === previewSelection.outputId);
    return { kind: "output", targets: output ? [output] : [] };
  }

  if (!isOutputEditSourceId(editorFileId)) {
    return { kind: "original", targetIds: [editorFileId] };
  }

  const outputId = parseOutputEditSourceId(editorFileId);
  const output = recordOutputs.find((item) => item.id === outputId);
  return { kind: "output", targets: output ? [output] : [] };
}
