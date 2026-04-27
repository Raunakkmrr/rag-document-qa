import { embeddings, chatModel, pineconeIndex } from "./clients.js";
import { config } from "./config.js";

export interface QueryResult {
  answer: string;
  sources: { id: string; score: number; preview: string }[];
  tokensUsed: { prompt: number; completion: number };
}

const SYSTEM_PROMPT = `You are a precise, grounded assistant.
You will be given a USER QUESTION and a set of SOURCE CHUNKS retrieved from a
document corpus. Each chunk has an ID. Answer ONLY using the provided chunks.
If the answer is not present, say "Not found in the provided sources."
After every factual statement, cite the chunk ID(s) you used in square brackets,
like [src:doc_abcd#chunk_3]. Keep answers concise and concrete.`;

function buildPrompt(question: string, hits: { id: string; text: string }[]): string {
  const sourceBlock = hits
    .map((h) => `--- ${h.id} ---\n${h.text}`)
    .join("\n\n");
  return `USER QUESTION:\n${question}\n\nSOURCE CHUNKS:\n${sourceBlock}\n\nAnswer:`;
}

export async function query(
  question: string,
  namespace: string,
  topK: number = config.DEFAULT_TOP_K,
): Promise<QueryResult> {
  if (!question.trim()) {
    throw new Error("Question is empty.");
  }

  const ns = pineconeIndex.namespace(namespace);
  const queryVec = await embeddings.embedQuery(question);

  const search = await ns.query({
    vector: queryVec,
    topK,
    includeMetadata: true,
  });

  const hits = (search.matches ?? []).map((m) => ({
    id: m.id,
    score: m.score ?? 0,
    text: String(m.metadata?.text ?? ""),
  }));

  if (hits.length === 0) {
    return {
      answer: "Not found in the provided sources.",
      sources: [],
      tokensUsed: { prompt: 0, completion: 0 },
    };
  }

  const prompt = buildPrompt(question, hits);
  const response = await chatModel.invoke([
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: prompt },
  ]);

  const usage = (response as unknown as { usage_metadata?: { input_tokens?: number; output_tokens?: number } })
    .usage_metadata ?? {};

  return {
    answer: String(response.content),
    sources: hits.map((h) => ({
      id: h.id,
      score: h.score,
      preview: h.text.slice(0, 240),
    })),
    tokensUsed: {
      prompt: usage.input_tokens ?? 0,
      completion: usage.output_tokens ?? 0,
    },
  };
}
