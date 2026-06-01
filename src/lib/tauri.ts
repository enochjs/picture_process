import { invoke } from "@tauri-apps/api/core";
import type { ExportOptions, ExportResult } from "@/types/export";
import type { EditOperation, ImageFile } from "@/types/image";

export async function importFiles(paths: string[]): Promise<ImageFile[]> {
  return invoke<ImageFile[]>("import_files", { paths });
}

export async function generateThumbnail(path: string): Promise<string> {
  return invoke<string>("generate_thumbnail", { path });
}

export async function generatePreview(
  path: string,
  operations: EditOperation[],
): Promise<{
  previewPath: string;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  size: number;
}> {
  return invoke("generate_preview", { path, operations });
}

export async function exportImage(
  path: string,
  outputPath: string,
  operations: EditOperation[],
): Promise<ExportResult> {
  return invoke("export_image", { path, outputPath, operations });
}

export async function exportBatch(
  items: Array<{ path: string; operations: EditOperation[]; outputName: string }>,
  options: ExportOptions,
): Promise<ExportResult[]> {
  return invoke("export_batch", { items, options });
}

export async function pickOutputDirectory(): Promise<string | null> {
  return invoke<string | null>("pick_output_directory");
}

export async function loadImageSession(): Promise<string | null> {
  return invoke<string | null>("load_image_session");
}

export async function saveImageSession(payload: string): Promise<void> {
  return invoke("save_image_session", { payload });
}
