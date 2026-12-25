/** A single file in an offline painter's export manifest. */
export interface ExportedAsset {
  slot: string;
  file: string;
  width: number;
  height: number;
  alpha: boolean;
  source: string;
  seed?: number | null;
  quality?: number;
  inputs?: Record<string, string>;
  plate?: string;
  plateSha256?: string;
  bytes: number;
  sha256: string;
}
