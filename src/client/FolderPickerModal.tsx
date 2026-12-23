import React, { useEffect, useState } from "react";
import { starMapApi } from "./api.js";
import type { FolderEntry, FolderListing, QuickPlaces } from "../types.js";

interface FolderPickerModalProps {
  initialPath?: string;
  activeArchiveId?: string;
  places: QuickPlaces | null;
  onSelect(path: string): void;
  onOpenCached(archiveId: string): void;
  onClose(): void;
}

function fmtShortTime(unixSec: number): string {
  if (!unixSec) return "";
  const d = new Date(unixSec * 1000);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${mi}`;
}

export function FolderPickerModal({
  initialPath,
  activeArchiveId,
  places,
  onSelect,
  onOpenCached,
  onClose,
}: FolderPickerModalProps) {
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [selectedPath, setSelectedPath] = useState<string>(initialPath || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const navigateTo = async (path: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await starMapApi.fsBrowse(path);
      setListing(res);
      setSelectedPath(res.path);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const startPath = initialPath || places?.shortcuts?.[0]?.path || "";
    void navigateTo(startPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const folders = listing?.folders ?? [];
  const confirmTarget = selectedPath || listing?.path || "";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Enter" && confirmTarget && !loading) {
        e.preventDefault();
        onSelect(confirmTarget);
        return;
      }
      if (e.key === "Backspace" && listing && (listing.parent || listing.path !== "")) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") {
          e.preventDefault();
          void navigateTo(listing.parent || "");
        }
        return;
      }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && folders.length > 0) {
        e.preventDefault();
        const curIdx = folders.findIndex((f) => f.path === selectedPath);
        const nextIdx =
          e.key === "ArrowDown"
            ? curIdx < 0
              ? 0
              : Math.min(folders.length - 1, curIdx + 1)
            : curIdx <= 0
              ? 0
              : curIdx - 1;
        setSelectedPath(folders[nextIdx].path);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onSelect, confirmTarget, loading, listing, folders, selectedPath]);

  const rawCrumbs = listing?.breadcrumbs ?? [];
  const hasHiddenCrumbs = rawCrumbs.length > 3;
  const visibleCrumbs = hasHiddenCrumbs ? rawCrumbs.slice(-3) : rawCrumbs;

  return (
    <div className="sm-modal-mask" onClick={onClose}>
      <div className="sm-picker" onClick={(e) => e.stopPropagation()}>
        <header className="sm-picker-head">
          <div className="sm-picker-title">
            <span className="sm-brand-dot" />
            <span>选择文件夹</span>
          </div>
          <button type="button" className="sm-btn sm-btn-xs" onClick={onClose}>
            ✕
          </button>
        </header>

        <div className="sm-picker-body">
          {/* Left Sidebar: Cached Archives (top, max 3) + Shortcuts + Drives */}
          <aside className="sm-picker-side">
            <div className="sm-picker-group">
              <div className="sm-picker-group-label">缓存存档</div>
              {places?.recent && places.recent.length > 0 ? (
                places.recent.slice(0, 3).map((r) => (
                  <button
                    key={r.archiveId || `${r.path}-${r.lastOpenedAt}`}
                    type="button"
                    className={`sm-picker-side-item ${activeArchiveId === r.archiveId ? "is-active" : ""}`}
                    title={r.path}
                    onClick={() => onOpenCached(r.archiveId)}
                  >
                    <span>✦ {r.name}</span>
                    <small>{fmtShortTime(r.lastOpenedAt)}</small>
                  </button>
                ))
              ) : (
                <div style={{ padding: "4px 8px", fontSize: 11.5, color: "var(--sm-text-dim)" }}>暂无</div>
              )}
            </div>
            {places?.shortcuts && places.shortcuts.length > 0 && (
              <div className="sm-picker-group">
                <div className="sm-picker-group-label">常用位置</div>
                {places.shortcuts.map((s) => (
                  <button
                    key={s.path}
                    type="button"
                    className={`sm-picker-side-item ${listing?.path === s.path ? "is-active" : ""}`}
                    onClick={() => void navigateTo(s.path)}
                  >
                    <span>▸ {s.name}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="sm-picker-group">
              <div className="sm-picker-group-label">本机磁盘</div>
              <button
                type="button"
                className={`sm-picker-side-item ${listing?.path === "" ? "is-active" : ""}`}
                onClick={() => void navigateTo("")}
              >
                <span>◈ 全部盘符</span>
              </button>
              {(places?.drives ?? []).map((d) => (
                <button
                  key={d.path}
                  type="button"
                  className={`sm-picker-side-item ${listing?.path === d.path ? "is-active" : ""}`}
                  onClick={() => void navigateTo(d.path)}
                >
                  <span>◇ {d.name}</span>
                </button>
              ))}
            </div>
          </aside>

          {/* Simple Directory List */}
          <div className="sm-picker-main">
            <div className="sm-picker-nav">
              <button
                type="button"
                className="sm-btn"
                disabled={!listing || (!listing.parent && listing.path === "")}
                onClick={() => void navigateTo(listing?.parent || "")}
                title="返回上一级 (Backspace)"
              >
                ↑ 上一级
              </button>

              <div className="sm-scope-crumbs" style={{ flex: 1 }}>
                <button type="button" className="sm-scope-crumb-btn" onClick={() => void navigateTo("")}>
                  此电脑
                </button>
                {hasHiddenCrumbs && (
                  <>
                    <span className="sm-crumb-sep">›</span>
                    <button
                      type="button"
                      className="sm-scope-crumb-btn"
                      onClick={() => void navigateTo(rawCrumbs[rawCrumbs.length - 4].path)}
                      title={rawCrumbs.map((b) => b.name).join(" / ")}
                    >
                      …
                    </button>
                  </>
                )}
                {visibleCrumbs.map((b, idx, arr) => (
                  <React.Fragment key={b.path}>
                    <span className="sm-crumb-sep">›</span>
                    <button
                      type="button"
                      className={`sm-scope-crumb-btn ${idx === arr.length - 1 ? "is-current" : ""}`}
                      onClick={() => void navigateTo(b.path)}
                    >
                      {b.name}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            </div>

            {error && <div className="sm-picker-error">{error}</div>}

            <div className="sm-picker-list">
              {loading ? (
                <div className="sm-picker-empty">读取目录中…</div>
              ) : folders.length === 0 ? (
                <div className="sm-picker-empty">无子文件夹</div>
              ) : (
                folders.map((folder: FolderEntry) => {
                  const isSel = selectedPath === folder.path;
                  return (
                    <div
                      key={folder.path}
                      className={`sm-picker-row ${isSel ? "is-selected" : ""}`}
                      onClick={() => setSelectedPath(folder.path)}
                      onDoubleClick={() => void navigateTo(folder.path)}
                    >
                      <span className="sm-picker-row-name">▸ {folder.name}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <footer className="sm-picker-foot">
          <div className="sm-picker-current" title={confirmTarget}>
            {confirmTarget || "未选择"}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="sm-picker-hint">双击进入 · Enter 打开</span>
            <button
              type="button"
              className="sm-btn sm-btn-primary"
              disabled={!confirmTarget}
              onClick={() => onSelect(confirmTarget)}
            >
              打开
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
