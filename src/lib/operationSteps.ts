import { buildOperationStepLabel } from "@/lib/naming";
import type { OperationRecord, OperationStep, ProcessedOutput } from "@/types/operationRecord";

export function getRecordOutputs(record: OperationRecord): ProcessedOutput[] {
  return record.operationSteps.flatMap((step) => step.outputs);
}

export function isRecordNonEmpty(record: OperationRecord): boolean {
  return record.files.length > 0 || getRecordOutputs(record).length > 0;
}

export function findOutputInRecord(
  record: OperationRecord,
  outputId: string,
): ProcessedOutput | undefined {
  for (const step of record.operationSteps) {
    const found = step.outputs.find((output) => output.id === outputId);
    if (found) {
      return found;
    }
  }
  return undefined;
}

export function findStepByOutputId(
  record: OperationRecord,
  outputId: string,
): OperationStep | undefined {
  return record.operationSteps.find((step) =>
    step.outputs.some((output) => output.id === outputId),
  );
}

export function findStepById(
  record: OperationRecord,
  stepId: string,
): OperationStep | undefined {
  return record.operationSteps.find((step) => step.id === stepId);
}

export function buildNextOperationStepMeta(
  record: OperationRecord,
  sourceStepId: string | null,
  operationName: string,
  performedAt: number,
  outputCount: number,
): Pick<
  OperationStep,
  "stepNumber" | "operationIndex" | "label" | "sourceStepId" | "operationName" | "performedAt"
> {
  const stepNumber = record.operationSteps.length + 1;
  const operationIndex =
    record.operationSteps.filter((step) => step.operationName === operationName).length +
    1;
  const sourceStep = sourceStepId
    ? findStepById(record, sourceStepId)
    : undefined;

  return {
    stepNumber,
    operationIndex,
    label: buildOperationStepLabel({
      operationName,
      operationIndex,
      sourceStep: sourceStep
        ? {
            operationName: sourceStep.operationName,
            operationIndex: sourceStep.operationIndex,
          }
        : null,
      outputCount,
    }),
    sourceStepId,
    operationName,
    performedAt,
  };
}

export function resolveSourceStepIdForOutputs(
  record: OperationRecord,
  outputs: ProcessedOutput[],
  fallbackOutputId: string,
): string | null {
  if (outputs.length === 0) {
    const fallback = findOutputInRecord(record, fallbackOutputId);
    return fallback?.operationStepId ?? null;
  }

  const stepIds = new Set(outputs.map((output) => output.operationStepId));
  if (stepIds.size === 1) {
    return [...stepIds][0] ?? null;
  }

  const fallback = findOutputInRecord(record, fallbackOutputId);
  return fallback?.operationStepId ?? outputs[0]?.operationStepId ?? null;
}
