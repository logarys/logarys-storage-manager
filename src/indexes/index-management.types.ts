import { IndexDirection } from "mongodb";
export interface IndexFieldDefinition {
  field: string;
  direction: IndexDirection;
}
export interface IndexInspectionResult {
  exists: boolean;
  matchedBy?: "name" | "key";
  index?: Record<string, unknown>;
}
export interface CreateIndexResult {
  collection: string;
  indexName: string;
  created: boolean;
}
export interface DropIndexResult {
  collection: string;
  indexName: string;
  dropped: boolean;
}
export interface FieldCardinalityResult {
  collection: string;
  field: string;
  exact: boolean;
  cardinality: number;
  documentsWithField?: number;
  totalDocuments?: number;
  sampleSize?: number;
  durationMs: number;
}
