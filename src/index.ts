import express, { Request, Response, NextFunction } from "express";
import multer from "multer";
import { z } from "zod";
import { config } from "./config.js";
import { ingestPdf } from "./ingest.js";
import { query } from "./query.js";

const app = express();
app.use(express.json({ limit: "1mb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.MAX_PDF_SIZE_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== "application/pdf") {
      return cb(new Error("Only PDF files are accepted."));
    }
    cb(null, true);
  },
});

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true, env: config.NODE_ENV, ts: new Date().toISOString() });
});

app.post(
  "/api/ingest",
  upload.single("file"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded under field 'file'." });
      }
      const namespace = (req.body.namespace as string | undefined)?.trim() || "default";
      const result = await ingestPdf(req.file.buffer, namespace, req.file.originalname);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

const queryBody = z.object({
  question: z.string().min(1).max(2000),
  namespace: z.string().default("default"),
  topK: z.number().int().min(1).max(20).optional(),
});

app.post("/api/query", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { question, namespace, topK } = queryBody.parse(req.body);
    const result = await query(question, namespace, topK);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("[error]", err);
  const status = err instanceof z.ZodError ? 400 : 500;
  res.status(status).json({ error: err.message });
});

app.listen(config.PORT, () => {
  console.log(`rag-document-qa listening on :${config.PORT} (${config.NODE_ENV})`);
});
