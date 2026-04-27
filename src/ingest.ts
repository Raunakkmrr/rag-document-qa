import { v4 as uuid } from "uuid";
import pdfParse from "pdf-parse";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { embeddings, pineconeIndex } from "./clients.js";
import { config } from "./config.js";

export interface IngestResult {
  documentId: string;
  chunks: number;
  tokensIndexed: number;
  namespace: string;
}

/**
 * Parse a PDF, split into chunks, embed, and upsert into Pinecone.
 *
 * Tradeoffs:
 *  - We strip null bytes that pdf-parse occasionally leaves in. They poison
 *    embeddings and break Pinecone metadata.
 *  - We compute an approximate token count via the 4-chars-per-token heuristic.
 *    Good enough for usage logging; for hard limits use tiktoken.
 *  - We reuse one OpenAI embedding call per batch of 16 chunks. Higher batch
 *    sizes hit the 8191-token request cap on text-embedding-3-small with long
 *    chunks; 16×800 = 12,800 chars ≈ 3,200 tokens, safely under.
 */
export async function ingestPdf(
  buffer: Buffer,
  namespace: string,
  filename = "uploaded.pdf",
): Promise<IngestResult> {
  const documentId = `doc_${uuid().slice(0, 8)}`;
  const parsed = await pdfParse(buffer);
  const cleaned = parsed.text.replace(/\u0000/g, "").trim();

  if (!cleaned) {
    throw new Error("PDF appears to be empty or scanned (no extractable text).");
  }

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: config.CHUNK_SIZE,
    chunkOverlap: config.CHUNK_OVERLAP,
  });

  const chunks = await splitter.createDocuments([cleaned], [{
    documentId,
    filename,
    namespace,
  }]);

  const ns = pineconeIndex.namespace(namespace);

  const BATCH = 16;
  let totalChars = 0;

  for (let i = 0; i < chunks.length; i += BATCH) {
    const batch = chunks.slice(i, i + BATCH);
    const texts = batch.map((c) => c.pageContent);
    const vectors = await embeddings.embedDocuments(texts);

    const upserts = batch.map((chunk, j) => {
      const chunkIndex = i + j;
      totalChars += chunk.pageContent.length;
      return {
        id: `${documentId}#chunk_${chunkIndex}`,
        values: vectors[j],
        metadata: {
          documentId,
          filename,
          namespace,
          chunkIndex,
          text: chunk.pageContent.slice(0, 1500), // metadata cap is 40KB / record
        },
      };
    });

    await ns.upsert(upserts);
  }

  return {
    documentId,
    chunks: chunks.length,
    tokensIndexed: Math.round(totalChars / 4),
    namespace,
  };
}
