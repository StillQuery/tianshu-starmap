package main

import (
	"archive/zip"
	"bytes"
	"compress/zlib"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func createTestZip(t *testing.T, target string, files map[string]string) {
	t.Helper()
	f, err := os.Create(target)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	zw := zip.NewWriter(f)
	for name, body := range files {
		w, err := zw.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := w.Write([]byte(body)); err != nil {
			t.Fatal(err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
}

func TestOfficeAndPDFExtractionAndParallelAIGalaxy(t *testing.T) {
	root := t.TempDir()
	dataDir := t.TempDir()

	// Create 2 physical folders with mixed real docs (Markdown, PPTX, XLSX, FlateDecode PDF, binary PNG)
	if err := os.MkdirAll(filepath.Join(root, "folder_a"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(root, "folder_b"), 0o755); err != nil {
		t.Fatal(err)
	}

	if err := os.WriteFile(filepath.Join(root, "folder_a", "arch_design.md"),
		[]byte("# 分布式缓存架构设计\n\n采用两级缓存与一致性哈希保证高可用。\n参考 [压测报告](../folder_b/bench.xlsx)\n"), 0o644); err != nil {
		t.Fatal(err)
	}

	// Synthetic PPTX
	createTestZip(t, filepath.Join(root, "folder_a", "review_deck.pptx"), map[string]string{
		"ppt/slides/slide1.xml": `<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:t>缓存方案评审汇报</a:t><a:t>QPS提升至5万</a:t></p:sld>`,
	})

	// Synthetic XLSX
	createTestZip(t, filepath.Join(root, "folder_b", "bench.xlsx"), map[string]string{
		"xl/workbook.xml":      `<workbook><sheets><sheet name="性能压测汇总"/></sheets></workbook>`,
		"xl/sharedStrings.xml": `<sst><si><t>平均延迟ms</t></si><si><t>P99响应时间</t></si></sst>`,
	})

	// Synthetic FlateDecode PDF
	var zbuf bytes.Buffer
	zw := zlib.NewWriter(&zbuf)
	_, _ = zw.Write([]byte("BT /F1 12 Tf (Cache Architecture Spec Overview) Tj ET"))
	_ = zw.Close()
	pdfBytes := append([]byte("%PDF-1.4\n1 0 obj\n<< /Title (Cache Spec) /Filter /FlateDecode >>\nstream\n"), zbuf.Bytes()...)
	pdfBytes = append(pdfBytes, []byte("\nendstream\nendobj\n%%EOF")...)
	if err := os.WriteFile(filepath.Join(root, "folder_b", "spec.pdf"), pdfBytes, 0o644); err != nil {
		t.Fatal(err)
	}

	// Binary image file (metadata-only, 0 body tokens)
	if err := os.WriteFile(filepath.Join(root, "folder_b", "diagram.png"), []byte{0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a}, 0o644); err != nil {
		t.Fatal(err)
	}

	// 1. Open workspace, then re-open ONLY from cached archive (simulating st.Scan == nil!)
	store1, err := NewOverlayStore(dataDir)
	if err != nil {
		t.Fatal(err)
	}
	eng1 := NewEngine(store1)
	physSnap, err := eng1.OpenWorkspace(root)
	if err != nil {
		t.Fatal(err)
	}

	store2, err := NewOverlayStore(dataDir)
	if err != nil {
		t.Fatal(err)
	}
	eng2 := NewEngine(store2)
	cachedSnap, err := eng2.OpenCachedArchive(physSnap.WorkspaceID)
	if err != nil {
		t.Fatal(err)
	}
	if cachedSnap.Stats.TotalFiles != 5 {
		t.Fatalf("expected 5 files, got %d", cachedSnap.Stats.TotalFiles)
	}

	// 2. PrepareAIGalaxy on cached archive (st.Scan == nil) with includeDigests=true
	plan, err := eng2.PrepareAIGalaxy(cachedSnap.WorkspaceID, "root", true)
	if err != nil {
		t.Fatalf("PrepareAIGalaxy failed: %v", err)
	}
	if plan.Tier != "green" {
		t.Fatalf("expected green tier, got %s (%s)", plan.Tier, plan.TierMessage)
	}
	if plan.BinaryFiles != 1 || plan.ReadableFiles != 4 || plan.NeedAnalyzeFiles != 4 {
		t.Fatalf("unexpected counts: binary=%d readable=%d need=%d", plan.BinaryFiles, plan.ReadableFiles, plan.NeedAnalyzeFiles)
	}

	// Verify real Office & PDF content extraction reached ItemsToAnalyze!
	digestByName := map[string]string{}
	for _, it := range plan.ItemsToAnalyze {
		digestByName[it.Name] = it.Digest
	}
	if !strings.Contains(digestByName["review_deck.pptx"], "缓存方案评审汇报") {
		t.Fatalf("pptx text missing: %q", digestByName["review_deck.pptx"])
	}
	if !strings.Contains(digestByName["bench.xlsx"], "性能压测汇总") {
		t.Fatalf("xlsx text missing: %q", digestByName["bench.xlsx"])
	}
	if !strings.Contains(digestByName["spec.pdf"], "Cache Architecture Spec Overview") {
		t.Fatalf("pdf FlateDecode text missing: %q", digestByName["spec.pdf"])
	}

	// 3. Save cards for 2 files & verify next PrepareAIGalaxy reuses them at 0 token cost!
	var cardsToSave []AIFileCard
	cardsByNode := map[string]AIFileCard{}
	for i, it := range plan.ItemsToAnalyze {
		c := AIFileCard{
			ContentHash:   it.ContentHash,
			DisplayTitle:  "AI标题_" + it.Name,
			SubjectDomain: "缓存架构",
			ArtifactType:  "核心交付",
			RoleLabel:     "核心交付",
			Summary:       "AI理解：" + it.Name,
			Entities:      []string{"一致性哈希", "压测"},
			Maturity:      "final",
			ModelUsed:     "test/mock",
		}
		cardsByNode[it.ID] = c
		if i < 2 {
			cardsToSave = append(cardsToSave, c)
		}
	}
	saved, err := eng2.store.SaveAICards(cardsToSave)
	if err != nil || saved != 2 {
		t.Fatalf("SaveAICards failed: saved=%d err=%v", saved, err)
	}

	plan2, err := eng2.PrepareAIGalaxy(cachedSnap.WorkspaceID, "root", false)
	if err != nil {
		t.Fatal(err)
	}
	if plan2.CachedFiles != 2 || plan2.NeedAnalyzeFiles != 2 {
		t.Fatalf("expected 2 cached + 2 remaining, got cached=%d need=%d", plan2.CachedFiles, plan2.NeedAnalyzeFiles)
	}

	// 4. Commit a parallel AI Galaxy breaking physical folders folder_a & folder_b into 2 semantic galaxies!
	idByName := map[string]string{}
	for _, s := range plan.AllFileStubs {
		idByName[s.Name] = s.ID
	}
	aiSnap, err := eng2.CommitAIGalaxy(AIGalaxyCommitInput{
		WorkspaceID:     cachedSnap.WorkspaceID,
		BranchID:        "root",
		ModelUsed:       "hg/deepseek-v4.1-flash",
		OverviewSummary: "分布式缓存设计与压测验证知识库",
		AnalyzedFiles:   4,
		CachedFiles:     0,
		BinaryFiles:     1,
		Galaxies: []AIGalaxyGroupDraft{
			{
				ID:        "gal_1",
				Title:     "缓存核心设计",
				RoleLabel: "核心主线",
				Summary:   "架构方案、规范与评审PPT",
				MemberIDs: []string{idByName["arch_design.md"], idByName["spec.pdf"], idByName["review_deck.pptx"]},
			},
			{
				ID:        "gal_2",
				Title:     "压测与附图",
				RoleLabel: "支撑数据",
				Summary:   "压测表与架构图",
				MemberIDs: []string{idByName["bench.xlsx"], idByName["diagram.png"]},
			},
		},
		Cards: cardsByNode,
		NodeUpdates: []NodeProposalDraft{
			{ID: idByName["arch_design.md"], StarRole: RoleCore, RoleReason: "缓存方案主文档"},
		},
		Edges: []EdgeProposalDraft{
			{SourceID: idByName["bench.xlsx"], TargetID: idByName["arch_design.md"], Kind: EdgeInputFor, Label: "数据支撑", Reason: "压测数据验证缓存架构收益", Confidence: 0.92},
		},
	})
	if err != nil {
		t.Fatalf("CommitAIGalaxy failed: %v", err)
	}
	if aiSnap.GalaxyCount != 2 || len(aiSnap.CoreNodeIDs) == 0 || len(aiSnap.Edges) == 0 {
		t.Fatalf("unexpected aiSnap: galaxies=%d cores=%d edges=%d", aiSnap.GalaxyCount, len(aiSnap.CoreNodeIDs), len(aiSnap.Edges))
	}

	// Verify real RelPath was preserved even though spec.pdf moved from folder_b into gal_1!
	foundSpec := false
	for _, n := range aiSnap.Nodes {
		if n.Name == "spec.pdf" {
			foundSpec = true
			if n.ParentID != "gal_1" {
				t.Fatalf("expected spec.pdf under gal_1, got %s", n.ParentID)
			}
			if n.RelPath != "folder_b/spec.pdf" {
				t.Fatalf("expected preserved relPath folder_b/spec.pdf, got %s", n.RelPath)
			}
		}
	}
	if !foundSpec {
		t.Fatal("spec.pdf missing from parallel AI galaxy")
	}

	// Verify persistence across reload
	loaded, err := eng2.GetAIGalaxy(cachedSnap.WorkspaceID, "root")
	if err != nil || !loaded.HasGalaxy || loaded.Snapshot == nil || loaded.Snapshot.GalaxyCount != 2 {
		t.Fatalf("GetAIGalaxy reload failed: %+v err=%v", loaded, err)
	}

	// 5. Mark folder_b as AIIgnored=true -> physical snapshot keeps all 5 files, AI Galaxy skips folder_b's 3 files!
	var folderBID string
	for _, n := range cachedSnap.Nodes {
		if n.Kind == KindDirectory && n.Name == "folder_b" {
			folderBID = n.ID
			break
		}
	}
	if folderBID == "" {
		t.Fatal("folder_b not found")
	}
	yes := true
	patchedSnap, err := eng2.PatchOverlay(OverlayPatch{
		WorkspaceID: cachedSnap.WorkspaceID,
		NodeID:      folderBID,
		AIIgnored:   &yes,
	})
	if err != nil {
		t.Fatalf("PatchOverlay aiIgnored failed: %v", err)
	}
	if patchedSnap.Stats.TotalFiles != 5 {
		t.Fatalf("physical snapshot should remain untouched with 5 files, got %d", patchedSnap.Stats.TotalFiles)
	}

	planIgnored, err := eng2.PrepareAIGalaxy(cachedSnap.WorkspaceID, "root", false)
	if err != nil {
		t.Fatalf("PrepareAIGalaxy with aiIgnored failed: %v", err)
	}
	if planIgnored.TotalFiles != 2 || planIgnored.IgnoredFiles != 3 {
		t.Fatalf("expected 2 remaining files and 3 ignored files under folder_b, got total=%d ignored=%d", planIgnored.TotalFiles, planIgnored.IgnoredFiles)
	}
}
