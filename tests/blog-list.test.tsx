import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import type { Prisma } from "@prisma/client";
import { JSDOM } from "jsdom";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import ExplorePage from "../src/app/(public)/explore/page";
import CategoryPage from "../src/app/(public)/explore/[category]/page";
import BlogListPage from "../src/app/(public)/blog/page";
import { ToastProvider } from "../src/components/ui/toast";
import { prisma } from "../src/lib/db";

const originals = { groupBy: prisma.post.groupBy, findMany: prisma.post.findMany, count: prisma.post.count };
const fixtures = Array.from({ length: 26 }, (_, i) => ({
  id: String(i), slug: `post-${i}`, title: `Article ${i}`, excerpt: "", tags: [], coverUrl: null,
  category: i === 0 ? "Daily" : "R&D", publishedAt: new Date("2026-01-01"), createdAt: new Date("2026-01-01"),
}));
let posts = fixtures;
let query: Prisma.PostFindManyArgs;

beforeEach(() => { posts = fixtures; });

before(() => {
  prisma.post.groupBy = (async (args: Prisma.PostGroupByArgs) => {
    assert.deepEqual(args.where, { status: "PUBLISHED" });
    assert.deepEqual(args.by, ["category"]);
    return Array.from(new Set(posts.map((p) => p.category)), (category) => ({
      category, _count: { _all: posts.filter((p) => p.category === category).length },
    }));
  }) as unknown as typeof prisma.post.groupBy;
  prisma.post.count = (async (args: Prisma.PostCountArgs) => {
    assert.equal(args.where?.status, "PUBLISHED");
    return posts.filter((p) => p.category === args.where?.category).length;
  }) as unknown as typeof prisma.post.count;
  prisma.post.findMany = (async (args: Prisma.PostFindManyArgs) => {
    query = args;
    assert.equal(args.where?.status, "PUBLISHED");
    const { skip = 0, take = 0 } = args;
    return posts.filter((p) => !args.where?.category || p.category === args.where.category)
      .slice(skip, skip + take);
  }) as unknown as typeof prisma.post.findMany;
});

after(() => {
  prisma.post.groupBy = originals.groupBy;
  prisma.post.findMany = originals.findMany;
  prisma.post.count = originals.count;
});

async function renderPage(params: Record<string, string | string[]>) {
  const page = await BlogListPage({ searchParams: Promise.resolve(params) });
  return JSDOM.fragment(renderToStaticMarkup(
    <AppRouterContext.Provider value={{} as AppRouterInstance}>
      <ToastProvider>{page}</ToastProvider>
    </AppRouterContext.Provider>
  ));
}

test("public blog requests a bounded, stable page of summaries and links to category pages", async () => {
  const page = await renderPage({});
  assert.equal(query.take, 12);
  assert.equal(query.skip, 0);
  assert.deepEqual(query.orderBy, [{ publishedAt: "desc" }, { id: "desc" }]);
  assert.ok(query.select?.title);
  assert.ok(!query.select.contentJson && !query.select.images);
  assert.deepEqual(query.select.tags, { select: { name: true } });
  assert.equal(page.querySelectorAll("article").length, 12);
  assert.match(page.textContent!, /26 posts/);
  assert.equal(page.querySelector('[rel="next"]')?.getAttribute("href"), "/blog?page=2");
  assert.equal(page.querySelector('[rel="prev"]'), null);
  assert.equal(page.querySelector('a[href="/blog?category=R%26D"]')?.textContent, "R&D");
});

test("URL restores category and page, pagination retains the filter and changing category resets the page", async () => {
  const page = await renderPage({ category: "R&D", page: "2" });
  assert.deepEqual(query.where, { status: "PUBLISHED", category: "R&D" });
  assert.equal(query.skip, 12);
  assert.equal(page.querySelector("article h2")?.textContent, "Article 13");
  assert.match(page.textContent!, /25 posts/);
  assert.equal(page.querySelector('a[aria-current="true"]')?.textContent, "R&D");
  assert.equal(page.querySelector('[rel="prev"]')?.getAttribute("href"), "/blog?category=R%26D");
  assert.equal(page.querySelector('[rel="next"]')?.getAttribute("href"), "/blog?category=R%26D&page=3");
  assert.equal(page.querySelector('a[href="/blog?category=Daily"]')?.textContent, "Daily");
  assert.equal(page.querySelector('a[href="/blog"]')?.textContent, "전체");
});

test("invalid filters and pages resolve to valid results, including the final partial page", async () => {
  for (const page of ["-1", "2.5", "2abc", ["2", "3"]]) {
    await renderPage({ category: "Unknown", page });
    assert.equal(query.where?.category, undefined);
    assert.equal(query.skip, 0);
  }
  const last = await renderPage({ category: "R&D", page: "999999" });
  assert.equal(query.skip, 24);
  assert.equal(last.querySelectorAll("article").length, 1);
  assert.equal(last.querySelector('[rel="next"]'), null);
  const daily = await renderPage({ category: "Daily" });
  assert.equal(daily.querySelector('[aria-label="게시글 페이지"]'), null);
  assert.match(daily.textContent!, /1 post in Daily/);
});

async function renderExplore(params: Record<string, string> = {}) {
  return JSDOM.fragment(renderToStaticMarkup(await ExplorePage({ searchParams: Promise.resolve(params) })));
}

test("Explore defaults to every post grouped by Korean month, with counts across pages", async () => {
  posts = fixtures.map((p, i) => i < 2 ? { ...p, publishedAt: new Date("2026-01-31T15:00:00Z") } : p);
  const all = await renderExplore({ category: "Unknown" });
  assert.equal(query.where?.category, undefined);
  assert.equal(all.querySelector('a[aria-current]')?.textContent, "전체26");
  assert.equal(all.querySelector('a[href="/explore?category=R%26D"]')?.textContent, "R&D25");
  assert.equal(all.querySelectorAll('a[href^="/blog/"]').length, 12);
  assert.deepEqual(Array.from(all.querySelectorAll("h2"), (h) => h.textContent), ["2026년 2월", "2026년 1월"]);
  assert.equal(all.querySelector("section")?.querySelectorAll("li").length, 2);
  assert.equal(all.querySelector("time")?.textContent, "1일");

  posts = [];
  const empty = await renderExplore();
  assert.match(empty.textContent!, /아직 게시된 글이 없습니다/);
});

test("Explore loads only the selected page, preserves category and resets page on category change", async () => {
  const page = await renderExplore({ category: "R&D", page: "2" });
  assert.equal(query.where?.category, "R&D");
  assert.equal(query.take, 12);
  assert.equal(query.skip, 12);
  assert.equal(page.querySelector('a[aria-current]')?.textContent, "R&D25");
  assert.equal(page.querySelector('[rel="next"]')?.getAttribute("href"), "/explore?category=R%26D&page=3");
  assert.equal(page.querySelector('a[href="/explore?category=Daily"]')?.textContent, "Daily1");
});

test("bookshelves show the full count with paged books, a stable return link and missing category handling", async () => {
  posts = fixtures.slice(1).map((p) => ({ ...p, category: "QA" }));
  const request = { params: Promise.resolve({ category: "qa" }), searchParams: Promise.resolve({ page: "2" }) };
  const page = JSDOM.fragment(renderToStaticMarkup(await CategoryPage(request)));
  assert.equal(query.where?.category, "QA");
  assert.equal(query.skip, 12);
  assert.match(page.textContent!, /25 books/);
  assert.equal(page.querySelectorAll('a[href^="/blog/"]').length, 12);
  assert.equal(page.querySelector('[rel="next"]')?.getAttribute("href"), "/explore/qa?page=3");
  assert.equal(page.querySelector("a")?.getAttribute("href"), "/explore?category=QA&page=2");
  posts = [];
  await assert.rejects(CategoryPage(request), /404/);
});
