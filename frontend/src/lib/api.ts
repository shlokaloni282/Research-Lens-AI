import type {
  AnswerResponse,
  AskPayload,
  ChunkingStrategy,
  ComparePayload,
  ComparisonResponse,
  ParserMode,
  UploadPaperResponse,
} from "./types";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

export function getApiBaseUrl(): string {
  return API_BASE;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { detail?: unknown };
    if (typeof data.detail === "string") return data.detail;
    if (Array.isArray(data.detail)) {
      return data.detail
        .map((item) =>
          typeof item === "object" && item && "msg" in item
            ? String((item as { msg: unknown }).msg)
            : String(item)
        )
        .join("; ");
    }
  } catch {
    // Fall back to status text
  }
  return `Request failed (${response.status} ${response.statusText})`;
}

export async function checkHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE}/health`, {
      cache: "no-store",
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function uploadPaper(
  file: File,
  options: {
    strategy: ChunkingStrategy;
    chunk_size: number;
    overlap: number;
    parser?: ParserMode;
  }
): Promise<UploadPaperResponse> {
  const params = new URLSearchParams({
    strategy: options.strategy,
    chunk_size: String(options.chunk_size),
    overlap: String(options.overlap),
    parser: options.parser ?? "hybrid",
    include_content: "false",
  });
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_BASE}/papers/upload?${params.toString()}`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }
  return (await response.json()) as UploadPaperResponse;
}

export async function askQuestion(
  payload: AskPayload,
  apiKey?: string
): Promise<AnswerResponse> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey && apiKey.trim()) {
    headers["X-Gemini-Api-Key"] = apiKey.trim();
  }
  const response = await fetch(`${API_BASE}/qa/ask`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }
  return (await response.json()) as AnswerResponse;
}

export async function comparePapers(
  payload: ComparePayload,
  apiKey?: string
): Promise<ComparisonResponse> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey && apiKey.trim()) {
    headers["X-Gemini-Api-Key"] = apiKey.trim();
  }
  const response = await fetch(`${API_BASE}/qa/compare`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }
  return (await response.json()) as ComparisonResponse;
}
