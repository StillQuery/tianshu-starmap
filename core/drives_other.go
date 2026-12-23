//go:build !windows

package main

func listLogicalDrives() []FolderEntry {
	return []FolderEntry{{Name: "/", Path: "/"}}
}
