export interface StructuredBinaryValue {
  kind: "binary";
  mimeType: string;
  sizeBytes: number;
  encoding: "base64";
  data: string;
  extension: string;
  previewable: boolean;
}

export type TagValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | StructuredBinaryValue;

export interface MetadataResult {
  fileName: string;
  fileSize?: number;
  tags: Record<string, TagValue>;
  error?: string;
}

export type OutputFormat = "json" | "table" | "both" | "csv";

export interface ExtractOptions {
  allTags?: boolean;
  groups?: string[];
  extractBinary?: boolean;
}

export interface CliOptions extends ExtractOptions {
  format: OutputFormat;
  output?: string;
  recursive?: boolean;
  fullValues?: boolean;
}
