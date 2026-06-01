/** 操作名 + 原图主文件名 + 操作时间（用于展示与导出） */
export function buildProcessedDisplayName(
  operationName: string,
  originalFileName: string,
  performedAt: Date,
): string {
  const base = stripExtension(originalFileName);
  const stamp = formatOperationTime(performedAt);
  return `${operationName}_${base}_${stamp}`;
}

export function stripExtension(fileName: string): string {
  const i = fileName.lastIndexOf(".");
  if (i <= 0) {
    return fileName;
  }
  return fileName.slice(0, i);
}

/** yyyyMMddHHmmss */
export function formatOperationTime(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}` +
    `${pad(d.getMonth() + 1)}` +
    `${pad(d.getDate())}` +
    `${pad(d.getHours())}` +
    `${pad(d.getMinutes())}` +
    `${pad(d.getSeconds())}`
  );
}

/** 如 压缩1[原始](2)、压缩2[压缩1](1) */
export function buildOperationStepLabel(input: {
  operationName: string;
  operationIndex: number;
  sourceStep: { operationName: string; operationIndex: number } | null;
  outputCount: number;
}): string {
  const source = input.sourceStep
    ? `${input.sourceStep.operationName}${input.sourceStep.operationIndex}`
    : "原始";
  return `${input.operationName}${input.operationIndex}[${source}](${input.outputCount})`;
}

/** 步骤在 Tab / 来源引用中的短名，如 压缩1 */
export function formatOperationStepRef(
  operationName: string,
  operationIndex: number,
): string {
  return `${operationName}${operationIndex}`;
}

export function defaultRecordName(createdAt: number): string {
  const d = new Date(createdAt);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `批次 ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
