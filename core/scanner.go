package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"time"
)

func displayDirName(cleanPath string) string {
	base := filepath.Base(cleanPath)
	if base == "" || base == "." || base == "/" || base == "\\" {
		return cleanPath
	}
	return base
}

var ignoredDirNames = map[string]bool{
	".git":         true,
	".svn":         true,
	".hg":          true,
	".idea":        true,
	".vscode":      true,
	"node_modules": true,
	".pnpm-store":  true,
	"__pycache__":  true,
	".venv":        true,
	"venv":         true,
	"dist":          true,
	"preview-dist":  true,
	"build":         true,
	"out":           true,
	"target":        true,
	"vendor":        true,
	".next":         true,
	".nuxt":         true,
	".cache":        true,
	".preview-data": true,
	"coverage":      true,
}

type ScannedEntry struct {
	ID          string
	ParentID    string
	FileID      string
	Kind        NodeKind
	Name        string
	RelPath     string
	AbsPath     string
	Extension   string
	Depth       int
	Size        int64
	ModTimeUnix int64
	ContentHash string
	Doc         ExtractedDoc
}

type ScanOutput struct {
	RootPath string
	RootName string
	Entries  []*ScannedEntry
	ByID     map[string]*ScannedEntry
	ByRel    map[string]*ScannedEntry
	Children map[string][]*ScannedEntry
	Skipped  int
}

func scanWorkspace(ctx context.Context, root string, ov *WorkspaceOverlay, onProgress func(ScanProgress)) (*ScanOutput, error) {
	if ctx != nil && ctx.Err() != nil {
		return nil, ctx.Err()
	}
	info, err := os.Stat(root)
	if err != nil {
		return nil, err
	}
	if !info.IsDir() {
		return nil, errors.New("所选路径不是文件夹")
	}

	cleanRoot := filepath.Clean(root)
	out := &ScanOutput{
		RootPath: cleanRoot,
		RootName: displayDirName(cleanRoot),
		ByID:     make(map[string]*ScannedEntry),
		ByRel:    make(map[string]*ScannedEntry),
		Children: make(map[string][]*ScannedEntry),
	}

	rootEntry := &ScannedEntry{
		ID:          "root",
		ParentID:    "",
		FileID:      getPlatformFileID(cleanRoot),
		Kind:        KindDirectory,
		Name:        out.RootName,
		RelPath:     ".",
		AbsPath:     cleanRoot,
		Depth:       0,
		ModTimeUnix: info.ModTime().Unix(),
	}
	out.Entries = append(out.Entries, rootEntry)
	out.ByID["root"] = rootEntry
	out.ByRel["."] = rootEntry

	const maxEntries = 8000
	lastEmit := time.Now()
	scannedFiles, scannedDirs := 0, 1
	emitScan := func(curRel string, force bool) {
		if onProgress == nil {
			return
		}
		if !force && time.Since(lastEmit) < 90*time.Millisecond && scannedFiles%60 != 0 {
			return
		}
		lastEmit = time.Now()
		// Asymptotic 5..55% during unknown-total directory walk
		pct := 5 + int(50.0*(1.0-1.0/(1.0+float64(scannedFiles)/260.0)))
		onProgress(ScanProgress{
			Phase:        "scanning",
			Percent:      pct,
			ScannedFiles: scannedFiles,
			ScannedDirs:  scannedDirs,
			CurrentPath:  curRel,
			Message:      "正在扫描文件夹与提取文档结构…",
		})
	}
	emitScan(out.RootName, true)

	err = filepath.WalkDir(cleanRoot, func(path string, d fs.DirEntry, walkErr error) error {
		if ctx != nil && ctx.Err() != nil {
			return ctx.Err()
		}
		if walkErr != nil {
			out.Skipped++
			if d != nil && d.IsDir() {
				return fs.SkipDir
			}
			return nil
		}
		if path == cleanRoot {
			return nil
		}

		name := d.Name()
		if d.IsDir() {
			if strings.HasPrefix(name, ".") || ignoredDirNames[strings.ToLower(name)] {
				out.Skipped++
				return fs.SkipDir
			}
		} else {
			if strings.HasPrefix(name, ".") || strings.HasPrefix(name, "~$") || strings.EqualFold(name, "Thumbs.db") {
				out.Skipped++
				return nil
			}
		}

		if len(out.Entries) >= maxEntries {
			out.Skipped++
			if d.IsDir() {
				return fs.SkipDir
			}
			return nil
		}

		relOS, err := filepath.Rel(cleanRoot, path)
		if err != nil {
			out.Skipped++
			return nil
		}
		relSlash := filepath.ToSlash(relOS)
		parentRel := filepath.ToSlash(filepath.Dir(relOS))
		if parentRel == "" {
			parentRel = "."
		}
		parentEntry, ok := out.ByRel[parentRel]
		if !ok {
			out.Skipped++
			return nil
		}

		fInfo, err := d.Info()
		if err != nil {
			out.Skipped++
			return nil
		}

		fileID := getPlatformFileID(path)
		kind := KindFile
		ext := ""
		contentHash := ""
		var doc ExtractedDoc

		if d.IsDir() {
			kind = KindDirectory
			scannedDirs++
		} else {
			ext = strings.ToLower(filepath.Ext(name))
			contentHash = computeQuickHash(path, fInfo.Size())
			doc = extractDocument(path, ext, fInfo.Size())
			scannedFiles++
		}
		emitScan(relSlash, false)

		nodeID := ov.ResolveOrCreateNodeID(fileID, relSlash, contentHash, d.IsDir())
		entry := &ScannedEntry{
			ID:          nodeID,
			ParentID:    parentEntry.ID,
			FileID:      fileID,
			Kind:        kind,
			Name:        name,
			RelPath:     relSlash,
			AbsPath:     path,
			Extension:   ext,
			Depth:       parentEntry.Depth + 1,
			Size:        fInfo.Size(),
			ModTimeUnix: fInfo.ModTime().Unix(),
			ContentHash: contentHash,
			Doc:         doc,
		}

		out.Entries = append(out.Entries, entry)
		out.ByID[nodeID] = entry
		out.ByRel[relSlash] = entry
		out.Children[parentEntry.ID] = append(out.Children[parentEntry.ID], entry)
		return nil
	})
	if err != nil {
		return nil, err
	}

	return out, nil
}

// computeQuickHash hashes full content for files <= 512KB, or head+tail+size for larger files.
func computeQuickHash(absPath string, size int64) string {
	f, err := os.Open(absPath)
	if err != nil {
		return ""
	}
	defer f.Close()

	h := sha256.New()
	if size <= 512*1024 {
		_, _ = io.Copy(h, f)
		return hex.EncodeToString(h.Sum(nil)[:16])
	}

	buf := make([]byte, 32*1024)
	n, _ := f.Read(buf)
	h.Write(buf[:n])
	if _, err := f.Seek(-32*1024, io.SeekEnd); err == nil {
		n2, _ := f.Read(buf)
		h.Write(buf[:n2])
	}
	return hex.EncodeToString(h.Sum(nil)[:16])
}

func computeHeat(modTimeUnix int64, now time.Time) float64 {
	if modTimeUnix <= 0 {
		return 0.1
	}
	days := now.Sub(time.Unix(modTimeUnix, 0)).Hours() / 24.0
	if days < 0 {
		days = 0
	}
	switch {
	case days <= 3:
		return 1.0
	case days <= 7:
		return 0.85
	case days <= 30:
		return 0.60
	case days <= 90:
		return 0.35
	default:
		return 0.15
	}
}
