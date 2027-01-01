import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getDateRangeError, getPostError } from "@/lib/post-validation";
import { generateSlug } from "@/lib/utils";
import { isAdminRequest } from "@/lib/session";
import { revalidatePostPages } from "@/lib/revalidate-posts";

interface Context {
  params: Promise<{ id: string }>;
}

// GET /api/posts/[id]
export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params;
  const isAdmin = await isAdminRequest(request);
  if (request.nextUrl.searchParams.get("scope") === "admin" && !isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const post = await prisma.post.findUnique({
      where: isAdmin ? { id } : { id, status: "PUBLISHED" },
      include: { tags: { select: { id: true, name: true } } },
    });

    if (!post) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    return NextResponse.json(post);
  } catch {
    return NextResponse.json({ error: "게시글을 불러오지 못했습니다." }, { status: 503 });
  }
}

function conflict() {
  return NextResponse.json(
    { error: "다른 곳에서 글이 변경되었습니다. 편집 내용을 복사한 후 새로고침해주세요." },
    { status: 409 }
  );
}

// PUT /api/posts/[id]
export async function PUT(request: NextRequest, context: Context) {
  if (!(await isAdminRequest(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;

  try {
    const body = await request.json();
    const { title, excerpt, contentJson, coverUrl, images, status, tags, category, startDate, endDate } = body;

    if (tags !== undefined && (!Array.isArray(tags) || tags.some((tag) => typeof tag !== "string"))) {
      return NextResponse.json({ error: "Tags must be a list of names" }, { status: 400 });
    }

    const existing = await prisma.post.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }

    if (body.expectedStatus !== undefined && body.expectedStatus !== existing.status) {
      return conflict();
    }
    // The version the editor loaded. Another tab or device may have saved since.
    if (body.expectedUpdatedAt !== undefined && body.expectedUpdatedAt !== existing.updatedAt.toISOString()) {
      return conflict();
    }

    // A partial edit must be valid in combination with the fields already saved.
    const nextStatus = status === undefined ? existing.status : status;
    const error = getPostError(
      title === undefined ? existing.title : title,
      nextStatus,
      contentJson === undefined ? existing.contentJson : contentJson
    );
    if (error) return NextResponse.json({ error }, { status: 400 });

    // Let authors take down a legacy post even if its dates need fixing.
    if (nextStatus === "PUBLISHED" || startDate !== undefined || endDate !== undefined) {
      const dateError = getDateRangeError(
        startDate === undefined ? existing.startDate?.toISOString().slice(0, 10) ?? null : startDate,
        endDate === undefined ? existing.endDate?.toISOString().slice(0, 10) ?? null : endDate
      );
      if (dateError) return NextResponse.json({ error: dateError }, { status: 400 });
    }

    // A published URL is permanent, including when its title is edited.
    let slug = existing.slug;
    if (!slug) {
      slug = generateSlug(title || existing.title);
      const slugExists = await prisma.post.findFirst({
        where: { slug, id: { not: id } },
      });
      if (slugExists) {
        slug = `${slug}-${Date.now().toString(36)}`;
      }
    }

    const publishedAt = nextStatus === "PUBLISHED" ? existing.publishedAt ?? new Date() : null;

    const tagData = tags === undefined ? undefined
      : Array.from(new Set((tags as string[]).map((name) => name.trim()).filter(Boolean)))
        .map((name) => ({ name }));

    const post = await prisma.$transaction(async (tx) => {
      if (tagData !== undefined) await tx.tag.deleteMany({ where: { postId: id } });
      return tx.post.update({
        // Guard against a change between validation and this transaction.
        where: { id, updatedAt: existing.updatedAt, status: existing.status },
        data: {
          title,
          slug,
          excerpt: excerpt ?? undefined,
          contentJson: contentJson ?? undefined,
          coverUrl,
          images: Array.isArray(images) ? images : undefined,
          category,
          status: nextStatus,
          publishedAt,
          startDate: startDate === undefined ? undefined : startDate ? new Date(startDate) : null,
          endDate: endDate === undefined ? undefined : endDate ? new Date(endDate) : null,
          tags: tagData === undefined ? undefined : { create: tagData },
        },
        include: { tags: true },
      });
    });

    revalidatePostPages(post.slug, existing.slug);

    return NextResponse.json(post);
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "P2025") return conflict();
    console.error("Update post error:", err);
    return NextResponse.json(
      { error: "Failed to update post" },
      { status: 500 }
    );
  }
}

// DELETE /api/posts/[id]
export async function DELETE(request: NextRequest, context: Context) {
  if (!(await isAdminRequest(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;

  try {
    const post = await prisma.post.findUnique({ where: { id }, select: { slug: true } });
    await prisma.post.delete({ where: { id } });

    revalidatePostPages(post?.slug);

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to delete post" },
      { status: 500 }
    );
  }
}
