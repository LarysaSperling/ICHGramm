import dotenv from "dotenv";
import http from "http";

import connectDB from "./src/config/db.js";
import { configureCloudinary } from "./src/config/cloudinary.js";
import { checkJwtConfig } from "./src/config/jwt.js";
import { ensureStoryIndexes } from "./src/models/Story.js";
import Message from "./src/models/Message.js";
import Notification from "./src/models/Notification.js";
import Comment from "./src/models/Comment.js";
import { startExpiredStoriesCleanup } from "./src/jobs/cleanupExpiredStories.js";
import initializeSocket from "./src/socket/socket.js";
import { createApp, getAllowedOrigins } from "./src/app.js";

dotenv.config();

// After dotenv.config(): createApp() reads CLIENT_URL.
const app = createApp();
const server = http.createServer(app);

const io = initializeSocket(
  server,
  getAllowedOrigins(),
);

// Read per request as req.io (see src/app.js).
app.set("io", io);

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    // Fails fast if a Cloudinary variable is missing (REVIEW H-1).
    configureCloudinary();

    // Fails fast if JWT_EXPIRES_IN is wrong (REVIEW M-24).
    checkJwtConfig();

    await connectDB();

    const storyIndexes = await ensureStoryIndexes();
    console.log(`Story indexes: ${storyIndexes}`);

    // Mongoose builds the Message indexes itself (autoIndex) and only
    // reports a failure as a model event that nobody listens to. Wait for
    // them so a failure shows up in the log. Not fatal: without the
    // clientId index (REVIEW M-8) a retry is still found by the lookup in
    // sendMessage, only two copies arriving at the same moment are not
    // caught.
    try {
      await Message.init();
      console.log("Message indexes: ok");
    } catch (error) {
      console.error("Message indexes failed:", error.message);
    }

    // Same for the Notification indexes (REVIEW M-4). Not fatal either:
    // without the groupKey index a like / follow notification is still
    // found by the upsert, only two at the very same moment are not
    // caught.
    try {
      await Notification.init();
      console.log("Notification indexes: ok");
    } catch (error) {
      console.error("Notification indexes failed:", error.message);
    }

    // Same for the Comment indexes ({ post, createdAt } for the feed,
    // REVIEW M-2). Not fatal: without it the feed query still works,
    // only slower.
    try {
      await Comment.init();
      console.log("Comment indexes: ok");
    } catch (error) {
      console.error("Comment indexes failed:", error.message);
    }

    server.listen(PORT, "0.0.0.0", () => {
      console.log(
        `Server running on port ${PORT}`,
      );

      startExpiredStoriesCleanup();
    });
  } catch (error) {
    console.error(
      "Failed to start server:",
      error.message,
    );

    process.exit(1);
  }
};

startServer();