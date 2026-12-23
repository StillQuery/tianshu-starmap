//go:build windows

package main

import "syscall"

func listLogicalDrives() []FolderEntry {
	k32 := syscall.NewLazyDLL("kernel32.dll")
	proc := k32.NewProc("GetLogicalDrives")
	mask, _, _ := proc.Call()
	if mask == 0 {
		return []FolderEntry{{Name: `C:\`, Path: `C:\`}}
	}
	var out []FolderEntry
	for i := 0; i < 26; i++ {
		if mask&(1<<uint(i)) == 0 {
			continue
		}
		root := string(rune('A'+i)) + `:\`
		out = append(out, FolderEntry{Name: root, Path: root})
	}
	return out
}
