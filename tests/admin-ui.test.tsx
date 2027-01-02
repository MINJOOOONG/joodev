import "./dom-setup";
import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { PathParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { ThemeProvider } from "../src/components/ui/theme-provider";
import { ToastProvider } from "../src/components/ui/toast";
import { NavigationGuardProvider, GuardedLink } from "../src/components/ui/navigation-guard";
import PostForm from "../src/components/editor/post-form";
import AdminPostsPage from "../src/app/admin/posts/page";
import EditPostPage from "../src/app/admin/posts/[id]/edit/page";
import AdminNav from "../src/components/ui/admin-nav";

afterEach(() => { cleanup(); mock.restoreAll(); window.localStorage.clear(); });

const fixture = {
  id: "fixture", title: "Original title", slug: "permanent-url", excerpt: "Saved summary",
  contentJson: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Saved body" }] }] },
  coverUrl: null, images: [], category: "QA", status: "PUBLISHED" as const,
  tags: [], startDate: null, endDate: null, publishedAt: "2026-01-01T00:00:00Z",
  createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
};

function mount(children: ReactNode) {
  const router = { push: mock.fn(async () => true), replace: mock.fn(async () => true), refresh: mock.fn(), prefetch: async () => {}, back() {}, forward() {}, pathname: "/admin/posts/fixture/edit", asPath: "/admin/posts/fixture/edit", route: "/admin/posts/[id]/edit", query: {}, isReady: true, isFallback: false };
  render(<AppRouterContext.Provider value={router as unknown as AppRouterInstance}><RouterContext.Provider value={router as unknown as NextRouter}>
    <ThemeProvider><ToastProvider><NavigationGuardProvider>{children}</NavigationGuardProvider></ToastProvider></ThemeProvider>
  </RouterContext.Provider></AppRouterContext.Provider>);
  return router;
}

function reloadEvent() {
  const event = new window.Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

test("a dirty form blocks internal navigation, cancellation preserves input, and clean forms can leave", async () => {
  const confirm = mock.method(window, "confirm", () => false);
  const router = mount(<><GuardedLink prefetch={false} href="/admin/posts">Leave editor</GuardedLink><PostForm initialData={fixture} /></>);
  const title = screen.getByPlaceholderText("게시글 제목을 입력하세요");
  assert.equal(reloadEvent().defaultPrevented, false);
  fireEvent.change(title, { target: { value: "Unsaved title" } });
  assert.equal(reloadEvent().defaultPrevented, true);
  fireEvent.click(screen.getByRole("link", { name: "Leave editor" }));
  assert.equal(confirm.mock.callCount(), 1);
  assert.equal(router.push.mock.callCount(), 0);
  assert.equal((title as HTMLInputElement).value, "Unsaved title");
  confirm.mock.mockImplementation(() => true);
  fireEvent.click(screen.getByRole("link", { name: "Leave editor" }));
  await waitFor(() => assert.equal(router.push.mock.callCount(), 1));
  assert.equal(confirm.mock.callCount(), 2);
  fireEvent.change(title, { target: { value: fixture.title } });
  assert.equal(reloadEvent().defaultPrevented, false);
  fireEvent.click(screen.getByRole("link", { name: "Leave editor" }));
  assert.equal(confirm.mock.callCount(), 2);
  await waitFor(() => assert.equal(router.push.mock.callCount(), 2));
});

test("cancelling logout leaves the session and unsaved form untouched", async () => {
  mock.method(window, "confirm", () => false);
  const fetch = mock.method(globalThis, "fetch", async () => Response.json({ success: true }));
  mount(<><AdminNav /><PostForm initialData={fixture} /></>);
  const title = screen.getByPlaceholderText("게시글 제목을 입력하세요");
  fireEvent.change(title, { target: { value: "Keep my work" } });
  fireEvent.click(screen.getByRole("button", { name: "로그아웃" }));
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal((title as HTMLInputElement).value, "Keep my work");
});

test("edits made during a save remain dirty after the earlier save completes", async () => {
  let finish!: (response: Response) => void;
  mock.method(globalThis, "fetch", async () => new Promise<Response>((resolve) => { finish = resolve; }));
  const router = mount(<PostForm initialData={fixture} />);
  const title = screen.getByPlaceholderText("게시글 제목을 입력하세요");
  fireEvent.change(title, { target: { value: "Submitted title" } });
  fireEvent.click(screen.getByRole("button", { name: "공개 글 업데이트" }));
  fireEvent.change(title, { target: { value: "Newer unsaved title" } });
  await act(async () => finish(Response.json({ ...fixture, title: "Submitted title" })));
  assert.ok(screen.getByText("변경사항 있음"));
  assert.equal(reloadEvent().defaultPrevented, true);
  assert.equal((title as HTMLInputElement).value, "Newer unsaved title");
  assert.equal(router.push.mock.callCount(), 0);
  assert.ok(screen.getByText(/방금 추가한 변경사항/));
});

test("successful saves clear the warning only for the content that was saved", async () => {
  const fetch = mock.method(globalThis, "fetch", async () => Response.json(fixture));
  mount(<PostForm initialData={fixture} />);
  fireEvent.change(screen.getByPlaceholderText("게시글 제목을 입력하세요"), { target: { value: "Changed title" } });
  fireEvent.click(screen.getByRole("button", { name: "공개 글 업데이트" }));
  await screen.findByText("공개 글을 업데이트했습니다.");
  await waitFor(() => assert.equal(reloadEvent().defaultPrevented, false));
  assert.equal(screen.queryByText("변경사항 있음"), null);
  const body = JSON.parse(String((fetch.mock.calls[0].arguments[1] as RequestInit).body));
  assert.equal(body.title, "Changed title");
  assert.equal(body.status, undefined);
  assert.equal(body.expectedStatus, "PUBLISHED");
});

test("each save sends the version returned by the previous save", async () => {
  const updatedAt = "2026-02-02T00:00:00.000Z";
  const fetch = mock.method(globalThis, "fetch", async () => Response.json({ ...fixture, updatedAt }));
  mount(<PostForm initialData={fixture} />);
  const save = screen.getByRole("button", { name: "공개 글 업데이트" });
  fireEvent.click(save);
  await waitFor(() => assert.equal((save as HTMLButtonElement).disabled, false));
  fireEvent.click(save);
  await waitFor(() => assert.equal(fetch.mock.callCount(), 2));
  const versions = fetch.mock.calls.map((call) =>
    JSON.parse(String((call.arguments[1] as RequestInit).body)).expectedUpdatedAt);
  assert.deepEqual(versions, [fixture.updatedAt, updatedAt]);
});

test("empty content cannot be saved over a published article", () => {
  const fetch = mock.method(globalThis, "fetch", async () => Response.json(fixture));
  mount(<PostForm initialData={{ ...fixture, contentJson: { type: "doc", content: [{ type: "paragraph" }] } }} />);
  fireEvent.click(screen.getByRole("button", { name: "공개 글 업데이트" }));
  assert.ok(screen.getByText("본문 내용을 입력해주세요."));
  assert.equal(fetch.mock.callCount(), 0);
});

test("an empty new article can only be saved as a draft", async () => {
  const fetch = mock.method(globalThis, "fetch", async () => Response.json({ ...fixture, status: "DRAFT" }));
  const router = mount(<PostForm />);
  fireEvent.change(screen.getByPlaceholderText("게시글 제목을 입력하세요"), { target: { value: "Draft" } });
  fireEvent.click(screen.getByRole("button", { name: "발행" }));
  assert.equal(fetch.mock.callCount(), 0);
  fireEvent.click(screen.getByRole("button", { name: "초안 저장" }));
  await screen.findByText("초안을 저장했습니다.");
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal((fetch.mock.calls[0].arguments[1] as RequestInit).method, "POST");
  assert.equal(router.replace.mock.callCount(), 1);
});

test("unpublishing requires confirmation, changes visibility only, and preserves unsaved edits", async () => {
  const confirm = mock.method(window, "confirm", () => false);
  const fetch = mock.method(globalThis, "fetch", async () => Response.json({ ...fixture, status: "DRAFT" }));
  mount(<PostForm initialData={fixture} />);
  const title = screen.getByPlaceholderText("게시글 제목을 입력하세요") as HTMLInputElement;
  fireEvent.change(title, { target: { value: "Unsaved" } });
  fireEvent.click(screen.getByRole("button", { name: "발행 취소" }));
  assert.equal(fetch.mock.callCount(), 0);
  assert.ok(screen.getByText("공개 중"));
  confirm.mock.mockImplementation(() => true);
  fireEvent.click(screen.getByRole("button", { name: "발행 취소" }));
  await screen.findByText("비공개 초안");
  const request = fetch.mock.calls[0].arguments[1] as RequestInit;
  assert.equal(request.method, "PUT");
  assert.deepEqual(JSON.parse(String(request.body)), { status: "DRAFT", expectedStatus: "PUBLISHED", expectedUpdatedAt: fixture.updatedAt });
  assert.equal(title.value, "Unsaved");
  assert.equal(reloadEvent().defaultPrevented, true);
  fireEvent.click(screen.getByRole("button", { name: "초안 저장" }));
  await screen.findByText("초안을 저장했습니다.");
  const saved = JSON.parse(String((fetch.mock.calls[1].arguments[1] as RequestInit).body));
  assert.equal(saved.expectedStatus, "DRAFT");
  assert.equal(saved.status, undefined);
  assert.equal(saved.title, "Unsaved");
  assert.equal(reloadEvent().defaultPrevented, false);
});

test("edits made while publishing remain local and the next save is visibly public", async () => {
  let finish!: (response: Response) => void;
  const fetch = mock.method(globalThis, "fetch", async () => new Promise<Response>((resolve) => { finish = resolve; }));
  const router = mount(<PostForm initialData={{ ...fixture, status: "DRAFT" }} />);
  fireEvent.click(screen.getByRole("button", { name: "발행" }));
  const body = JSON.parse(String((fetch.mock.calls[0].arguments[1] as RequestInit).body));
  assert.equal(body.status, "PUBLISHED");
  assert.equal(body.expectedStatus, "DRAFT");
  fireEvent.change(screen.getByPlaceholderText("게시글 제목을 입력하세요"), { target: { value: "New edit" } });
  await act(async () => finish(Response.json(fixture)));
  assert.ok(screen.getByRole("button", { name: "공개 글 업데이트" }));
  assert.equal(router.push.mock.callCount(), 0);
  assert.equal(reloadEvent().defaultPrevented, true);
});

test("reversed activity dates block draft saving and publishing until corrected", async () => {
  const fetch = mock.method(globalThis, "fetch", async () => Response.json(fixture));
  const router = mount(<PostForm initialData={{ ...fixture, status: "DRAFT" }} />);
  fireEvent.change(screen.getByLabelText("활동 시작일"), { target: { value: "2026-05-02" } });
  const endDate = screen.getByLabelText("활동 종료일");
  fireEvent.change(endDate, { target: { value: "2026-05-01" } });
  assert.ok(screen.getByRole("alert"));
  fireEvent.click(screen.getByRole("button", { name: "초안 저장" }));
  fireEvent.click(screen.getByRole("button", { name: "발행" }));
  assert.equal(fetch.mock.callCount(), 0);
  fireEvent.change(endDate, { target: { value: "2026-05-02" } });
  assert.equal(screen.queryByRole("alert"), null);
  fireEvent.click(screen.getByRole("button", { name: "발행" }));
  await screen.findByText("글이 발행되었습니다.");
  assert.equal(router.push.mock.callCount(), 1);
});

test("a failed admin list stops loading, shows recovery UI, and retry loads the actual table", async () => {
  let attempts = 0;
  mock.method(globalThis, "fetch", async () => ++attempts === 1
    ? Response.json({ error: "Temporary failure" }, { status: 503 }) : Response.json([fixture]));
  mount(<AdminPostsPage />);
  await screen.findByRole("alert");
  assert.equal(screen.queryByText("로딩 중..."), null);
  fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
  await screen.findByRole("link", { name: fixture.title });
  assert.equal(screen.queryByRole("alert"), null);
  assert.equal(attempts, 2);
});

test("an expired admin list session offers login recovery instead of rendering an error as posts", async () => {
  mock.method(globalThis, "fetch", async () => Response.json({ error: "Unauthorized" }, { status: 401 }));
  mount(<AdminPostsPage />);
  const link = await screen.findByRole("link", { name: "다시 로그인" });
  assert.equal(link.getAttribute("href"), "/admin/login");
  assert.equal(screen.queryByText("로딩 중..."), null);
});

test("a failed deletion keeps the post and restores the delete button", async () => {
  mock.method(window, "confirm", () => true);
  mock.method(globalThis, "fetch", async (_url: string, options?: RequestInit) => options?.method === "DELETE"
    ? Response.json({ error: "Unavailable" }, { status: 503 }) : Response.json([fixture]));
  mount(<AdminPostsPage />);
  await screen.findByRole("link", { name: fixture.title });
  fireEvent.click(screen.getByRole("button", { name: "삭제" }));
  await screen.findByText(/요청을 처리하지 못했습니다/);
  assert.ok(screen.getByRole("link", { name: fixture.title }));
  assert.equal((screen.getByRole("button", { name: "삭제" }) as HTMLButtonElement).disabled, false);
});

test("the edit page can retry a failed load and opens the correct post form", async () => {
  let attempts = 0;
  mock.method(globalThis, "fetch", async () => ++attempts === 1
    ? Response.json({ error: "Unavailable" }, { status: 503 }) : Response.json(fixture));
  mount(<PathParamsContext.Provider value={{ id: fixture.id }}><EditPostPage /></PathParamsContext.Provider>);
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
  const title = await screen.findByPlaceholderText("게시글 제목을 입력하세요");
  assert.equal((title as HTMLInputElement).value, fixture.title);
  assert.equal(screen.queryByRole("alert"), null);
});

function mockPaginatedList() {
  const requests: URLSearchParams[] = [];
  let deleted = false;
  mock.method(globalThis, "fetch", async (url: string, options?: RequestInit) => {
    if (options?.method === "DELETE") {
      deleted = true;
      return Response.json({ success: true });
    }
    const params = new URL(url, window.location.origin).searchParams;
    requests.push(params);
    const title = params.has("q") ? "Server result" : `Page ${params.get("page")}`;
    return Response.json([{ ...fixture, title }], {
      headers: { "X-Total-Count": params.has("q") ? "1" : deleted ? "12" : "13" },
    });
  });
  return requests;
}

test("admin search queries all posts and returns to page one", async () => {
  const requests = mockPaginatedList();
  mount(<AdminPostsPage />);
  await screen.findByRole("link", { name: "Page 1" });
  assert.ok(screen.getByText("총 13개의 게시글"));
  fireEvent.click(screen.getByRole("button", { name: "다음" }));
  await screen.findByRole("link", { name: "Page 2" });
  fireEvent.change(screen.getByRole("textbox", { name: "제목 또는 태그로 검색" }), {
    target: { value: "QA & 리뷰" },
  });
  await screen.findByRole("link", { name: "Server result" });
  assert.deepEqual(requests.map((params) => Object.fromEntries(params)), [
    { scope: "admin", page: "1" },
    { scope: "admin", page: "2" },
    { scope: "admin", page: "1", q: "QA & 리뷰" },
  ]);
  assert.equal(screen.queryByRole("button", { name: "다음" }), null);
});

test("deleting the last item on page two refetches page one", async () => {
  mock.method(window, "confirm", () => true);
  mockPaginatedList();
  mount(<AdminPostsPage />);
  fireEvent.click(await screen.findByRole("button", { name: "다음" }));
  await screen.findByRole("link", { name: "Page 2" });
  fireEvent.click(screen.getByRole("button", { name: "삭제" }));
  await screen.findByRole("link", { name: "Page 1" });
  assert.ok(screen.getByText("총 12개의 게시글"));
  assert.equal(screen.queryByRole("button", { name: "다음" }), null);
});
