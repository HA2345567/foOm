//! Capture preflight reserves space for encoder finalization and sidecar tracks.
use std::path::Path;

pub const MIN_CAPTURE_FREE_BYTES: u64 = 512 * 1024 * 1024;

pub fn validate_capture_space(available_bytes: u64) -> Result<(), String> {
    if available_bytes < MIN_CAPTURE_FREE_BYTES {
        return Err(format!(
            "Not enough storage to start recording: {} MiB available; at least 512 MiB is required. Free space on the recording drive and try again.",
            available_bytes / (1024 * 1024)
        ));
    }
    Ok(())
}

#[cfg(windows)]
pub fn ensure_capture_space(directory: &Path) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;

    #[link(name = "kernel32")]
    extern "system" {
        fn GetDiskFreeSpaceExW(
            directory: *const u16,
            available: *mut u64,
            total: *mut u64,
            free: *mut u64,
        ) -> i32;
    }

    std::fs::create_dir_all(directory)
        .map_err(|error| format!("Cannot create recording folder: {error}"))?;
    let path: Vec<u16> = directory.as_os_str().encode_wide().chain(Some(0)).collect();
    let mut available = 0_u64;
    // Query the caller's quota, not total volume free space.
    let result = unsafe {
        GetDiskFreeSpaceExW(
            path.as_ptr(),
            &mut available,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        )
    };
    if result == 0 {
        return Err(format!(
            "Cannot check storage in the recording folder: {}",
            std::io::Error::last_os_error()
        ));
    }
    validate_capture_space(available)
}

#[cfg(target_os = "macos")]
pub fn ensure_capture_space(directory: &Path) -> Result<(), String> {
    std::fs::create_dir_all(directory)
        .map_err(|error| format!("Cannot create recording folder: {error}"))?;
    let output = std::process::Command::new("df")
        .arg("-k")
        .arg(directory)
        .output()
        .map_err(|error| format!("Cannot check storage in the recording folder: {error}"))?;
    if !output.status.success() {
        return Err("Cannot check storage in the recording folder.".to_string());
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    let available = parse_df_available_bytes(&stdout)
        .ok_or_else(|| "Could not parse available storage from df output.".to_string())?;
    validate_capture_space(available)
}

#[cfg(not(any(windows, target_os = "macos")))]
pub fn ensure_capture_space(_directory: &Path) -> Result<(), String> {
    Err("Native capture storage checks are not available on this platform.".to_string())
}

pub fn parse_df_available_bytes(output: &str) -> Option<u64> {
    // POSIX `df -k` emits: Filesystem 1024-blocks Used Available Capacity ...
    let line = output.lines().nth(1)?;
    let cols: Vec<&str> = line.split_whitespace().collect();
    let avail_kib: u64 = cols.get(3)?.parse().ok()?;
    avail_kib.checked_mul(1024)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn low_storage_is_rejected_without_creating_capture_assets() {
        assert!(validate_capture_space(0).unwrap_err().contains("0 MiB"));
        assert!(validate_capture_space(MIN_CAPTURE_FREE_BYTES - 1).is_err());
        assert!(validate_capture_space(MIN_CAPTURE_FREE_BYTES).is_ok());
        assert!(validate_capture_space(u64::MAX).is_ok());
    }

    #[test]
    fn parses_df_available_bytes_for_macos_storage_checks() {
        let sample = "Filesystem 1024-blocks Used Available Capacity iused ifree %iused Mounted on\n/dev/disk3s1 488245288 123456 1048576 1% 100 200 0% /\n";
        assert_eq!(parse_df_available_bytes(sample), Some(1048576 * 1024));
        assert_eq!(parse_df_available_bytes("Filesystem\n"), None);
    }

    #[cfg(windows)]
    #[test]
    fn missing_drive_reports_a_storage_error() {
        let path = std::env::temp_dir().join(format!("foom-invalid-path-{}", std::process::id()));
        std::fs::write(&path, b"not a directory").unwrap();
        assert!(ensure_capture_space(&path).is_err());
        std::fs::remove_file(path).unwrap();
    }
}
