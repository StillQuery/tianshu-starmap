//go:build windows

package main

import (
	"fmt"
	"syscall"
)

// getPlatformFileID returns the stable NTFS volume+index identifier on Windows,
// which stays identical across file renames and same-volume moves.
func getPlatformFileID(absPath string) string {
	ptr, err := syscall.UTF16PtrFromString(absPath)
	if err != nil {
		return ""
	}
	// FILE_FLAG_BACKUP_SEMANTICS (0x02000000) allows opening directories too.
	handle, err := syscall.CreateFile(
		ptr,
		0,
		syscall.FILE_SHARE_READ|syscall.FILE_SHARE_WRITE|syscall.FILE_SHARE_DELETE,
		nil,
		syscall.OPEN_EXISTING,
		syscall.FILE_FLAG_BACKUP_SEMANTICS,
		0,
	)
	if err != nil {
		return ""
	}
	defer syscall.CloseHandle(handle)

	var info syscall.ByHandleFileInformation
	if err := syscall.GetFileInformationByHandle(handle, &info); err != nil {
		return ""
	}
	return fmt.Sprintf("ntfs:%x:%x:%x", info.VolumeSerialNumber, info.FileIndexHigh, info.FileIndexLow)
}
