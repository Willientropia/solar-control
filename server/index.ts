import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import path from "path";
import { storage } from "./storage";

const app = express();

// Serve uploaded files (PDF faturas, generated invoices)
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));
const httpServer = createServer(app);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

import { setupCronJobs } from "./cron";

// Trigger restart
(async () => {
  try {
    const { pool } = await import("./db");
    // Migração idempotente: adiciona coluna UC nova e afrouxa constraint da legada
    await pool.query(`
      ALTER TABLE clientes ADD COLUMN IF NOT EXISTS unidade_consumidora_nova TEXT;
    `);
    await pool.query(`
      ALTER TABLE clientes ALTER COLUMN unidade_consumidora DROP NOT NULL;
    `);
    // Unique constraint (ignora se já existir)
    await pool.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'clientes_unidade_consumidora_nova_unique'
        ) THEN
          ALTER TABLE clientes
            ADD CONSTRAINT clientes_unidade_consumidora_nova_unique
            UNIQUE (unidade_consumidora_nova);
        END IF;
      END $$;
    `);
    log("Migração UC nova verificada e aplicada.");
  } catch (err) {
    console.error("Failed to apply UC nova migration:", err);
  }

  try {
    const { pool } = await import("./db");
    // Seleção manual de faturas no relatório da usina (default: incluída)
    await pool.query(`
      ALTER TABLE faturas ADD COLUMN IF NOT EXISTS incluir_relatorio BOOLEAN NOT NULL DEFAULT TRUE;
    `);
    // Configurações de relatório por usina (colunas, resumo e itens extras)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS relatorio_configs (
        id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
        usina_id VARCHAR NOT NULL UNIQUE REFERENCES usinas(id) ON DELETE CASCADE,
        colunas JSONB,
        resumo_boxes JSONB,
        itens_extras JSONB,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);
    // Relatório geral (várias usinas). Só cria a tabela nova; não mexe nas existentes.
    await pool.query(`
      CREATE TABLE IF NOT EXISTS relatorios_gerais (
        id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
        nome TEXT NOT NULL,
        usina_ids JSONB,
        itens_extras JSONB,
        faturas_override JSONB,
        incluir_extras_usinas BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);
    log("Migração configurações de relatório verificada e aplicada.");
  } catch (err) {
    console.error("Failed to apply relatório config migration:", err);
  }

  try {
    const fixStats = await storage.fixMonthConsistency();
    log(`Database maintenance: ${JSON.stringify(fixStats)}`);
  } catch (err) {
    console.error("Database maintenance failed:", err);
  }

  await registerRoutes(httpServer, app);

  // Initialize Cron Jobs
  setupCronJobs();

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
    },
    () => {
      log(`serving on port ${port}`);
    },
  );
})();
