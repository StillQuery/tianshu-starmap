package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"
)

const maxArchiveSlots = 3

// OverlayRecord holds persistent cognitive metadata for a single node.
type OverlayRecord struct {
	NodeID        string   `json:"nodeId"`
	FileID        string   `json:"fileId,omitempty"`
	RelPath       string   `json:"relPath"`
	ContentHash   string   `json:"contentHash,omitempty"`
	DisplayTitle  string   `json:"displayTitle,omitempty"`
	RoleLabel     string   `json:"roleLabel,omitempty"`
	Summary       string   `json:"summary,omitempty"`
	Note          string   `json:"note,omitempty"`
	Evidence      string   `json:"evidence,omitempty"`
	StarRole      StarRole `json:"starRole,omitempty"`
	RoleReason    string   `json:"roleReason,omitempty"`
	PinState      PinState `json:"pinState"`
	Hidden        bool     `json:"hidden"`
	AIIgnored     bool     `json:"aiIgnored,omitempty"`
	Revealed      bool     `json:"revealed"`
	VirtualParent string   `json:"virtualParent,omitempty"`
	UpdatedAtUnix int64    `json:"updatedAtUnix"`
}

type StoredVirtualGroup struct {
	ID            string   `json:"id"`
	ParentDirID   string   `json:"parentDirId"`
	Title         string   `json:"title"`
	RoleLabel     string   `json:"roleLabel,omitempty"`
	Summary       string   `json:"summary,omitempty"`
	PinState      PinState `json:"pinState"`
	UpdatedAtUnix int64    `json:"updatedAtUnix"`
}

type StoredSemanticEdge struct {
	ID            string   `json:"id"`
	SourceID      string   `json:"sourceId"`
	TargetID      string   `json:"targetId"`
	Kind          EdgeKind `json:"kind"`
	Label         string   `json:"label"`
	Reason        string   `json:"reason"`
	Confidence    float64  `json:"confidence"`
	PinState      PinState `json:"pinState"`
	UpdatedAtUnix int64    `json:"updatedAtUnix"`
}

type WorkspaceOverlay struct {
	WorkspaceID    string                        `json:"workspaceId"`
	RootPath       string                        `json:"rootPath"`
	RevealedBranch map[string]int64              `json:"revealedBranch"`
	Records        map[string]*OverlayRecord     `json:"records"`       // keyed by stable NodeID
	ByFileID       map[string]string             `json:"byFileId"`      // fileId -> NodeID (anti-drift)
	ByRelPath      map[string]string             `json:"byRelPath"`     // relPath -> NodeID
	VirtualGroups  map[string]*StoredVirtualGroup `json:"virtualGroups"`
	SemanticEdges  map[string]*StoredSemanticEdge `json:"semanticEdges"`
	UpdatedAtUnix  int64                         `json:"updatedAtUnix"`
}

// OverlayStore persists workspace overlays atomically in the global DSH data dir (zero pollution to user folders).
type OverlayStore struct {
	mu      sync.RWMutex
	dataDir string
	cache   map[string]*WorkspaceOverlay
}

func NewOverlayStore(dataDir string) (*OverlayStore, error) {
	if err := os.MkdirAll(dataDir, 0o755); err != nil {
		return nil, err
	}
	return &OverlayStore{
		dataDir: dataDir,
		cache:   make(map[string]*WorkspaceOverlay),
	}, nil
}

func workspaceIDForPath(root string) string {
	clean := filepath.Clean(root)
	sum := sha256.Sum256([]byte(clean))
	return "ws_" + hex.EncodeToString(sum[:8])
}

func newArchiveID() string {
	var b [4]byte
	_, _ = rand.Read(b[:])
	return fmt.Sprintf("arc_%d_%s", time.Now().UnixMilli(), hex.EncodeToString(b[:]))
}

func (s *OverlayStore) filePath(wsID string) string {
	return filepath.Join(s.dataDir, wsID+".overlay.json")
}

func (s *OverlayStore) snapshotPath(wsID string) string {
	return filepath.Join(s.dataDir, wsID+".snapshot.json")
}

func (s *OverlayStore) CreateArchiveOverlay(root string) *WorkspaceOverlay {
	wsID := newArchiveID()
	ov := &WorkspaceOverlay{
		WorkspaceID:    wsID,
		RootPath:       filepath.Clean(root),
		RevealedBranch: make(map[string]int64),
		Records:        make(map[string]*OverlayRecord),
		ByFileID:       make(map[string]string),
		ByRelPath:      make(map[string]string),
		VirtualGroups:  make(map[string]*StoredVirtualGroup),
		SemanticEdges:  make(map[string]*StoredSemanticEdge),
		UpdatedAtUnix:  time.Now().Unix(),
	}
	s.mu.Lock()
	s.cache[wsID] = ov
	s.mu.Unlock()
	return ov
}

func (s *OverlayStore) LoadByID(wsID, fallbackRoot string) (*WorkspaceOverlay, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if existing, ok := s.cache[wsID]; ok {
		return existing, nil
	}

	ov := &WorkspaceOverlay{
		WorkspaceID:    wsID,
		RootPath:       filepath.Clean(fallbackRoot),
		RevealedBranch: make(map[string]int64),
		Records:        make(map[string]*OverlayRecord),
		ByFileID:       make(map[string]string),
		ByRelPath:      make(map[string]string),
		VirtualGroups:  make(map[string]*StoredVirtualGroup),
		SemanticEdges:  make(map[string]*StoredSemanticEdge),
		UpdatedAtUnix:  time.Now().Unix(),
	}

	raw, err := os.ReadFile(s.filePath(wsID))
	if err == nil {
		if unmarshalErr := json.Unmarshal(raw, ov); unmarshalErr == nil {
			if ov.RevealedBranch == nil {
				ov.RevealedBranch = make(map[string]int64)
			}
			if ov.Records == nil {
				ov.Records = make(map[string]*OverlayRecord)
			}
			if ov.ByFileID == nil {
				ov.ByFileID = make(map[string]string)
			}
			if ov.ByRelPath == nil {
				ov.ByRelPath = make(map[string]string)
			}
			if ov.VirtualGroups == nil {
				ov.VirtualGroups = make(map[string]*StoredVirtualGroup)
			}
			if ov.SemanticEdges == nil {
				ov.SemanticEdges = make(map[string]*StoredSemanticEdge)
			}
		}
	}

	s.cache[wsID] = ov
	return ov, nil
}

func (s *OverlayStore) Load(root string) (*WorkspaceOverlay, error) {
	return s.LoadByID(workspaceIDForPath(root), root)
}

func (s *OverlayStore) SaveSnapshot(snap *StarMapSnapshot) error {
	if snap == nil || snap.WorkspaceID == "" {
		return nil
	}
	data, err := json.Marshal(snap)
	if err != nil {
		return err
	}
	target := s.snapshotPath(snap.WorkspaceID)
	tmp := target + ".tmp"
	if err := os.WriteFile(tmp, data, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, target)
}

func (s *OverlayStore) LoadSnapshot(wsID string) (*StarMapSnapshot, error) {
	raw, err := os.ReadFile(s.snapshotPath(wsID))
	if err != nil {
		return nil, err
	}
	var snap StarMapSnapshot
	if err := json.Unmarshal(raw, &snap); err != nil {
		return nil, err
	}
	if snap.CoreNodeIDs == nil {
		snap.CoreNodeIDs = []string{}
	}
	if snap.WasteNodeIDs == nil {
		snap.WasteNodeIDs = []string{}
	}
	if snap.Nodes == nil {
		snap.Nodes = []StarNode{}
	}
	if snap.Edges == nil {
		snap.Edges = []StarEdge{}
	}
	return &snap, nil
}

func (s *OverlayStore) DeleteArchiveFiles(wsID string) {
	s.mu.Lock()
	delete(s.cache, wsID)
	s.mu.Unlock()
	_ = os.Remove(s.filePath(wsID))
	_ = os.Remove(s.snapshotPath(wsID))
	_ = os.Remove(s.aiGalaxyPath(wsID))
}

func (s *OverlayStore) Save(ov *WorkspaceOverlay) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	ov.UpdatedAtUnix = time.Now().Unix()
	s.cache[ov.WorkspaceID] = ov

	data, err := json.MarshalIndent(ov, "", "  ")
	if err != nil {
		return err
	}
	target := s.filePath(ov.WorkspaceID)
	tmp := target + ".tmp"
	if err := os.WriteFile(tmp, data, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, target)
}

// ResolveOrCreateNodeID performs 3-level anti-drift identity matching:
// 1. OS FileID (NTFS file index on Windows; survives rename/move)
// 2. Relative path
// 3. Content hash (for files moved across volumes or copied)
func (ov *WorkspaceOverlay) ResolveOrCreateNodeID(fileID, relPath, contentHash string, isDir bool) string {
	if fileID != "" {
		if id, ok := ov.ByFileID[fileID]; ok {
			if rec, exists := ov.Records[id]; exists {
				if rec.RelPath != relPath {
					delete(ov.ByRelPath, rec.RelPath)
					rec.RelPath = relPath
					ov.ByRelPath[relPath] = id
				}
				return id
			}
		}
	}
	if id, ok := ov.ByRelPath[relPath]; ok {
		if rec, exists := ov.Records[id]; exists {
			if fileID != "" {
				rec.FileID = fileID
				ov.ByFileID[fileID] = id
			}
			return id
		}
	}
	if !isDir && contentHash != "" {
		for id, rec := range ov.Records {
			if rec.ContentHash == contentHash && rec.RelPath != relPath {
				// Only adopt if old path no longer exists on disk
				oldAbs := filepath.Join(ov.RootPath, filepath.FromSlash(rec.RelPath))
				if _, err := os.Stat(oldAbs); os.IsNotExist(err) {
					delete(ov.ByRelPath, rec.RelPath)
					rec.RelPath = relPath
					if fileID != "" {
						rec.FileID = fileID
						ov.ByFileID[fileID] = id
					}
					ov.ByRelPath[relPath] = id
					return id
				}
			}
		}
	}

	// Deterministic new ID
	prefix := "f_"
	if isDir {
		prefix = "d_"
	}
	if relPath == "." || relPath == "" {
		return "root"
	}
	sum := sha256.Sum256([]byte(prefix + relPath))
	id := prefix + hex.EncodeToString(sum[:6])
	if fileID != "" {
		ov.ByFileID[fileID] = id
	}
	ov.ByRelPath[relPath] = id
	return id
}
