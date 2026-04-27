# rag-document-qa

A production-shaped Retrieval-Augmented Generation (RAG) service that ingests PDFs,
embeds them into Pinecone, and answers grounded questions with citations using GPT-4
via LangChain.js.

This is a public, sanitized version of the architecture I built at Mrikal Studios
for a pharma analytics layer (LangChain + Pinecone + OpenAI) — see resume for context.

> **Author:** Raunak Kumar — Senior Full-Stack + AI/LLM Engineer
> **Stack:** TypeScript, Node.js, Express, LangChain.js, Pinecone, OpenAI GPT-4
> **License:** MIT

---

## What it does

```mermaid
flowchart LR
    A[Client uploads PDF] -->|POST /api/ingest| B[Express server]
    B --> C[pdf-parse: extract text]
    C --> D[RecursiveCharacterTextSplitter: chunk]
    D --> E[OpenAI text-embedding-3-small]
    E --> F[(Pinecone index)]

    G[Client asks question] -->|POST /api/query| B
    B --> H[Embed question]
    H --> I[Pinecone similarity search top-k=5]
    I --> J[Build context + prompt]
    J --> K[GPT-4 with citations]
    K -->|JSON answer + sources| G
```

A user uploads a PDF; the server splits it into ~800-token chunks, embeds each
with `text-embedding-3-small`, and upserts into a Pinecone index. When the user
asks a question, the server embeds the question, retrieves the 5 most similar
chunks, builds a prompt with explicit "answer only from these sources, cite them"
instructions, and calls GPT-4. The response includes the answer plus the chunk
IDs it grounded the answer on.

## Why it's structured this way

- **`text-embedding-3-small`** is 5× cheaper than `ada-002` and indistinguishable
  in retrieval quality on documents under ~50k tokens. Default for new projects.
- **Recursive splitter with 800/120 chunk/overlap** preserves paragraph integrity
  while keeping chunks small enough to feed many into context.
- **Top-k=5** is the sweet spot for QA over docs <500 pages; higher k adds noise.
- **Citations are a prompt-engineering output**, not a separate retrieval step,
  because GPT-4 will faithfully cite chunk IDs given a clear instruction and example.
- **No conversation memory in this MVP** — for multi-turn, plug in `BufferMemory`
  keyed by session ID. See `docs/extending.md`.

## API

### `POST /api/ingest`
Multipart file upload. Field name: `file`. PDF only, max 25 MB.

```bash
curl -X POST http://localhost:3000/api/ingest \
  -F "file=@./my-doc.pdf" \
  -F "namespace=team-alpha"
```

Response:
```json
{
  "documentId": "doc_8f2d…",
  "chunks": 47,
  "tokensIndexed": 38214,
  "namespace": "team-alpha"
}
```

### `POST /api/query`
Ask a grounded question.

```bash
curl -X POST http://localhost:3000/api/query \
  -H "Content-Type: application/json" \
  -d '{"question":"What was Q3 revenue?","namespace":"team-alpha","topK":5}'
```

Response:
```json
{
  "answer": "Q3 revenue was $4.2M, up 18% YoY [src:doc_8f2d#chunk_12].",
  "sources": [
    { "id": "doc_8f2d#chunk_12", "score": 0.89, "preview": "Q3 results showed…" }
  ],
  "tokensUsed": { "prompt": 1820, "completion": 64 }
}
```

### `GET /api/health`
Liveness probe.

## Local setup (3 minutes)

```bash
git clone https://github.com/Raunakkmrr/rag-document-qa.git
cd rag-document-qa
npm install
cp .env.example .env
# Fill in OPENAI_API_KEY and PINECONE_API_KEY
npm run dev
```

You'll need:
- A Pinecone account (free tier works), with an index named `rag-docs`
  (1536 dimensions, cosine distance, serverless on AWS us-east-1).
- An OpenAI API key with access to `gpt-4o-mini` and `text-embedding-3-small`.

Create the Pinecone index:
```bash
npm run pinecone:init
```

## Deploy

One-command deploy:
- **Railway:** point at this repo, set env vars, done. Default `npm start`.
- **Render:** same. Free tier OK for demos.
- **Fly.io:** `fly launch` reads the included `Dockerfile` (TODO: add).

## Roadmap (real things, not pixie dust)

- [ ] Streaming responses via Server-Sent Events
- [ ] Hybrid search (BM25 + dense) for better recall on technical docs
- [ ] Re-ranker (Cohere or `bge-reranker`) on top-20 → top-5
- [ ] Conversation memory keyed by session
- [ ] Token-budget controller (auto-truncates retrieved context)
- [ ] Per-namespace quota + multi-tenant isolation

## Where this came from

I built the production version of this at Mrikal Studios for an enterprise pharma
client — natural-language analytics over a corpus of internal compliance and order
documents, used by ~1,000 sales reps. This public version strips the proprietary
parts and keeps the architecture intact.

For a 3-min walkthrough video, see [the demo Loom](LOOM_URL_HERE).

---

## About the author

**Raunak Kumar** — Senior Full-Stack + AI/LLM Engineer based in Gurugram, India.
5+ years shipping production web/mobile products; the last 18 months focused on
LLM integration. Currently leading a 5–11 engineer team at Mrikal Studios.

- 📫 raunak.k20205@gmail.com
- 🐙 [github.com/Raunakkmrr](https://github.com/Raunakkmrr)
- 💼 [LinkedIn](https://linkedin.com/in/raunakkmrr)
- 🛠 Open for freelance contracts — full-stack builds and AI-feature integration.
