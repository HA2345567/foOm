//! Listen-only Quartz input capture. Coordinates are display-relative and timestamps
//! use the macOS host clock, as do AVFoundation screen sample timestamps.
use std::{
    ffi::c_void,
    ptr,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc,
    },
    thread::{self, JoinHandle},
    time::Duration,
};

type Ref = *mut c_void;

#[repr(C)]
struct MediaTime {
    value: i64,
    scale: i32,
    flags: u32,
    epoch: i64,
}

#[link(name = "CoreMedia", kind = "framework")]
extern "C" {
    fn CMClockGetHostTimeClock() -> Ref;
    fn CMClockGetTime(clock: Ref) -> MediaTime;
}

pub(super) fn host_now_ns() -> Option<u64> {
    let time = unsafe { CMClockGetTime(CMClockGetHostTimeClock()) };
    if time.flags & 1 == 0 || time.value < 0 || time.scale <= 0 {
        return None;
    }
    u64::try_from(time.value as u128 * 1_000_000_000 / time.scale as u128).ok()
}

#[repr(C)]
#[derive(Clone, Copy)]
struct Point {
    x: f64,
    y: f64,
}

#[repr(C)]
#[derive(Clone, Copy)]
pub(super) struct DisplayBounds {
    origin: Point,
    size: Point,
}

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGGetActiveDisplayList(max: u32, displays: *mut u32, count: *mut u32) -> i32;
    fn CGDisplayBounds(display: u32) -> DisplayBounds;
    fn CGEventTapCreate(
        location: u32,
        placement: u32,
        options: u32,
        mask: u64,
        callback: extern "C" fn(Ref, u32, Ref, Ref) -> Ref,
        info: Ref,
    ) -> Ref;
    fn CGEventTapEnable(tap: Ref, enable: bool);
    fn CGEventCreate(source: Ref) -> Ref;
    fn CGEventGetLocation(event: Ref) -> Point;
    fn CGEventGetTimestamp(event: Ref) -> u64;
    fn CGEventGetIntegerValueField(event: Ref, field: u32) -> i64;
}

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    static kCFRunLoopDefaultMode: Ref;
    fn CFMachPortCreateRunLoopSource(allocator: Ref, port: Ref, order: isize) -> Ref;
    fn CFMachPortInvalidate(port: Ref);
    fn CFRunLoopGetCurrent() -> Ref;
    fn CFRunLoopAddSource(run_loop: Ref, source: Ref, mode: Ref);
    fn CFRunLoopRemoveSource(run_loop: Ref, source: Ref, mode: Ref);
    fn CFRunLoopRunInMode(mode: Ref, seconds: f64, return_after_source: bool) -> i32;
    fn CFRelease(value: Ref);
}

pub(super) fn displays() -> Vec<(u32, DisplayBounds)> {
    let mut count = 0;
    unsafe {
        if CGGetActiveDisplayList(0, ptr::null_mut(), &mut count) != 0 || count == 0 {
            return Vec::new();
        }
        let mut ids = vec![0; count as usize];
        if CGGetActiveDisplayList(count, ids.as_mut_ptr(), &mut count) != 0 {
            return Vec::new();
        }
        ids.truncate(count as usize);
        ids.into_iter()
            .map(|id| (id, CGDisplayBounds(id)))
            .collect()
    }
}

impl DisplayBounds {
    pub(super) fn region(self) -> super::CaptureRegion {
        super::CaptureRegion {
            x: self.origin.x as i32,
            y: self.origin.y as i32,
            width: self.size.x as u32,
            height: self.size.y as u32,
        }
    }
}

pub(super) struct Event {
    host_ns: u64,
    kind: &'static str,
    position: Option<Point>,
    button: Option<&'static str>,
    delta: Option<i64>,
    visible: bool,
}

impl Event {
    pub(super) fn to_document(
        &self,
        first_frame_ns: u64,
        duration: u64,
        width: u32,
        height: u32,
    ) -> Option<serde_json::Value> {
        let t = self.host_ns.checked_sub(first_frame_ns)? / 1_000_000;
        if t > duration {
            return None;
        }
        let mut event = serde_json::json!({ "type": self.kind, "t": t });
        if let Some(p) = self.position {
            event["x"] = serde_json::json!((p.x * f64::from(width)).floor());
            event["y"] = serde_json::json!((p.y * f64::from(height)).floor());
            event["visible"] = self.visible.into();
        }
        if let Some(button) = self.button {
            event["btn"] = button.into();
        }
        if let Some(delta) = self.delta {
            event["delta"] = delta.into();
        }
        Some(event)
    }
}

pub(super) fn document_events(
    events: &[Event],
    epoch: u64,
    duration: u64,
    width: u32,
    height: u32,
) -> Vec<serde_json::Value> {
    let seed = events
        .iter()
        .rev()
        .find(|event| event.host_ns < epoch && event.position.is_some());
    let mut result = Vec::new();
    if let Some(seed) = seed {
        let initial = Event {
            host_ns: epoch,
            kind: "move",
            position: seed.position,
            button: None,
            delta: None,
            visible: seed.visible,
        };
        result.extend(initial.to_document(epoch, duration, width, height));
    }
    result.extend(
        events
            .iter()
            .filter_map(|event| event.to_document(epoch, duration, width, height)),
    );
    result.sort_by_key(|event| event["t"].as_u64().unwrap_or_default());
    result
}

struct Listener {
    tap: Ref,
    bounds: DisplayBounds,
    events: Vec<Event>,
    last_move_ns: u64,
    visible: bool,
}

extern "C" fn on_event(_: Ref, kind: u32, event: Ref, info: Ref) -> Ref {
    let listener = unsafe { &mut *info.cast::<Listener>() };
    if kind == u32::MAX - 1 || kind == u32::MAX {
        unsafe {
            CGEventTapEnable(listener.tap, true);
        }
        return event;
    }
    if event.is_null() {
        return event;
    }
    let host_ns = unsafe { CGEventGetTimestamp(event) };
    let point = unsafe { CGEventGetLocation(event) };
    let bounds = listener.bounds;
    let position = Point {
        x: (point.x - bounds.origin.x) / bounds.size.x,
        y: (point.y - bounds.origin.y) / bounds.size.y,
    };
    let inside = (0.0..1.0).contains(&position.x) && (0.0..1.0).contains(&position.y);
    if kind == 10 {
        // Record timing only. The callback never reads a key code or text.
        if inside && listener.visible {
            listener.events.push(Event {
                host_ns,
                kind: "typing",
                position: None,
                button: None,
                delta: None,
                visible: true,
            });
        }
        return event;
    }
    let visibility_changed = listener.visible != inside;
    listener.visible = inside;
    if !inside && !visibility_changed {
        return event;
    }
    let (kind, button, delta) = match kind {
        _ if !inside => ("move", None, None),
        1 => ("click_down", Some("left"), None),
        2 => ("click_up", Some("left"), None),
        3 => ("click_down", Some("right"), None),
        4 => ("click_up", Some("right"), None),
        25 => ("click_down", Some("middle"), None),
        26 => ("click_up", Some("middle"), None),
        22 => {
            // Quartz wheel units are lines. Match the Windows planner's 120-unit detents.
            let vertical = unsafe { CGEventGetIntegerValueField(event, 11) };
            let horizontal = unsafe { CGEventGetIntegerValueField(event, 12) };
            let lines = if vertical.unsigned_abs() >= horizontal.unsigned_abs() {
                vertical
            } else {
                horizontal
            };
            ("scroll", None, Some(lines.saturating_mul(120)))
        }
        _ => {
            if !visibility_changed && host_ns.saturating_sub(listener.last_move_ns) < 8_000_000 {
                return event;
            }
            listener.last_move_ns = host_ns;
            ("move", None, None)
        }
    };
    listener.events.push(Event {
        host_ns,
        kind,
        position: Some(position),
        button,
        delta,
        visible: inside,
    });
    event
}

pub(super) struct MacCursor {
    stop: Arc<AtomicBool>,
    worker: Option<JoinHandle<Vec<Event>>>,
}

impl MacCursor {
    pub(super) fn start(bounds: DisplayBounds) -> Result<Self, &'static str> {
        let stop = Arc::new(AtomicBool::new(false));
        let worker_stop = Arc::clone(&stop);
        let (ready, status) = mpsc::sync_channel(1);
        let worker = thread::spawn(move || unsafe {
            let mut listener = Listener {
                tap: ptr::null_mut(),
                bounds,
                events: Vec::new(),
                last_move_ns: 0,
                visible: false,
            };
            let mask = [1, 2, 3, 4, 5, 6, 7, 10, 22, 25, 26, 27]
                .into_iter()
                .fold(0, |mask, kind| mask | (1u64 << kind));
            // Session tap, head placement, listen-only. The run loop and callback
            // share a thread and the listener outlives its registered source.
            listener.tap = CGEventTapCreate(
                1,
                0,
                1,
                mask,
                on_event,
                (&mut listener as *mut Listener).cast(),
            );
            if listener.tap.is_null() {
                let _ = ready.send(false);
                return Vec::new();
            }
            let source = CFMachPortCreateRunLoopSource(ptr::null_mut(), listener.tap, 0);
            if source.is_null() {
                CFMachPortInvalidate(listener.tap);
                CFRelease(listener.tap);
                let _ = ready.send(false);
                return Vec::new();
            }
            let run_loop = CFRunLoopGetCurrent();
            CFRunLoopAddSource(run_loop, source, kCFRunLoopDefaultMode);
            CGEventTapEnable(listener.tap, true);
            let initial = CGEventCreate(ptr::null_mut());
            if !initial.is_null() {
                on_event(
                    ptr::null_mut(),
                    5,
                    initial,
                    (&mut listener as *mut Listener).cast(),
                );
                CFRelease(initial);
            }
            if ready.send(true).is_ok() {
                while !worker_stop.load(Ordering::Relaxed) {
                    CFRunLoopRunInMode(kCFRunLoopDefaultMode, 0.05, false);
                }
            }
            CFMachPortInvalidate(listener.tap);
            CFRunLoopRemoveSource(run_loop, source, kCFRunLoopDefaultMode);
            CFRelease(source);
            CFRelease(listener.tap);
            listener.events
        });
        let mut capture = Self {
            stop,
            worker: Some(worker),
        };
        if status.recv_timeout(Duration::from_secs(2)) == Ok(true) {
            Ok(capture)
        } else {
            capture.stop.store(true, Ordering::Relaxed);
            capture.worker.take();
            Err("Allow foOm in System Settings → Privacy & Security → Input Monitoring, then reopen foOm and retry.")
        }
    }

    pub(super) fn finish(&mut self) -> Vec<Event> {
        self.stop.store(true, Ordering::Relaxed);
        self.worker
            .take()
            .and_then(|worker| worker.join().ok())
            .unwrap_or_default()
    }
}

impl Drop for MacCursor {
    fn drop(&mut self) {
        self.finish();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aligns_to_first_frame_and_projects_to_encoded_retina_pixels() {
        let make_event = |host_ns, kind| Event {
            host_ns,
            kind,
            position: Some(Point { x: 0.25, y: 0.5 }),
            button: Some("left"),
            delta: None,
            visible: true,
        };
        let events = document_events(
            &[
                make_event(999_000_000, "click_down"),
                make_event(1_125_000_000, "click_down"),
                make_event(2_500_000_000, "click_down"),
            ],
            1_000_000_000,
            500,
            2880,
            1800,
        );
        assert_eq!(events.len(), 2);
        assert_eq!(events[0]["t"], 0);
        assert_eq!(events[0]["type"], "move");
        assert!(events[0].get("btn").is_none());
        assert_eq!(events[1]["t"], 125);
        assert_eq!(events[1]["type"], "click_down");
        assert_eq!(events[1]["x"].as_f64(), Some(720.0));
        assert_eq!(events[1]["y"].as_f64(), Some(900.0));
    }
}
