//! Native fallback capture through FFmpeg's AVFoundation and X11 devices.
//! Wayland requires a portal/PipeWire adapter and is intentionally unavailable.
#![allow(dead_code)]
#[cfg(target_os = "macos")]
use super::mac_cursor::{self, MacCursor};
use super::*;
use std::{
    fs,
    io::Write,
    path::PathBuf,
    process::{Child, Command, Stdio},
    time::{Duration, Instant},
};

pub struct FfmpegBackend;

fn error(message: impl Into<String>) -> CaptureError {
    CaptureError::new(CaptureErrorCategory::BackendFailure, message, true)
}
fn unsupported(message: &str) -> CaptureError {
    CaptureError::new(CaptureErrorCategory::Unsupported, message, false)
}
fn ffmpeg() -> PathBuf {
    let binary = std::env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(|p| p.join("ffmpeg")));
    binary
        .filter(|path| path.is_file())
        .unwrap_or_else(|| PathBuf::from("ffmpeg"))
}

fn x11_session() -> bool {
    std::env::var("DISPLAY").is_ok_and(|value| !value.is_empty())
        && std::env::var("XDG_SESSION_TYPE").unwrap_or_default() != "wayland"
        && std::env::var("WAYLAND_DISPLAY")
            .unwrap_or_default()
            .is_empty()
}

fn parse_monitors(output: &str) -> Vec<CaptureSourceDescriptor> {
    output
        .lines()
        .filter_map(|line| {
            // xrandr --listmonitors: 0: +*eDP-1 1920/309x1080/174+0+0 eDP-1
            let fields: Vec<_> = line.split_whitespace().collect();
            if fields.len() < 3 || !fields[0].ends_with(':') {
                return None;
            }
            let geometry = fields[2];
            let (horizontal, rest) = geometry.split_once('x')?;
            let position_at = rest.find(['+', '-'])?;
            let vertical = &rest[..position_at];
            let position = &rest[position_at..];
            let split = position[1..].find(['+', '-'])? + 1;
            let region = CaptureRegion {
                x: position[..split].parse().ok()?,
                y: position[split..].parse().ok()?,
                width: horizontal.split('/').next()?.parse().ok()?,
                height: vertical.split('/').next()?.parse().ok()?,
            };
            if region.width == 0 || region.height == 0 {
                return None;
            }
            Some(CaptureSourceDescriptor {
                id: format!("x11:{}", fields[0].trim_end_matches(':')),
                kind: CaptureSourceKind::Display,
                title: Some(fields.last()?.to_string()),
                width: region.width,
                height: region.height,
                scale_factor: 1.0,
                region: Some(region),
            })
        })
        .collect()
}

fn parse_mac_screens(output: &str) -> Vec<CaptureSourceDescriptor> {
    output
        .lines()
        .filter_map(|line| {
            let marker = line.find("] Capture screen ")?;
            let index_start = line[..marker].rfind('[')? + 1;
            let index: u32 = line[index_start..marker].parse().ok()?;
            Some(CaptureSourceDescriptor {
                id: format!("avfoundation:{index}"),
                kind: CaptureSourceKind::Display,
                title: Some(line[marker + 2..].to_string()),
                width: 0,
                height: 0,
                scale_factor: 1.0,
                region: None,
            })
        })
        .collect()
}

impl CaptureBackend for FfmpegBackend {
    fn capabilities(&self) -> PlatformCapabilities {
        let available = cfg!(target_os = "macos") || (cfg!(target_os = "linux") && x11_session());
        PlatformCapabilities {
            platform: if cfg!(target_os = "macos") {
                Platform::MacOs
            } else {
                Platform::Linux
            },
            source_kinds: if !available {
                vec![]
            } else if cfg!(target_os = "macos") {
                vec![CaptureSourceKind::Display]
            } else {
                vec![CaptureSourceKind::Display, CaptureSourceKind::Region]
            },
            can_pause: false,
            can_capture_microphone: false,
            can_capture_system_audio: false,
            can_capture_camera: false,
            cursor_modes: if available {
                let mut modes = vec![
                    CursorCaptureMode::Disabled,
                    CursorCaptureMode::BakedIntoVideo,
                ];
                if cfg!(target_os = "macos") {
                    modes.push(CursorCaptureMode::EditableTelemetry);
                }
                modes
            } else {
                vec![]
            },
            can_capture_keyboard_shortcuts: false,
        }
    }
    fn enumerate_sources(
        &self,
        kind: CaptureSourceKind,
    ) -> Result<Vec<CaptureSourceDescriptor>, CaptureError> {
        if kind == CaptureSourceKind::Window {
            return Err(unsupported(
                "Window capture is not available in this native fallback.",
            ));
        }
        let mut sources = if cfg!(target_os = "macos") {
            let output = Command::new(ffmpeg())
                .args([
                    "-hide_banner",
                    "-f",
                    "avfoundation",
                    "-list_devices",
                    "true",
                    "-i",
                    "",
                ])
                .output()
                .map_err(|e| error(format!("Cannot enumerate AVFoundation screens: {e}")))?;
            parse_mac_screens(&String::from_utf8_lossy(&output.stderr))
        } else {
            if !x11_session() {
                return Err(unsupported("Native Linux capture currently requires an X11 session. Wayland portal/PipeWire capture is not available."));
            }
            let output = Command::new("xrandr")
                .arg("--listmonitors")
                .output()
                .map_err(|e| {
                    error(format!(
                        "Cannot enumerate X11 monitors; install xrandr: {e}"
                    ))
                })?;
            if !output.status.success() {
                return Err(error(
                    "X11 display enumeration failed. Check DISPLAY and X server access.",
                ));
            }
            parse_monitors(&String::from_utf8_lossy(&output.stdout))
        };
        for source in &mut sources {
            source.kind = kind;
        }
        #[cfg(target_os = "macos")]
        {
            let displays = mac_cursor::displays();
            for source in &mut sources {
                if let Some((_, bounds)) =
                    mac_screen_ordinal(source).and_then(|index| displays.get(index))
                {
                    let region = bounds.region();
                    source.width = region.width;
                    source.height = region.height;
                    source.region = Some(region);
                }
            }
        }
        if sources.is_empty() {
            return Err(error("No native screen capture source was found. Check FFmpeg device support and screen recording permission."));
        }
        Ok(sources)
    }
    fn start(&self, request: CaptureRequest) -> Result<Box<dyn CaptureSession>, CaptureError> {
        request.validate()?;
        if request.source_kind == CaptureSourceKind::Window {
            return Err(unsupported(
                "Window capture is unavailable in this native fallback.",
            ));
        }
        if request.system_audio
            || request.microphone_device_id.is_some()
            || request.camera_device_id.is_some()
            || request.capture_keyboard_shortcuts
        {
            return Err(unsupported("This native capture fallback supports screen video only. Disable camera, microphone, system audio and keyboard capture."));
        }
        let editable_cursor = request.cursor_mode == CursorCaptureMode::EditableTelemetry;
        if editable_cursor && !cfg!(target_os = "macos") {
            return Err(unsupported("Editable cursor telemetry is unavailable in this native fallback. Select the system cursor."));
        }
        let sources = self.enumerate_sources(CaptureSourceKind::Display)?;
        let source = sources
            .into_iter()
            .find(|source| Some(&source.id) == request.source_id.as_ref())
            .ok_or_else(|| error("The selected native screen is no longer available."))?;
        let region = if request.source_kind == CaptureSourceKind::Region {
            request.region
        } else {
            source.region
        };
        if let (Some(bounds), Some(selected)) = (source.region, region) {
            if selected.x < bounds.x
                || selected.y < bounds.y
                || i64::from(selected.x) + i64::from(selected.width)
                    > i64::from(bounds.x) + i64::from(bounds.width)
                || i64::from(selected.y) + i64::from(selected.height)
                    > i64::from(bounds.y) + i64::from(bounds.height)
            {
                return Err(error(
                    "The capture region must fit inside the selected display.",
                ));
            }
        }
        if cfg!(target_os = "macos") && request.source_kind == CaptureSourceKind::Region {
            return Err(unsupported(
                "AVFoundation region capture is not available; select a display.",
            ));
        }
        #[cfg(target_os = "macos")]
        let telemetry = if editable_cursor {
            let index = mac_screen_ordinal(&source)
                .ok_or_else(|| error("Invalid AVFoundation display ordinal"))?;
            let (_, bounds) = mac_cursor::displays()
                .get(index)
                .copied()
                .filter(|(_, bounds)| bounds.region().width > 0 && bounds.region().height > 0)
                .ok_or_else(|| error("The selected display is no longer available."))?;
            Some(MacCursor::start(bounds).map_err(|message| {
                CaptureError::new(CaptureErrorCategory::PermissionDenied, message, true)
            })?)
        } else {
            None
        };
        let id = format!("proj_{}", chrono::Local::now().timestamp_micros());
        let dir = crate::db::get_recordings_dir();
        fs::create_dir_all(&dir).map_err(|e| error(e.to_string()))?;
        let video = dir.join(format!("{id}.mp4"));
        let document = dir.join(format!("{id}.json"));
        let log = dir.join(format!("{id}_capture.log"));
        let mut command = Command::new(ffmpeg());
        command.args([
            "-hide_banner",
            "-y",
            "-framerate",
            &request.frame_rate.to_string(),
        ]);
        let cursor = if request.cursor_mode == CursorCaptureMode::BakedIntoVideo {
            "1"
        } else {
            "0"
        };
        if cfg!(target_os = "macos") {
            if editable_cursor {
                command.arg("-copyts");
            }
            let index = source
                .id
                .strip_prefix("avfoundation:")
                .ok_or_else(|| error("Invalid screen ID"))?;
            command.args([
                "-f",
                "avfoundation",
                "-capture_cursor",
                cursor,
                "-i",
                &format!("{index}:none"),
            ]);
        } else {
            let bounds = region.ok_or_else(|| error("Missing X11 screen bounds"))?;
            command.args([
                "-f",
                "x11grab",
                "-draw_mouse",
                cursor,
                "-video_size",
                &format!("{}x{}", bounds.width, bounds.height),
                "-i",
                &format!(
                    "{}+{},{}",
                    std::env::var("DISPLAY").unwrap_or_default(),
                    bounds.x,
                    bounds.y
                ),
            ]);
        }
        let filters = if editable_cursor {
            "showinfo=checksum=0,setpts=PTS-STARTPTS,pad=ceil(iw/2)*2:ceil(ih/2)*2"
        } else {
            "pad=ceil(iw/2)*2:ceil(ih/2)*2"
        };
        command.args([
            "-an",
            "-vf",
            filters,
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-pix_fmt",
            "yuv420p",
            "-g",
            &request.frame_rate.to_string(),
            "-movflags",
            "+frag_keyframe+empty_moov+default_base_moof",
        ]);
        #[cfg(target_os = "macos")]
        let launch_host_ns = mac_cursor::host_now_ns();
        let child = command
            .arg(&video)
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(fs::File::create(&log).map_err(|e| error(e.to_string()))?)
            .spawn()
            .map_err(|e| error(format!("Cannot start native FFmpeg capture: {e}")))?;
        let mut source = source;
        if let Some(bounds) = region {
            source.width = bounds.width;
            source.height = bounds.height;
            source.region = Some(bounds);
        }
        let mut session = FfmpegSession {
            child,
            id,
            video,
            document,
            log,
            source,
            finished: false,
            editable_cursor,
            #[cfg(target_os = "macos")]
            telemetry,
            #[cfg(target_os = "macos")]
            launch_host_ns,
        };
        session.write_document(0, true, &[], false)?;
        std::thread::sleep(Duration::from_millis(300));
        if session
            .child
            .try_wait()
            .map_err(|e| error(e.to_string()))?
            .is_some()
        {
            return Err(error(format!("Native capture failed. Check OS screen recording permission and FFmpeg device support. {}",session.diagnostic())));
        }
        Ok(Box::new(session))
    }
}

struct FfmpegSession {
    child: Child,
    id: String,
    video: PathBuf,
    document: PathBuf,
    log: PathBuf,
    source: CaptureSourceDescriptor,
    finished: bool,
    editable_cursor: bool,
    #[cfg(target_os = "macos")]
    telemetry: Option<MacCursor>,
    #[cfg(target_os = "macos")]
    launch_host_ns: Option<u64>,
}

fn mac_screen_ordinal(source: &CaptureSourceDescriptor) -> Option<usize> {
    source
        .title
        .as_deref()?
        .strip_prefix("Capture screen ")?
        .trim()
        .parse()
        .ok()
}

fn first_frame_host_ns(log: &str) -> Option<u64> {
    let mut time_base = None;
    for line in log.lines().filter(|line| line.contains("Parsed_showinfo_")) {
        if let Some((_, value)) = line.split_once("config in time_base:") {
            let (numerator, denominator) = value.trim().split(',').next()?.split_once('/')?;
            time_base = Some((
                numerator.parse::<u128>().ok()?,
                denominator.parse::<u128>().ok()?,
            ));
        } else if let Some((_, value)) = line.split_once("pts:") {
            let ticks = value.split_whitespace().next()?.parse::<u128>().ok()?;
            let (numerator, denominator) = time_base?;
            let ns = ticks
                .checked_mul(numerator)?
                .checked_mul(1_000_000_000)?
                .checked_div(denominator)?;
            return u64::try_from(ns).ok().filter(|&ns| ns > 0);
        }
    }
    None
}
impl FfmpegSession {
    fn diagnostic(&self) -> String {
        fs::read_to_string(&self.log)
            .unwrap_or_default()
            .lines()
            .rev()
            .take(6)
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect::<Vec<_>>()
            .join("\n")
    }
    fn write_document(
        &self,
        duration: u64,
        recovery: bool,
        events: &[serde_json::Value],
        telemetry_ready: bool,
    ) -> Result<(), CaptureError> {
        let data = serde_json::json!({"documentVersion":1,"id":self.id,"name":"Native recording","createdAt":chrono::Local::now().to_rfc3339(),"width":self.source.width,"height":self.source.height,"captureX":0,"captureY":0,"duration":duration,"events":events,"pauses":[],"source":self.source,"cursorEnabled":self.editable_cursor,"media":{"rawVideoPath":self.video,"metadataPath":self.document},"editor":{},"recovery":{"interrupted":recovery,"telemetryUnavailable":!telemetry_ready}});
        let mut file = fs::File::create(&self.document).map_err(|e| error(e.to_string()))?;
        serde_json::to_writer_pretty(&mut file, &data).map_err(|e| error(e.to_string()))?;
        file.sync_all().map_err(|e| error(e.to_string()))
    }
}
impl Drop for FfmpegSession {
    fn drop(&mut self) {
        if !self.finished {
            let _ = self.child.kill();
            let _ = self.child.wait();
        }
    }
}
impl CaptureSession for FfmpegSession {
    fn id(&self) -> &str {
        &self.id
    }
    fn state(&self) -> CaptureSessionState {
        CaptureSessionState::Recording
    }
    fn pause(&mut self) -> Result<(), CaptureError> {
        Err(unsupported(
            "Pause is unavailable in this native fallback. Stop and start a new take.",
        ))
    }
    fn resume(&mut self) -> Result<(), CaptureError> {
        Err(unsupported("Pause is unavailable in this native fallback."))
    }
    fn finish(
        mut self: Box<Self>,
        _options: CaptureFinishOptions,
    ) -> Result<CaptureArtifacts, CaptureError> {
        #[cfg(target_os = "macos")]
        let captured_events = self.telemetry.take().map(|mut recorder| recorder.finish());
        #[cfg(target_os = "macos")]
        let stop_host_ns = mac_cursor::host_now_ns();
        if let Some(mut stdin) = self.child.stdin.take() {
            stdin.write_all(b"q\n").map_err(|e| error(e.to_string()))?;
        }
        let deadline = Instant::now() + Duration::from_secs(15);
        let status = loop {
            if let Some(status) = self.child.try_wait().map_err(|e| error(e.to_string()))? {
                break status;
            }
            if Instant::now() > deadline {
                return Err(error("Capture finalization timed out. Partial media and recovery metadata were retained."));
            }
            std::thread::sleep(Duration::from_millis(50));
        };
        self.finished = true;
        if !status.success() {
            return Err(error(format!(
                "Capture finalization failed; partial media retained. {}",
                self.diagnostic()
            )));
        }
        let log = fs::read_to_string(&self.log).unwrap_or_default();
        let dimensions = log
            .split_whitespace()
            .filter_map(|token| {
                let (w, h) = token.trim_matches(',').split_once('x')?;
                Some((w.parse::<u32>().ok()?, h.parse::<u32>().ok()?))
            })
            .filter(|(w, h)| *w > 0 && *h > 0)
            .last()
            .ok_or_else(|| {
                error("Could not determine captured video dimensions. Media retained for recovery.")
            })?;
        self.source.width = dimensions.0;
        self.source.height = dimensions.1;
        let duration = log
            .rsplit("time=")
            .next()
            .and_then(|value| value.split_whitespace().next())
            .and_then(|value| {
                let parts = value
                    .split(':')
                    .map(str::parse::<f64>)
                    .collect::<Result<Vec<_>, _>>()
                    .ok()?;
                if parts.len() != 3 {
                    return None;
                }
                Some(((parts[0] * 3600.0 + parts[1] * 60.0 + parts[2]) * 1000.0).round() as u64)
            })
            .filter(|value| *value > 0)
            .ok_or_else(|| {
                error("Could not determine captured duration. Media retained for recovery.")
            })?;
        #[cfg(target_os = "macos")]
        let (events, telemetry_ready) = match (
            captured_events,
            first_frame_host_ns(&log).filter(|epoch| {
                self.launch_host_ns
                    .zip(stop_host_ns)
                    .is_some_and(|(start, stop)| (start..=stop).contains(epoch))
            }),
        ) {
            (Some(events), Some(epoch)) => (
                mac_cursor::document_events(
                    &events,
                    epoch,
                    duration,
                    self.source.width,
                    self.source.height,
                ),
                true,
            ),
            _ => (Vec::new(), false),
        };
        #[cfg(not(target_os = "macos"))]
        let (events, telemetry_ready) = (Vec::new(), false);
        self.write_document(duration, false, &events, telemetry_ready)?;
        crate::db::create_project(
            &self.id,
            "Native recording",
            self.video.to_string_lossy().as_ref(),
            self.document.to_string_lossy().as_ref(),
            duration as i64,
            self.source.width as i32,
            self.source.height as i32,
        )
        .map_err(|e| error(e.to_string()))?;
        Ok(CaptureArtifacts {
            files: vec![
                CaptureArtifact {
                    kind: ArtifactKind::ScreenVideo,
                    path: self.video.to_string_lossy().into_owned(),
                    mime_type: Some("video/mp4".into()),
                    byte_length: fs::metadata(&self.video).ok().map(|m| m.len()),
                },
                CaptureArtifact {
                    kind: ArtifactKind::RecordingMetadata,
                    path: self.document.to_string_lossy().into_owned(),
                    mime_type: Some("application/json".into()),
                    byte_length: None,
                },
            ],
            duration_ms: duration,
            width: self.source.width,
            height: self.source.height,
        })
    }
    fn cancel(mut self: Box<Self>) -> Result<(), CaptureError> {
        let _ = self.child.kill();
        let _ = self.child.wait();
        self.finished = true;
        for path in [&self.video, &self.document, &self.log] {
            let _ = fs::remove_file(path);
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn xrandr_monitor_bounds_and_negative_origins() {
        let sources=parse_monitors("Monitors: 2\n 0: +*eDP-1 1920/309x1080/174+0+0 eDP-1\n 1: +HDMI-1 1280/300x720/200-1280+10 HDMI-1");
        assert_eq!(sources.len(), 2);
        assert_eq!(sources[1].region.unwrap().x, -1280);
        assert_eq!(sources[1].height, 720);
    }
    #[test]
    fn avfoundation_only_enumerates_screen_devices() {
        let sources=parse_mac_screens("[AVFoundation indev @ 0x1] [0] FaceTime HD Camera\n[AVFoundation indev @ 0x1] [1] Capture screen 0\n[AVFoundation indev @ 0x1] [2] Capture screen 1");
        assert_eq!(sources.len(), 2);
        assert_eq!(sources[0].id, "avfoundation:1");
        assert_eq!(mac_screen_ordinal(&sources[0]), Some(0));
        assert_eq!(mac_screen_ordinal(&sources[1]), Some(1));
    }
    #[test]
    fn uses_exact_pts_even_after_long_system_uptime() {
        let log = "[Parsed_showinfo_0 @ abc] config in time_base: 1/1000000, frame_rate: 60/1\n[Parsed_showinfo_0 @ abc] n: 0 pts: 872435623123 pts_time:872436\n";
        assert_eq!(first_frame_host_ns(log), Some(872_435_623_123_000));
        assert_eq!(first_frame_host_ns("no frames"), None);
    }
}
