import { prisma } from "@/lib/db";
import { getPagination } from "@/lib/pagination";

export interface PostListParams {
  category?: string | string[];
  page?: string | string[];
}

export async function getPublicCategories() {
  const groups = await prisma.post.groupBy({
    by: ["category"],
    where: { status: "PUBLISHED" },
    _count: { _all: true },
    orderBy: [{ _max: { publishedAt: "desc" } }, { category: "asc" }],
  });
  return groups.map(({ category, _count }) => ({ name: category, count: _count._all }));
}

export async function getPublicPostPage(category: string | undefined, total: number, requestedPage: PostListParams["page"]) {
  const { page, pageCount, skip, take } = getPagination(requestedPage, total);
  const posts = await prisma.post.findMany({
    where: { status: "PUBLISHED", category },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    skip,
    take,
    select: {
      id: true,
      slug: true,
      title: true,
      excerpt: true,
      coverUrl: true,
      category: true,
      publishedAt: true,
      createdAt: true,
      tags: { select: { name: true } },
    },
  });

  return {
    posts: posts.map((post) => ({
      ...post,
      publishedAt: post.publishedAt?.toISOString() ?? null,
      createdAt: post.createdAt.toISOString(),
    })),
    page,
    pageCount,
    total,
  };
}

export type PublicPostPage = Awaited<ReturnType<typeof getPublicPostPage>>;
export type PublicPostSummary = PublicPostPage["posts"][number];
