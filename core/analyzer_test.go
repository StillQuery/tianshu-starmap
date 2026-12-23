package main

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestFourPillarHardAnalyzerAndTokenBudget(t *testing.T) {
	root := t.TempDir()
	dataDir := t.TempDir()

	write := func(rel, content string, daysAgo int) string {
		abs := filepath.Join(root, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(abs), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(abs, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
		mt := time.Now().Add(-time.Duration(daysAgo) * 24 * time.Hour)
		_ = os.Chtimes(abs, mt, mt)
		return abs
	}

	// 1. Version evolution chain (same stem)
	write("方案_v1.md", "# 立项方案\n最初的想法，包含基础架构和目录索引。", 20)
	write("方案_final.md", "# 立项方案终版\n完整架构，参考了 [调研记录](research/竞品调研.md) 和核心指标设计。", 1)

	// 2. Cross-name evolution via MinHash overlap
	sharedBody := "星图驾驶舱核心设计包括战争迷雾按枝显影、本地四级硬分析引擎、恒星核心度排序、废稿残骸识别以及与 DeepSeek Harness 的反向模型联动协议。"
	write("初版脑暴.md", "# 脑暴\n"+sharedBody+"\n先记这些。", 15)
	write("正式产品蓝图.md", "# 产品蓝图\n"+sharedBody+"\n补充落地排期与验收标准，见 方案_final.md。", 2)

	// 3. Referenced research file
	write("research/竞品调研.md", "# 竞品调研\n分析了 Graphify、Aider RepoMap 与 Model2Vec 在省 Token 上的成熟实践。", 5)

	// 4. Exact duplicate & scratch waste
	write("research/竞品调研 - 副本.md", "# 竞品调研\n分析了 Graphify、Aider RepoMap 与 Model2Vec 在省 Token 上的成熟实践。", 6)
	write("新建临时草稿.txt", "随手记两句", 120)

	store, err := NewOverlayStore(dataDir)
	if err != nil {
		t.Fatal(err)
	}
	engine := NewEngine(store)

	snap, err := engine.OpenWorkspace(root)
	if err != nil {
		t.Fatal(err)
	}

	if snap.Stats.CoreCount == 0 {
		t.Fatalf("expected core stars to be detected, got 0")
	}
	if snap.Stats.DuplicateCount != 1 {
		t.Fatalf("expected 1 duplicate, got %d", snap.Stats.DuplicateCount)
	}
	if snap.Stats.CapsuleCount < 1 {
		t.Fatalf("expected version capsule for 方案_v1/方案_final, got %d", snap.Stats.CapsuleCount)
	}
	if snap.Stats.WasteCount < 3 {
		t.Fatalf("expected at least 3 waste nodes (v1, duplicate, scratch), got %d", snap.Stats.WasteCount)
	}

	var hasRef, hasCrossEvo bool
	for _, e := range snap.Edges {
		if e.Kind == EdgeReference && e.Hard {
			hasRef = true
		}
		if e.Kind == EdgeEvolution && e.Hard {
			hasCrossEvo = true
		}
	}
	if !hasRef {
		t.Fatalf("expected deterministic hard reference edge")
	}
	if !hasCrossEvo {
		t.Fatalf("expected deterministic evolution edge")
	}

	// Verify strict token budget
	brief, err := engine.BuildBranchBrief(snap.WorkspaceID, "root", 800)
	if err != nil {
		t.Fatal(err)
	}
	if brief.EstimatedTokens > 800 {
		t.Fatalf("expected tokens <= 800, got %d", brief.EstimatedTokens)
	}

	// Verify Pin protects node from AI draft overwrite
	coreID := snap.CoreNodeIDs[0]
	customTitle := "我的钉死主星"
	pin := PinPinned
	snap2, err := engine.PatchOverlay(OverlayPatch{
		WorkspaceID:  snap.WorkspaceID,
		NodeID:       coreID,
		DisplayTitle: &customTitle,
		PinState:     &pin,
	})
	if err != nil {
		t.Fatal(err)
	}

	snap3, err := engine.ApplyRevealProposal(RevealProposal{
		WorkspaceID: snap2.WorkspaceID,
		BranchID:    "root",
		NodeUpdates: []NodeProposalDraft{
			{ID: coreID, DisplayTitle: "AI试图覆盖的标题", StarRole: RoleWaste},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, n := range snap3.Nodes {
		if n.ID == coreID {
			if n.DisplayTitle != customTitle {
				t.Fatalf("pinned node title was overwritten: got %q", n.DisplayTitle)
			}
			if n.StarRole == RoleWaste {
				t.Fatalf("pinned node role was overwritten to waste")
			}
		}
	}
}

func TestThreeSlotArchiveCacheAndRebuild(t *testing.T) {
	tmpDir := t.TempDir()
	dataDir := filepath.Join(tmpDir, "data")
	wsDir := filepath.Join(tmpDir, "work")
	if err := os.MkdirAll(wsDir, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(wsDir, "readme.md"), []byte("# Hello\nTest doc\n"), 0o644); err != nil {
		t.Fatal(err)
	}

	store, err := NewOverlayStore(dataDir)
	if err != nil {
		t.Fatal(err)
	}
	engine := NewEngine(store)

	// Opening the same folder twice without clicking cache must create 2 separate archive IDs
	s1, err := engine.OpenWorkspace(wsDir)
	if err != nil {
		t.Fatal(err)
	}
	s2, err := engine.OpenWorkspace(wsDir)
	if err != nil {
		t.Fatal(err)
	}
	if s1.WorkspaceID == s2.WorkspaceID {
		t.Fatalf("expected separate archive IDs for fresh opens of same folder, both got %s", s1.WorkspaceID)
	}

	// Open 2 more to exceed 3-slot cap -> only 3 archives should remain, and s1 should be evicted
	s3, err := engine.OpenWorkspace(wsDir)
	if err != nil {
		t.Fatal(err)
	}
	s4, err := engine.OpenWorkspace(wsDir)
	if err != nil {
		t.Fatal(err)
	}
	recent := store.LoadRecent()
	if len(recent) != 3 {
		t.Fatalf("expected exactly 3 archive slots, got %d", len(recent))
	}
	for _, r := range recent {
		if r.ArchiveID == s1.WorkspaceID {
			t.Fatalf("expected oldest archive %s to be evicted", s1.WorkspaceID)
		}
	}

	// Cached open should load instantaneously from disk snapshot in a fresh Engine
	engine2 := NewEngine(store)
	cached, err := engine2.OpenCachedArchive(s3.WorkspaceID)
	if err != nil {
		t.Fatalf("OpenCachedArchive failed: %v", err)
	}
	if cached.WorkspaceID != s3.WorkspaceID || cached.Stats.TotalFiles != 1 {
		t.Fatalf("unexpected cached snapshot: id=%s files=%d", cached.WorkspaceID, cached.Stats.TotalFiles)
	}

	// Rebuild updates existing archive in place without exceeding 3 slots
	if err := os.WriteFile(filepath.Join(wsDir, "extra.md"), []byte("# Extra\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	rebuilt, err := engine2.RebuildWorkspaceWithProgress(context.Background(), s4.WorkspaceID, nil)
	if err != nil {
		t.Fatalf("RebuildWorkspace failed: %v", err)
	}
	if rebuilt.WorkspaceID != s4.WorkspaceID || rebuilt.Stats.TotalFiles != 2 {
		t.Fatalf("expected rebuilt snapshot with 2 files, got id=%s files=%d", rebuilt.WorkspaceID, rebuilt.Stats.TotalFiles)
	}
	if got := len(store.LoadRecent()); got != 3 {
		t.Fatalf("expected 3 archive slots after rebuild, got %d", got)
	}
}
