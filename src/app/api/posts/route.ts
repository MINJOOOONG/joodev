import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getPagination } from "@/lib/pagination";
import { prisma } from "@/lib/db";
import { getDateRangeError, getPostError } from "@/lib/post-validation";
import { generateSlug } from "@/lib/utils";
import { isAdminRequest } from "@/lib/session";
import { revalidatePostPages } from "@/lib/revalidate-posts";

// GET /api/posts?page=1&q=... — return a page of summaries and the filtered total.
export async function GET(request: NextRequest) {
  const isAdmin = await isAdminRequest(request);
  const params = request.nextUrl.searchParams;
  if (params.get("scope") === "admin" && !isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const where: Prisma.PostWhereInput = isAdmin ? {} : { status: "PUBLISHED" };
    const search = params.get("q")?.trim();
    if (search) {
      // Treat LIKE wildcards as literal characters, just like the search box.
      const contains = search.replace(/[\\%_]/g, "\\$&");
      where.OR = [
        { title: { contains, mode: "insensitive" } },
        { tags: { some: { name: { contains, mode: "insensitive" } } } },
      ];
    }

    const total = await prisma.post.count({ where });
    const { skip, take } = getPagination(params.get("page"), total);
    const posts = await prisma.post.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip,
      take,
      select: {
        id: true, title: true, slug: true, category: true, status: true,
        publishedAt: true, createdAt: true, updatedAt: true,
        tags: { select: { name: true } },
        ...(params.get("scope") === "admin" ? {} : { excerpt: true, coverUrl: true }),
      },
    });

    return NextResponse.json(posts, { headers: { "X-Total-Count": String(total) } });
  } catch {
    return NextResponse.json({ error: "게시글 목록을 불러오지 못했습니다." }, { status: 503 });
  }
}

// POST /api/posts - create a new post
export async function POST(request: NextRequest) {
  if (!(await isAdminRequest(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await request.json();
    const { title, excerpt, contentJson, coverUrl, images, status, tags, category, startDate, endDate } = body;

    const error = getPostError(title, status === undefined ? "DRAFT" : status, contentJson)
      ?? getDateRangeError(startDate ?? null, endDate ?? null);
    if (error) return NextResponse.json({ error }, { status: 400 });

    let slug = generateSlug(title);

    // Ensure unique slug
    const existing = await prisma.post.findUnique({ where: { slug } });
    if (existing) {
      slug = `${slug}-${Date.now().toString(36)}`;
    }

    const post = await prisma.post.create({
      data: {
        title,
        slug,
        excerpt: excerpt || "",
        contentJson: contentJson || {},
        coverUrl: coverUrl || null,
        images: Array.isArray(images) ? images : [],
        category: category || "Uncategorized",
        status: status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
        publishedAt: status === "PUBLISHED" ? new Date() : null,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        tags: {
          create: (tags as string[] | undefined)?.map((name: string) => ({ name })) || [],
        },
      },
      include: { tags: true },
    });

    revalidatePostPages(post.slug);

    return NextResponse.json(post, { status: 201 });
  } catch (err) {
    console.error("Create post error:", err);
    return NextResponse.json(
      { error: "Failed to create post" },
      { status: 500 }
    );
  }
}
