//go:build !windows

package main

import (
	"fmt"
	"os"
	"syscall"
)

func getPlatformFileID(absPath string) string {
	info, err := os.Stat(absPath)
	if err != nil {
		return ""
	}
	if st, ok := info.Sys().(*syscall.Stat_t); ok {
		return fmt.Sprintf("ino:%x:%x", st.Dev, st.Ino)
	}
	return ""
}
