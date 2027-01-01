"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import AdminNav from "@/components/ui/admin-nav";
import PostForm from "@/components/editor/post-form";
import AdminLoadError from "@/components/ui/admin-load-error";
import { requestAdmin, isAdminPostData, AdminApiError, type AdminPostData } from "@/lib/admin-api";

export default function EditPostPage() {
  const { id } = useParams<{ id: string }>();
  const [reloadKey, setReloadKey] = useState(0);
  return (
    <>
      <AdminNav />
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8">
        <PostEditor key={`${id}:${reloadKey}`} id={id} onRetry={() => setReloadKey((key) => key + 1)} />
      </div>
    </>
  );
}

function PostEditor({ id, onRetry }: { id: string; onRetry: () => void }) {
  const [post, setPost] = useState<AdminPostData | null>(null);
  const [error, setError] = useState<AdminApiError | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function fetchPost() {
      try {
        const data = await requestAdmin(`/api/posts/${id}?scope=admin`, { signal: controller.signal }, isAdminPostData);
        if (!controller.signal.aborted) setPost(data);
      } catch (error) {
        if (!controller.signal.aborted) setError(error as AdminApiError);
      }
    }
    void fetchPost();
    return () => controller.abort();
  }, [id]);

  if (error) return <AdminLoadError error={error} onRetry={onRetry} />;
  if (!post) return <p className="text-gray-500">로딩 중...</p>;
  return (
    <>
      <h1 className="text-2xl font-bold text-heading mb-6">글 수정</h1>
      <PostForm initialData={post} />
    </>
  );
}
