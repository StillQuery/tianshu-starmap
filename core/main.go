package main

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

type scanCoordinator struct {
	mu      sync.Mutex
	cancels map[string]context.CancelFunc
}

func newScanCoordinator() *scanCoordinator {
	return &scanCoordinator{cancels: make(map[string]context.CancelFunc)}
}

func (c *scanCoordinator) start(reqID string) (context.Context, func()) {
	c.mu.Lock()
	// Cancel any previously running heavy scan so a new folder selection starts immediately!
	for id, fn := range c.cancels {
		fn()
		delete(c.cancels, id)
	}
	ctx, cancel := context.WithCancel(context.Background())
	c.cancels[reqID] = cancel
	c.mu.Unlock()
	return ctx, func() {
		c.mu.Lock()
		if cur, ok := c.cancels[reqID]; ok {
			cur()
			delete(c.cancels, reqID)
		}
		c.mu.Unlock()
	}
}

func (c *scanCoordinator) cancel(reqID string) int {
	c.mu.Lock()
	defer c.mu.Unlock()
	count := 0
	if reqID != "" {
		if fn, ok := c.cancels[reqID]; ok {
			fn()
			delete(c.cancels, reqID)
			return 1
		}
		return 0
	}
	for id, fn := range c.cancels {
		fn()
		delete(c.cancels, id)
		count++
	}
	return count
}

func main() {
	dataDir := flag.String("data-dir", "", "Directory for persistent Tianshu StarMap overlay storage")
	cliScan := flag.String("scan", "", "Optional one-shot CLI scan of a directory (prints JSON snapshot and exits)")
	flag.Parse()

	dir := strings.TrimSpace(*dataDir)
	if dir == "" {
		home, _ := os.UserHomeDir()
		dir = filepath.Join(home, ".dsh", "data", "tianshu_dsh")
	}

	store, err := NewOverlayStore(dir)
	if err != nil {
		fmt.Fprintf(os.Stderr, "tianshu-core: failed to init store: %v\n", err)
		os.Exit(1)
	}
	engine := NewEngine(store)

	// Optional CLI mode for quick verification / debugging
	if strings.TrimSpace(*cliScan) != "" {
		snap, err := engine.OpenWorkspace(*cliScan)
		if err != nil {
			fmt.Fprintf(os.Stderr, "scan failed: %v\n", err)
			os.Exit(1)
		}
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		_ = enc.Encode(snap)
		return
	}

	// Standard NDJSON stdio JSON-RPC loop (spawned by DSH plugin host)
	var writeMu sync.Mutex
	writeResp := func(resp RPCResponse) {
		writeMu.Lock()
		defer writeMu.Unlock()
		line, err := json.Marshal(resp)
		if err != nil {
			return
		}
		_, _ = os.Stdout.Write(append(line, '\n'))
	}
	writeNotify := func(method string, params any) {
		writeMu.Lock()
		defer writeMu.Unlock()
		line, err := json.Marshal(RPCNotification{Method: method, Params: params})
		if err != nil {
			return
		}
		_, _ = os.Stdout.Write(append(line, '\n'))
	}

	coords := newScanCoordinator()
	scanner := bufio.NewScanner(os.Stdin)
	scanner.Buffer(make([]byte, 64*1024), 16*1024*1024)

	for scanner.Scan() {
		raw := strings.TrimSpace(scanner.Text())
		if raw == "" {
			continue
		}
		var req RPCRequest
		if err := json.Unmarshal([]byte(raw), &req); err != nil {
			writeResp(RPCResponse{
				Error: &RPCError{Code: "INVALID_JSON", Message: err.Error()},
			})
			continue
		}

		if req.Method == "system.shutdown" {
			coords.cancel("")
			writeResp(RPCResponse{ID: req.ID, Result: map[string]any{"ok": true}})
			return
		}

		// Dispatch concurrently so fast calls (fs.browse, fs.places, system.cancel) NEVER block behind a long scan!
		go func(r RPCRequest) {
			defer func() {
				if rec := recover(); rec != nil {
					writeResp(RPCResponse{
						ID:    r.ID,
						Error: &RPCError{Code: "INTERNAL_PANIC", Message: fmt.Sprintf("core panic in %s: %v", r.Method, rec)},
					})
				}
			}()
			res, rpcErr := dispatch(engine, coords, r, writeNotify)
			if rpcErr != nil {
				writeResp(RPCResponse{ID: r.ID, Error: rpcErr})
			} else {
				writeResp(RPCResponse{ID: r.ID, Result: res})
			}
		}(req)
	}
}

func dispatch(engine *Engine, coords *scanCoordinator, req RPCRequest, notify func(method string, params any)) (any, *RPCError) {
	switch req.Method {
	case "system.handshake":
		return map[string]any{
			"protocolVersion": ProtocolVersion,
			"service":         ServiceName,
			"capabilities":    []string{"fs.places", "fs.browse", "system.cancel", "workspace.open", "workspace.openCached", "workspace.rebuild", "branch.brief", "overlay.applyReveal", "overlay.patch", "overlay.pinBranch", "context.export", "aiGalaxy.get", "aiGalaxy.prepare", "aiGalaxy.saveCards", "aiGalaxy.commit"},
		}, nil

	case "system.cancel":
		var p struct {
			RequestID string `json:"requestId"`
		}
		if len(req.Params) > 0 {
			_ = json.Unmarshal(req.Params, &p)
		}
		n := coords.cancel(p.RequestID)
		return map[string]any{"cancelled": n}, nil

	case "fs.places":
		return engine.store.GetQuickPlaces(), nil

	case "fs.browse":
		var p struct {
			Path string `json:"path"`
		}
		if len(req.Params) > 0 {
			_ = json.Unmarshal(req.Params, &p)
		}
		listing, err := browseFolder(p.Path)
		if err != nil {
			return nil, &RPCError{Code: "BROWSE_FAILED", Message: err.Error()}
		}
		return listing, nil

	case "workspace.open":
		var p struct {
			RootPath string `json:"rootPath"`
		}
		if err := json.Unmarshal(req.Params, &p); err != nil || strings.TrimSpace(p.RootPath) == "" {
			return nil, &RPCError{Code: "BAD_PARAMS", Message: "rootPath is required"}
		}
		ctx, done := coords.start(req.ID)
		defer done()
		snap, err := engine.OpenWorkspaceWithProgress(ctx, p.RootPath, func(prog ScanProgress) {
			if ctx.Err() != nil {
				return
			}
			prog.RequestID = req.ID
			notify("workspace.progress", prog)
		})
		if err != nil {
			if errors.Is(err, context.Canceled) {
				return nil, &RPCError{Code: "CANCELLED", Message: "扫描已取消"}
			}
			return nil, &RPCError{Code: "OPEN_FAILED", Message: err.Error()}
		}
		return snap, nil

	case "workspace.openCached":
		var p struct {
			ArchiveID string `json:"archiveId"`
		}
		if err := json.Unmarshal(req.Params, &p); err != nil || strings.TrimSpace(p.ArchiveID) == "" {
			return nil, &RPCError{Code: "BAD_PARAMS", Message: "archiveId is required"}
		}
		snap, err := engine.OpenCachedArchive(p.ArchiveID)
		if err != nil {
			return nil, &RPCError{Code: "CACHE_OPEN_FAILED", Message: err.Error()}
		}
		return snap, nil

	case "workspace.rebuild":
		var p struct {
			WorkspaceID string `json:"workspaceId"`
		}
		if err := json.Unmarshal(req.Params, &p); err != nil || strings.TrimSpace(p.WorkspaceID) == "" {
			return nil, &RPCError{Code: "BAD_PARAMS", Message: "workspaceId is required"}
		}
		ctx, done := coords.start(req.ID)
		defer done()
		snap, err := engine.RebuildWorkspaceWithProgress(ctx, p.WorkspaceID, func(prog ScanProgress) {
			if ctx.Err() != nil {
				return
			}
			prog.RequestID = req.ID
			notify("workspace.progress", prog)
		})
		if err != nil {
			if errors.Is(err, context.Canceled) {
				return nil, &RPCError{Code: "CANCELLED", Message: "重建已取消"}
			}
			return nil, &RPCError{Code: "REBUILD_FAILED", Message: err.Error()}
		}
		return snap, nil

	case "branch.brief":
		var p struct {
			WorkspaceID string `json:"workspaceId"`
			BranchID    string `json:"branchId"`
			TokenBudget int    `json:"tokenBudget"`
		}
		if err := json.Unmarshal(req.Params, &p); err != nil || p.WorkspaceID == "" {
			return nil, &RPCError{Code: "BAD_PARAMS", Message: "workspaceId is required"}
		}
		brief, err := engine.BuildBranchBrief(p.WorkspaceID, p.BranchID, p.TokenBudget)
		if err != nil {
			return nil, &RPCError{Code: "BRIEF_FAILED", Message: err.Error()}
		}
		return brief, nil

	case "overlay.applyReveal":
		var prop RevealProposal
		if err := json.Unmarshal(req.Params, &prop); err != nil || prop.WorkspaceID == "" {
			return nil, &RPCError{Code: "BAD_PARAMS", Message: "invalid reveal proposal"}
		}
		snap, err := engine.ApplyRevealProposal(prop)
		if err != nil {
			return nil, &RPCError{Code: "APPLY_FAILED", Message: err.Error()}
		}
		return snap, nil

	case "overlay.patch":
		var patch OverlayPatch
		if err := json.Unmarshal(req.Params, &patch); err != nil || patch.WorkspaceID == "" || patch.NodeID == "" {
			return nil, &RPCError{Code: "BAD_PARAMS", Message: "workspaceId and nodeId are required"}
		}
		snap, err := engine.PatchOverlay(patch)
		if err != nil {
			return nil, &RPCError{Code: "PATCH_FAILED", Message: err.Error()}
		}
		return snap, nil

	case "overlay.pinBranch":
		var p struct {
			WorkspaceID string `json:"workspaceId"`
			BranchID    string `json:"branchId"`
		}
		if err := json.Unmarshal(req.Params, &p); err != nil || p.WorkspaceID == "" {
			return nil, &RPCError{Code: "BAD_PARAMS", Message: "workspaceId is required"}
		}
		snap, err := engine.PinBranch(p.WorkspaceID, p.BranchID)
		if err != nil {
			return nil, &RPCError{Code: "PIN_FAILED", Message: err.Error()}
		}
		return snap, nil

	case "aiGalaxy.get":
		var p struct {
			WorkspaceID string `json:"workspaceId"`
			BranchID    string `json:"branchId"`
		}
		if err := json.Unmarshal(req.Params, &p); err != nil || p.WorkspaceID == "" {
			return nil, &RPCError{Code: "BAD_PARAMS", Message: "workspaceId is required"}
		}
		res, err := engine.GetAIGalaxy(p.WorkspaceID, p.BranchID)
		if err != nil {
			return nil, &RPCError{Code: "AI_GALAXY_GET_FAILED", Message: err.Error()}
		}
		return res, nil

	case "aiGalaxy.prepare":
		var p struct {
			WorkspaceID    string `json:"workspaceId"`
			BranchID       string `json:"branchId"`
			IncludeDigests bool   `json:"includeDigests"`
		}
		if err := json.Unmarshal(req.Params, &p); err != nil || p.WorkspaceID == "" {
			return nil, &RPCError{Code: "BAD_PARAMS", Message: "workspaceId is required"}
		}
		plan, err := engine.PrepareAIGalaxy(p.WorkspaceID, p.BranchID, p.IncludeDigests)
		if err != nil {
			return nil, &RPCError{Code: "AI_GALAXY_PREPARE_FAILED", Message: err.Error()}
		}
		return plan, nil

	case "aiGalaxy.saveCards":
		var p struct {
			Cards []AIFileCard `json:"cards"`
		}
		if err := json.Unmarshal(req.Params, &p); err != nil {
			return nil, &RPCError{Code: "BAD_PARAMS", Message: "invalid cards payload"}
		}
		saved, err := engine.store.SaveAICards(p.Cards)
		if err != nil {
			return nil, &RPCError{Code: "AI_CARDS_SAVE_FAILED", Message: err.Error()}
		}
		return map[string]any{"saved": saved}, nil

	case "aiGalaxy.commit":
		var input AIGalaxyCommitInput
		if err := json.Unmarshal(req.Params, &input); err != nil || input.WorkspaceID == "" {
			return nil, &RPCError{Code: "BAD_PARAMS", Message: "invalid aiGalaxy commit input"}
		}
		snap, err := engine.CommitAIGalaxy(input)
		if err != nil {
			return nil, &RPCError{Code: "AI_GALAXY_COMMIT_FAILED", Message: err.Error()}
		}
		return snap, nil

	case "context.export":
		var p struct {
			WorkspaceID string   `json:"workspaceId"`
			NodeIDs     []string `json:"nodeIds"`
			Mode        string   `json:"mode"`
		}
		if err := json.Unmarshal(req.Params, &p); err != nil || p.WorkspaceID == "" {
			return nil, &RPCError{Code: "BAD_PARAMS", Message: "workspaceId is required"}
		}
		res, err := engine.ExportContext(p.WorkspaceID, p.NodeIDs, p.Mode)
		if err != nil {
			return nil, &RPCError{Code: "EXPORT_FAILED", Message: err.Error()}
		}
		return res, nil

	default:
		return nil, &RPCError{Code: "UNKNOWN_METHOD", Message: fmt.Sprintf("unknown method: %s", req.Method)}
	}
}
