import { Pinecone } from "@pinecone-database/pinecone";
import { OpenAIEmbeddings, ChatOpenAI } from "@langchain/openai";
import { config } from "./config.js";

export const pinecone = new Pinecone({ apiKey: config.PINECONE_API_KEY });

export const pineconeIndex = pinecone.index(config.PINECONE_INDEX_NAME);

export const embeddings = new OpenAIEmbeddings({
  apiKey: config.OPENAI_API_KEY,
  model: config.OPENAI_EMBEDDING_MODEL,
});

export const chatModel = new ChatOpenAI({
  apiKey: config.OPENAI_API_KEY,
  model: config.OPENAI_CHAT_MODEL,
  temperature: 0.1,
});
