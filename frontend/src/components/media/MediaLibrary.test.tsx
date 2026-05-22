import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../messages/en.json";
import type { MediaAsset, MediaFolder } from "@/lib/media";
import { server } from "@/test/msw/server";
import { useAuthStore } from "@/store/auth-store";

import { MediaLibrary } from "./MediaLibrary";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

function asset(over: Partial<MediaAsset>): MediaAsset {
  return {
    id: "a1",
    folder_id: null,
    filename: "pic.png",
    content_type: "image/png",
    kind: "image",
    size_bytes: 10,
    created_at: "2026-05-22T00:00:00Z",
    url: `${API_URL}/api/v1/media/a1/raw`,
    ...over,
  };
}

function folder(over: Partial<MediaFolder>): MediaFolder {
  return {
    id: "f1",
    parent_id: null,
    name: "Animals",
    created_at: "2026-05-22T00:00:00Z",
    ...over,
  };
}

function mockMedia(folders: MediaFolder[], assets: MediaAsset[]) {
  server.use(
    http.get(`${API_URL}/api/v1/media/folders`, () => HttpResponse.json(folders)),
    http.get(`${API_URL}/api/v1/media`, ({ request }) => {
      const url = new URL(request.url);
      const folderId = url.searchParams.get("folder_id");
      const unfiled = url.searchParams.get("unfiled");
      let result = assets;
      if (folderId) result = assets.filter((a) => a.folder_id === folderId);
      else if (unfiled) result = assets.filter((a) => a.folder_id === null);
      return HttpResponse.json(result);
    }),
  );
}

function renderLibrary(props: Parameters<typeof MediaLibrary>[0] = {}) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <MediaLibrary {...props} />
    </NextIntlClientProvider>,
  );
}

describe("MediaLibrary", () => {
  beforeEach(() => {
    useAuthStore.getState().clear();
    window.localStorage.clear();
    useAuthStore.getState().setTokens("access", "refresh");
  });

  it("loads and lists assets from the API", async () => {
    mockMedia([folder({})], [asset({ filename: "cat.png" })]);
    renderLibrary();
    expect(await screen.findByTitle("cat.png")).toBeInTheDocument();
    expect(screen.getByText("Animals")).toBeInTheDocument();
  });

  it("calls onSelect with the asset when clicked in picker mode", async () => {
    const onSelect = vi.fn();
    mockMedia([], [asset({ id: "a9", filename: "dog.png" })]);
    renderLibrary({ onSelect });

    const card = await screen.findByRole("button", { name: "Select dog.png" });
    await userEvent.click(card);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].id).toBe("a9");
  });

  it("filters out assets that don't match the accept kind", async () => {
    mockMedia(
      [],
      [
        asset({ id: "img", filename: "pic.png", kind: "image" }),
        asset({ id: "vid", filename: "clip.mp4", kind: "video", content_type: "video/mp4" }),
      ],
    );
    renderLibrary({ accept: "image" });

    expect(await screen.findByTitle("pic.png")).toBeInTheDocument();
    expect(screen.queryByTitle("clip.mp4")).not.toBeInTheDocument();
  });

  it("shows the empty state when there is no media", async () => {
    mockMedia([], []);
    renderLibrary();
    expect(await screen.findByText(/No media here yet/)).toBeInTheDocument();
  });

  it("creates a folder and refreshes the folder list", async () => {
    const created: MediaFolder[] = [];
    mockMedia([], []);
    server.use(
      http.post(`${API_URL}/api/v1/media/folders`, async ({ request }) => {
        const body = (await request.json()) as { name: string };
        const f = folder({ id: "new", name: body.name });
        created.push(f);
        return HttpResponse.json(f, { status: 201 });
      }),
      // After creation the component re-fetches folders.
      http.get(`${API_URL}/api/v1/media/folders`, () => HttpResponse.json(created)),
    );

    renderLibrary();
    await screen.findByText(/No media here yet/);
    await userEvent.click(screen.getByRole("button", { name: "New folder" }));

    // The freshly created folder shows up as a row with a rename affordance.
    expect(
      await screen.findByRole("button", { name: "Rename folder New folder" }),
    ).toBeInTheDocument();
  });

  it("renders management controls (not picker) by default", async () => {
    mockMedia([folder({})], [asset({ filename: "cat.png" })]);
    renderLibrary();

    const figure = (await screen.findByTitle("cat.png")).closest("li")!;
    expect(within(figure).getByRole("button", { name: "Delete cat.png" })).toBeInTheDocument();
    expect(
      within(figure).getByRole("combobox", { name: "Move cat.png to folder" }),
    ).toBeInTheDocument();
  });
});
