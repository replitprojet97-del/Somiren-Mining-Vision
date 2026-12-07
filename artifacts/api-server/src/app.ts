import express, { type Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { apiLimiter, sessionLimiter, logoutLimiter } from "./lib/requestLimits";
import { createJsonBodyParser, jsonBodyErrorHandler } from "./lib/requestBody";
import { createOriginPolicy } from "./lib/allowedOrigins";
import { requireAdminAccess, requireConfidentialAdmin } from "./routes/adminWorkspace";

const app: Express = express();
app.set("trust proxy", 1);

// Security headers
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: false, // handled by the frontend CDN/proxy
}));

// CORS — allow production domains + dev proxy + any extra origins from env
const isAllowedOrigin = createOriginPolicy({
  extraOrigins: process.env.EXTRA_ALLOWED_ORIGINS,
  development: process.env.NODE_ENV === "development",
  developmentDomains: [process.env.REPLIT_DEV_DOMAIN ?? "", process.env.REPLIT_DOMAINS ?? ""],
});
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (!origin) {
    next();
    return;
  }
  if (!isAllowedOrigin(origin)) {
    res.status(403).json({ error: "Origine non autorisée." });
    return;
  }
  next();
});
app.use(cors({
  origin: (origin, cb) => {
    // Allow server-to-server / curl (no origin)
    if (!origin) return cb(null, true);
    cb(null, isAllowedOrigin(origin));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
}));

// Logging
app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return { id: req.id, method: req.method, url: req.url?.split("?")[0] };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);

app.use(cookieParser());
app.use("/api", apiLimiter);
// Authenticate before allowing a larger document body; other APIs keep 32 KB.
app.use(createJsonBodyParser((req, res, next) => {
  void requireAdminAccess(req, res, () => requireConfidentialAdmin(req, res, next));
}));
app.use(express.urlencoded({ extended: true, limit: "32kb" }));
app.use(jsonBodyErrorHandler);

app.use("/api", (req, res, next) => {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    next();
    return;
  }
  const origin = req.get("origin");
  if (!origin) {
    if (req.path.startsWith("/auth/") || req.path.startsWith("/workspace/") || req.path.startsWith("/admin/") || req.path.startsWith("/storage/") || req.path.startsWith("/conversations")) {
      res.status(403).json({ error: "Origine requise." });
      return;
    }
    next();
    return;
  }
  if (!isAllowedOrigin(origin)) {
    res.status(403).json({ error: "Origine non autorisée." });
    return;
  }
  next();
});

// Rate limiting for contact endpoint: max 5 submissions per IP per 15 min
const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: "Trop de messages envoyés. Réessayez dans 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/contact", contactLimiter);

app.use([
  "/api/auth/login",
  "/api/auth/2fa",
  "/api/auth/logout",
  "/api/workspace/security/2fa",
], (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  next();
});
app.use(["/api/auth/session", "/api/admin/session"], sessionLimiter);
app.use("/api/auth/logout", logoutLimiter);

app.use("/api", router);

export default app;
