import mongoose from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";

import Comment from "../src/models/Comment.js";
import Post from "../src/models/Post.js";
import { deleteImageInBackground } from "../src/services/imageStorage.js";
import { api, createComment, createPost, createUser } from "./helpers.js";

let owner;
let stranger;
let post;
let comment;

beforeEach(async () => {
  owner = await createUser();
  stranger = await createUser();
  post = await createPost(owner);
  comment = await createComment(owner, post);
});

describe("Posts", () => {
  it("cannot be edited by someone else", async () => {
    const res = await api("put", `/posts/${post._id}`, stranger.token).send({
      caption: "Changed",
    });

    expect(res.status).toBe(403);
    expect((await Post.findById(post._id)).caption).toBe("Original caption");
  });

  it("cannot be deleted by someone else", async () => {
    const res = await api("delete", `/posts/${post._id}`, stranger.token);

    expect(res.status).toBe(403);
    expect(await Post.countDocuments()).toBe(1);
    expect(await Comment.countDocuments()).toBe(1);
    expect(deleteImageInBackground).not.toHaveBeenCalled();
  });

  it("can be edited and deleted by the author", async () => {
    const edited = await api("put", `/posts/${post._id}`, owner.token).send({
      caption: "Changed",
    });

    expect([edited.status, edited.body.caption]).toEqual([200, "Changed"]);

    const deleted = await api("delete", `/posts/${post._id}`, owner.token);

    expect(deleted.status).toBe(200);
    expect(await Post.countDocuments()).toBe(0);
    expect(await Comment.countDocuments()).toBe(0);
    expect(deleteImageInBackground).toHaveBeenCalledWith("post-image");
  });
});

describe("Comments", () => {
  it("cannot be edited by someone else", async () => {
    const res = await api(
      "put",
      `/comments/comment/${comment._id}`,
      stranger.token,
    ).send({ text: "Changed" });

    expect(res.status).toBe(403);
    expect((await Comment.findById(comment._id)).text).toBe(
      "Original comment",
    );
  });

  it("cannot be deleted by someone else", async () => {
    const res = await api(
      "delete",
      `/comments/comment/${comment._id}`,
      stranger.token,
    );

    expect(res.status).toBe(403);
    expect(await Comment.countDocuments()).toBe(1);
  });
});

describe("Protected routes", () => {
  it("answer 401 without a token and change nothing", async () => {
    const requests = [
      ["post", "/posts"],
      ["put", `/posts/${post._id}`],
      ["delete", `/posts/${post._id}`],
      ["post", `/posts/${post._id}/like`],
      ["post", `/comments/${post._id}`],
      ["put", `/comments/comment/${comment._id}`],
      ["delete", `/comments/comment/${comment._id}`],
      ["put", "/users/profile"],
      ["get", "/messages"],
      ["get", "/notifications"],
      ["post", `/follows/${owner.id}`],
    ];

    for (const [method, path] of requests) {
      const res = await api(method, path);

      expect(res.status, `${method} ${path}`).toBe(401);
    }

    expect((await Post.findById(post._id)).likes).toHaveLength(0);
    expect(await Comment.countDocuments()).toBe(1);
  });

  it("answer 400 for a malformed id and 404 for an unknown one", async () => {
    const unknownId = new mongoose.Types.ObjectId();

    for (const [path, status] of [
      ["/posts/abc", 400],
      ["/comments/comment/abc", 400],
      [`/posts/${unknownId}`, 404],
      [`/comments/comment/${unknownId}`, 404],
    ]) {
      const res = await api("delete", path, owner.token);

      expect(res.status, path).toBe(status);
    }
  });
});
