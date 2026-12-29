import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { assertProductionConfig, config } from "./config.js";
import { asyncHandler, csrfOriginCheck, errorHandler, requireAuth, securityHeaders } from "./middleware.js";
import diagnosticsRouter from "./routes/diagnostics.js";
import authRouter from "./routes/auth.js";
import stateRouter from "./routes/state.js";
import generateRouter from "./routes/generate.js";
import geminiRouter from "./routes/gemini.js";
import youtubeRouter from "./routes/youtube.js";
import chatRouter from "./routes/chat.js";
import exportRouter from "./routes/export.js";
import devLaunchReadinessRouter from "./routes/devLaunchReadiness.js";
import { getAIUserKey, getPersistedUsageSnapshot } from "./services/aiGuard.js";
import { supportRecipient } from "./services/support.js";

assertProductionConfig();

const app = express();
app.disable("x-powered-by");

if (config.isProduction || process.env.VERCEL) {
  app.set("trust proxy", 1);
}

app.use(securityHeaders);
app.use(cors({ origin: config.corsOrigins, credentials: true }));
app.use("/api", csrfOriginCheck);
app.use("/api/export/thumbnail", express.json({ limit: "8mb" }));
app.use(express.json({ limit: "4mb" }));
app.use(cookieParser());

const persistence = config.neonUrl ? "neon" : config.supabaseUrl && config.supabaseServiceRoleKey
  ? "supabase" : process.env.VERCEL ? "unavailable" : "sqlite";

app.get("/api/health", (_req, res) => {
  res.json({ ok: persistence !== "unavailable", persistence });
});

app.get(
  "/api/settings/status",
  requireAuth,
  asyncHandler(async (req, res) => {
    const freellmapiActive =
      Boolean(config.freellmapiApiKey) || config.preferredProvider === "freellmapi";
    const providers = {
      gemini: Boolean(config.geminiApiKey),
      freellmapi: freellmapiActive,
      groq: Boolean(config.groqApiKey),
      openrouter: Boolean(config.openrouterApiKey),
      openai: Boolean(config.openaiApiKey),
      youtube: Boolean(config.youtubeApiKey),
    };
    const activeModel =
      config.preferredProvider === "freellmapi" && freellmapiActive
        ? config.freellmapiModel
        : config.geminiApiKey && config.preferredProvider !== "freellmapi"
          ? config.geminiModel
          : freellmapiActive
            ? config.freellmapiModel
            : config.groqApiKey
              ? config.groqModel
              : config.openrouterApiKey
                ? config.openrouterModel
                : config.openaiApiKey
                  ? config.openaiModel
                  : null;

    const usage = await getPersistedUsageSnapshot(getAIUserKey(req.user?.id, req.ip));
    res.json({
      ok: persistence !== "unavailable",
      providers,
      preferredProvider: config.preferredProvider || null,
      aiConfigured: Boolean(activeModel),
      activeModel,
      imageModel: providers.gemini ? config.geminiImageModel : null,
      persistence,
      support: supportRecipient(process.env.UPI_ID, process.env.UPI_PAYEE_NAME),
      usage,
    });
  })
);

app.use("/api", (req, res, next) => {
  if (persistence === "unavailable" && req.path !== "/auth/logout") {
    return res.status(503).json({ error: "Cloud storage is unavailable. Sign-in and saving are temporarily paused." });
  }
  next();
});
app.use("/api/diagnostics", diagnosticsRouter);
app.use("/api/auth", authRouter);
app.use("/api/state", stateRouter);
app.use("/api/generate", generateRouter);
app.use("/api/gemini", geminiRouter);
app.use("/api/youtube", youtubeRouter);
app.use("/api/chat", chatRouter);
app.use("/api/export", exportRouter);

if (!config.isProduction && !process.env.VERCEL) {
  app.use("/api/dev/launch-readiness", devLaunchReadinessRouter);
}

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found." });
});

app.use(errorHandler);

export { app };
export default app;

if (!process.env.VERCEL && process.env.NODE_ENV !== "test") {
  app.listen(config.port, "0.0.0.0", () => {
    console.log(`Wavelength backend running at http://localhost:${config.port}`);
    const activeProviders = [
      config.geminiApiKey && "Google Gemini",
      (config.freellmapiApiKey || config.preferredProvider === "freellmapi") && "FreeLLMAPI",
      config.groqApiKey && "Groq Cloud",
      config.openrouterApiKey && "OpenRouter",
      config.openaiApiKey && "OpenAI",
      config.youtubeApiKey && "YouTube Data API",
    ].filter(Boolean);

    console.log(
      activeProviders.length > 0
        ? `Active providers: ${activeProviders.join(", ")}`
        : "No AI API keys configured — AI endpoints will return explicit 503 errors until a key is set."
    );
  });
}
