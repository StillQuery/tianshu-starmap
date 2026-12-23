package main

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

const (
	aiGalaxyGreenMax    = 100
	aiGalaxyYellowMax   = 300
	aiGalaxyHardCap     = 600
	aiMapBatchSize      = 6
	aiCardsCacheVersion = 2
)

// AIFileCard is the persistent content-hashed faceted semantic understanding of a single file.
// Unchanged files reuse this card at 0 token cost across rebuilds and updates.
type AIFileCard struct {
	ContentHash   string   `json:"contentHash"`
	DisplayTitle  string   `json:"displayTitle"`
	SubjectDomain string   `json:"subjectDomain,omitempty"` // Primary subject/object domain facet
	ArtifactType  string   `json:"artifactType,omitempty"`  // Document form (design/notes/guide/data/code/draft...)
	RoleLabel     string   `json:"roleLabel,omitempty"`     // Display role label (falls back to ArtifactType)
	Summary       string   `json:"summary"`
	Entities      []string `json:"entities,omitempty"` // Core named entities/concepts for KG cross-galaxy recall
	Keywords      []string `json:"keywords,omitempty"`
	Maturity      string   `json:"maturity,omitempty"` // final | wip | reference | draft_or_old
	ModelUsed     string   `json:"modelUsed,omitempty"`
	UpdatedAtUnix int64    `json:"updatedAtUnix"`
}

type aiCardsCacheFile struct {
	Version int                   `json:"version"`
	Cards   map[string]AIFileCard `json:"cards"` // keyed by ContentHash
}

// AIGalaxyFileDigest is sent to Stage-1 (Map) for uncached readable files.
type AIGalaxyFileDigest struct {
	ID          string   `json:"id"`
	ContentHash string   `json:"contentHash"`
	Name        string   `json:"name"`
	RelPath     string   `json:"relPath"`
	Extension   string   `json:"ext,omitempty"`
	SizeKB      int64    `json:"sizeKb"`
	ModDaysAgo  int      `json:"daysAgo"`
	LargeDoc    bool     `json:"largeDoc,omitempty"`
	Outlines    []string `json:"outlines,omitempty"`
	Digest      string   `json:"digest"`
	HardLinks   []string `json:"hardLinks,omitempty"`
}

// AIGalaxyFileStub is the lightweight metadata passed into Stage-2/3 (Reduce) for all scope files.
type AIGalaxyFileStub struct {
	ID            string   `json:"id"`
	ContentHash   string   `json:"contentHash,omitempty"`
	Name          string   `json:"name"`
	RelPath       string   `json:"relPath"`
	Extension     string   `json:"ext,omitempty"`
	SizeKB        int64    `json:"sizeKb"`
	ModDaysAgo    int      `json:"daysAgo"`
	BinaryOrMedia bool     `json:"binaryOrMedia,omitempty"`
	LargeDoc      bool     `json:"largeDoc,omitempty"`
	LocalRoleHint StarRole `json:"localHint"`
	HintReason    string   `json:"hintReason,omitempty"`
	GravityScore  float64  `json:"gravity"`
	HardLinks     []string `json:"hardLinks,omitempty"`
}

// AIGalaxyPlan is returned by aiGalaxy.prepare (pre-flight check & optional deep digests).
type AIGalaxyPlan struct {
	WorkspaceID      string                `json:"workspaceId"`
	BranchID         string                `json:"branchId"`
	BranchName       string                `json:"branchName"`
	BranchRelPath    string                `json:"branchRelPath"`
	Tier             string                `json:"tier"` // green | yellow | red
	TierMessage      string                `json:"tierMessage"`
	TotalFiles       int                   `json:"totalFiles"`
	ReadableFiles    int                   `json:"readableFiles"`
	CachedFiles      int                   `json:"cachedFiles"`
	NeedAnalyzeFiles int                   `json:"needAnalyzeFiles"`
	BinaryFiles      int                   `json:"binaryFiles"`
	LargeDocFiles    int                   `json:"largeDocFiles"`
	IgnoredFiles     int                   `json:"ignoredFiles"`
	IgnoredPaths     []string              `json:"ignoredPaths,omitempty"`
	EstimatedBatches int                   `json:"estimatedBatches"`
	CachedCards      map[string]AIFileCard `json:"cachedCards,omitempty"` // keyed by nodeId
	ItemsToAnalyze   []AIGalaxyFileDigest  `json:"itemsToAnalyze,omitempty"`
	AllFileStubs     []AIGalaxyFileStub    `json:"allFileStubs,omitempty"`
}

// AIGalaxySnapshot is a standalone, parallel StarMap graph completely reorganized by AI semantics.
// Its core fields match StarMapSnapshot so the StarCanvas & cockpit render it natively.
type AIGalaxySnapshot struct {
	WorkspaceID     string         `json:"workspaceId"`
	RootPath        string         `json:"rootPath"`
	RootName        string         `json:"rootName"`
	ScannedAtUnix   int64          `json:"scannedAtUnix"`
	ScanMS          int64          `json:"scanMs"`
	Stats           WorkspaceStats `json:"stats"`
	CoreNodeIDs     []string       `json:"coreNodeIds"`
	WasteNodeIDs    []string       `json:"wasteNodeIds"`
	Nodes           []StarNode     `json:"nodes"`
	Edges           []StarEdge     `json:"edges"`
	ScopeBranchID   string         `json:"scopeBranchId"`
	ScopeName       string         `json:"scopeName"`
	ScopeRelPath    string         `json:"scopeRelPath"`
	GeneratedAtUnix int64          `json:"generatedAtUnix"`
	ModelUsed       string         `json:"modelUsed"`
	OverviewSummary string         `json:"overviewSummary,omitempty"`
	AnalyzedFiles   int            `json:"analyzedFiles"`
	CachedFiles     int            `json:"cachedFiles"`
	BinaryFiles     int            `json:"binaryFiles"`
	GalaxyCount     int            `json:"galaxyCount"`
}

type AIGalaxyScopeMeta struct {
	ScopeBranchID   string `json:"scopeBranchId"`
	ScopeName       string `json:"scopeName"`
	ScopeRelPath    string `json:"scopeRelPath"`
	GeneratedAtUnix int64  `json:"generatedAtUnix"`
	ModelUsed       string `json:"modelUsed"`
	GalaxyCount     int    `json:"galaxyCount"`
	TotalFiles      int    `json:"totalFiles"`
}

type AIGalaxyBundle struct {
	WorkspaceID   string                       `json:"workspaceId"`
	ActiveScopeID string                       `json:"activeScopeId,omitempty"`
	ByScope       map[string]*AIGalaxySnapshot `json:"byScope"`
	UpdatedAtUnix int64                        `json:"updatedAtUnix"`
}

type AIGalaxyGetResult struct {
	HasGalaxy bool                `json:"hasGalaxy"`
	Snapshot  *AIGalaxySnapshot   `json:"snapshot,omitempty"`
	Scopes    []AIGalaxyScopeMeta `json:"scopes"`
}

type AIGalaxyGroupDraft struct {
	ID        string   `json:"id"`
	Title     string   `json:"title"`
	RoleLabel string   `json:"roleLabel,omitempty"`
	Summary   string   `json:"summary,omitempty"`
	MemberIDs []string `json:"memberIds"`
}

type AIGalaxyCommitInput struct {
	WorkspaceID     string                `json:"workspaceId"`
	BranchID        string                `json:"branchId"`
	ModelUsed       string                `json:"modelUsed"`
	OverviewSummary string                `json:"overviewSummary,omitempty"`
	AnalyzedFiles   int                   `json:"analyzedFiles"`
	CachedFiles     int                   `json:"cachedFiles"`
	BinaryFiles     int                   `json:"binaryFiles"`
	Galaxies        []AIGalaxyGroupDraft  `json:"galaxies"`
	Cards           map[string]AIFileCard `json:"cards,omitempty"` // keyed by nodeId
	NodeUpdates     []NodeProposalDraft   `json:"nodeUpdates,omitempty"`
	Edges           []EdgeProposalDraft   `json:"edges,omitempty"`
}

// --- Persistent Storage Helpers on OverlayStore ---

func (s *OverlayStore) aiCardsCachePath() string {
	return filepath.Join(s.dataDir, "ai-cards-cache.json")
}

func (s *OverlayStore) aiGalaxyPath(wsID string) string {
	return filepath.Join(s.dataDir, wsID+".aigalaxy.json")
}

func (s *OverlayStore) LoadAICardsCache() map[string]AIFileCard {
	s.mu.RLock()
	defer s.mu.RUnlock()

	raw, err := os.ReadFile(s.aiCardsCachePath())
	if err != nil {
		return make(map[string]AIFileCard)
	}
	var cf aiCardsCacheFile
	if err := json.Unmarshal(raw, &cf); err != nil || cf.Cards == nil || cf.Version < aiCardsCacheVersion {
		return make(map[string]AIFileCard)
	}
	return cf.Cards
}

func (s *OverlayStore) SaveAICards(cards []AIFileCard) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	existing := make(map[string]AIFileCard)
	if raw, err := os.ReadFile(s.aiCardsCachePath()); err == nil {
		var cf aiCardsCacheFile
		if json.Unmarshal(raw, &cf) == nil && cf.Cards != nil && cf.Version >= aiCardsCacheVersion {
			existing = cf.Cards
		}
	}

	now := time.Now().Unix()
	saved := 0
	for _, c := range cards {
		if strings.TrimSpace(c.ContentHash) == "" {
			continue
		}
		if c.UpdatedAtUnix == 0 {
			c.UpdatedAtUnix = now
		}
		existing[c.ContentHash] = c
		saved++
	}

	payload, err := json.Marshal(aiCardsCacheFile{Version: aiCardsCacheVersion, Cards: existing})
	if err != nil {
		return 0, err
	}
	target := s.aiCardsCachePath()
	tmp := target + ".tmp"
	if err := os.WriteFile(tmp, payload, 0o600); err != nil {
		return 0, err
	}
	return saved, os.Rename(tmp, target)
}

func (s *OverlayStore) LoadAIGalaxyBundle(wsID string) *AIGalaxyBundle {
	s.mu.RLock()
	defer s.mu.RUnlock()

	bundle := &AIGalaxyBundle{
		WorkspaceID: wsID,
		ByScope:     make(map[string]*AIGalaxySnapshot),
	}
	raw, err := os.ReadFile(s.aiGalaxyPath(wsID))
	if err != nil {
		return bundle
	}
	if err := json.Unmarshal(raw, bundle); err != nil {
		return &AIGalaxyBundle{WorkspaceID: wsID, ByScope: make(map[string]*AIGalaxySnapshot)}
	}
	if bundle.ByScope == nil {
		bundle.ByScope = make(map[string]*AIGalaxySnapshot)
	}
	return bundle
}

func (s *OverlayStore) SaveAIGalaxyBundle(bundle *AIGalaxyBundle) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	bundle.UpdatedAtUnix = time.Now().Unix()
	payload, err := json.Marshal(bundle)
	if err != nil {
		return err
	}
	target := s.aiGalaxyPath(bundle.WorkspaceID)
	tmp := target + ".tmp"
	if err := os.WriteFile(tmp, payload, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, target)
}

// --- Engine Methods for Parallel AI Galaxy ---

func (e *Engine) GetAIGalaxy(workspaceID, scopeBranchID string) (*AIGalaxyGetResult, error) {
	bundle := e.store.LoadAIGalaxyBundle(workspaceID)
	scopes := make([]AIGalaxyScopeMeta, 0, len(bundle.ByScope))
	for _, snap := range bundle.ByScope {
		if snap == nil {
			continue
		}
		scopes = append(scopes, AIGalaxyScopeMeta{
			ScopeBranchID:   snap.ScopeBranchID,
			ScopeName:       snap.ScopeName,
			ScopeRelPath:    snap.ScopeRelPath,
			GeneratedAtUnix: snap.GeneratedAtUnix,
			ModelUsed:       snap.ModelUsed,
			GalaxyCount:     snap.GalaxyCount,
			TotalFiles:      snap.Stats.TotalFiles,
		})
	}
	sort.Slice(scopes, func(i, j int) bool {
		return scopes[i].GeneratedAtUnix > scopes[j].GeneratedAtUnix
	})

	var selected *AIGalaxySnapshot
	if scopeBranchID != "" {
		selected = bundle.ByScope[scopeBranchID]
	}
	if selected == nil && bundle.ActiveScopeID != "" {
		selected = bundle.ByScope[bundle.ActiveScopeID]
	}
	if selected == nil && len(scopes) > 0 {
		selected = bundle.ByScope[scopes[0].ScopeBranchID]
	}

	return &AIGalaxyGetResult{
		HasGalaxy: selected != nil,
		Snapshot:  selected,
		Scopes:    scopes,
	}, nil
}

// countSubtreeFiles counts all non-hidden, non-duplicate files under dirID (for reporting AI-ignored skipped counts).
func countSubtreeFiles(childrenOf map[string][]StarNode, dirID string) int {
	count := 0
	q := []string{dirID}
	vis := map[string]bool{dirID: true}
	for len(q) > 0 {
		cur := q[0]
		q = q[1:]
		for _, ch := range childrenOf[cur] {
			if ch.Hidden {
				continue
			}
			if ch.Kind == KindDirectory {
				if !vis[ch.ID] {
					vis[ch.ID] = true
					q = append(q, ch.ID)
				}
			} else if ch.Kind == KindFile && ch.DuplicateOf == "" {
				count++
			}
		}
	}
	return count
}

// collectScopeFiles collects all non-hidden, non-duplicate, non-AIIgnored file nodes under branchID recursively.
func collectScopeFiles(snap *StarMapSnapshot, branchID string) (StarNode, []StarNode, map[string]StarNode, int, []string, error) {
	if snap == nil {
		return StarNode{}, nil, nil, 0, nil, fmt.Errorf("workspace snapshot not loaded")
	}
	if branchID == "" {
		branchID = "root"
	}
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
		return StarNode{}, nil, nil, 0, nil, fmt.Errorf("branch not found: %s", branchID)
	}

	if branchNode.AIIgnored {
		skipped := countSubtreeFiles(childrenOf, branchID)
		return branchNode, nil, nodeMap, skipped, []string{branchNode.RelPath}, nil
	}

	var files []StarNode
	ignoredFiles := 0
	var ignoredPaths []string
	queue := []string{branchID}
	visited := map[string]bool{branchID: true}
	for len(queue) > 0 {
		cur := queue[0]
		queue = queue[1:]
		for _, ch := range childrenOf[cur] {
			if ch.Hidden {
				continue
			}
			if ch.AIIgnored {
				if ch.Kind == KindDirectory {
					ignoredFiles += countSubtreeFiles(childrenOf, ch.ID)
				} else if ch.Kind == KindFile && ch.DuplicateOf == "" {
					ignoredFiles++
				}
				if len(ignoredPaths) < 12 {
					ignoredPaths = append(ignoredPaths, ch.RelPath)
				}
				continue
			}
			if ch.Kind == KindDirectory {
				if !visited[ch.ID] {
					visited[ch.ID] = true
					queue = append(queue, ch.ID)
				}
			} else if ch.Kind == KindFile {
				if ch.DuplicateOf != "" {
					continue
				}
				files = append(files, ch)
			}
		}
	}

	sort.Slice(files, func(i, j int) bool {
		if files[i].GravityScore != files[j].GravityScore {
			return files[i].GravityScore > files[j].GravityScore
		}
		return files[i].ModTimeUnix > files[j].ModTimeUnix
	})
	return branchNode, files, nodeMap, ignoredFiles, ignoredPaths, nil
}

// PrepareAIGalaxy inspects all files in branchID, checks content-hash card cache,
// applies Green/Yellow/Red gating, and (when includeDigests=true and not red) extracts real deep digests.
func (e *Engine) PrepareAIGalaxy(workspaceID, branchID string, includeDigests bool) (*AIGalaxyPlan, error) {
	st, err := e.GetState(workspaceID)
	if err != nil {
		return nil, err
	}
	branchNode, files, nodeMap, ignoredFiles, ignoredPaths, err := collectScopeFiles(st.Snapshot, branchID)
	if err != nil {
		return nil, err
	}

	cardsCache := e.store.LoadAICardsCache()
	now := time.Now()

	// Build hard link hints for files in scope
	scopeIDs := make(map[string]bool, len(files))
	for _, f := range files {
		scopeIDs[f.ID] = true
	}
	hardHints := make(map[string][]string)
	for _, ed := range st.Snapshot.Edges {
		if !ed.Hard || !scopeIDs[ed.SourceID] || !scopeIDs[ed.TargetID] {
			continue
		}
		if dst, ok := nodeMap[ed.TargetID]; ok {
			if len(hardHints[ed.SourceID]) < 4 {
				hardHints[ed.SourceID] = append(hardHints[ed.SourceID], fmt.Sprintf("%s->%s", ed.Kind, dst.Name))
			}
		}
	}

	plan := &AIGalaxyPlan{
		WorkspaceID:   workspaceID,
		BranchID:      branchNode.ID,
		BranchName:    branchNode.Name,
		BranchRelPath: branchNode.RelPath,
		TotalFiles:    len(files),
		IgnoredFiles:  ignoredFiles,
		IgnoredPaths:  ignoredPaths,
		CachedCards:   make(map[string]AIFileCard),
	}

	type pendingFile struct {
		node     StarNode
		days     int
		largeDoc bool
		links    []string
	}
	var uncachedReadable []pendingFile

	for _, f := range files {
		ext := strings.ToLower(f.Extension)
		days := int(math.Max(0, now.Sub(time.Unix(f.ModTimeUnix, 0)).Hours()/24))
		links := hardHints[f.ID]

		readable := isReadableDocExt(ext)
		if readable && !isStructuredDocumentExt(ext) && f.Size > maxLargeDocSize {
			readable = false
		}
		if readable && (ext == ".docx" || ext == ".pptx" || ext == ".xlsx") && f.Size > maxOfficeSizeBytes {
			readable = false
		}
		largeDoc := (ext == ".pdf" && f.Size > maxPDFReadBytes) || (readable && f.Size > maxTextReadBytes)
		if largeDoc {
			plan.LargeDocFiles++
		}

		stub := AIGalaxyFileStub{
			ID:            f.ID,
			ContentHash:   f.ContentHash,
			Name:          f.Name,
			RelPath:       f.RelPath,
			Extension:     ext,
			SizeKB:        (f.Size + 1023) / 1024,
			ModDaysAgo:    days,
			BinaryOrMedia: !readable,
			LargeDoc:      largeDoc,
			LocalRoleHint: f.StarRole,
			HintReason:    f.RoleReason,
			GravityScore:  f.GravityScore,
			HardLinks:     links,
		}
		if includeDigests {
			plan.AllFileStubs = append(plan.AllFileStubs, stub)
		}

		if !readable {
			plan.BinaryFiles++
			continue
		}
		plan.ReadableFiles++

		if f.ContentHash != "" {
			if card, ok := cardsCache[f.ContentHash]; ok && card.Summary != "" && card.SubjectDomain != "" {
				plan.CachedFiles++
				if includeDigests {
					plan.CachedCards[f.ID] = card
				}
				continue
			}
		}
		uncachedReadable = append(uncachedReadable, pendingFile{
			node:     f,
			days:     days,
			largeDoc: largeDoc,
			links:    links,
		})
	}

	plan.NeedAnalyzeFiles = len(uncachedReadable)
	if plan.NeedAnalyzeFiles > 0 {
		plan.EstimatedBatches = (plan.NeedAnalyzeFiles + aiMapBatchSize - 1) / aiMapBatchSize
	}

	// Green / Yellow / Red gating
	switch {
	case branchNode.AIIgnored:
		plan.Tier = "red"
		plan.TierMessage = "当前目录已标记为「AI 忽略」，如需为它生成 AI 星系请先取消忽略标志。"
	case plan.TotalFiles == 0:
		plan.Tier = "red"
		if plan.IgnoredFiles > 0 {
			plan.TierMessage = fmt.Sprintf("当前目录下所有 %d 个文件均已被标记为「AI 忽略」，无可分析文件。", plan.IgnoredFiles)
		} else {
			plan.TierMessage = "当前目录下没有可分析的文件"
		}
	case plan.NeedAnalyzeFiles > aiGalaxyYellowMax || plan.TotalFiles > aiGalaxyHardCap:
		plan.Tier = "red"
		plan.TierMessage = fmt.Sprintf("当前目录含 %d 个文件（待精读 %d 个），超出单张语义星系图上限（≤%d）。请先双击进入具体知识库或子项目目录后再生成。", plan.TotalFiles, plan.NeedAnalyzeFiles, aiGalaxyYellowMax)
	case plan.NeedAnalyzeFiles > aiGalaxyGreenMax:
		plan.Tier = "yellow"
		plan.TierMessage = fmt.Sprintf("待精读 %d 个文档（约 %d 批），将消耗较多 Token 与等待时间；你可以继续全量精析，或先进入子目录缩小范围。", plan.NeedAnalyzeFiles, plan.EstimatedBatches)
	case plan.NeedAnalyzeFiles == 0 && plan.CachedFiles > 0:
		plan.Tier = "green"
		plan.TierMessage = fmt.Sprintf("全部 %d 个文档已命中本地语义缓存（0 重复读取），本次直接重塑星系与联系网。", plan.CachedFiles)
	default:
		plan.Tier = "green"
		plan.TierMessage = fmt.Sprintf("将精读 %d 个文档（已缓存复用 %d 个），预计分 %d 批完成语义理解并重绘独立星系图。", plan.NeedAnalyzeFiles, plan.CachedFiles, max(1, plan.EstimatedBatches))
	}

	// Only extract deep body digests when actually starting the build (not during pre-flight modal)
	if includeDigests && plan.Tier != "red" {
		digests := make([]AIGalaxyFileDigest, 0, len(uncachedReadable))
		for _, pf := range uncachedReadable {
			absPath := pf.node.AbsPath
			if absPath == "" {
				absPath = filepath.Join(st.Snapshot.RootPath, filepath.FromSlash(pf.node.RelPath))
			}
			dd := extractDeepDigest(absPath, strings.ToLower(pf.node.Extension), pf.node.Size)
			if !dd.Readable || strings.TrimSpace(dd.Text) == "" {
				// Fallback to cached snapshot excerpt/outline if disk file wasn't deeply readable (e.g. scanned PDF)
				fallbackText := strings.TrimSpace(pf.node.Excerpt)
				if fallbackText == "" {
					fallbackText = fmt.Sprintf("[未能提取正文文本，请结合路径 %s 与扩展名 %s 推断用途]", pf.node.RelPath, pf.node.Extension)
				}
				var outs []string
				for _, oi := range pf.node.Outline {
					outs = append(outs, oi.Title)
				}
				digests = append(digests, AIGalaxyFileDigest{
					ID:          pf.node.ID,
					ContentHash: pf.node.ContentHash,
					Name:        pf.node.Name,
					RelPath:     pf.node.RelPath,
					Extension:   pf.node.Extension,
					SizeKB:      (pf.node.Size + 1023) / 1024,
					ModDaysAgo:  pf.days,
					LargeDoc:    pf.largeDoc || dd.LargeDoc,
					Outlines:    outs,
					Digest:      truncateRunes(fallbackText, maxDeepDigestRunes),
					HardLinks:   pf.links,
				})
				continue
			}
			digests = append(digests, AIGalaxyFileDigest{
				ID:          pf.node.ID,
				ContentHash: pf.node.ContentHash,
				Name:        pf.node.Name,
				RelPath:     pf.node.RelPath,
				Extension:   pf.node.Extension,
				SizeKB:      (pf.node.Size + 1023) / 1024,
				ModDaysAgo:  pf.days,
				LargeDoc:    pf.largeDoc || dd.LargeDoc,
				Outlines:    dd.Outlines,
				Digest:      dd.Text,
				HardLinks:   pf.links,
			})
		}
		plan.ItemsToAnalyze = digests
	}

	return plan, nil
}

// CommitAIGalaxy assembles a complete, parallel AIGalaxySnapshot where physical folders
// are completely replaced by AI-synthesized thematic galaxies, while preserving real RelPath/AbsPath.
func (e *Engine) CommitAIGalaxy(input AIGalaxyCommitInput) (*AIGalaxySnapshot, error) {
	st, err := e.GetState(input.WorkspaceID)
	if err != nil {
		return nil, err
	}
	branchNode, files, _, _, _, err := collectScopeFiles(st.Snapshot, input.BranchID)
	if err != nil {
		return nil, err
	}

	now := time.Now().Unix()
	fileByID := make(map[string]StarNode, len(files))
	for _, f := range files {
		fileByID[f.ID] = f
	}

	// Build lookup of node updates from Stage-3 (Reduce-2)
	updByID := make(map[string]NodeProposalDraft, len(input.NodeUpdates))
	for _, u := range input.NodeUpdates {
		if u.ID != "" {
			updByID[u.ID] = u
		}
	}

	// Build semantic galaxies & guarantee every file in scope gets assigned to exactly one galaxy
	assigned := make(map[string]string, len(files)) // fileID -> galaxyID
	var galaxies []AIGalaxyGroupDraft
	for i, g := range input.Galaxies {
		title := strings.TrimSpace(g.Title)
		if title == "" {
			continue
		}
		galID := fmt.Sprintf("gal_%d", i+1)
		var validMembers []string
		for _, mid := range g.MemberIDs {
			if _, ok := fileByID[mid]; !ok {
				continue
			}
			if _, already := assigned[mid]; already {
				continue
			}
			assigned[mid] = galID
			validMembers = append(validMembers, mid)
		}
		if len(validMembers) == 0 {
			continue
		}
		galaxies = append(galaxies, AIGalaxyGroupDraft{
			ID:        galID,
			Title:     truncateRunes(title, 28),
			RoleLabel: truncateRunes(strings.TrimSpace(g.RoleLabel), 14),
			Summary:   truncateRunes(strings.TrimSpace(g.Summary), 70),
			MemberIDs: validMembers,
		})
	}

	// Collect any unassigned files into a clean catch-all galaxy so zero files are lost
	var orphans []string
	for _, f := range files {
		if _, ok := assigned[f.ID]; !ok {
			orphans = append(orphans, f.ID)
		}
	}
	if len(orphans) > 0 {
		miscID := fmt.Sprintf("gal_%d", len(galaxies)+1)
		for _, oid := range orphans {
			assigned[oid] = miscID
		}
		galaxies = append(galaxies, AIGalaxyGroupDraft{
			ID:        miscID,
			Title:     "其他与辅助资料",
			RoleLabel: "辅助资料",
			Summary:   "其余未归入主线主题的零散或辅助文件",
			MemberIDs: orphans,
		})
	}

	nodes := make([]StarNode, 0, 1+len(galaxies)+len(files))
	// Root of the parallel AI Galaxy
	nodes = append(nodes, StarNode{
		ID:           "root",
		ParentID:     "",
		Kind:         KindDirectory,
		Name:         branchNode.Name,
		DisplayTitle: branchNode.Name + " · AI 星系",
		RoleLabel:    "AI 认知星系",
		Summary:      truncateRunes(input.OverviewSummary, 90),
		RelPath:      branchNode.RelPath,
		AbsPath:      branchNode.AbsPath,
		Depth:        0,
		ModTimeUnix:  now,
		Heat:         0.9,
		GravityScore: 1.0,
		StarRole:     RoleNormal,
		Sector:       "AI 星系",
		PinState:     PinAIDraft,
		Revealed:     true,
		FileCount:    len(files),
	})

	// Semantic Galaxy nodes (top-level directories of the parallel star map)
	for _, g := range galaxies {
		nodes = append(nodes, StarNode{
			ID:           g.ID,
			ParentID:     "root",
			Kind:         KindDirectory,
			Name:         g.Title,
			DisplayTitle: g.Title,
			RoleLabel:    g.RoleLabel,
			Summary:      g.Summary,
			RelPath:      g.Title,
			AbsPath:      branchNode.AbsPath,
			Depth:        1,
			ModTimeUnix:  now,
			Heat:         0.78,
			GravityScore: 0.72,
			StarRole:     RoleNormal,
			Sector:       g.Title,
			PinState:     PinAIDraft,
			Revealed:     true,
			FileCount:    len(g.MemberIDs),
		})
	}

	// Reorganized file nodes under their AI semantic galaxy (preserving real RelPath & AbsPath!)
	cardsCache := e.store.LoadAICardsCache()
	coreIDs := make([]string, 0)
	wasteIDs := make([]string, 0)

	galTitleByID := make(map[string]string, len(galaxies))
	for _, g := range galaxies {
		galTitleByID[g.ID] = g.Title
	}

	for _, orig := range files {
		galID := assigned[orig.ID]
		n := orig
		n.ParentID = galID
		n.VirtualParent = ""
		n.Depth = 2
		n.Sector = galTitleByID[galID]
		n.Revealed = true
		n.PinState = PinAIDraft
		// Start clean from AI judgment rather than leaking stale physical-scan heuristic labels/roles
		n.StarRole = RoleNormal
		n.RoleReason = ""

		// Apply Stage-1 AI card (from input or cache)
		card, hasCard := input.Cards[orig.ID]
		if !hasCard && orig.ContentHash != "" {
			card, hasCard = cardsCache[orig.ContentHash]
		}
		if hasCard {
			if card.DisplayTitle != "" {
				n.DisplayTitle = truncateRunes(card.DisplayTitle, 34)
			}
			roleLbl := strings.TrimSpace(card.ArtifactType)
			if roleLbl == "" {
				roleLbl = strings.TrimSpace(card.RoleLabel)
			}
			if roleLbl != "" {
				n.RoleLabel = truncateRunes(roleLbl, 14)
			}
			if card.Summary != "" {
				n.Summary = truncateRunes(card.Summary, 80)
			}
			if card.Maturity == "draft_or_old" {
				n.StarRole = RoleWaste
				n.RoleReason = "AI 语义研判为过时草稿或历史旧版"
			}
		}

		// Apply Stage-3 per-galaxy refinement (core / waste / title / reason)
		if upd, ok := updByID[orig.ID]; ok {
			if upd.DisplayTitle != "" {
				n.DisplayTitle = truncateRunes(upd.DisplayTitle, 34)
			}
			if upd.RoleLabel != "" {
				n.RoleLabel = truncateRunes(upd.RoleLabel, 14)
			}
			if upd.Summary != "" {
				n.Summary = truncateRunes(upd.Summary, 80)
			}
			if upd.StarRole == RoleCore || upd.StarRole == RoleNormal || upd.StarRole == RoleWaste {
				n.StarRole = upd.StarRole
			}
			if upd.RoleReason != "" {
				n.RoleReason = truncateRunes(upd.RoleReason, 80)
			}
		}

		// Preserve user manual pins from physical overlay if they explicitly pinned this file
		if rec, ok := st.Overlay.Records[orig.ID]; ok && rec != nil && rec.PinState == PinPinned {
			n.PinState = PinPinned
			if rec.DisplayTitle != "" {
				n.DisplayTitle = rec.DisplayTitle
			}
			if rec.Note != "" {
				n.Note = rec.Note
			}
			if rec.StarRole != "" {
				n.StarRole = rec.StarRole
				if rec.RoleReason != "" {
					n.RoleReason = rec.RoleReason
				}
			}
		}

		if n.StarRole == RoleCore {
			coreIDs = append(coreIDs, n.ID)
		} else if n.StarRole == RoleWaste {
			wasteIDs = append(wasteIDs, n.ID)
		}
		nodes = append(nodes, n)
	}

	// Merge AI semantic edges + preserved local hard references inside scope
	edges := make([]StarEdge, 0, len(input.Edges)+16)
	seenEdge := make(map[string]bool)

	// Add AI semantic edges FIRST (higher priority semantic labels & reasons)
	for _, ed := range input.Edges {
		if ed.SourceID == "" || ed.TargetID == "" || ed.SourceID == ed.TargetID {
			continue
		}
		if _, ok1 := fileByID[ed.SourceID]; !ok1 {
			continue
		}
		if _, ok2 := fileByID[ed.TargetID]; !ok2 {
			continue
		}
		kind := ed.Kind
		if kind == "" {
			kind = EdgeInputFor
		}
		k := fmt.Sprintf("%s->%s", ed.SourceID, ed.TargetID)
		if seenEdge[k] {
			continue
		}
		seenEdge[k] = true
		label := strings.TrimSpace(ed.Label)
		if label == "" {
			label = "关联"
		}
		conf := ed.Confidence
		if conf <= 0 {
			conf = 0.82
		}
		edges = append(edges, StarEdge{
			ID:         fmt.Sprintf("aie_%x", fnv64a(k+"|"+string(kind))),
			SourceID:   ed.SourceID,
			TargetID:   ed.TargetID,
			Kind:       kind,
			Label:      truncateRunes(label, 12),
			Reason:     truncateRunes(ed.Reason, 80),
			Confidence: conf,
			Hard:       false,
			PinState:   PinAIDraft,
		})
	}

	// Preserve deterministic hard edges between files in scope if not already covered by AI
	hardCount := 0
	for _, ed := range st.Snapshot.Edges {
		if !ed.Hard {
			continue
		}
		if _, ok1 := fileByID[ed.SourceID]; !ok1 {
			continue
		}
		if _, ok2 := fileByID[ed.TargetID]; !ok2 {
			continue
		}
		k := fmt.Sprintf("%s->%s", ed.SourceID, ed.TargetID)
		if seenEdge[k] {
			continue
		}
		seenEdge[k] = true
		hardCount++
		edges = append(edges, ed)
	}

	snap := &AIGalaxySnapshot{
		WorkspaceID:   input.WorkspaceID,
		RootPath:      st.Snapshot.RootPath,
		RootName:      branchNode.Name,
		ScannedAtUnix: now,
		ScanMS:        0,
		Stats: WorkspaceStats{
			TotalFiles:    len(files),
			TotalDirs:     len(galaxies),
			CoreCount:     len(coreIDs),
			WasteCount:    len(wasteIDs),
			HardEdgeCount: hardCount,
			RevealedCount: len(nodes),
		},
		CoreNodeIDs:     coreIDs,
		WasteNodeIDs:    wasteIDs,
		Nodes:           nodes,
		Edges:           edges,
		ScopeBranchID:   branchNode.ID,
		ScopeName:       branchNode.Name,
		ScopeRelPath:    branchNode.RelPath,
		GeneratedAtUnix: now,
		ModelUsed:       input.ModelUsed,
		OverviewSummary: truncateRunes(input.OverviewSummary, 100),
		AnalyzedFiles:   input.AnalyzedFiles,
		CachedFiles:     input.CachedFiles,
		BinaryFiles:     input.BinaryFiles,
		GalaxyCount:     len(galaxies),
	}

	bundle := e.store.LoadAIGalaxyBundle(input.WorkspaceID)
	bundle.ActiveScopeID = branchNode.ID
	bundle.ByScope[branchNode.ID] = snap
	if err := e.store.SaveAIGalaxyBundle(bundle); err != nil {
		return nil, err
	}

	return snap, nil
}
