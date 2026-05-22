"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ApiError } from "@/lib/api-error";
import {
  type AssetScope,
  type MediaAsset,
  type MediaFolder,
  type MediaKind,
  createFolder,
  deleteAsset,
  deleteFolder,
  listAssets,
  listFolders,
  moveAsset,
  renameAsset,
  renameFolder,
  uploadAsset,
} from "@/lib/media";

type Props = {
  // When provided, the library is a picker: clicking an asset calls this
  // instead of just focusing it. Management actions stay available.
  onSelect?: (asset: MediaAsset) => void;
  // Restrict the visible assets and the upload <input> to one media kind.
  accept?: MediaKind;
};

const ACCEPT_MIME: Record<MediaKind, string> = {
  image: "image/*",
  video: "video/*",
  audio: "audio/*",
};

// `null` folderId means the "Unfiled" root scope; the "all" sentinel shows
// every asset regardless of folder.
type Scope = "all" | "unfiled" | string;

function scopeToAssetScope(scope: Scope): AssetScope {
  if (scope === "all") return { kind: "all" };
  if (scope === "unfiled") return { kind: "unfiled" };
  return { kind: "folder", folderId: scope };
}

function buildChildren(folders: MediaFolder[]): Map<string | null, MediaFolder[]> {
  const map = new Map<string | null, MediaFolder[]>();
  for (const f of folders) {
    const list = map.get(f.parent_id) ?? [];
    list.push(f);
    map.set(f.parent_id, list);
  }
  return map;
}

export function MediaLibrary({ onSelect, accept }: Props) {
  const t = useTranslations("media");

  const [folders, setFolders] = useState<MediaFolder[]>([]);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [scope, setScope] = useState<Scope>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const childrenByParent = useMemo(() => buildChildren(folders), [folders]);
  const visibleAssets = useMemo(
    () => (accept ? assets.filter((a) => a.kind === accept) : assets),
    [assets, accept],
  );

  const refreshFolders = useCallback(async () => {
    setFolders(await listFolders());
  }, []);

  const refreshAssets = useCallback(async (s: Scope) => {
    setAssets(await listAssets(scopeToAssetScope(s)));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [f, a] = await Promise.all([listFolders(), listAssets({ kind: "all" })]);
        if (cancelled) return;
        setFolders(f);
        setAssets(a);
      } catch {
        if (!cancelled) setError(t("loadError"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function selectScope(next: Scope) {
    setScope(next);
    setError(null);
    try {
      await refreshAssets(next);
    } catch {
      setError(t("loadError"));
    }
  }

  // The folder uploads/new folders are created under: a real folder when one
  // is selected, otherwise the root.
  const targetFolderId =
    typeof scope === "string" && scope !== "all" && scope !== "unfiled" ? scope : null;

  async function onUploadFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        await uploadAsset(file, targetFolderId);
      }
      await refreshAssets(scope);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      const key =
        code === "media.unsupported_type"
          ? "uploadError.unsupportedType"
          : code === "media.file_too_large"
            ? "uploadError.tooLarge"
            : code === "media.empty_file"
              ? "uploadError.empty"
              : "uploadError.unknown";
      setError(t(key));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function onNewFolder() {
    setError(null);
    try {
      await createFolder(t("newFolderName"), targetFolderId);
      await refreshFolders();
    } catch {
      setError(t("folderError"));
    }
  }

  async function onRenameFolder(id: string, name: string) {
    setRenamingFolderId(null);
    const trimmed = name.trim();
    if (trimmed === "") return;
    try {
      await renameFolder(id, trimmed);
      await refreshFolders();
    } catch {
      setError(t("folderError"));
    }
  }

  async function onDeleteFolder(id: string) {
    setError(null);
    try {
      await deleteFolder(id);
      await refreshFolders();
      if (scope === id) await selectScope("all");
      else await refreshAssets(scope);
    } catch {
      setError(t("folderError"));
    }
  }

  async function onRenameAsset(id: string, filename: string) {
    const trimmed = filename.trim();
    if (trimmed === "") return;
    try {
      await renameAsset(id, trimmed);
      await refreshAssets(scope);
    } catch {
      setError(t("assetError"));
    }
  }

  async function onMoveAsset(id: string, folderId: string | null) {
    try {
      await moveAsset(id, folderId);
      await refreshAssets(scope);
    } catch {
      setError(t("assetError"));
    }
  }

  async function onDeleteAsset(id: string) {
    try {
      await deleteAsset(id);
      await refreshAssets(scope);
    } catch {
      setError(t("assetError"));
    }
  }

  function renderFolderNodes(parentId: string | null, depth: number): JSX.Element[] {
    const nodes = childrenByParent.get(parentId) ?? [];
    return nodes.flatMap((folder) => [
      <FolderRow
        key={folder.id}
        folder={folder}
        depth={depth}
        active={scope === folder.id}
        renaming={renamingFolderId === folder.id}
        onSelect={() => selectScope(folder.id)}
        onStartRename={() => setRenamingFolderId(folder.id)}
        onRename={(name) => onRenameFolder(folder.id, name)}
        onDelete={() => onDeleteFolder(folder.id)}
      />,
      ...renderFolderNodes(folder.id, depth + 1),
    ]);
  }

  return (
    <div className="flex h-full min-h-0 w-full">
      {/* Folder sidebar */}
      <aside className="flex w-56 shrink-0 flex-col border-r bg-gray-50">
        <div className="flex items-center justify-between border-b p-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            {t("folders")}
          </span>
          <button
            type="button"
            onClick={onNewFolder}
            aria-label={t("newFolder")}
            title={t("newFolder")}
            className="rounded px-1.5 text-sm text-violet-700 hover:bg-violet-100"
          >
            + {t("newFolder")}
          </button>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto p-1">
          <ScopeRow
            label={t("allMedia")}
            active={scope === "all"}
            onSelect={() => selectScope("all")}
          />
          <ScopeRow
            label={t("unfiled")}
            active={scope === "unfiled"}
            onSelect={() => selectScope("unfiled")}
          />
          {renderFolderNodes(null, 0)}
        </nav>
      </aside>

      {/* Asset area */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b p-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={accept ? ACCEPT_MIME[accept] : "image/*,video/*,audio/*"}
            onChange={(e) => onUploadFiles(e.target.files)}
            className="hidden"
            aria-label={t("upload")}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="rounded bg-black px-3 py-1.5 text-sm text-white disabled:opacity-50"
          >
            {uploading ? t("uploading") : t("upload")}
          </button>
          {error !== null && (
            <span role="alert" className="text-xs text-red-600">
              {error}
            </span>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {loading ? (
            <p className="text-sm text-gray-500">{t("loading")}</p>
          ) : visibleAssets.length === 0 ? (
            <p className="text-sm text-gray-500">{t("empty")}</p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {visibleAssets.map((asset) => (
                <AssetCard
                  key={asset.id}
                  asset={asset}
                  folders={folders}
                  picker={onSelect !== undefined}
                  onPick={() => onSelect?.(asset)}
                  onRename={(name) => onRenameAsset(asset.id, name)}
                  onMove={(folderId) => onMoveAsset(asset.id, folderId)}
                  onDelete={() => onDeleteAsset(asset.id)}
                />
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

function ScopeRow({
  label,
  active,
  onSelect,
}: {
  label: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? "true" : undefined}
      className={`block w-full truncate rounded px-2 py-1 text-left text-sm ${
        active ? "bg-violet-100 font-medium text-violet-800" : "text-gray-700 hover:bg-gray-100"
      }`}
    >
      {label}
    </button>
  );
}

function FolderRow({
  folder,
  depth,
  active,
  renaming,
  onSelect,
  onStartRename,
  onRename,
  onDelete,
}: {
  folder: MediaFolder;
  depth: number;
  active: boolean;
  renaming: boolean;
  onSelect: () => void;
  onStartRename: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
}) {
  const t = useTranslations("media");
  const [draft, setDraft] = useState(folder.name);

  if (renaming) {
    return (
      <div className="px-2 py-0.5" style={{ paddingLeft: 8 + depth * 12 }}>
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => onRename(draft)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onRename(draft);
            else if (e.key === "Escape") onRename(folder.name);
          }}
          aria-label={t("renameFolder")}
          className="w-full rounded border border-violet-400 px-1 py-0.5 text-sm"
        />
      </div>
    );
  }

  return (
    <div
      className={`group flex items-center rounded ${active ? "bg-violet-100" : "hover:bg-gray-100"}`}
      style={{ paddingLeft: depth * 12 }}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? "true" : undefined}
        className={`flex-1 truncate px-2 py-1 text-left text-sm ${
          active ? "font-medium text-violet-800" : "text-gray-700"
        }`}
      >
        📁 {folder.name}
      </button>
      <button
        type="button"
        onClick={onStartRename}
        aria-label={t("renameFolderLabel", { name: folder.name })}
        className="px-1 text-xs text-gray-400 opacity-0 hover:text-gray-700 group-hover:opacity-100"
      >
        ✎
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={t("deleteFolderLabel", { name: folder.name })}
        className="px-1 text-xs text-gray-400 opacity-0 hover:text-red-600 group-hover:opacity-100"
      >
        ×
      </button>
    </div>
  );
}

function AssetPreview({ asset }: { asset: MediaAsset }) {
  if (asset.kind === "image") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={asset.url} alt="" className="h-full w-full object-cover" draggable={false} />;
  }
  if (asset.kind === "video") {
    return <video src={asset.url} className="h-full w-full bg-black object-cover" muted />;
  }
  return (
    <div className="flex h-full w-full items-center justify-center bg-gray-100 text-2xl">🎵</div>
  );
}

function AssetCard({
  asset,
  folders,
  picker,
  onPick,
  onRename,
  onMove,
  onDelete,
}: {
  asset: MediaAsset;
  folders: MediaFolder[];
  picker: boolean;
  onPick: () => void;
  onRename: (name: string) => void;
  onMove: (folderId: string | null) => void;
  onDelete: () => void;
}) {
  const t = useTranslations("media");
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(asset.filename);

  return (
    <li className="group relative overflow-hidden rounded border border-gray-200 bg-white">
      <button
        type="button"
        onClick={picker ? onPick : undefined}
        aria-label={picker ? t("selectAsset", { name: asset.filename }) : asset.filename}
        className={`block aspect-video w-full ${picker ? "cursor-pointer" : "cursor-default"}`}
      >
        <AssetPreview asset={asset} />
      </button>

      <div className="flex items-center justify-between gap-1 p-1.5">
        {renaming ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              setRenaming(false);
              onRename(draft);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                setRenaming(false);
                onRename(draft);
              } else if (e.key === "Escape") {
                setRenaming(false);
                setDraft(asset.filename);
              }
            }}
            aria-label={t("renameAsset")}
            className="w-full rounded border border-violet-400 px-1 text-xs"
          />
        ) : (
          <span className="truncate text-xs text-gray-700" title={asset.filename}>
            {asset.filename}
          </span>
        )}
      </div>

      {/* Management toolbar (hidden in picker mode) */}
      {!picker && !renaming && (
        <div className="flex items-center gap-1 border-t px-1.5 py-1">
          <button
            type="button"
            onClick={() => setRenaming(true)}
            aria-label={t("renameAssetLabel", { name: asset.filename })}
            className="text-xs text-gray-500 hover:text-gray-800"
          >
            ✎
          </button>
          <select
            value={asset.folder_id ?? ""}
            onChange={(e) => onMove(e.target.value === "" ? null : e.target.value)}
            aria-label={t("moveAssetLabel", { name: asset.filename })}
            className="ml-auto max-w-[7rem] rounded border border-gray-300 text-xs"
          >
            <option value="">{t("unfiled")}</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onDelete}
            aria-label={t("deleteAssetLabel", { name: asset.filename })}
            className="text-xs text-gray-500 hover:text-red-600"
          >
            ×
          </button>
        </div>
      )}
    </li>
  );
}
