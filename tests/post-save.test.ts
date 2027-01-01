import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { after, before, beforeEach, mock, test } from "node:test";
import type { Post, Prisma } from "@prisma/client";
import { SignJWT } from "jose";
import { NextRequest } from "next/server";
import { PUT, DELETE } from "../src/app/api/posts/[id]/route";
import { POST } from "../src/app/api/posts/route";
import { formatDate, formatDateRange, formatShortDate } from "../src/lib/utils";
import { prisma } from "../src/lib/db";

const require = createRequire(import.meta.url);
const originalSecret = process.env.SESSION_SECRET;
const secret = randomBytes(32).toString("hex");
const original = { find: prisma.post.findUnique, transaction: prisma.$transaction };
const publishedAt = new Date("2026-01-01T00:00:00Z");
const initial: Post = {
  id: "save-test-post", title: "Original", slug: "original", excerpt: "Summary",
  contentJson: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Original body" }] }] },
  coverUrl: null, images: [], category: "Backend", status: "PUBLISHED", publishedAt,
  startDate: null, endDate: null, createdAt: publishedAt, updatedAt: publishedAt,
};
let stored: Post;
let storedTags: string[];

before(() => {
  process.env.SESSION_SECRET = secret;
  mock.method(require("next/cache"), "revalidatePath", () => {});
  prisma.post.findUnique = (async () => structuredClone(stored)) as unknown as typeof prisma.post.findUnique;
  // Only model persistence. Validation, status/date decisions, authorization
  // and the transaction are exercised through the real route handler.
  prisma.$transaction = (async (work: (tx: Prisma.TransactionClient) => Promise<unknown>) => work({
    tag: { deleteMany: async () => { storedTags = []; return { count: 1 }; } },
    post: { update: async ({ data }: { data: Prisma.PostUpdateInput }) => {
      for (const [key, value] of Object.entries(data)) {
        if (key !== "tags" && value !== undefined) Object.assign(stored, { [key]: value });
      }
      if (data.tags) storedTags = (data.tags.create as { name: string }[]).map((tag) => tag.name);
      return { ...stored, tags: storedTags.map((name) => ({ name })) };
    } },
  } as unknown as Prisma.TransactionClient)) as unknown as typeof prisma.$transaction;
});

beforeEach(() => { stored = structuredClone(initial); storedTags = ["existing-tag"]; });
after(() => {
  prisma.post.findUnique = original.find;
  prisma.$transaction = original.transaction;
  mock.restoreAll();
  if (originalSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = originalSecret;
});

async function request(body: object, role = "admin", method = "PUT") {
  const token = await new SignJWT({ role }).setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("1h").sign(new TextEncoder().encode(secret));
  return new NextRequest("http://localhost/api/posts/save-test-post", {
    method, headers: { cookie: `admin_session=${token}`, "content-type": "application/json" },
    ...(method !== "DELETE" ? { body: JSON.stringify(body) } : {}),
  });
}

const context = { params: Promise.resolve({ id: initial.id }) };

test("ordinary Save edits a published article without hiding it or changing its publication date", async () => {
  const response = await PUT(await request({ excerpt: "Updated summary" }), context);
  assert.equal(response.status, 200);
  const post = await response.json();
  assert.equal(post.status, "PUBLISHED");
  assert.equal(post.publishedAt, publishedAt.toISOString());
  assert.equal(post.excerpt, "Updated summary");
  assert.deepEqual(post.tags, [{ name: "existing-tag" }]);
});

test("ordinary Save keeps an unpublished article as a draft", async () => {
  stored.status = "DRAFT";
  stored.publishedAt = null;
  const response = await PUT(await request({ excerpt: "Draft edits" }), context);
  const post = await response.json();
  assert.equal(post.status, "DRAFT");
  assert.equal(post.publishedAt, null);
});

test("renaming a published article preserves its shared URL and original publication date", async () => {
  const response = await PUT(await request({ title: "A completely revised title" }), context);
  assert.equal(response.status, 200);
  const post = await response.json();
  assert.equal(post.title, "A completely revised title");
  assert.equal(post.slug, initial.slug);
  assert.equal(post.publishedAt, publishedAt.toISOString());
});

test("explicit Publish sets the initial publication date only once", async () => {
  stored.status = "DRAFT";
  stored.publishedAt = null;
  const first = await PUT(await request({ status: "PUBLISHED" }), context);
  const firstPost = await first.json();
  assert.equal(firstPost.status, "PUBLISHED");
  assert.ok(firstPost.publishedAt);
  const second = await PUT(await request({ status: "PUBLISHED" }), context);
  assert.equal((await second.json()).publishedAt, firstPost.publishedAt);
});

test("repeated tag names are normalized instead of causing a unique-constraint failure", async () => {
  const response = await PUT(await request({ tags: ["React", " React ", "", "Next.js"] }), context);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).tags, [{ name: "React" }, { name: "Next.js" }]);
});

test("mutation handlers reject visitors and non-admin sessions even without the proxy", async () => {
  const visitor = new NextRequest("http://localhost/api/posts", { method: "POST" });
  assert.equal((await POST(visitor)).status, 401);
  assert.equal((await PUT(await request({}, "reader"), context)).status, 401);
  assert.equal((await DELETE(await request({}, "reader", "DELETE"), context)).status, 401);
  assert.equal(stored.status, "PUBLISHED");
});

test("creating, publishing and updating public posts all require visible content", async () => {
  for (const contentJson of [
    null, {}, { type: "doc", content: [{ type: "paragraph" }] },
    { type: "doc", content: [{ type: "heading", content: [{ type: "text", text: " \u200B " }] }] },
    { type: "doc", content: [{ type: "bulletList", content: [{ type: "listItem" }] }] },
    { type: "doc", content: [{ type: "image", attrs: { src: "" } }, { type: "horizontalRule" }] },
  ]) {
    const create = await POST(await request({ title: "New", status: "PUBLISHED", contentJson }, "admin", "POST"));
    assert.equal(create.status, 400);
    assert.equal((await PUT(await request({ contentJson }), context)).status, 400);
  }
  assert.deepEqual(stored, initial);

  const empty = { type: "doc", content: [{ type: "paragraph" }] };
  const draft = await PUT(await request({ status: "DRAFT", contentJson: empty }), context);
  assert.equal(draft.status, 200);
  assert.equal((await PUT(await request({ status: "PUBLISHED" }), context)).status, 400);
  assert.equal(stored.status, "DRAFT");
});

test("media-only articles and text inside nested blocks are publishable", async () => {
  for (const node of [
    { type: "image", attrs: { src: "/photo.jpg" } },
    { type: "youtube", attrs: { src: "https://youtu.be/abcdefghijk" } },
    { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "내용" }] }] },
  ]) {
    const contentJson = { type: "doc", content: [node] };
    assert.equal((await PUT(await request({ contentJson }), context)).status, 200);
  }
});

test("unpublishing only changes visibility and stale tabs cannot update the wrong status", async () => {
  const result = await PUT(await request({ expectedStatus: "PUBLISHED", status: "DRAFT" }), context);
  assert.equal(result.status, 200);
  assert.deepEqual(stored, { ...initial, status: "DRAFT", publishedAt: null });
  assert.deepEqual(storedTags, ["existing-tag"]);
  const stale = await PUT(await request({ expectedStatus: "PUBLISHED", title: "stale" }), context);
  assert.equal(stale.status, 409);
  assert.equal(stored.title, initial.title);
  assert.equal((await PUT(await request({ status: "typo" }), context)).status, 400);
  const publish = await PUT(await request({ expectedStatus: "DRAFT", status: "PUBLISHED" }), context);
  assert.equal(publish.status, 200);
  assert.equal(stored.slug, initial.slug);
  assert.ok(stored.publishedAt);
  assert.equal((await PUT(await request({ expectedStatus: "DRAFT", title: "private" }), context)).status, 409);
  assert.equal(stored.title, initial.title);
});

test("a stale tab cannot overwrite content saved elsewhere with the same status", async () => {
  const expectedUpdatedAt = initial.updatedAt.toISOString();
  assert.equal((await PUT(await request({ expectedUpdatedAt, title: "First tab" }), context)).status, 200);
  stored.updatedAt = new Date("2026-01-02T00:00:00Z");
  assert.equal((await PUT(await request({ expectedUpdatedAt, title: "Stale tab" }), context)).status, 409);
  assert.equal(stored.title, "First tab");
});

test("publication dates are Korean calendar days regardless of the runtime time zone", () => {
  const originalZone = process.env.TZ;
  try {
    for (const zone of ["UTC", "Asia/Seoul", "America/Los_Angeles"]) {
      process.env.TZ = zone;
      assert.equal(formatDate("2026-12-31T15:00:00Z"), "2027년 1월 1일");
      assert.equal(formatShortDate("2026-12-31T15:00:00Z"), "2027.01.01");
      assert.equal(formatShortDate("2026-12-31T14:59:59Z"), "2026.12.31");
    }
  } finally {
    if (originalZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalZone;
  }
});

test("activity dates reject calendar errors and reversed ranges, including partial edits", async () => {
  for (const dates of [
    { startDate: "2025-02-29" }, { endDate: "2026-02-30" }, { startDate: 1234 },
    { startDate: "2026-01-01", endDate: "2025-12-31" },
  ]) {
    assert.equal((await POST(await request({ title: "New", ...dates }, "admin", "POST"))).status, 400);
    assert.equal((await PUT(await request(dates), context)).status, 400);
  }
  assert.deepEqual(stored, initial);
  const date = "2024-02-29";
  assert.equal((await PUT(await request({ startDate: date, endDate: date }), context)).status, 200);
  assert.equal((await PUT(await request({ endDate: "2024-02-28" }), context)).status, 400);
  assert.equal((await PUT(await request({ startDate: "2024-03-01" }), context)).status, 400);
  assert.equal((await PUT(await request({ endDate: null }), context)).status, 200);
  assert.equal(stored.startDate?.toISOString(), "2024-02-29T00:00:00.000Z");
  assert.equal(stored.endDate, null);
});

test("activity periods keep calendar days and support one-sided and same-day entries", () => {
  const first = new Date("2025-12-31");
  const last = new Date("2026-01-01");
  assert.equal(formatDateRange(first, last), "2025.12.31 ~ 2026.01.01");
  assert.equal(formatDateRange(first, first), "2025.12.31");
  assert.equal(formatDateRange(first, null), "2025.12.31부터");
  assert.equal(formatDateRange(null, last), "2026.01.01까지");
  assert.equal(formatDateRange(null, null), "");
  assert.equal(formatDateRange(last, first), "");
});
