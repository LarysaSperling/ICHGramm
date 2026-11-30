import { randomUUID } from "node:crypto";

import mongoose from "mongoose";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  inject,
  vi,
} from "vitest";

// Nothing of the developer's environment may reach the tests.
delete process.env.MONGO_URI;
delete process.env.BREVO_API_KEY;

Object.assign(process.env, {
  JWT_SECRET: "test-jwt-secret",
  JWT_EXPIRES_IN: "7d",
  RESET_TOKEN_SECRET: "test-reset-secret",
  RESET_TOKEN_EXPIRES_IN: "15m",
  CLIENT_URL: "http://client.test",
});

// No emails and no Cloudinary in the tests.
vi.mock("../src/config/email.js", () => ({
  sendEmail: vi.fn(() => Promise.resolve({ messageId: "test" })),
}));

vi.mock("../src/services/imageStorage.js", () => ({
  uploadImage: vi.fn(() =>
    Promise.resolve({
      url: "https://images.test/image.png",
      publicId: "test-image",
    }),
  ),
  deleteImage: vi.fn(() => Promise.resolve(true)),
  deleteImageInBackground: vi.fn(),
}));

vi.stubGlobal("fetch", () => {
  throw new Error("Network access is blocked in the tests");
});

// Expected 4xx are logged with console.warn, 5xx with console.error.
vi.spyOn(console, "warn").mockImplementation(() => {});
const consoleError = vi
  .spyOn(console, "error")
  .mockImplementation(() => {});

beforeAll(async () => {
  const uri = inject("mongoUri");

  if (new URL(uri).hostname !== "127.0.0.1") {
    throw new Error("The tests may only use the local in-memory MongoDB");
  }

  await mongoose.connect(uri, { dbName: `test-${randomUUID()}` });

  // The unique indexes must exist before the first test.
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.init()),
  );
});

beforeEach(async () => {
  vi.clearAllMocks();

  await Promise.all(
    Object.values(mongoose.models).map((model) => model.deleteMany({})),
  );
});

// A 5xx that a test does not look at must not go unnoticed.
afterEach(() => {
  expect(consoleError.mock.calls).toEqual([]);
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
