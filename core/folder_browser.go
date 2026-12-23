package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

const folderBrowseLimit = 500

type FolderEntry struct {
	Name string `json:"name"`
	Path string `json:"path"`
}

type FolderBreadcrumb struct {
	Name string `json:"name"`
	Path string `json:"path"`
}

type FolderListing struct {
	Path        string             `json:"path"`
	Parent      string             `json:"parent"`
	Breadcrumbs []FolderBreadcrumb `json:"breadcrumbs"`
	Folders     []FolderEntry      `json:"folders"`
	Truncated   bool               `json:"truncated"`
}

type RecentWorkspace struct {
	ArchiveID    string `json:"archiveId"`
	Name         string `json:"name"`
	Path         string `json:"path"`
	LastOpenedAt int64  `json:"lastOpenedAt"`
	FileCount    int    `json:"fileCount"`
	CoreCount    int    `json:"coreCount"`
}

type QuickPlaces struct {
	Recent    []RecentWorkspace `json:"recent"`
	Shortcuts []FolderEntry     `json:"shortcuts"`
	Drives    []FolderEntry     `json:"drives"`
}

func browseFolder(rawPath string) (FolderListing, error) {
	trimmed := strings.TrimSpace(rawPath)
	if trimmed == "" {
		return FolderListing{
			Path:    "",
			Parent:  "",
			Folders: listLogicalDrives(),
		}, nil
	}

	abs, err := filepath.Abs(trimmed)
	if err != nil {
		return FolderListing{}, err
	}
	clean := filepath.Clean(abs)
	entries, err := os.ReadDir(clean)
	if err != nil {
		return FolderListing{}, err
	}

	listing := FolderListing{
		Path:        clean,
		Breadcrumbs: buildBreadcrumbs(clean),
		Folders:     make([]FolderEntry, 0),
	}
	parent := filepath.Dir(clean)
	if parent != clean {
		listing.Parent = parent
	}

	for _, entry := range entries {
		name := entry.Name()
		if !entry.IsDir() || strings.HasPrefix(name, ".") || strings.HasPrefix(name, "$") {
			continue
		}
		if len(listing.Folders) >= folderBrowseLimit {
			listing.Truncated = true
			break
		}
		listing.Folders = append(listing.Folders, FolderEntry{
			Name: name,
			Path: filepath.Join(clean, name),
		})
	}
	sort.Slice(listing.Folders, func(i, j int) bool {
		return strings.ToLower(listing.Folders[i].Name) < strings.ToLower(listing.Folders[j].Name)
	})
	return listing, nil
}

func buildBreadcrumbs(cleanPath string) []FolderBreadcrumb {
	var parts []FolderBreadcrumb
	cur := cleanPath
	for {
		parent := filepath.Dir(cur)
		name := filepath.Base(cur)
		if parent == cur {
			name = cur
		}
		parts = append(parts, FolderBreadcrumb{Name: name, Path: cur})
		if parent == cur {
			break
		}
		cur = parent
	}
	for i, j := 0, len(parts)-1; i < j; i, j = i+1, j-1 {
		parts[i], parts[j] = parts[j], parts[i]
	}
	return parts
}

func (s *OverlayStore) archivesFilePath() string {
	return filepath.Join(s.dataDir, "archives.json")
}

func (s *OverlayStore) LoadRecent() []RecentWorkspace {
	s.mu.RLock()
	defer s.mu.RUnlock()
	raw, err := os.ReadFile(s.archivesFilePath())
	if err != nil {
		return []RecentWorkspace{}
	}
	var list []RecentWorkspace
	if err := json.Unmarshal(raw, &list); err != nil {
		return []RecentWorkspace{}
	}
	alive := make([]RecentWorkspace, 0, maxArchiveSlots)
	for _, item := range list {
		if item.ArchiveID == "" {
			continue
		}
		if info, err := os.Stat(item.Path); err != nil || !info.IsDir() {
			continue
		}
		if _, err := os.Stat(s.snapshotPath(item.ArchiveID)); err != nil {
			continue
		}
		alive = append(alive, item)
		if len(alive) >= maxArchiveSlots {
			break
		}
	}
	return alive
}

func (s *OverlayStore) saveArchivesLocked(list []RecentWorkspace) {
	data, err := json.MarshalIndent(list, "", "  ")
	if err != nil {
		return
	}
	tmp := s.archivesFilePath() + ".tmp"
	if err := os.WriteFile(tmp, data, 0o600); err == nil {
		_ = os.Rename(tmp, s.archivesFilePath())
	}
}

// AddArchive registers a brand-new independent archive slot (even if same directory was archived before!),
// strictly keeping at most maxArchiveSlots (3) archives and deleting evicted archive files.
func (s *OverlayStore) AddArchive(archiveID, rootPath string, fileCount, coreCount int) {
	clean := filepath.Clean(rootPath)
	list := s.LoadRecent()
	entry := RecentWorkspace{
		ArchiveID:    archiveID,
		Name:         displayDirName(clean),
		Path:         clean,
		LastOpenedAt: time.Now().Unix(),
		FileCount:    fileCount,
		CoreCount:    coreCount,
	}
	next := make([]RecentWorkspace, 0, len(list)+1)
	next = append(next, entry)
	for _, item := range list {
		if item.ArchiveID == archiveID {
			continue
		}
		next = append(next, item)
	}

	var evicted []string
	if len(next) > maxArchiveSlots {
		for _, old := range next[maxArchiveSlots:] {
			evicted = append(evicted, old.ArchiveID)
		}
		next = next[:maxArchiveSlots]
	}

	s.mu.Lock()
	s.saveArchivesLocked(next)
	s.mu.Unlock()

	for _, id := range evicted {
		s.DeleteArchiveFiles(id)
	}
}

// TouchOrUpdateArchive updates an existing archive slot in place (used by openCached / rebuild / patch).
func (s *OverlayStore) TouchOrUpdateArchive(archiveID, rootPath string, fileCount, coreCount int) {
	clean := filepath.Clean(rootPath)
	list := s.LoadRecent()
	next := make([]RecentWorkspace, 0, maxArchiveSlots)
	next = append(next, RecentWorkspace{
		ArchiveID:    archiveID,
		Name:         displayDirName(clean),
		Path:         clean,
		LastOpenedAt: time.Now().Unix(),
		FileCount:    fileCount,
		CoreCount:    coreCount,
	})
	for _, item := range list {
		if item.ArchiveID == archiveID {
			continue
		}
		next = append(next, item)
		if len(next) >= maxArchiveSlots {
			break
		}
	}
	s.mu.Lock()
	s.saveArchivesLocked(next)
	s.mu.Unlock()
}

func (s *OverlayStore) FindArchive(archiveID string) (RecentWorkspace, bool) {
	for _, item := range s.LoadRecent() {
		if item.ArchiveID == archiveID {
			return item, true
		}
	}
	return RecentWorkspace{}, false
}

func (s *OverlayStore) GetQuickPlaces() QuickPlaces {
	home, _ := os.UserHomeDir()
	shortcuts := make([]FolderEntry, 0, 4)
	addIfDir := func(label, path string) {
		if path == "" {
			return
		}
		if info, err := os.Stat(path); err == nil && info.IsDir() {
			shortcuts = append(shortcuts, FolderEntry{Name: label, Path: filepath.Clean(path)})
		}
	}
	if home != "" {
		addIfDir("桌面", filepath.Join(home, "Desktop"))
		addIfDir("文档", filepath.Join(home, "Documents"))
		addIfDir("下载", filepath.Join(home, "Downloads"))
		addIfDir("用户目录", home)
	}
	drives := listLogicalDrives()
	if drives == nil {
		drives = []FolderEntry{}
	}
	return QuickPlaces{
		Recent:    s.LoadRecent(),
		Shortcuts: shortcuts,
		Drives:    drives,
	}
}
