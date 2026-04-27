import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  OPENAI_API_KEY: z.string().min(20, "OPENAI_API_KEY missing"),
  OPENAI_CHAT_MODEL: z.string().default("gpt-4o-mini"),
  OPENAI_EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),

  PINECONE_API_KEY: z.string().min(20, "PINECONE_API_KEY missing"),
  PINECONE_INDEX_NAME: z.string().default("rag-docs"),
  PINECONE_CLOUD: z.enum(["aws", "gcp", "azure"]).default("aws"),
  PINECONE_REGION: z.string().default("us-east-1"),

  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),

  MAX_PDF_SIZE_MB: z.coerce.number().positive().default(25),
  CHUNK_SIZE: z.coerce.number().int().positive().default(800),
  CHUNK_OVERLAP: z.coerce.number().int().nonnegative().default(120),
  DEFAULT_TOP_K: z.coerce.number().int().positive().default(5),
});

export const config = schema.parse(process.env);
export type Config = typeof config;
