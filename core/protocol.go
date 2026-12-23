package main

import "encoding/json"

const (
	ProtocolVersion = 1
	ServiceName     = "tianshu_core"
)

// NDJSON RPC envelope (aligned with DSH plugin subprocess protocol)
type RPCRequest struct {
	ID     string          `json:"id"`
	Method string          `json:"method"`
	Params json.RawMessage `json:"params,omitempty"`
}

type RPCError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

type RPCResponse struct {
	ID     string    `json:"id,omitempty"`
	Result any       `json:"result,omitempty"`
	Error  *RPCError `json:"error,omitempty"`
}

// RPCNotification is pushed proactively from Go Core -> Host (e.g. scan progress).
type RPCNotification struct {
	Method string `json:"method"`
	Params any    `json:"params,omitempty"`
}

// ScanProgress reports live progress while scanning and analyzing a workspace.
type ScanProgress struct {
	RequestID    string `json:"requestId,omitempty"`
	Phase        string `json:"phase"`        // scanning | analyzing | ranking | done
	Percent      int    `json:"percent"`      // 0..100
	ScannedFiles int    `json:"scannedFiles"`
	ScannedDirs  int    `json:"scannedDirs"`
	CurrentPath  string `json:"currentPath,omitempty"`
	Message      string `json:"message"`
}

// NodeKind classifies nodes in the StarMap graph.
type NodeKind string

const (
	KindDirectory    NodeKind = "directory"
	KindFile         NodeKind = "file"
	KindVirtualGroup NodeKind = "virtual_group"
)

// PinState separates AI pencil drafts from user-pinned ink state.
type PinState string

const (
	PinNone    PinState = "none"
	PinAIDraft PinState = "ai_draft"
	PinPinned  PinState = "pinned"
)

// StarRole encodes the 4 essential value pillars:
// core (恒星), normal (行星/星团), waste (外围废稿残骸), fog (未显影深空).
type StarRole string

const (
	RoleCore   StarRole = "core"
	RoleNormal StarRole = "normal"
	RoleWaste  StarRole = "waste"
)

// EdgeKind classifies relationships between nodes ("各部分的关系").
type EdgeKind string

const (
	EdgeEvolution  EdgeKind = "evolution"  // A -> B (old -> new)
	EdgeReference  EdgeKind = "reference"  // A cites/imports B
	EdgeInputFor   EdgeKind = "input_for"  // A feeds into B (semantic)
	EdgeCompanion  EdgeKind = "companion"  // A pairs with B (docs <-> src)
	EdgeSimilar    EdgeKind = "similar"    // local TF-IDF / MinHash similarity
)

// OutlineItem represents an internal heading/section extracted from a document.
type OutlineItem struct {
	Level int    `json:"level"`
	Title string `json:"title"`
}

// VersionMember represents an older file folded inside a version capsule.
type VersionMember struct {
	NodeID      string  `json:"nodeId"`
	Name        string  `json:"name"`
	RelPath     string  `json:"relPath"`
	ModTimeUnix int64   `json:"modTimeUnix"`
	Size        int64   `json:"size"`
	Similarity  float64 `json:"similarity"`
	Reason      string  `json:"reason"`
}

// StarNode is the unified node payload returned to the StarMap canvas.
type StarNode struct {
	ID            string          `json:"id"`
	ParentID      string          `json:"parentId"`
	VirtualParent string          `json:"virtualParent,omitempty"`
	Kind          NodeKind        `json:"kind"`
	Name          string          `json:"name"`
	DisplayTitle  string          `json:"displayTitle,omitempty"`
	RoleLabel     string          `json:"roleLabel,omitempty"` // e.g. 核心交付 / 过程纪要 / 外部参考 / 历史归档
	Summary       string          `json:"summary,omitempty"`
	Note          string          `json:"note,omitempty"`
	Evidence      string          `json:"evidence,omitempty"`
	RelPath       string          `json:"relPath"`
	AbsPath       string          `json:"absPath"`
	Extension     string          `json:"extension,omitempty"`
	Depth         int             `json:"depth"`
	Size          int64           `json:"size"`
	ModTimeUnix   int64           `json:"modTimeUnix"`
	Heat          float64         `json:"heat"`          // 0.0 (cold) .. 1.0 (hot recent)
	GravityScore  float64         `json:"gravityScore"`  // PageRank + evolution-end + signal
	StarRole      StarRole        `json:"starRole"`      // core | normal | waste
	RoleReason    string          `json:"roleReason,omitempty"`
	Sector        string          `json:"sector,omitempty"` // nebula cluster grouping ("装了什么")
	PinState      PinState        `json:"pinState"`         // none | ai_draft | pinned
	Revealed      bool            `json:"revealed"`      // fog-of-war cleared?
	Hidden        bool            `json:"hidden"`        // user hidden noise
	AIIgnored     bool            `json:"aiIgnored,omitempty"` // excluded from AI Galaxy generation only
	FileCount     int             `json:"fileCount,omitempty"`
	Outline       []OutlineItem   `json:"outline,omitempty"`
	Excerpt       string          `json:"excerpt,omitempty"`
	VersionCount  int             `json:"versionCount,omitempty"`
	Versions      []VersionMember `json:"versions,omitempty"`
	DuplicateOf   string          `json:"duplicateOf,omitempty"`
	ContentHash   string          `json:"contentHash,omitempty"`
}

// StarEdge represents a directed/undirected relationship line ("星座引力线").
type StarEdge struct {
	ID         string   `json:"id"`
	SourceID   string   `json:"sourceId"`
	TargetID   string   `json:"targetId"`
	Kind       EdgeKind `json:"kind"`
	Label      string   `json:"label"`
	Reason     string   `json:"reason"`
	Confidence float64  `json:"confidence"` // 0..1
	Hard       bool     `json:"hard"`       // true = deterministic Go Core; false = LLM semantic
	PinState   PinState `json:"pinState"`
}

// StarMapSnapshot is the complete workspace view sent to the frontend.
type StarMapSnapshot struct {
	WorkspaceID   string         `json:"workspaceId"`
	RootPath      string         `json:"rootPath"`
	RootName      string         `json:"rootName"`
	ScannedAtUnix int64          `json:"scannedAtUnix"`
	ScanMS        int64          `json:"scanMs"`
	Stats         WorkspaceStats `json:"stats"`
	CoreNodeIDs   []string       `json:"coreNodeIds"`
	WasteNodeIDs  []string       `json:"wasteNodeIds"`
	Nodes         []StarNode     `json:"nodes"`
	Edges         []StarEdge     `json:"edges"`
}

type WorkspaceStats struct {
	TotalFiles      int `json:"totalFiles"`
	TotalDirs       int `json:"totalDirs"`
	CoreCount       int `json:"coreCount"`
	WasteCount      int `json:"wasteCount"`
	DuplicateCount  int `json:"duplicateCount"`
	CapsuleCount    int `json:"capsuleCount"`
	HardEdgeCount   int `json:"hardEdgeCount"`
	RevealedCount   int `json:"revealedCount"`
	PinnedCount     int `json:"pinnedCount"`
	SkippedCount    int `json:"skippedCount"`
}

// BranchBriefItem is a token-budgeted summary item sent to DSH ctx.llm.
type BranchBriefItem struct {
	ID            string   `json:"id"`
	Kind          NodeKind `json:"kind"`
	Name          string   `json:"name"`
	RelPath       string   `json:"relPath"`
	Extension     string   `json:"ext,omitempty"`
	ModDaysAgo    int      `json:"daysAgo"`
	SizeKB        int64    `json:"sizeKb"`
	GravityScore  float64  `json:"gravity"`
	LocalRoleHint StarRole `json:"localHint"`
	HintReason    string   `json:"hintReason,omitempty"`
	VersionCount  int      `json:"versions,omitempty"`
	Outlines      []string `json:"outlines,omitempty"`
	Excerpt       string   `json:"excerpt,omitempty"`
	HardLinks     []string `json:"hardLinks,omitempty"`
	ClusterHint   string   `json:"clusterHint,omitempty"`
	Cached        bool     `json:"cached,omitempty"`
}

// BranchBriefPayload is the strictly budgeted prompt payload (<= maxTokens).
type BranchBriefPayload struct {
	WorkspaceID     string            `json:"workspaceId"`
	BranchID        string            `json:"branchId"`
	BranchName      string            `json:"branchName"`
	BranchRelPath   string            `json:"branchRelPath"`
	TotalCandidates int               `json:"totalCandidates"`
	IncludedCount   int               `json:"includedCount"`
	Truncated       bool              `json:"truncated"`
	EstimatedTokens int               `json:"estimatedTokens"`
	TokenBudget     int               `json:"tokenBudget"`
	Items           []BranchBriefItem `json:"items"`
	ExistingPinned  []string          `json:"existingPinned,omitempty"`
}

// RevealProposal is the structured JSON produced by DSH ctx.llm and written into OverlayStore.
type RevealProposal struct {
	WorkspaceID   string                `json:"workspaceId"`
	BranchID      string                `json:"branchId"`
	BranchSummary string                `json:"branchSummary,omitempty"`
	BranchRole    string                `json:"branchRole,omitempty"`
	VirtualGroups []VirtualGroupDraft   `json:"virtualGroups,omitempty"`
	NodeUpdates   []NodeProposalDraft   `json:"nodeUpdates,omitempty"`
	Edges         []EdgeProposalDraft   `json:"edges,omitempty"`
	ModelUsed     string                `json:"modelUsed,omitempty"`
}

type VirtualGroupDraft struct {
	ID        string   `json:"id"`
	Title     string   `json:"title"`
	RoleLabel string   `json:"roleLabel,omitempty"`
	Summary   string   `json:"summary,omitempty"`
	MemberIDs []string `json:"memberIds"`
}

type NodeProposalDraft struct {
	ID           string   `json:"id"`
	DisplayTitle string   `json:"displayTitle,omitempty"`
	RoleLabel    string   `json:"roleLabel,omitempty"`
	Summary      string   `json:"summary,omitempty"`
	Evidence     string   `json:"evidence,omitempty"`
	StarRole     StarRole `json:"starRole,omitempty"`
	RoleReason   string   `json:"roleReason,omitempty"`
}

type EdgeProposalDraft struct {
	SourceID   string   `json:"sourceId"`
	TargetID   string   `json:"targetId"`
	Kind       EdgeKind `json:"kind"`
	Label      string   `json:"label"`
	Reason     string   `json:"reason"`
	Confidence float64  `json:"confidence"`
}

// OverlayPatch updates a single node from user interactions (Pin, Rename, Note, Reassign, Reprieve waste).
type OverlayPatch struct {
	WorkspaceID   string    `json:"workspaceId"`
	NodeID        string    `json:"nodeId"`
	DisplayTitle  *string   `json:"displayTitle,omitempty"`
	RoleLabel     *string   `json:"roleLabel,omitempty"`
	Summary       *string   `json:"summary,omitempty"`
	Note          *string   `json:"note,omitempty"`
	StarRole      *StarRole `json:"starRole,omitempty"`
	RoleReason    *string   `json:"roleReason,omitempty"`
	PinState      *PinState `json:"pinState,omitempty"`
	Hidden        *bool     `json:"hidden,omitempty"`
	AIIgnored     *bool     `json:"aiIgnored,omitempty"`
	VirtualParent *string   `json:"virtualParent,omitempty"`
}

// ContextExportResult is injected into DSH chat via uiWorkspace.startSession.
type ContextExportResult struct {
	PromptText string   `json:"promptText"`
	FilePaths  []string `json:"filePaths"`
	NodeCount  int      `json:"nodeCount"`
	Mode       string   `json:"mode"` // "files" | "summary"
}
