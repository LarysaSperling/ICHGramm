import express from "express";
import cors from "cors";
import helmet from "helmet";

import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import postRoutes from "./routes/postRoutes.js";
import commentRoutes from "./routes/commentRoutes.js";
import followRoutes from "./routes/followRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import messageRoutes from "./routes/messageRoutes.js";
import storyRoutes from "./routes/storyRoutes.js";

import errorMiddleware from "./middlewares/errorMiddleware.js";
import ApiError from "./utils/ApiError.js";

export const getAllowedOrigins = () => [
  "http://localhost:5173",
  process.env.CLIENT_URL,
].filter(Boolean);

// The Express app without side effects: no database, no listen, no
// Socket.io, no jobs (all of that is in server.js), so the tests can use
// it as it is (REVIEW M-18).
//
// A function on purpose: imports run before dotenv.config() in server.js,
// so at import time CLIENT_URL is not set yet.
export const createApp = () => {
  const app = express();
  const allowedOrigins = getAllowedOrigins();

  const corsOptions = {
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      // 403 (not 500) and no stack trace in the logs; the cors package
      // passes this error on to errorMiddleware, also for preflight OPTIONS.
      callback(
        new ApiError(
          403,
          "CORS blocked request from this origin",
        ),
      );
    },
    credentials: true,
    // Every API request carries Authorization, so the browser sends an
    // OPTIONS preflight first (~180 ms to Render). Without this header
    // Chrome remembers the answer for 5 s only; 7200 s (2 h) is Chrome's
    // maximum (Firefox allows 24 h, Safari caps at 10 min). The cache is
    // per URL, so it helps repeated requests (back to Home, unread count,
    // likes); REVIEW M-2. Not needed for Socket.io: it sends no custom
    // headers (the token is in the connect packet), so there is no
    // preflight. The actual response is still checked against the
    // allowed origins every time.
    maxAge: 7200,
  };

  // On Render a request passes Cloudflare -> Render load balancer ->
  // local proxy (127.0.0.1) -> app (measured 17.11.2026, REVIEW M-21e).
  // With this setting req.ip is a Cloudflare edge IP, which changes from
  // request to request. Rate limits therefore do NOT use req.ip: they key
  // on the CF-Connecting-IP header (see rateLimitMiddleware.js).
  app.set("trust proxy", 2);

  app.use(
    helmet({
      // The API is called from the frontend on another domain (Vercel).
      crossOriginResourcePolicy: {
        policy: "cross-origin",
      },
    }),
  );

  app.use(cors(corsOptions));
  app.use(express.json());

  // Socket.io needs the HTTP server, which needs this app: server.js sets
  // it afterwards. Not set in the tests.
  app.use((req, res, next) => {
    req.io = app.get("io");
    next();
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/posts", postRoutes);
  app.use("/api/comments", commentRoutes);
  app.use("/api/follows", followRoutes);
  app.use(
    "/api/notifications",
    notificationRoutes,
  );
  app.use("/api/messages", messageRoutes);
  app.use("/api/stories", storyRoutes);

  app.get("/", (req, res) => {
    res.status(200).json({
      message: "ICHGramm API is running",
    });
  });

  app.get("/api/health", (req, res) => {
    res.status(200).json({
      status: "ok",
    });
  });

  app.use(errorMiddleware);

  return app;
};
