import { pinecone } from "../src/clients.js";
import { config } from "../src/config.js";

async function main() {
  const existing = await pinecone.listIndexes();
  const has = existing.indexes?.some((i) => i.name === config.PINECONE_INDEX_NAME);

  if (has) {
    console.log(`Index '${config.PINECONE_INDEX_NAME}' already exists. Nothing to do.`);
    return;
  }

  console.log(`Creating Pinecone index '${config.PINECONE_INDEX_NAME}'...`);
  await pinecone.createIndex({
    name: config.PINECONE_INDEX_NAME,
    dimension: 1536, // text-embedding-3-small
    metric: "cosine",
    spec: {
      serverless: {
        cloud: config.PINECONE_CLOUD,
        region: config.PINECONE_REGION,
      },
    },
    waitUntilReady: true,
  });

  console.log(`Index '${config.PINECONE_INDEX_NAME}' is ready.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
