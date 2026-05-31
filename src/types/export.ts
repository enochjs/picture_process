export interface ExportOptions {
  outputDir: string;
  naming: "original" | "suffix" | "custom";
  customSuffix?: string;
  overwrite: boolean;
  applyToAll: boolean;
}

export interface ExportResult {
  inputPath: string;
  outputPath: string;
  success: boolean;
  error?: string;
}
