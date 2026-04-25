export interface RetentionRunResult {
  startedAt: Date;
  finishedAt: Date;
  durationMs: number;
  dryRun: boolean;
  retentionDays: number;
  thresholdDate: Date;
  scannedCollections: number;
  droppedCollections: string[];
  failedCollections: { name: string; error: string }[];
}
export interface MaintenanceRunMetadata {
  _id: string;
  type: "retention" | "indexes";
  status: "success" | "error" | "skipped";
  startedAt: Date;
  finishedAt: Date;
  durationMs: number;
  result?: Record<string, unknown>;
  error?: string;
}
