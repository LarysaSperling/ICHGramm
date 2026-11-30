import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import request from "supertest";

import { createApp } from "../src/app.js";
import generateToken from "../src/config/jwt.js";
import Comment from "../src/models/Comment.js";
import Post from "../src/models/Post.js";
import User from "../src/models/User.js";

const app = createApp();

export const PASSWORD = "secret123";

// The rate limits stay on and count per CF-Connecting-IP, so every
// request gets its own address.
let requestCount = 0;

export const api = (method, path, token) => {
  requestCount += 1;

  const ip = `10.0.${requestCount >> 8}.${requestCount & 255}`;
  const agent = request(app);

  const req = agent[method](`/api${path}`).set("CF-Connecting-IP", ip);

  return token ? req.set("Authorization", `Bearer ${token}`) : req;
};

let userCount = 0;

// Written directly to the database: an account from before a rule
// existed can be created too.
export const createUser = async ({
  password = PASSWORD,
  ...fields
} = {}) => {
  userCount += 1;

  const user = await User.create({
    username: `user${userCount}`,
    fullName: "Test User",
    email: `user${userCount}@example.com`,
    password: await bcrypt.hash(password, 4),
    ...fields,
  });

  return { user, id: user._id.toString(), token: generateToken(user._id) };
};

export const createPost = (author, fields = {}) =>
  Post.create({
    caption: "Original caption",
    image: "https://images.test/post.png",
    imagePublicId: "post-image",
    author: author.user._id,
    ...fields,
  });

export const createComment = (author, post) =>
  Comment.create({
    text: "Original comment",
    user: author.user._id,
    post: post._id,
  });

export const login = (identifier, password = PASSWORD) =>
  api("post", "/auth/login").send({ identifier, password });

// A token issued some time ago (or already expired: expiresIn < age).
export const tokenIssuedAgo = (userId, seconds, expiresIn = "7d") =>
  jwt.sign(
    { userId, iat: Math.floor(Date.now() / 1000) - seconds },
    process.env.JWT_SECRET,
    { expiresIn },
  );
