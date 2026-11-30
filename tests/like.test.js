import { beforeEach, describe, expect, it } from "vitest";

import Notification from "../src/models/Notification.js";
import Post from "../src/models/Post.js";
import { api, createPost, createUser } from "./helpers.js";

let author;
let post;

beforeEach(async () => {
  author = await createUser();
  post = await createPost(author);
});

const like = (account) =>
  api("post", `/posts/${post._id}/like`, account.token);

const getLikes = async () =>
  (await Post.findById(post._id)).likes.map(String);

describe("POST /posts/:id/like (H-6)", () => {
  it("likes, then unlikes, with the right counter and notification", async () => {
    const fan = await createUser();

    const liked = await like(fan);

    expect(liked.status).toBe(200);
    expect(liked.body).toMatchObject({ liked: true, likesCount: 1 });
    expect(await getLikes()).toEqual([fan.id]);
    expect(await Notification.countDocuments({ type: "like" })).toBe(1);

    const unliked = await like(fan);

    expect(unliked.body).toMatchObject({ liked: false, likesCount: 0 });
    expect(await getLikes()).toEqual([]);
    expect(await Notification.countDocuments()).toBe(0);
  });

  it("loses no like when 10 users like at the same moment", async () => {
    const fans = await Promise.all(
      Array.from({ length: 10 }, () => createUser()),
    );

    const responses = await Promise.all(fans.map(like));

    expect(responses.every((res) => res.body.liked)).toBe(true);
    expect(
      responses.map((res) => res.body.likesCount).sort((a, b) => a - b),
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    expect((await getLikes()).sort()).toEqual(
      fans.map(({ id }) => id).sort(),
    );
  });

  it("never stores a like twice when one user clicks 10 times at once", async () => {
    const fan = await createUser();

    const responses = await Promise.all(
      Array.from({ length: 10 }, () => like(fan)),
    );

    expect(responses.every((res) => res.status === 200)).toBe(true);
    expect(responses.filter((res) => res.body.liked)).toHaveLength(5);
    expect(await getLikes()).toEqual([]);
  });
});
