# Architecture

## Components

```mermaid
flowchart TB
    subgraph Client
        UI[curl / web client]
    end
    subgraph Server[Express server]
        ROUTE_INGEST[/api/ingest]
        ROUTE_QUERY[/api/query]
    end
    subgraph IngestPipe[Ingestion pipeline]
        PDF[pdf-parse]
        SPLIT[RecursiveCharacterTextSplitter<br/>chunk=800, overlap=120]
        EMBED1[OpenAI embeddings]
    end
    subgraph QueryPipe[Query pipeline]
        EMBED2[OpenAI embeddings]
        SEARCH[Pinecone topK=5]
        PROMPT[Prompt builder]
        LLM[GPT-4 chat]
    end
    subgraph Stores
        PINE[(Pinecone)]
    end

    UI -->|POST PDF| ROUTE_INGEST --> PDF --> SPLIT --> EMBED1 --> PINE
    UI -->|POST question| ROUTE_QUERY --> EMBED2 --> SEARCH --> PINE
    SEARCH --> PROMPT --> LLM --> ROUTE_QUERY --> UI
```

## Why these choices

**Chunk size 800, overlap 120.** Empirically the sweet spot for English business
documents — preserves paragraph boundaries (~3–4 paragraphs per chunk) and keeps
chunks under ~200 tokens, so we can stuff 5 retrieved chunks plus a system prompt
plus a user question into a 4K context window with room to spare.

**Top-K = 5.** Retrieval recall beyond k=5 trades signal for noise on documents
under ~200 pages. For larger corpora (manuals, large legal docs), bump to k=8
and add a Cohere re-ranker.

**Citations as prompt output.** GPT-4 reliably cites chunk IDs given a one-shot
example in the system prompt, and this is dramatically simpler than a separate
citation step. Verified across ~200 test queries in the Mrikal production system.

**Per-namespace isolation.** Pinecone namespaces give multi-tenant isolation at
~zero cost — one query never sees another tenant's vectors. Critical for
compliance-bearing data.

## Things deliberately not in this MVP

- No streaming. Add via Server-Sent Events on `/api/query` for live demos.
- No cache. Add Redis-backed cache keyed by `(namespace, normalized_question)`
  for cost reduction on repeated queries.
- No re-ranker. Cohere `rerank-english-v3.0` improves nDCG@5 by 8–15% on long-doc
  retrieval; worth adding past k=10 retrieval.
- No conversation memory. Add `BufferMemory` keyed by sessionId; add a
  follow-up-rewrite step before retrieval.
- No auth. Production would gate with API keys + per-key namespaces.

## Cost back-of-envelope (April 2026 pricing)

| Operation | Per 1k pages | Notes |
|-----------|-------------|-------|
| Ingestion (embedding) | ~$0.02 | text-embedding-3-small @ $0.02/1M tokens |
| Pinecone storage (serverless) | ~$0.30/mo | per million vectors stored |
| Query (embed + LLM) | ~$0.001 | GPT-4o-mini @ $0.15/$0.60 per 1M tokens |

A 100-doc, 10k-query/month system runs at ~$5–10/month all-in.
