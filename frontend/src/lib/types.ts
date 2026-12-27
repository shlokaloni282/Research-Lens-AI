export type ChunkingStrategy = "fixed" | "recursive" | "semantic";
export type ParserMode = "text" | "hybrid" | "markdown";

export interface ExtractedPage {
  page_number: number;
  text: string;
}

export interface PaperChunk {
  chunk_id: string;
  paper_id: string;
  source_filename: string;
  page_number: number;
  chunking_method: ChunkingStrategy;
  text: string;
}

export interface UploadPaperResponse {
  filename: string;
  total_pages: number;
  pages?: ExtractedPage[];
  chunks?: PaperChunk[];
  paper_id: string;
  chunking_method: ChunkingStrategy;
  parser?: ParserMode;
  chunk_size: number;
  overlap: number;
  chunk_count: number;
  cached?: boolean;
}

export interface StoredPaper {
  paper_id: string;
  filename: string;
  total_pages: number;
  chunking_method: ChunkingStrategy;
  parser?: ParserMode;
  chunk_count: number;
  chunk_size: number;
  overlap: number;
  uploaded_at: string;
}

export interface CitationItem {
  source_filename: string;
  page_number: number;
  chunk_id: string | null;
  score: number | null;
}

export interface DiagnosticChunk {
  paper_id: string | null;
  source_filename: string;
  page_number: number | null;
  chunk_id: string | null;
  score: number | null;
  text: string;
  text_truncated: boolean;
}

export interface AcceptedClaimDiagnostic {
  field: string;
  paper_id: string;
  claim: string;
  source_filename: string;
  page_number: number;
  chunk_id: string;
}

export interface RejectedClaimDiagnostic {
  field: string;
  paper_id: string;
  claim: string;
  source_filename: string;
  page_number: number;
  chunk_id: string;
  reason: string;
}

export interface RetrievalDiagnostics {
  query: string;
  paper_id: string | null;
  paper_ids: string[] | null;
  source_filename: string | null;
  retrieved_chunks: DiagnosticChunk[];
  raw_llm_output: unknown;
  accepted_claims: AcceptedClaimDiagnostic[];
  rejected_claims: RejectedClaimDiagnostic[];
}

export interface AnswerResponse {
  question: string;
  answer: string;
  has_sufficient_evidence: boolean;
  citations: CitationItem[];
  retrieved_chunks_count: number;
  abstention_reason: string | null;
  diagnostics: RetrievalDiagnostics | null;
}

export interface ComparisonClaim {
  claim: string;
  source_filename: string;
  page_number: number;
  chunk_id: string;
}

export interface ComparisonField {
  claims: ComparisonClaim[];
  not_reported: string | null;
}

export interface PaperComparison {
  paper_id: string;
  methodology: ComparisonField;
  dataset: ComparisonField;
  sample_size: ComparisonField;
  evaluation_metrics: ComparisonField;
  reported_results: ComparisonField;
  limitations: ComparisonField;
}

export interface ComparisonResponse {
  question: string;
  papers: PaperComparison[];
  retrieved_chunks_count: number;
  diagnostics: RetrievalDiagnostics | null;
}

export interface AskPayload {
  question: string;
  paper_ids?: string[];
  top_k?: number;
  include_diagnostics?: boolean;
}

export interface ComparePayload {
  question: string;
  paper_ids: string[];
  top_k?: number;
  include_diagnostics?: boolean;
}
