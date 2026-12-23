package main

import (
	"context"
	"fmt"
	"hash/fnv"
	"math"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode"
)

const minHashSize = 64

var (
	versionSuffixRe = regexp.MustCompile(`(?i)(?:[_\-\s\.]*(?:v\d+(?:\.\d+)*|ver\d+|rev\d+|final\d*|draft\d*|copy\d*|bak|backup|old|new|tmp|temp|\(\d+\)|（\d+）|终版\d*|最终版?\d*|修改版?\d*|定稿\d*|草稿\d*|备份\d*|副本\d*|改\d*|\d{8}|\d{4}[-_]\d{2}[-_]\d{2}))+$`)
	positiveCoreRe  = regexp.MustCompile(`(?i)(readme|final|summary|spec|design|architecture|roadmap|blueprint|report|proposal|index|main|终版|最终|定稿|总览|方案|报告|汇总|总结|核心|主线|交付|规范|蓝图)`)
	wasteNameRe     = regexp.MustCompile(`(?i)(draft|temp|tmp|bak|backup|copy|untitled|scratch|deprecated|obsolete|unused|old|archive|草稿|临时|新建|未命名|副本|备份|废弃|过时|作废|旧版|测试)`)
	boilerplateRe   = regexp.MustCompile(`(?i)^(license(\.md|\.txt)?|copying|notice|changelog(\.md)?|security\.md|contributing\.md|go\.sum|package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|cargo\.lock|tsconfig.*\.json)$`)
	generatedFileRe = regexp.MustCompile(`(?i)(\.d\.ts|\.min\.js|\.min\.css|\.iife\.js|\.bundle\.js|\.map|\.exe|\.dll|\.so|\.dylib|\.tgz|\.zip|\.tar\.gz|\.png|\.jpg|\.jpeg|\.gif|\.ico|\.webp|\.woff2?)$`)
	genericMentionSkip = map[string]bool{
		"package.json": true, "tsconfig.json": true, "readme.md": true, "license": true,
		"index.js": true, "index.ts": true, "index.tsx": true, "index.d.ts": true,
		"client.js": true, "runtime.js": true, "main.go": true, "main.ts": true,
		"app.ts": true, "app.tsx": true, "app.go": true, "style.css": true, "styles.ts": true,
		"go.mod": true, "go.sum": true, "changelog.md": true, "makefile": true,
	}
	deprecatedDocRe = regexp.MustCompile(`(?i)(已废弃|不再使用|历史旧版|deprecated|obsolete|do not use)`)
)

type Engine struct {
	mu         sync.RWMutex
	store      *OverlayStore
	workspaces map[string]*WorkspaceState
}

type WorkspaceState struct {
	Overlay  *WorkspaceOverlay
	Scan     *ScanOutput
	Snapshot *StarMapSnapshot
	Clusters map[string]string // nodeID -> local TF-IDF cluster label
}

func NewEngine(store *OverlayStore) *Engine {
	return &Engine{
		store:      store,
		workspaces: make(map[string]*WorkspaceState),
	}
}

func (e *Engine) OpenWorkspace(rootPath string) (*StarMapSnapshot, error) {
	return e.OpenWorkspaceWithProgress(context.Background(), rootPath, nil)
}

func (e *Engine) OpenWorkspaceWithProgress(ctx context.Context, rootPath string, onProgress func(ScanProgress)) (*StarMapSnapshot, error) {
	started := time.Now()
	// Always create a brand-new independent archive slot when opening a directory directly
	// (even if the same directory already exists in cache!).
	ov := e.store.CreateArchiveOverlay(rootPath)
	scan, err := scanWorkspace(ctx, rootPath, ov, onProgress)
	if err != nil {
		e.store.DeleteArchiveFiles(ov.WorkspaceID)
		return nil, err
	}
	if ctx != nil && ctx.Err() != nil {
		e.store.DeleteArchiveFiles(ov.WorkspaceID)
		return nil, ctx.Err()
	}
	state := &WorkspaceState{
		Overlay:  ov,
		Scan:     scan,
		Clusters: make(map[string]string),
	}
	snap := e.buildSnapshotWithProgress(state, started, onProgress)
	if ctx != nil && ctx.Err() != nil {
		e.store.DeleteArchiveFiles(ov.WorkspaceID)
		return nil, ctx.Err()
	}
	state.Snapshot = snap
	e.mu.Lock()
	e.workspaces[ov.WorkspaceID] = state
	e.mu.Unlock()
	_ = e.store.Save(ov)
	_ = e.store.SaveSnapshot(snap)
	e.store.AddArchive(ov.WorkspaceID, rootPath, snap.Stats.TotalFiles, snap.Stats.CoreCount)
	if onProgress != nil {
		onProgress(ScanProgress{
			Phase:        "done",
			Percent:      100,
			ScannedFiles: snap.Stats.TotalFiles,
			ScannedDirs:  snap.Stats.TotalDirs,
			Message:      "分析完成",
		})
	}
	return snap, nil
}

// OpenCachedArchive loads a previously cached snapshot directly without scanning the disk (<50ms).
func (e *Engine) OpenCachedArchive(archiveID string) (*StarMapSnapshot, error) {
	meta, ok := e.store.FindArchive(archiveID)
	if !ok {
		return nil, fmt.Errorf("未找到该缓存存档: %s", archiveID)
	}
	snap, err := e.store.LoadSnapshot(archiveID)
	if err != nil {
		return nil, fmt.Errorf("读取缓存快照失败: %w", err)
	}
	ov, err := e.store.LoadByID(archiveID, meta.Path)
	if err != nil {
		return nil, err
	}
	st := &WorkspaceState{
		Overlay:  ov,
		Scan:     nil, // lazily scanned only if user triggers rebuild or AI organize
		Snapshot: snap,
		Clusters: make(map[string]string),
	}
	e.mu.Lock()
	e.workspaces[archiveID] = st
	e.mu.Unlock()
	e.store.TouchOrUpdateArchive(archiveID, meta.Path, snap.Stats.TotalFiles, snap.Stats.CoreCount)
	return snap, nil
}

// RebuildWorkspaceWithProgress re-scans the directory of an existing archive in place,
// preserving that archive's overlay notes/pins and updating its cached snapshot.
func (e *Engine) RebuildWorkspaceWithProgress(ctx context.Context, archiveID string, onProgress func(ScanProgress)) (*StarMapSnapshot, error) {
	started := time.Now()
	var rootPath string
	var ov *WorkspaceOverlay

	e.mu.RLock()
	existingSt, hasSt := e.workspaces[archiveID]
	e.mu.RUnlock()

	if hasSt && existingSt.Overlay != nil {
		ov = existingSt.Overlay
		rootPath = ov.RootPath
	} else if meta, found := e.store.FindArchive(archiveID); found {
		loaded, err := e.store.LoadByID(archiveID, meta.Path)
		if err != nil {
			return nil, err
		}
		ov = loaded
		rootPath = meta.Path
	} else {
		return nil, fmt.Errorf("未找到要重建的存档: %s", archiveID)
	}

	scan, err := scanWorkspace(ctx, rootPath, ov, onProgress)
	if err != nil {
		return nil, err
	}
	if ctx != nil && ctx.Err() != nil {
		return nil, ctx.Err()
	}
	state := &WorkspaceState{
		Overlay:  ov,
		Scan:     scan,
		Clusters: make(map[string]string),
	}
	snap := e.buildSnapshotWithProgress(state, started, onProgress)
	if ctx != nil && ctx.Err() != nil {
		return nil, ctx.Err()
	}
	state.Snapshot = snap
	e.mu.Lock()
	e.workspaces[ov.WorkspaceID] = state
	e.mu.Unlock()
	_ = e.store.Save(ov)
	_ = e.store.SaveSnapshot(snap)
	e.store.TouchOrUpdateArchive(ov.WorkspaceID, rootPath, snap.Stats.TotalFiles, snap.Stats.CoreCount)
	if onProgress != nil {
		onProgress(ScanProgress{
			Phase:        "done",
			Percent:      100,
			ScannedFiles: snap.Stats.TotalFiles,
			ScannedDirs:  snap.Stats.TotalDirs,
			Message:      "重建完成",
		})
	}
	return snap, nil
}

func (e *Engine) ensureScan(st *WorkspaceState) error {
	if st.Scan != nil {
		return nil
	}
	scan, err := scanWorkspace(context.Background(), st.Overlay.RootPath, st.Overlay, nil)
	if err != nil {
		return err
	}
	st.Scan = scan
	return nil
}

func (e *Engine) GetState(workspaceID string) (*WorkspaceState, error) {
	e.mu.RLock()
	st, ok := e.workspaces[workspaceID]
	e.mu.RUnlock()
	if ok {
		return st, nil
	}
	return nil, fmt.Errorf("workspace not open: %s", workspaceID)
}

func (e *Engine) RebuildSnapshot(workspaceID string) (*StarMapSnapshot, error) {
	st, err := e.GetState(workspaceID)
	if err != nil {
		return nil, err
	}
	if err := e.ensureScan(st); err != nil {
		return nil, err
	}
	started := time.Now()
	snap := e.buildSnapshot(st, started)
	st.Snapshot = snap
	_ = e.store.SaveSnapshot(snap)
	e.store.TouchOrUpdateArchive(st.Overlay.WorkspaceID, st.Overlay.RootPath, snap.Stats.TotalFiles, snap.Stats.CoreCount)
	return snap, nil
}

func (e *Engine) buildSnapshot(st *WorkspaceState, started time.Time) *StarMapSnapshot {
	return e.buildSnapshotWithProgress(st, started, nil)
}

func (e *Engine) buildSnapshotWithProgress(st *WorkspaceState, started time.Time, onProgress func(ScanProgress)) *StarMapSnapshot {
	now := time.Now()
	scan := st.Scan
	ov := st.Overlay

	files := make([]*ScannedEntry, 0, len(scan.Entries))
	for _, entry := range scan.Entries {
		if entry.Kind == KindFile {
			files = append(files, entry)
		}
	}
	dirCount := len(scan.Entries) - len(files)
	report := func(phase string, pct int, msg string) {
		if onProgress != nil {
			onProgress(ScanProgress{
				Phase:        phase,
				Percent:      pct,
				ScannedFiles: len(files),
				ScannedDirs:  dirCount,
				Message:      msg,
			})
		}
	}
	report("analyzing", 60, "正在比对重复文件与历史版本…")

	// --- Stage 1A: Exact duplicate detection (0 Token) ---
	duplicateOf := make(map[string]string) // dupID -> canonicalID
	hashGroups := make(map[string][]*ScannedEntry)
	for _, f := range files {
		if f.Size > 0 && f.ContentHash != "" {
			hashGroups[f.ContentHash] = append(hashGroups[f.ContentHash], f)
		}
	}
	for _, grp := range hashGroups {
		if len(grp) < 2 {
			continue
		}
		sort.Slice(grp, func(i, j int) bool {
			wi := wasteNameRe.MatchString(grp[i].Name)
			wj := wasteNameRe.MatchString(grp[j].Name)
			if wi != wj {
				return !wi
			}
			if grp[i].ModTimeUnix != grp[j].ModTimeUnix {
				return grp[i].ModTimeUnix > grp[j].ModTimeUnix
			}
			return len(grp[i].RelPath) < len(grp[j].RelPath)
		})
		canonical := grp[0]
		for _, dup := range grp[1:] {
			duplicateOf[dup.ID] = canonical.ID
		}
	}

	// --- Stage 1B: Filename-normalized Version Capsules + Evolution chains (0 Token) ---
	foldedInto := make(map[string]string)            // olderID -> latestID
	capsules := make(map[string][]VersionMember)     // latestID -> older versions
	evolutionEdges := make([]StarEdge, 0)
	edgeSeen := make(map[string]bool)

	addEdge := func(edges *[]StarEdge, src, dst string, kind EdgeKind, label, reason string, conf float64, hard bool, pin PinState) {
		if src == "" || dst == "" || src == dst {
			return
		}
		key := fmt.Sprintf("%s|%s|%s", src, dst, kind)
		if edgeSeen[key] {
			return
		}
		edgeSeen[key] = true
		*edges = append(*edges, StarEdge{
			ID:         fmt.Sprintf("e_%x", fnv64a(key)),
			SourceID:   src,
			TargetID:   dst,
			Kind:       kind,
			Label:      label,
			Reason:     reason,
			Confidence: conf,
			Hard:       hard,
			PinState:   pin,
		})
	}

	// Compute MinHash signatures for text-bearing files (for cross-name evolution)
	signatures := make(map[string][]uint64, len(files))
	for _, f := range files {
		if len([]rune(f.Doc.BodySample)) >= 40 {
			signatures[f.ID] = computeMinHash(f.Doc.BodySample)
		}
	}

	// Group by (parentDirID, normalizedStem, extensionGroup)
	type stemKey struct {
		parent string
		stem   string
		group  string
	}
	stemGroups := make(map[stemKey][]*ScannedEntry)
	for _, f := range files {
		if _, isDup := duplicateOf[f.ID]; isDup {
			continue
		}
		stem := normalizeVersionStem(f.Name)
		if len([]rune(stem)) < 2 {
			continue
		}
		k := stemKey{parent: f.ParentID, stem: stem, group: extFamily(f.Extension)}
		stemGroups[k] = append(stemGroups[k], f)
	}

	evolutionEnds := make(map[string]bool)
	supersededBy := make(map[string]string)

	for _, grp := range stemGroups {
		if len(grp) < 2 {
			continue
		}
		sort.Slice(grp, func(i, j int) bool {
			if grp[i].ModTimeUnix != grp[j].ModTimeUnix {
				return grp[i].ModTimeUnix < grp[j].ModTimeUnix
			}
			return versionRank(grp[i].Name) < versionRank(grp[j].Name)
		})
		latest := grp[len(grp)-1]
		evolutionEnds[latest.ID] = true
		for i := 0; i < len(grp)-1; i++ {
			older := grp[i]
			next := grp[i+1]
			sim := 0.85
			if s1, ok1 := signatures[older.ID]; ok1 {
				if s2, ok2 := signatures[latest.ID]; ok2 {
					sim = jaccardMinHash(s1, s2)
				}
			}
			foldedInto[older.ID] = latest.ID
			supersededBy[older.ID] = latest.Name
			capsules[latest.ID] = append(capsules[latest.ID], VersionMember{
				NodeID:      older.ID,
				Name:        older.Name,
				RelPath:     older.RelPath,
				ModTimeUnix: older.ModTimeUnix,
				Size:        older.Size,
				Similarity:  math.Round(sim*100) / 100,
				Reason:      fmt.Sprintf("同主题迭代旧版，已被 %s 取代", latest.Name),
			})
			addEdge(&evolutionEdges, older.ID, next.ID, EdgeEvolution, "演进", fmt.Sprintf("同主题版本迭代: %s → %s", older.Name, next.Name), 0.92, true, PinNone)
		}
	}

	// Cross-name evolution detection via MinHash Jaccard (0 Token)
	textFiles := make([]*ScannedEntry, 0, len(signatures))
	for _, f := range files {
		if _, ok := signatures[f.ID]; ok {
			if _, isDup := duplicateOf[f.ID]; !isDup {
				textFiles = append(textFiles, f)
			}
		}
	}
	if len(textFiles) <= 400 {
		for i := 0; i < len(textFiles); i++ {
			for j := i + 1; j < len(textFiles); j++ {
				a, b := textFiles[i], textFiles[j]
				if foldedInto[a.ID] == b.ID || foldedInto[b.ID] == a.ID {
					continue
				}
				sim := jaccardMinHash(signatures[a.ID], signatures[b.ID])
				if sim < 0.30 {
					continue
				}
				older, newer := a, b
				if a.ModTimeUnix > b.ModTimeUnix {
					older, newer = b, a
				} else if a.ModTimeUnix == b.ModTimeUnix && len(a.Doc.BodySample) > len(b.Doc.BodySample) {
					older, newer = b, a
				}
				reason := fmt.Sprintf("正文指纹重合 %.0f%%，跨命名演进 (%s → %s)", sim*100, older.Name, newer.Name)
				addEdge(&evolutionEdges, older.ID, newer.ID, EdgeEvolution, "演进自", reason, math.Min(0.95, 0.55+sim*0.4), true, PinNone)
				evolutionEnds[newer.ID] = true
				if sim >= 0.52 && older.ParentID == newer.ParentID {
					if _, already := supersededBy[older.ID]; !already {
						supersededBy[older.ID] = newer.Name
					}
				}
			}
		}
	}

	// --- Stage 1C: Deterministic Hard Reference Graph (0 Token) ---
	report("analyzing", 74, "正在梳理文件引用与依赖关系…")
	hardEdges := make([]StarEdge, 0, len(evolutionEdges)+32)
	hardEdges = append(hardEdges, evolutionEdges...)

	byBaseLower := make(map[string][]*ScannedEntry)
	byStemLower := make(map[string][]*ScannedEntry)
	for _, f := range files {
		base := strings.ToLower(f.Name)
		byBaseLower[base] = append(byBaseLower[base], f)
		stem := strings.ToLower(strings.TrimSuffix(f.Name, f.Extension))
		if len([]rune(stem)) >= 4 {
			byStemLower[stem] = append(byStemLower[stem], f)
		}
	}

	for _, f := range files {
		addedForFile := 0
		// 1) Explicit markdown/wiki/code links (cap per file to avoid mega-hubs)
		for _, rawLink := range f.Doc.RawLinks {
			if addedForFile >= 8 {
				break
			}
			if target := resolveLinkTarget(f, rawLink, scan, byBaseLower, byStemLower); target != nil && target.ID != f.ID {
				addEdge(&hardEdges, f.ID, target.ID, EdgeReference, "引用", fmt.Sprintf("%s 显式引用了 %s", f.Name, target.Name), 0.96, true, PinNone)
				addedForFile++
			}
		}
		// 2) Explicit filename mentions in document body (only unique, non-generic filenames!)
		if f.Doc.BodySample != "" && addedForFile < 6 {
			bodyLower := strings.ToLower(f.Doc.BodySample)
			mentions := 0
			for base, targets := range byBaseLower {
				if mentions >= 3 || len(base) < 7 || len(targets) != 1 || genericMentionSkip[base] || generatedFileRe.MatchString(base) {
					continue
				}
				t := targets[0]
				if t.ID == f.ID {
					continue
				}
				if strings.Contains(bodyLower, base) {
					addEdge(&hardEdges, f.ID, t.ID, EdgeReference, "提及", fmt.Sprintf("%s 正文提及了 %s", f.Name, t.Name), 0.84, true, PinNone)
					mentions++
				}
			}
		}
	}

	// --- Stage 1D: Local TF-IDF (Chinese 2-gram + EN words) for isolated topic hints (0 Token) ---
	tfidfEdges, clusters := computeLocalTFIDFClusters(files, duplicateOf, foldedInto)
	st.Clusters = clusters
	for _, te := range tfidfEdges {
		addEdge(&hardEdges, te.SourceID, te.TargetID, te.Kind, te.Label, te.Reason, te.Confidence, true, PinNone)
	}

	// --- Stage 1E: Personalized PageRank + Multi-factor Gravity Score (0 Token) ---
	report("ranking", 88, "正在计算核心文件与分类模块…")
	inDegree := make(map[string]int)
	outLinks := make(map[string][]string)
	for _, edge := range hardEdges {
		if edge.Kind == EdgeReference || edge.Kind == EdgeEvolution {
			outLinks[edge.SourceID] = append(outLinks[edge.SourceID], edge.TargetID)
			inDegree[edge.TargetID]++
		}
	}
	prScores := runPageRank(files, outLinks, 20)

	// Normalize PageRank
	maxPR := 0.0001
	for _, v := range prScores {
		if v > maxPR {
			maxPR = v
		}
	}

	// Count subtree files for directories
	dirFileCounts := make(map[string]int)
	for _, f := range files {
		cur := f.ParentID
		for cur != "" {
			dirFileCounts[cur]++
			if p, ok := scan.ByID[cur]; ok {
				cur = p.ParentID
			} else {
				break
			}
		}
	}

	// Compute local role + gravity for each entry
	type scoredFile struct {
		id    string
		score float64
	}
	var coreCandidates []scoredFile

	nodes := make([]StarNode, 0, len(scan.Entries)+len(ov.VirtualGroups))
	nodeIdx := make(map[string]int, len(scan.Entries))

	for _, entry := range scan.Entries {
		heat := computeHeat(entry.ModTimeUnix, now)
		rec := ov.Records[entry.ID]

		node := StarNode{
			ID:           entry.ID,
			ParentID:     entry.ParentID,
			Kind:         entry.Kind,
			Name:         entry.Name,
			RelPath:      entry.RelPath,
			AbsPath:      entry.AbsPath,
			Extension:    entry.Extension,
			Depth:        entry.Depth,
			Size:         entry.Size,
			ModTimeUnix:  entry.ModTimeUnix,
			Heat:         heat,
			StarRole:     RoleNormal,
			PinState:     PinNone,
			FileCount:    dirFileCounts[entry.ID],
			Outline:      entry.Doc.Outline,
			Excerpt:      entry.Doc.Excerpt,
			ContentHash:  entry.ContentHash,
		}

		if caps, ok := capsules[entry.ID]; ok && len(caps) > 0 {
			node.VersionCount = len(caps) + 1
			node.Versions = caps
		}

		if entry.Kind == KindFile {
			prNorm := prScores[entry.ID] / maxPR
			gravity := 0.35*prNorm + 0.25*heat

			var reasons []string
			if inDegree[entry.ID] > 0 {
				gravity += math.Min(0.25, float64(inDegree[entry.ID])*0.08)
				reasons = append(reasons, fmt.Sprintf("被 %d 个文件引用/演进指向", inDegree[entry.ID]))
			}
			if evolutionEnds[entry.ID] {
				gravity += 0.22
				reasons = append(reasons, "版本演进链最新末端")
			}
			if positiveCoreRe.MatchString(entry.Name) {
				gravity += 0.16
				reasons = append(reasons, "具备核心交付/入口命名信号")
			}
			if len(entry.Doc.Outline) >= 2 {
				gravity += 0.08
				reasons = append(reasons, "结构完整(含多级大纲)")
			}
			if boilerplateRe.MatchString(entry.Name) {
				gravity *= 0.25
			}
			if generatedFileRe.MatchString(entry.Name) || strings.Contains(filepath.ToSlash(entry.RelPath), "/lib/") {
				gravity *= 0.18
			}

			// Waste detection (strict evidence hierarchy)
			if canonID, isDup := duplicateOf[entry.ID]; isDup {
				node.StarRole = RoleWaste
				node.DuplicateOf = canonID
				if canon, ok := scan.ByID[canonID]; ok {
					node.RoleReason = fmt.Sprintf("与 %s 内容 100%% 重复", canon.Name)
				} else {
					node.RoleReason = "与其他文件内容完全重复"
				}
				gravity = 0.02
			} else if newerName, isOld := supersededBy[entry.ID]; isOld {
				node.StarRole = RoleWaste
				node.RoleReason = fmt.Sprintf("已被更新版本 %s 取代", newerName)
				gravity = 0.05
			} else if deprecatedDocRe.MatchString(entry.Doc.BodySample) {
				node.StarRole = RoleWaste
				node.RoleReason = "文档正文明确标注为已废弃/旧版"
				gravity = 0.06
			} else if wasteNameRe.MatchString(entry.Name) && !evolutionEnds[entry.ID] {
				node.StarRole = RoleWaste
				node.RoleReason = "命名包含草稿/临时/备份信号"
				gravity = math.Min(gravity, 0.12)
			} else if entry.Size == 0 || (entry.Size < 30 && heat <= 0.35) {
				node.StarRole = RoleWaste
				node.RoleReason = "空文件或极短沉寂碎片"
				gravity = 0.04
			} else {
				if len(reasons) > 0 {
					node.RoleReason = strings.Join(reasons, "；")
				}
				coreCandidates = append(coreCandidates, scoredFile{id: entry.ID, score: gravity})
			}
			node.GravityScore = math.Round(math.Min(1.0, gravity)*100) / 100
			node.Sector = inferSectorName(entry, st.Clusters[entry.ID])
		} else {
			// Directory gravity reflects file count and recency
			node.GravityScore = math.Round((0.4+0.4*heat)*100) / 100
			node.Sector = entry.Name
			if _, ok := ov.RevealedBranch[entry.ID]; ok {
				node.Revealed = true
			}
		}

		// Merge persistent overlay (Pinned always overrides local heuristics!)
		if rec != nil {
			if rec.DisplayTitle != "" {
				node.DisplayTitle = rec.DisplayTitle
			}
			if rec.RoleLabel != "" {
				node.RoleLabel = rec.RoleLabel
			}
			if rec.Summary != "" {
				node.Summary = rec.Summary
			}
			if rec.Note != "" {
				node.Note = rec.Note
			}
			if rec.Evidence != "" {
				node.Evidence = rec.Evidence
			}
			if rec.VirtualParent != "" {
				node.VirtualParent = rec.VirtualParent
			}
			node.Hidden = rec.Hidden
			node.AIIgnored = rec.AIIgnored
			if rec.Revealed {
				node.Revealed = true
			}
			if rec.PinState != "" && rec.PinState != PinNone {
				node.PinState = rec.PinState
			}
			if rec.StarRole != "" && (rec.PinState == PinPinned || rec.PinState == PinAIDraft) {
				node.StarRole = rec.StarRole
				if rec.RoleReason != "" {
					node.RoleReason = rec.RoleReason
				}
			}
		}

		nodeIdx[node.ID] = len(nodes)
		nodes = append(nodes, node)
	}

	// Pick top 1..5 core stars from non-waste candidates if not overridden by user pins
	sort.Slice(coreCandidates, func(i, j int) bool {
		return coreCandidates[i].score > coreCandidates[j].score
	})
	maxAutoCores := 5
	if len(files) <= 6 {
		maxAutoCores = min(2, len(files))
	} else if len(files) <= 15 {
		maxAutoCores = 3
	}
	autoPicked := 0
	for _, c := range coreCandidates {
		if autoPicked >= maxAutoCores || c.score < 0.42 {
			break
		}
		idx := nodeIdx[c.id]
		if nodes[idx].PinState == PinPinned || nodes[idx].PinState == PinAIDraft {
			if nodes[idx].StarRole == RoleCore {
				autoPicked++
			}
			continue
		}
		nodes[idx].StarRole = RoleCore
		if nodes[idx].RoleReason == "" {
			nodes[idx].RoleReason = "综合引力分最高的近期核心文件"
		}
		autoPicked++
	}

	// Append persistent virtual group nodes ("虚线主题枝")
	for _, vg := range ov.VirtualGroups {
		parentDepth := 1
		if pIdx, ok := nodeIdx[vg.ParentDirID]; ok {
			parentDepth = nodes[pIdx].Depth + 1
		}
		nodes = append(nodes, StarNode{
			ID:           vg.ID,
			ParentID:     vg.ParentDirID,
			Kind:         KindVirtualGroup,
			Name:         vg.Title,
			DisplayTitle: vg.Title,
			RoleLabel:    vg.RoleLabel,
			Summary:      vg.Summary,
			Depth:        parentDepth,
			StarRole:     RoleNormal,
			PinState:     vg.PinState,
			Revealed:     true,
			Heat:         0.75,
			GravityScore: 0.65,
		})
	}

	// Append LLM semantic edges
	allEdges := append([]StarEdge{}, hardEdges...)
	for _, se := range ov.SemanticEdges {
		addEdge(&allEdges, se.SourceID, se.TargetID, se.Kind, se.Label, se.Reason, se.Confidence, false, se.PinState)
	}

	// Build summary stats & quick lists
	var stats WorkspaceStats
	stats.SkippedCount = scan.Skipped
	stats.DuplicateCount = len(duplicateOf)
	stats.CapsuleCount = len(capsules)
	stats.HardEdgeCount = len(hardEdges)

	coreIDs := make([]string, 0)
	wasteIDs := make([]string, 0)
	for _, n := range nodes {
		if n.Kind == KindFile {
			stats.TotalFiles++
		} else if n.Kind == KindDirectory {
			stats.TotalDirs++
		}
		if n.Revealed {
			stats.RevealedCount++
		}
		if n.PinState == PinPinned {
			stats.PinnedCount++
		}
		if n.Kind == KindFile && !n.Hidden {
			if n.StarRole == RoleCore {
				coreIDs = append(coreIDs, n.ID)
			} else if n.StarRole == RoleWaste {
				wasteIDs = append(wasteIDs, n.ID)
			}
		}
	}
	stats.CoreCount = len(coreIDs)
	stats.WasteCount = len(wasteIDs)

	return &StarMapSnapshot{
		WorkspaceID:   ov.WorkspaceID,
		RootPath:      scan.RootPath,
		RootName:      scan.RootName,
		ScannedAtUnix: now.Unix(),
		ScanMS:        time.Since(started).Milliseconds(),
		Stats:         stats,
		CoreNodeIDs:   coreIDs,
		WasteNodeIDs:  wasteIDs,
		Nodes:         nodes,
		Edges:         allEdges,
	}
}

// BuildBranchBrief builds a strictly token-budgeted (Aider-style binary search)
// payload for DSH ctx.llm to reveal a single branch (<= 50 nodes, <= tokenBudget).
func (e *Engine) BuildBranchBrief(workspaceID, branchID string, tokenBudget int) (*BranchBriefPayload, error) {
	st, err := e.GetState(workspaceID)
	if err != nil {
		return nil, err
	}
	if branchID == "" {
		branchID = "root"
	}
	if tokenBudget <= 0 || tokenBudget > 6000 {
		tokenBudget = 3000
	}

	snap := st.Snapshot
	nodeMap := make(map[string]StarNode, len(snap.Nodes))
	childrenOf := make(map[string][]StarNode)
	for _, n := range snap.Nodes {
		nodeMap[n.ID] = n
		if n.Kind != KindVirtualGroup && n.ParentID != "" {
			childrenOf[n.ParentID] = append(childrenOf[n.ParentID], n)
		}
	}

	branchNode, ok := nodeMap[branchID]
	if !ok {
		return nil, fmt.Errorf("branch not found: %s", branchID)
	}

	// Collect direct children and 1-level deeper items if branch is shallow, max 50
	var candidates []StarNode
	var pinnedNames []string
	queue := append([]StarNode{}, childrenOf[branchID]...)
	for len(queue) > 0 && len(candidates) < 80 {
		cur := queue[0]
		queue = queue[1:]
		if cur.Hidden {
			continue
		}
		if cur.PinState == PinPinned {
			title := cur.DisplayTitle
			if title == "" {
				title = cur.Name
			}
			pinnedNames = append(pinnedNames, fmt.Sprintf("%s (%s)", title, cur.StarRole))
		}
		// Skip already exact duplicates to save tokens
		if cur.DuplicateOf != "" {
			continue
		}
		candidates = append(candidates, cur)
		if cur.Kind == KindDirectory && len(childrenOf[branchID]) <= 10 && cur.Depth <= branchNode.Depth+1 {
			queue = append(queue, childrenOf[cur.ID]...)
		}
	}

	// Sort candidates by gravity descending so core files are never dropped
	sort.Slice(candidates, func(i, j int) bool {
		if candidates[i].GravityScore != candidates[j].GravityScore {
			return candidates[i].GravityScore > candidates[j].GravityScore
		}
		return candidates[i].ModTimeUnix > candidates[j].ModTimeUnix
	})

	totalCandidates := len(candidates)
	truncated := false
	if len(candidates) > 50 {
		candidates = candidates[:50]
		truncated = true
	}

	// Precompute hard edge hints per node
	hardHints := make(map[string][]string)
	for _, edge := range snap.Edges {
		if !edge.Hard {
			continue
		}
		if dst, ok := nodeMap[edge.TargetID]; ok {
			hardHints[edge.SourceID] = append(hardHints[edge.SourceID], fmt.Sprintf("%s->%s", edge.Kind, dst.Name))
		}
	}

	now := time.Now()
	buildItems := func(excerptRunes int, maxOutlines int, count int) ([]BranchBriefItem, int) {
		items := make([]BranchBriefItem, 0, count)
		est := 220 // prompt overhead
		for i := 0; i < count; i++ {
			n := candidates[i]
			days := int(math.Max(0, now.Sub(time.Unix(n.ModTimeUnix, 0)).Hours()/24))
			var outlines []string
			for k := 0; k < min(len(n.Outline), maxOutlines); k++ {
				outlines = append(outlines, n.Outline[k].Title)
			}
			links := hardHints[n.ID]
			if len(links) > 3 {
				links = links[:3]
			}
			item := BranchBriefItem{
				ID:            n.ID,
				Kind:          n.Kind,
				Name:          n.Name,
				RelPath:       n.RelPath,
				Extension:     n.Extension,
				ModDaysAgo:    days,
				SizeKB:        (n.Size + 1023) / 1024,
				GravityScore:  n.GravityScore,
				LocalRoleHint: n.StarRole,
				HintReason:    n.RoleReason,
				VersionCount:  n.VersionCount,
				Outlines:      outlines,
				Excerpt:       truncateRunes(n.Excerpt, excerptRunes),
				HardLinks:     links,
				ClusterHint:   st.Clusters[n.ID],
			}
			est += estimateItemTokens(item)
			items = append(items, item)
		}
		return items, est
	}

	// Binary search over detail tiers and item count to guarantee <= tokenBudget
	type tier struct {
		excerptRunes int
		maxOutlines  int
	}
	tiers := []tier{{150, 5}, {90, 3}, {45, 2}, {0, 1}}
	var bestItems []BranchBriefItem
	bestTokens := 0

	for _, t := range tiers {
		items, est := buildItems(t.excerptRunes, t.maxOutlines, len(candidates))
		if est <= tokenBudget {
			bestItems = items
			bestTokens = est
			break
		}
	}
	if len(bestItems) == 0 && len(candidates) > 0 {
		// Binary search item count at lowest tier
		lo, hi := 1, len(candidates)
		for lo <= hi {
			mid := (lo + hi) / 2
			items, est := buildItems(0, 1, mid)
			if est <= tokenBudget {
				bestItems = items
				bestTokens = est
				lo = mid + 1
			} else {
				hi = mid - 1
			}
		}
		if len(bestItems) < len(candidates) {
			truncated = true
		}
	}

	return &BranchBriefPayload{
		WorkspaceID:     workspaceID,
		BranchID:        branchID,
		BranchName:      branchNode.Name,
		BranchRelPath:   branchNode.RelPath,
		TotalCandidates: totalCandidates,
		IncludedCount:   len(bestItems),
		Truncated:       truncated,
		EstimatedTokens: bestTokens,
		TokenBudget:     tokenBudget,
		Items:           bestItems,
		ExistingPinned:  pinnedNames,
	}, nil
}

// ApplyRevealProposal writes AI draft proposals into the overlay store without ever overwriting Pinned nodes.
func (e *Engine) ApplyRevealProposal(prop RevealProposal) (*StarMapSnapshot, error) {
	st, err := e.GetState(prop.WorkspaceID)
	if err != nil {
		return nil, err
	}
	ov := st.Overlay
	now := time.Now().Unix()

	branchID := prop.BranchID
	if branchID == "" {
		branchID = "root"
	}
	ov.RevealedBranch[branchID] = now

	if prop.BranchSummary != "" || prop.BranchRole != "" {
		rec := ensureOverlayRecord(ov, st.Scan, st.Snapshot, branchID)
		if rec != nil && rec.PinState != PinPinned {
			if prop.BranchSummary != "" {
				rec.Summary = prop.BranchSummary
			}
			if prop.BranchRole != "" {
				rec.RoleLabel = prop.BranchRole
			}
			rec.Revealed = true
			rec.PinState = PinAIDraft
			rec.UpdatedAtUnix = now
		}
	}

	// Clear old non-pinned virtual groups under this branch before applying fresh AI drafts
	for vgID, vg := range ov.VirtualGroups {
		if vg.ParentDirID == branchID && vg.PinState != PinPinned {
			delete(ov.VirtualGroups, vgID)
		}
	}
	for _, rec := range ov.Records {
		if rec.PinState != PinPinned && rec.VirtualParent != "" {
			if _, ok := ov.VirtualGroups[rec.VirtualParent]; !ok {
				rec.VirtualParent = ""
			}
		}
	}

	// Apply virtual groups ("虚线主题枝")
	for i, vg := range prop.VirtualGroups {
		if strings.TrimSpace(vg.Title) == "" || len(vg.MemberIDs) == 0 {
			continue
		}
		vgID := vg.ID
		if vgID == "" {
			vgID = fmt.Sprintf("vg_%s_%d", branchID, i+1)
		}
		if existing, ok := ov.VirtualGroups[vgID]; ok && existing.PinState == PinPinned {
			continue
		}
		ov.VirtualGroups[vgID] = &StoredVirtualGroup{
			ID:            vgID,
			ParentDirID:   branchID,
			Title:         truncateRunes(vg.Title, 32),
			RoleLabel:     truncateRunes(vg.RoleLabel, 16),
			Summary:       truncateRunes(vg.Summary, 60),
			PinState:      PinAIDraft,
			UpdatedAtUnix: now,
		}
		for _, memberID := range vg.MemberIDs {
			rec := ensureOverlayRecord(ov, st.Scan, st.Snapshot, memberID)
			if rec != nil && rec.PinState != PinPinned {
				rec.VirtualParent = vgID
				rec.Revealed = true
				rec.UpdatedAtUnix = now
			}
		}
	}

	// Apply node proposals (never overwrite PinPinned)
	for _, upd := range prop.NodeUpdates {
		rec := ensureOverlayRecord(ov, st.Scan, st.Snapshot, upd.ID)
		if rec == nil || rec.PinState == PinPinned {
			continue
		}
		if upd.DisplayTitle != "" {
			rec.DisplayTitle = truncateRunes(upd.DisplayTitle, 40)
		}
		if upd.RoleLabel != "" {
			rec.RoleLabel = truncateRunes(upd.RoleLabel, 16)
		}
		if upd.Summary != "" {
			rec.Summary = truncateRunes(upd.Summary, 80)
		}
		if upd.Evidence != "" {
			rec.Evidence = truncateRunes(upd.Evidence, 140)
		}
		if upd.StarRole == RoleCore || upd.StarRole == RoleNormal || upd.StarRole == RoleWaste {
			rec.StarRole = upd.StarRole
		}
		if upd.RoleReason != "" {
			rec.RoleReason = truncateRunes(upd.RoleReason, 80)
		}
		rec.Revealed = true
		rec.PinState = PinAIDraft
		rec.UpdatedAtUnix = now
	}

	// Apply semantic edges (works both on fresh scan and cached snapshot where st.Scan may be nil)
	validNodeIDs := make(map[string]struct{})
	if st.Scan != nil {
		for id := range st.Scan.ByID {
			validNodeIDs[id] = struct{}{}
		}
	}
	if st.Snapshot != nil {
		for _, n := range st.Snapshot.Nodes {
			validNodeIDs[n.ID] = struct{}{}
		}
	}
	for _, ed := range prop.Edges {
		if ed.SourceID == "" || ed.TargetID == "" || ed.SourceID == ed.TargetID {
			continue
		}
		if _, ok1 := validNodeIDs[ed.SourceID]; !ok1 {
			continue
		}
		if _, ok2 := validNodeIDs[ed.TargetID]; !ok2 {
			continue
		}
		kind := ed.Kind
		if kind == "" {
			kind = EdgeInputFor
		}
		key := fmt.Sprintf("sem|%s|%s|%s", ed.SourceID, ed.TargetID, kind)
		id := fmt.Sprintf("se_%x", fnv64a(key))
		if existing, ok := ov.SemanticEdges[id]; ok && existing.PinState == PinPinned {
			continue
		}
		conf := ed.Confidence
		if conf <= 0 {
			conf = 0.78
		}
		label := ed.Label
		if label == "" {
			label = "关联"
		}
		ov.SemanticEdges[id] = &StoredSemanticEdge{
			ID:            id,
			SourceID:      ed.SourceID,
			TargetID:      ed.TargetID,
			Kind:          kind,
			Label:         truncateRunes(label, 14),
			Reason:        truncateRunes(ed.Reason, 80),
			Confidence:    conf,
			PinState:      PinAIDraft,
			UpdatedAtUnix: now,
		}
	}

	if err := e.store.Save(ov); err != nil {
		return nil, err
	}
	if st.Snapshot != nil {
		snap := e.mergeOverlayIntoSnapshot(st)
		return snap, nil
	}
	return e.RebuildSnapshot(prop.WorkspaceID)
}

// mergeOverlayIntoSnapshot applies overlay edits, AI virtual groups & semantic edges directly onto
// the cached in-memory snapshot in <5ms, without re-scanning disk or re-running PageRank!
func (e *Engine) mergeOverlayIntoSnapshot(st *WorkspaceState) *StarMapSnapshot {
	ov := st.Overlay
	snap := st.Snapshot

	// 1. Keep all real file/dir nodes and sync overlay metadata onto them
	baseNodes := make([]StarNode, 0, len(snap.Nodes)+len(ov.VirtualGroups))
	nodeDepth := make(map[string]int, len(snap.Nodes))
	for _, n := range snap.Nodes {
		if n.Kind == KindVirtualGroup {
			continue
		}
		if rec, ok := ov.Records[n.ID]; ok && rec != nil {
			if rec.DisplayTitle != "" {
				n.DisplayTitle = rec.DisplayTitle
			}
			if rec.RoleLabel != "" {
				n.RoleLabel = rec.RoleLabel
			}
			if rec.Summary != "" {
				n.Summary = rec.Summary
			}
			if rec.Note != "" {
				n.Note = rec.Note
			}
			if rec.Evidence != "" {
				n.Evidence = rec.Evidence
			}
			n.VirtualParent = rec.VirtualParent
			n.Hidden = rec.Hidden
			n.AIIgnored = rec.AIIgnored
			if rec.Revealed {
				n.Revealed = true
			}
			if rec.PinState != "" && rec.PinState != PinNone {
				n.PinState = rec.PinState
			}
			if rec.StarRole != "" && (rec.PinState == PinPinned || rec.PinState == PinAIDraft) {
				n.StarRole = rec.StarRole
				if rec.RoleReason != "" {
					n.RoleReason = rec.RoleReason
				}
			}
		}
		nodeDepth[n.ID] = n.Depth
		baseNodes = append(baseNodes, n)
	}

	// 2. Append persistent virtual groups
	for _, vg := range ov.VirtualGroups {
		pDepth := 1
		if d, ok := nodeDepth[vg.ParentDirID]; ok {
			pDepth = d + 1
		}
		baseNodes = append(baseNodes, StarNode{
			ID:           vg.ID,
			ParentID:     vg.ParentDirID,
			Kind:         KindVirtualGroup,
			Name:         vg.Title,
			DisplayTitle: vg.Title,
			RoleLabel:    vg.RoleLabel,
			Summary:      vg.Summary,
			Depth:        pDepth,
			StarRole:     RoleNormal,
			PinState:     vg.PinState,
			Revealed:     true,
			Heat:         0.75,
			GravityScore: 0.65,
		})
	}

	// 3. Keep hard edges and replace semantic edges from overlay
	edges := make([]StarEdge, 0, len(snap.Edges)+len(ov.SemanticEdges))
	seen := make(map[string]bool, len(snap.Edges))
	for _, ed := range snap.Edges {
		if !ed.Hard {
			continue
		}
		k := fmt.Sprintf("%s->%s:%s", ed.SourceID, ed.TargetID, ed.Kind)
		seen[k] = true
		edges = append(edges, ed)
	}
	for _, se := range ov.SemanticEdges {
		k := fmt.Sprintf("%s->%s:%s", se.SourceID, se.TargetID, se.Kind)
		if seen[k] {
			continue
		}
		seen[k] = true
		edges = append(edges, StarEdge{
			ID:         se.ID,
			SourceID:   se.SourceID,
			TargetID:   se.TargetID,
			Kind:       se.Kind,
			Label:      se.Label,
			Reason:     se.Reason,
			Confidence: se.Confidence,
			Hard:       false,
			PinState:   se.PinState,
		})
	}

	// 4. Recompute quick lists & stats
	coreIDs := make([]string, 0)
	wasteIDs := make([]string, 0)
	revealedCount := 0
	pinnedCount := 0
	for _, n := range baseNodes {
		if n.Revealed {
			revealedCount++
		}
		if n.PinState == PinPinned {
			pinnedCount++
		}
		if n.Kind == KindFile && !n.Hidden {
			if n.StarRole == RoleCore {
				coreIDs = append(coreIDs, n.ID)
			} else if n.StarRole == RoleWaste {
				wasteIDs = append(wasteIDs, n.ID)
			}
		}
	}

	snap.Nodes = baseNodes
	snap.Edges = edges
	snap.CoreNodeIDs = coreIDs
	snap.WasteNodeIDs = wasteIDs
	snap.Stats.CoreCount = len(coreIDs)
	snap.Stats.WasteCount = len(wasteIDs)
	snap.Stats.RevealedCount = revealedCount
	snap.Stats.PinnedCount = pinnedCount

	_ = e.store.SaveSnapshot(snap)
	e.store.TouchOrUpdateArchive(ov.WorkspaceID, ov.RootPath, snap.Stats.TotalFiles, snap.Stats.CoreCount)
	return snap
}

func (e *Engine) PatchOverlay(patch OverlayPatch) (*StarMapSnapshot, error) {
	st, err := e.GetState(patch.WorkspaceID)
	if err != nil {
		return nil, err
	}
	ov := st.Overlay
	now := time.Now().Unix()

	// Allow pinning/renaming a virtual group
	if vg, isVG := ov.VirtualGroups[patch.NodeID]; isVG {
		if patch.DisplayTitle != nil {
			vg.Title = truncateRunes(*patch.DisplayTitle, 32)
		}
		if patch.Summary != nil {
			vg.Summary = truncateRunes(*patch.Summary, 80)
		}
		if patch.PinState != nil {
			vg.PinState = *patch.PinState
		} else {
			vg.PinState = PinPinned
		}
		vg.UpdatedAtUnix = now
		if err := e.store.Save(ov); err != nil {
			return nil, err
		}
		return e.RebuildSnapshot(patch.WorkspaceID)
	}

	rec := ensureOverlayRecord(ov, st.Scan, st.Snapshot, patch.NodeID)
	if rec == nil {
		return nil, fmt.Errorf("node not found: %s", patch.NodeID)
	}
	if patch.PinState != nil && *patch.PinState == PinNone {
		// Reset manual role override back to automatic local analysis
		rec.StarRole = ""
		rec.RoleReason = ""
		rec.PinState = PinNone
		rec.UpdatedAtUnix = now
		if err := e.store.Save(ov); err != nil {
			return nil, err
		}
		return e.RebuildSnapshot(patch.WorkspaceID)
	}

	if patch.DisplayTitle != nil {
		rec.DisplayTitle = truncateRunes(*patch.DisplayTitle, 48)
	}
	if patch.RoleLabel != nil {
		rec.RoleLabel = truncateRunes(*patch.RoleLabel, 20)
	}
	if patch.Summary != nil {
		rec.Summary = truncateRunes(*patch.Summary, 100)
	}
	if patch.Note != nil {
		rec.Note = truncateRunes(*patch.Note, 300)
	}
	if patch.StarRole != nil {
		rec.StarRole = *patch.StarRole
	}
	if patch.RoleReason != nil {
		rec.RoleReason = truncateRunes(*patch.RoleReason, 100)
	}
	if patch.Hidden != nil {
		rec.Hidden = *patch.Hidden
	}
	if patch.AIIgnored != nil {
		rec.AIIgnored = *patch.AIIgnored
	}
	if patch.VirtualParent != nil {
		rec.VirtualParent = *patch.VirtualParent
	}
	if patch.PinState != nil {
		rec.PinState = *patch.PinState
	} else {
		// Any direct human edit automatically pins the node
		rec.PinState = PinPinned
	}
	rec.UpdatedAtUnix = now

	if err := e.store.Save(ov); err != nil {
		return nil, err
	}

	// Fast in-place snapshot update (<1ms) instead of re-running 6000-file PageRank/TF-IDF!
	if st.Snapshot != nil {
		patched := false
		for i := range st.Snapshot.Nodes {
			if st.Snapshot.Nodes[i].ID != patch.NodeID {
				continue
			}
			n := &st.Snapshot.Nodes[i]
			if patch.DisplayTitle != nil {
				n.DisplayTitle = rec.DisplayTitle
			}
			if patch.RoleLabel != nil {
				n.RoleLabel = rec.RoleLabel
			}
			if patch.Summary != nil {
				n.Summary = rec.Summary
			}
			if patch.Note != nil {
				n.Note = rec.Note
			}
			if patch.StarRole != nil {
				n.StarRole = rec.StarRole
			}
			if patch.RoleReason != nil {
				n.RoleReason = rec.RoleReason
			}
			if patch.Hidden != nil {
				n.Hidden = rec.Hidden
			}
			if patch.AIIgnored != nil {
				n.AIIgnored = rec.AIIgnored
			}
			if patch.VirtualParent != nil {
				n.VirtualParent = rec.VirtualParent
			}
			n.PinState = rec.PinState
			patched = true
			break
		}
		if patched {
			coreIDs := make([]string, 0)
			wasteIDs := make([]string, 0)
			pinnedCount := 0
			for _, n := range st.Snapshot.Nodes {
				if n.PinState == PinPinned {
					pinnedCount++
				}
				if n.Kind == KindFile && !n.Hidden {
					if n.StarRole == RoleCore {
						coreIDs = append(coreIDs, n.ID)
					} else if n.StarRole == RoleWaste {
						wasteIDs = append(wasteIDs, n.ID)
					}
				}
			}
			st.Snapshot.CoreNodeIDs = coreIDs
			st.Snapshot.WasteNodeIDs = wasteIDs
			st.Snapshot.Stats.CoreCount = len(coreIDs)
			st.Snapshot.Stats.WasteCount = len(wasteIDs)
			st.Snapshot.Stats.PinnedCount = pinnedCount
			_ = e.store.SaveSnapshot(st.Snapshot)
			e.store.TouchOrUpdateArchive(st.Overlay.WorkspaceID, st.Overlay.RootPath, st.Snapshot.Stats.TotalFiles, st.Snapshot.Stats.CoreCount)
			return st.Snapshot, nil
		}
	}
	return e.RebuildSnapshot(patch.WorkspaceID)
}

func (e *Engine) PinBranch(workspaceID, branchID string) (*StarMapSnapshot, error) {
	st, err := e.GetState(workspaceID)
	if err != nil {
		return nil, err
	}
	ov := st.Overlay
	now := time.Now().Unix()

	for _, vg := range ov.VirtualGroups {
		if vg.ParentDirID == branchID && vg.PinState == PinAIDraft {
			vg.PinState = PinPinned
			vg.UpdatedAtUnix = now
		}
	}
	for _, n := range st.Snapshot.Nodes {
		if n.ID == branchID || n.ParentID == branchID {
			if n.PinState == PinAIDraft {
				if rec := ensureOverlayRecord(ov, st.Scan, st.Snapshot, n.ID); rec != nil {
					rec.PinState = PinPinned
					rec.UpdatedAtUnix = now
				}
			}
		}
	}
	for _, se := range ov.SemanticEdges {
		if se.PinState == PinAIDraft {
			se.PinState = PinPinned
			se.UpdatedAtUnix = now
		}
	}

	if err := e.store.Save(ov); err != nil {
		return nil, err
	}
	return e.RebuildSnapshot(workspaceID)
}

// ExportContext builds a clean, waste-free context prompt for DSH uiWorkspace.startSession.
func (e *Engine) ExportContext(workspaceID string, nodeIDs []string, mode string) (*ContextExportResult, error) {
	st, err := e.GetState(workspaceID)
	if err != nil {
		return nil, err
	}
	if mode != "summary" {
		mode = "files"
	}

	nodeMap := make(map[string]StarNode, len(st.Snapshot.Nodes))
	childrenOf := make(map[string][]StarNode)
	for _, n := range st.Snapshot.Nodes {
		nodeMap[n.ID] = n
		if n.VirtualParent != "" {
			childrenOf[n.VirtualParent] = append(childrenOf[n.VirtualParent], n)
		}
		if n.ParentID != "" {
			childrenOf[n.ParentID] = append(childrenOf[n.ParentID], n)
		}
	}

	selected := make(map[string]StarNode)
	var expand func(id string)
	expand = func(id string) {
		n, ok := nodeMap[id]
		if !ok || n.Hidden {
			return
		}
		if n.Kind == KindFile {
			if n.StarRole != RoleWaste {
				selected[n.ID] = n
			}
			return
		}
		for _, ch := range childrenOf[id] {
			expand(ch.ID)
		}
	}

	if len(nodeIDs) == 0 {
		nodeIDs = st.Snapshot.CoreNodeIDs
	}
	for _, id := range nodeIDs {
		expand(id)
	}

	picked := make([]StarNode, 0, len(selected))
	for _, n := range selected {
		picked = append(picked, n)
	}
	sort.Slice(picked, func(i, j int) bool {
		return picked[i].GravityScore > picked[j].GravityScore
	})

	var paths []string
	var b strings.Builder
	b.WriteString(fmt.Sprintf("以下是通过星图驾驶舱筛选的工作区 `%s` 的干净上下文（已自动剔除废稿与历史旧版）：\n\n", st.Snapshot.RootName))

	for _, n := range picked {
		paths = append(paths, n.AbsPath)
		title := n.DisplayTitle
		if title == "" {
			title = n.Name
		}
		starTag := ""
		if n.StarRole == RoleCore {
			starTag = " [★最新核心]"
		}
		b.WriteString(fmt.Sprintf("- **%s**%s (`%s`)", title, starTag, n.AbsPath))
		if n.Summary != "" {
			b.WriteString(" — " + n.Summary)
		} else if mode == "summary" && n.Excerpt != "" {
			b.WriteString(" — " + truncateRunes(n.Excerpt, 80))
		}
		b.WriteString("\n")
	}

	// Include relevant relationships between selected nodes
	var relLines []string
	for _, ed := range st.Snapshot.Edges {
		if _, ok1 := selected[ed.SourceID]; ok1 {
			if _, ok2 := selected[ed.TargetID]; ok2 {
				s, t := selected[ed.SourceID], selected[ed.TargetID]
				relLines = append(relLines, fmt.Sprintf("  - %s --[%s]--> %s (%s)", s.Name, ed.Label, t.Name, ed.Reason))
			}
		}
	}
	if len(relLines) > 0 {
		b.WriteString("\n关键文件关系：\n")
		for _, line := range relLines[:min(len(relLines), 12)] {
			b.WriteString(line + "\n")
		}
	}

	if mode == "files" {
		b.WriteString("\n请优先基于上述最新核心与主线文件展开分析，不要参考未列出的历史废稿。")
	} else {
		b.WriteString("\n以上是已提炼的目录星图摘要，请据此直接给出全局建议或下一步行动方案。")
	}

	return &ContextExportResult{
		PromptText: b.String(),
		FilePaths:  paths,
		NodeCount:  len(picked),
		Mode:       mode,
	}, nil
}

// --- Pure Go 0-Token Algorithms (MinHash, TF-IDF, PageRank, Normalizers) ---

func ensureOverlayRecord(ov *WorkspaceOverlay, scan *ScanOutput, snap *StarMapSnapshot, nodeID string) *OverlayRecord {
	if rec, ok := ov.Records[nodeID]; ok {
		return rec
	}
	if scan != nil {
		if entry, ok := scan.ByID[nodeID]; ok {
			rec := &OverlayRecord{
				NodeID:      entry.ID,
				FileID:      entry.FileID,
				RelPath:     entry.RelPath,
				ContentHash: entry.ContentHash,
				PinState:    PinNone,
			}
			ov.Records[entry.ID] = rec
			if entry.FileID != "" {
				ov.ByFileID[entry.FileID] = entry.ID
			}
			ov.ByRelPath[entry.RelPath] = entry.ID
			return rec
		}
	}
	if snap != nil {
		for _, n := range snap.Nodes {
			if n.ID == nodeID {
				rec := &OverlayRecord{
					NodeID:      n.ID,
					RelPath:     n.RelPath,
					ContentHash: n.ContentHash,
					PinState:    PinNone,
				}
				ov.Records[n.ID] = rec
				ov.ByRelPath[n.RelPath] = n.ID
				return rec
			}
		}
	}
	return nil
}

func normalizeVersionStem(name string) string {
	ext := filepath.Ext(name)
	stem := strings.TrimSuffix(name, ext)
	stem = strings.TrimSpace(versionSuffixRe.ReplaceAllString(stem, ""))
	stem = strings.Trim(stem, "_- .")
	return strings.ToLower(stem)
}

func versionRank(name string) int {
	lower := strings.ToLower(name)
	score := 0
	if strings.Contains(lower, "final") || strings.Contains(lower, "终版") || strings.Contains(lower, "最终") || strings.Contains(lower, "定稿") {
		score += 100
	}
	if strings.Contains(lower, "draft") || strings.Contains(lower, "草稿") || strings.Contains(lower, "bak") || strings.Contains(lower, "副本") {
		score -= 50
	}
	return score
}

func extFamily(ext string) string {
	switch ext {
	case ".md", ".markdown", ".mdx", ".txt", ".docx", ".doc", ".pdf":
		return "doc"
	case ".ppt", ".pptx", ".key":
		return "slide"
	case ".xls", ".xlsx", ".csv":
		return "sheet"
	default:
		return ext
	}
}

func computeMinHash(text string) []uint64 {
	shingles := extractShingles(text, 3)
	sig := make([]uint64, minHashSize)
	for i := range sig {
		sig[i] = math.MaxUint64
	}
	if len(shingles) == 0 {
		return sig
	}
	for sh := range shingles {
		base := fnv64a(sh)
		for i := 0; i < minHashSize; i++ {
			// Universal hash family h_i(x) = (a_i * x + b_i)
			h := base*uint64(2654435761+i*1013904223) ^ (uint64(0x9e3779b97f4a7c15) * uint64(i+1))
			if h < sig[i] {
				sig[i] = h
			}
		}
	}
	return sig
}

func jaccardMinHash(a, b []uint64) float64 {
	if len(a) != len(b) || len(a) == 0 {
		return 0
	}
	matches := 0
	for i := range a {
		if a[i] == b[i] && a[i] != math.MaxUint64 {
			matches++
		}
	}
	return float64(matches) / float64(len(a))
}

func extractShingles(text string, k int) map[string]struct{} {
	tokens := tokenizeMixed(text)
	set := make(map[string]struct{})
	if len(tokens) < k {
		for _, tok := range tokens {
			set[tok] = struct{}{}
		}
		return set
	}
	for i := 0; i <= len(tokens)-k; i++ {
		sh := tokens[i] + "|" + tokens[i+1] + "|" + tokens[i+2]
		set[sh] = struct{}{}
		if len(set) >= 1200 {
			break
		}
	}
	return set
}

// tokenizeMixed yields English/alphanumeric words + Chinese character bigrams (zero external dependency).
func tokenizeMixed(text string) []string {
	var tokens []string
	var wordBuf []rune
	var cjkRun []rune

	flushWord := func() {
		if len(wordBuf) >= 2 {
			tokens = append(tokens, strings.ToLower(string(wordBuf)))
		}
		wordBuf = wordBuf[:0]
	}
	flushCJK := func() {
		if len(cjkRun) == 1 {
			tokens = append(tokens, string(cjkRun))
		} else if len(cjkRun) >= 2 {
			for i := 0; i < len(cjkRun)-1; i++ {
				tokens = append(tokens, string(cjkRun[i:i+2]))
			}
		}
		cjkRun = cjkRun[:0]
	}

	for _, r := range text {
		switch {
		case unicode.Is(unicode.Han, r):
			flushWord()
			cjkRun = append(cjkRun, r)
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			flushCJK()
			wordBuf = append(wordBuf, r)
		default:
			flushWord()
			flushCJK()
		}
		if len(tokens) >= 1800 {
			break
		}
	}
	flushWord()
	flushCJK()
	return tokens
}

func computeLocalTFIDFClusters(files []*ScannedEntry, duplicateOf, foldedInto map[string]string) ([]StarEdge, map[string]string) {
	clusters := make(map[string]string)
	var eligible []*ScannedEntry
	for _, f := range files {
		if _, dup := duplicateOf[f.ID]; dup {
			continue
		}
		if _, folded := foldedInto[f.ID]; folded {
			continue
		}
		if len([]rune(f.Doc.BodySample)) >= 20 {
			eligible = append(eligible, f)
		}
	}
	if len(eligible) < 2 || len(eligible) > 400 {
		return nil, clusters
	}

	docFreq := make(map[string]int)
	termFreqs := make([]map[string]float64, len(eligible))
	for i, f := range eligible {
		toks := tokenizeMixed(f.Name + " " + f.Doc.BodySample)
		tf := make(map[string]float64)
		for _, tok := range toks {
			tf[tok]++
		}
		for tok := range tf {
			docFreq[tok]++
		}
		termFreqs[i] = tf
	}

	nDocs := float64(len(eligible))
	vecs := make([]map[string]float64, len(eligible))
	norms := make([]float64, len(eligible))
	for i, tf := range termFreqs {
		vec := make(map[string]float64, len(tf))
		var sumSq float64
		for tok, count := range tf {
			df := docFreq[tok]
			if df >= len(eligible) && len(eligible) > 3 {
				continue
			}
			idf := math.Log((nDocs+1)/(float64(df)+1)) + 1.0
			w := (1.0 + math.Log(count)) * idf
			vec[tok] = w
			sumSq += w * w
		}
		vecs[i] = vec
		norms[i] = math.Sqrt(sumSq)
	}

	// Build sparse similarity edges (top-2 neighbors with cos >= 0.24)
	var edges []StarEdge
	parent := make([]int, len(eligible))
	for i := range parent {
		parent[i] = i
	}
	var find func(int) int
	find = func(x int) int {
		if parent[x] != x {
			parent[x] = find(parent[x])
		}
		return parent[x]
	}

	for i := 0; i < len(eligible); i++ {
		if norms[i] == 0 {
			continue
		}
		type pair struct {
			j   int
			sim float64
		}
		var neighbors []pair
		for j := i + 1; j < len(eligible); j++ {
			if norms[j] == 0 {
				continue
			}
			sim := cosineSparse(vecs[i], norms[i], vecs[j], norms[j])
			if sim >= 0.24 {
				neighbors = append(neighbors, pair{j: j, sim: sim})
			}
		}
		sort.Slice(neighbors, func(a, b int) bool { return neighbors[a].sim > neighbors[b].sim })
		for k := 0; k < min(len(neighbors), 2); k++ {
			nb := neighbors[k]
			a, b := eligible[i], eligible[nb.j]
			edges = append(edges, StarEdge{
				SourceID:   a.ID,
				TargetID:   b.ID,
				Kind:       EdgeSimilar,
				Label:      "主题相近",
				Reason:     fmt.Sprintf("本地 TF-IDF 主题相似度 %.0f%%", nb.sim*100),
				Confidence: math.Round(nb.sim*100) / 100,
				Hard:       true,
				PinState:   PinNone,
			})
			ra, rb := find(i), find(nb.j)
			if ra != rb {
				parent[ra] = rb
			}
		}
	}

	// Assign compact cluster hint IDs for LLM grouping aid
	groupCount := make(map[int]int)
	for i := range eligible {
		groupCount[find(i)]++
	}
	clusterSeq := 0
	clusterName := make(map[int]string)
	for i, f := range eligible {
		r := find(i)
		if groupCount[r] >= 2 {
			if _, ok := clusterName[r]; !ok {
				clusterSeq++
				clusterName[r] = fmt.Sprintf("C%d", clusterSeq)
			}
			clusters[f.ID] = clusterName[r]
		}
	}

	return edges, clusters
}

func cosineSparse(a map[string]float64, normA float64, b map[string]float64, normB float64) float64 {
	if len(a) > len(b) {
		a, b = b, a
	}
	var dot float64
	for k, va := range a {
		if vb, ok := b[k]; ok {
			dot += va * vb
		}
	}
	return dot / (normA * normB)
}

func runPageRank(files []*ScannedEntry, outLinks map[string][]string, iterations int) map[string]float64 {
	n := len(files)
	scores := make(map[string]float64, n)
	if n == 0 {
		return scores
	}
	initVal := 1.0 / float64(n)
	for _, f := range files {
		scores[f.ID] = initVal
	}
	const damping = 0.85
	for iter := 0; iter < iterations; iter++ {
		next := make(map[string]float64, n)
		base := (1.0 - damping) / float64(n)
		for _, f := range files {
			next[f.ID] = base
		}
		for _, f := range files {
			targets := outLinks[f.ID]
			if len(targets) == 0 {
				continue
			}
			share := damping * scores[f.ID] / float64(len(targets))
			for _, dst := range targets {
				if _, ok := next[dst]; ok {
					next[dst] += share
				}
			}
		}
		scores = next
	}
	return scores
}

func resolveLinkTarget(from *ScannedEntry, rawLink string, scan *ScanOutput, byBase, byStem map[string][]*ScannedEntry) *ScannedEntry {
	rel := resolveRelativeTarget(from.RelPath, rawLink)
	if rel != "" {
		if target, ok := scan.ByRel[rel]; ok {
			return target
		}
		for _, ext := range []string{".md", ".ts", ".tsx", ".js", ".go", ".py", ".docx", ".pdf"} {
			if target, ok := scan.ByRel[rel+ext]; ok {
				return target
			}
		}
	}
	base := strings.ToLower(filepath.Base(rawLink))
	if list := byBase[base]; len(list) == 1 {
		return list[0]
	}
	stem := strings.ToLower(strings.TrimSuffix(base, filepath.Ext(base)))
	if list := byStem[stem]; len(list) == 1 {
		return list[0]
	}
	return nil
}

func estimateItemTokens(item BranchBriefItem) int {
	chars := len([]rune(item.Name)) + len([]rune(item.RelPath)) + len([]rune(item.HintReason)) + len([]rune(item.Excerpt)) + 28
	for _, o := range item.Outlines {
		chars += len([]rune(o)) + 4
	}
	for _, l := range item.HardLinks {
		chars += len([]rune(l)) + 4
	}
	// Conservative estimate for mixed CN/EN JSON (~1.35 runes per token)
	return int(math.Ceil(float64(chars)/1.35)) + 16
}

func fnv64a(s string) uint64 {
	h := fnv.New64a()
	_, _ = h.Write([]byte(s))
	return h.Sum64()
}

// inferSectorName assigns every file to a human-readable cosmic nebula sector (0 Token),
// grouping by top-level functional folder or semantic file role instead of raw deep nesting.
func inferSectorName(entry *ScannedEntry, clusterHint string) string {
	parts := strings.Split(filepath.ToSlash(entry.RelPath), "/")
	if len(parts) >= 2 && parts[0] != "" && parts[0] != "." {
		top := parts[0]
		lower := strings.ToLower(top)
		switch {
		case strings.Contains(lower, "doc") || strings.Contains(lower, "note") || strings.Contains(lower, "spec"):
			return "文档与设计 · " + top
		case strings.Contains(lower, "front") || strings.Contains(lower, "ui") || strings.Contains(lower, "web") || strings.Contains(lower, "client"):
			return "前端与交互 · " + top
		case strings.Contains(lower, "pack") || strings.Contains(lower, "bucket") || strings.Contains(lower, "build") || strings.Contains(lower, "tool") || strings.Contains(lower, "script"):
			return "构建与分发 · " + top
		case strings.Contains(lower, "src") || strings.Contains(lower, "core") || strings.Contains(lower, "pkg") || strings.Contains(lower, "cmd"):
			return "核心源码 · " + top
		default:
			return "星域 · " + top
		}
	}
	switch entry.Extension {
	case ".md", ".markdown", ".docx", ".pdf", ".txt", ".pptx":
		return "根目录文档与说明"
	case ".go", ".ts", ".tsx", ".js", ".py", ".rs", ".java":
		return "根目录核心代码"
	case ".json", ".yaml", ".yml", ".toml", ".mod", ".sum":
		return "工程配置与清单"
	default:
		if clusterHint != "" {
			return "主题星团 · " + clusterHint
		}
		return "其他记录"
	}
}
