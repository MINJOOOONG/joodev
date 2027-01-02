"use client";

import { useState, useCallback, useLayoutEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import Image from "next/image";
import type { JSONContent } from "@tiptap/react";
import { useToast } from "@/components/ui/toast";
import { getDateRangeError, getPostError } from "@/lib/post-validation";
import { categoryLabel } from "@/lib/site";
import { uploadMedia } from "@/lib/upload-client";
import { useNavigationGuard } from "@/components/ui/navigation-guard";

const TipTapEditor = dynamic(() => import("./tiptap-editor"), {
  ssr: false,
  loading: () => (
    <div className="card p-8 text-center text-content-2">
      에디터 로딩 중...
    </div>
  ),
});

const MAX_IMAGES = 10;
type SaveAction = "save" | "publish" | "unpublish";

const CATEGORIES = [
  "Uncategorized",
  "Backend",
  "Frontend",
  "QA",
  "DevOps",
  "Review",
  "Experiences",
  "Daily",
] as const;

interface PostFormProps {
  initialData?: {
    id: string;
    title: string;
    excerpt: string;
    contentJson: JSONContent;
    coverUrl: string | null;
    images: string[];
    category: string;
    status: "DRAFT" | "PUBLISHED";
    tags: { name: string }[];
    startDate: string | null;
    endDate: string | null;
    updatedAt: string;
  };
}

export default function PostForm({ initialData }: PostFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [title, setTitle] = useState(initialData?.title ?? "");
  const [excerpt, setExcerpt] = useState(initialData?.excerpt ?? "");
  const [images, setImages] = useState<string[]>(initialData?.images ?? []);
  const [coverUrl, setCoverUrl] = useState(initialData?.coverUrl ?? "");
  const [category, setCategory] = useState(initialData?.category ?? "Uncategorized");
  const [tags, setTags] = useState(
    initialData?.tags.map((t) => t.name).join(", ") ?? ""
  );
  const [startDate, setStartDate] = useState(
    initialData?.startDate ? initialData.startDate.slice(0, 10) : ""
  );
  const [endDate, setEndDate] = useState(
    initialData?.endDate ? initialData.endDate.slice(0, 10) : ""
  );
  const [content, setContent] = useState<JSONContent>(
    initialData?.contentJson ?? { type: "doc", content: [{ type: "paragraph" }] }
  );
  const [status, setStatus] = useState(initialData?.status ?? "DRAFT");
  const [pendingAction, setPendingAction] = useState<SaveAction | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editorUploading, setEditorUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [postId, setPostId] = useState(initialData?.id);
  const [updatedAt, setUpdatedAt] = useState(initialData?.updatedAt);
  const isEdit = !!postId;
  const isPublished = status === "PUBLISHED";
  const busy = !!pendingAction || uploading || editorUploading;
  const dateError = getDateRangeError(startDate || null, endDate || null);
  const snapshot = JSON.stringify({ title, excerpt, category, tags, images, coverUrl, startDate, endDate, content });
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot);
  const latestSnapshot = useRef(snapshot);
  useLayoutEffect(() => { latestSnapshot.current = snapshot; }, [snapshot]);
  const isDirty = snapshot !== savedSnapshot;
  useNavigationGuard(isDirty || busy);
  const handleContentChange = useCallback((json: JSONContent) => setContent(json), []);

  const handleSave = useCallback(
    async (action: SaveAction) => {
      const unpublish = action === "unpublish";
      if (unpublish) {
        if (!window.confirm("발행을 취소하고 글을 비공개 초안으로 전환할까요? 편집 중인 내용은 따로 저장해야 합니다.")) return;
      } else {
        const error = getPostError(title, action === "publish" ? "PUBLISHED" : status, content) ?? dateError;
        if (error) {
          toast(error, "error");
          return;
        }
      }

      setPendingAction(action);
      const submittedSnapshot = snapshot;

      try {
        const tagList = Array.from(new Set(tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)));

        const finalCoverUrl = coverUrl || images[0] || null;

        // Unpublishing only changes visibility. Keep unsaved edits local.
        const body = unpublish ? { status: "DRAFT", expectedStatus: status, expectedUpdatedAt: updatedAt } : {
          title,
          excerpt,
          contentJson: content,
          coverUrl: finalCoverUrl,
          images,
          category,
          ...(isEdit ? { expectedStatus: status, expectedUpdatedAt: updatedAt } : {}),
          ...(action === "publish" ? { status: "PUBLISHED" } : {}),
          tags: tagList,
          startDate: startDate || null,
          endDate: endDate || null,
        };

        const url = postId ? `/api/posts/${postId}` : "/api/posts";
        const method = isEdit ? "PUT" : "POST";

        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        if (!res.ok) {
          const data = await res.json();
          toast(data.error || "저장에 실패했습니다.", "error");
          return;
        }

        const data = await res.json();
        setPostId(data.id);
        setStatus(data.status);
        setUpdatedAt(data.updatedAt);
        if (unpublish) {
          toast("발행을 취소했습니다. 이제 비공개 초안입니다.", "success");
          return;
        }
        setSavedSnapshot(submittedSnapshot);

        // Edits made while the request was pending still need to be saved.
        if (latestSnapshot.current !== submittedSnapshot) {
          toast("저장되었습니다. 방금 추가한 변경사항은 한 번 더 저장해주세요.", "info");
          return;
        }

        if (action === "publish" && data.slug) {
          toast("글이 발행되었습니다.", "success");
          router.push(`/blog/${data.slug}`);
        } else {
          if (!isEdit) router.replace(`/admin/posts/${data.id}/edit`);
          toast(isPublished ? "공개 글을 업데이트했습니다." : "초안을 저장했습니다.", "success");
        }
      } catch {
        toast("저장에 실패했습니다.", "error");
      } finally {
        setPendingAction(null);
      }
    },
    [title, excerpt, content, coverUrl, images, tags, startDate, endDate, dateError, status, updatedAt, isPublished, isEdit, postId, router, toast, category, snapshot]
  );

  const handleImageUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const remaining = MAX_IMAGES - images.length;
    if (remaining <= 0) {
      toast(`이미지는 최대 ${MAX_IMAGES}장까지 첨부할 수 있습니다.`, "info");
      e.target.value = "";
      return;
    }

    const filesToUpload = Array.from(files).slice(0, remaining);
    if (files.length > remaining) {
      toast(`${remaining}장만 추가로 업로드할 수 있습니다. (최대 ${MAX_IMAGES}장)`, "info");
    }

    setUploading(true);
    const newImages: string[] = [];

    for (const file of filesToUpload) {
      try {
        newImages.push(await uploadMedia(file));
      } catch (err) {
        toast(`네트워크 오류: ${err instanceof Error ? err.message : "알 수 없는 오류"}`, "error");
      }
    }

    if (newImages.length > 0) {
      setImages((prev) => {
        const updated = [...prev, ...newImages];
        if (!coverUrl) {
          setCoverUrl(updated[0]);
        }
        return updated;
      });
      toast(`사진 ${newImages.length}장이 첨부되었습니다.`, "success");
    }

    setUploading(false);
    e.target.value = "";
  }, [images.length, coverUrl, toast]);

  const removeImage = useCallback((url: string) => {
    setImages((prev) => {
      const next = prev.filter((img) => img !== url);
      if (coverUrl === url) setCoverUrl(next[0] ?? "");
      return next;
    });
  }, [coverUrl]);

  return (
    <div className="space-y-5">
      {/* Header actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold ${
            isPublished ? "bg-accent-mint/10 text-accent-mint border-accent-mint/20"
              : "bg-surface-raised text-content-3 border-surface-border"
          }`}>
            {isPublished ? "공개 중" : "비공개 초안"}
          </span>
          {isDirty && (
            <span className="text-xs text-content-muted">변경사항 있음</span>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSave(isPublished ? "unpublish" : "save")}
            disabled={busy}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            {isPublished
              ? (pendingAction === "unpublish" ? "취소 중..." : "발행 취소")
              : (pendingAction === "save" ? "저장 중..." : "초안 저장")}
          </button>
          <button
            type="button"
            onClick={() => handleSave(isPublished ? "save" : "publish")}
            disabled={busy}
            className="btn-primary px-4 py-1.5 text-xs"
          >
            {isPublished
              ? (pendingAction === "save" ? "업데이트 중..." : "공개 글 업데이트")
              : (pendingAction === "publish" ? "발행 중..." : "발행")}
          </button>
        </div>
      </div>

      {/* Title */}
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="게시글 제목을 입력하세요"
        className="block w-full rounded-2xl border border-surface-border bg-surface px-5 py-3.5 text-xl font-bold text-heading shadow-sm placeholder:text-content-faint focus:border-accent-purple/50 focus:ring-2 focus:ring-accent-purple/20 focus:outline-none transition-[border-color,box-shadow]"
      />

      {/* Excerpt */}
      <textarea
        value={excerpt}
        onChange={(e) => setExcerpt(e.target.value)}
        placeholder="게시글 요약 (목록에 표시됩니다)"
        rows={2}
        className="input-field resize-none"
      />

      {/* Category */}
      <div>
        <label className="block text-sm font-semibold text-content-3 mb-1.5">
          카테고리
        </label>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors duration-200 border ${
                category === cat
                  ? "bg-accent-purple/15 text-accent-purple border-accent-purple/30"
                  : "bg-surface-raised text-content-3 border-surface-border hover:border-surface-border-light hover:text-content-2"
              }`}
            >
              {categoryLabel(cat)}
            </button>
          ))}
        </div>
      </div>

      {/* Activity Date Range */}
      <fieldset>
        <legend className="block text-sm font-semibold text-content-3 mb-1.5">
          활동 기간 <span className="text-content-muted font-normal">(선택)</span>
        </legend>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="date"
            aria-label="활동 시작일"
            aria-invalid={!!dateError}
            aria-describedby={dateError ? "activity-date-error" : undefined}
            max={endDate || undefined}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="input-field w-auto text-sm"
          />
          <span className="text-content-muted text-sm">~</span>
          <input
            type="date"
            aria-label="활동 종료일"
            aria-invalid={!!dateError}
            aria-describedby={dateError ? "activity-date-error" : undefined}
            min={startDate || undefined}
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="input-field w-auto text-sm"
          />
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => { setStartDate(""); setEndDate(""); }}
              className="text-xs text-content-muted hover:text-content-2 transition-colors"
            >
              초기화
            </button>
          )}
        </div>
        {dateError && (
          <p id="activity-date-error" role="alert" className="mt-2 text-sm text-red-500">
            {dateError}
          </p>
        )}
      </fieldset>

      {/* Cover Image */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="block text-sm font-semibold text-content-3">
            대표 이미지
          </label>
          <span className="text-xs text-content-muted font-mono">
            {images.length}/{MAX_IMAGES}
          </span>
        </div>

        {images.length > 0 && (
          <div className="grid grid-cols-5 gap-2 mb-3">
            {images.map((url) => (
              <div
                key={url}
                className={`relative group cursor-pointer rounded-xl overflow-hidden border-2 transition-all duration-200 ${
                  coverUrl === url
                    ? "border-accent-purple shadow-glow-sm"
                    : "border-surface-border hover:border-surface-border-light"
                }`}
                onClick={() => setCoverUrl(url)}
              >
                <Image
                  src={url}
                  alt=""
                  width={200}
                  height={200}
                  className="h-20 w-full object-cover"
                />
                {coverUrl === url && (
                  <div className="absolute top-1 left-1 rounded-md bg-accent-purple px-1.5 py-0.5 text-[9px] font-bold text-dark-950">
                    커버
                  </div>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeImage(url);
                  }}
                  className="absolute top-1 right-1 rounded-md bg-dark-950/80 p-0.5 text-content-3 opacity-0 group-hover:opacity-100 hover:text-red-400 transition-all duration-200"
                >
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleImageUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || images.length >= MAX_IMAGES}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            {uploading ? "업로드 중..." : images.length >= MAX_IMAGES ? "최대 도달" : "이미지 추가"}
          </button>
          {images.length > 0 && (
            <p className="text-[11px] text-content-muted">
              클릭하여 커버 이미지를 선택하세요
            </p>
          )}
        </div>
      </div>

      {/* Tags */}
      <div>
        <label className="block text-sm font-semibold text-content-3 mb-1.5">
          태그 (쉼표로 구분)
        </label>
        <input
          type="text"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="React, Next.js, TypeScript"
          className="input-field"
        />
      </div>

      {/* Editor */}
      <TipTapEditor
        content={content}
        onChange={handleContentChange}
        onUploadingChange={setEditorUploading}
      />
    </div>
  );
}
