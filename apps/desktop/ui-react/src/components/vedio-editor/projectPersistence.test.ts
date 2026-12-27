import { describe, expect, it } from "vitest";
import {
	clearRecoverySnapshot,
	createProjectData,
	createProjectSnapshot,
	hasProjectUnsavedChanges,
	loadRecoverySnapshot,
	normalizeProjectEditor,
	PROJECT_VERSION,
	resolveProjectMedia,
	saveRecoverySnapshot,
	validateProjectData,
} from "./projectPersistence";

describe("projectPersistence media compatibility", () => {
  it("round-trips camera face framing and appearance with the project", () => {
    const camera = { webcamFaceTrack: [{ timeMs: 0, cx: .25, cy: .4 }, { timeMs: 1000, cx: .65, cy: .4 }],
      webcamColorGrading: { brightness: 1.2, contrast: .9, saturation: 1.1 } };
    const saved = createProjectData({ screenVideoPath: "C:/recordings/demo.mp4" }, camera);
    const reopened = normalizeProjectEditor(JSON.parse(JSON.stringify(saved)).editor);
    expect(reopened.webcamFaceTrack).toEqual(camera.webcamFaceTrack);
    expect(reopened.webcamColorGrading).toEqual(camera.webcamColorGrading);
    const invalid = normalizeProjectEditor({ webcamFaceTrack: [{ timeMs: -10, cx: 3, cy: -.2 }],
      webcamColorGrading: { brightness: 9, contrast: .1, saturation: -2 } });
    expect(invalid.webcamFaceTrack).toEqual([{ timeMs: 0, cx: 1, cy: 0 }]);
    expect(invalid.webcamColorGrading).toEqual({ brightness: 1.5, contrast: .5, saturation: 0 });
  });
  it("preserves generated zoom anchoring and custom magnification after reopening", () => {
    const zoomRegions = [{ id: "zoom-auto", startMs: 1000, endMs: 4000,
      depth: 3 as const, focus: { cx: 0.4, cy: 0.6 }, focusMode: "auto" as const,
      source: "auto" as const, customScale: 2.35, followCursor: false, anchorTimeMs: 1500 }];
    const saved = createProjectData({ screenVideoPath: "C:/recordings/demo.mp4" }, { zoomRegions });
    expect(normalizeProjectEditor(JSON.parse(JSON.stringify(saved)).editor).zoomRegions).toEqual(zoomRegions);
  });
  it("enables reactive webcam sizing for new and legacy editor state while preserving explicit choices", () => {
    expect(normalizeProjectEditor({}).webcamReactiveZoom).toBe(true);
    expect(normalizeProjectEditor({ webcamReactiveZoom: false }).webcamReactiveZoom).toBe(false);
  });

  it("round-trips linked and independent canvas padding", () => {
    const media = { screenVideoPath: "C:/recordings/demo.mp4" };
    const edges = { top: 38, right: 3, bottom: 10, left: 50 };
    const editor = { padding: 38, paddingEdges: edges };
    const saved = createProjectData(media, editor);
    const reopened = normalizeProjectEditor(JSON.parse(JSON.stringify(saved)).editor);
    expect(reopened).toMatchObject(editor);
    expect(createProjectSnapshot(media, reopened)).toBe(createProjectSnapshot(media, editor));
    expect(normalizeProjectEditor({ padding: 38 }).padding).toBe(38);
  });

  it("round-trips cursor and audio edits without changing the saved snapshot", () => {
    const media = { screenVideoPath: "C:/recordings/proj_test.mp4" };
    const editor = {
      padding: 50,
      showCursor: false,
      cursorSize: 4.2,
      cursorSmoothing: 0.21,
      cursorMotionBlur: 0.8,
      cursorClickBounce: 4.5,
      cursorClipToBounds: false,
      noiseReductionEnabled: true,
      noiseReductionAmount: 0.7,
    };
    const saved = createProjectData(media, editor);
    const reopened = normalizeProjectEditor(JSON.parse(JSON.stringify(saved)).editor);

    expect(reopened).toMatchObject(editor);
    const beforeSave = createProjectSnapshot(media, editor);
    const afterOpen = createProjectSnapshot(media, reopened);
    expect(hasProjectUnsavedChanges(afterOpen, beforeSave)).toBe(false);
    expect(hasProjectUnsavedChanges(createProjectSnapshot(media, { ...reopened, cursorSize: 2 }), afterOpen)).toBe(true);
    expect(hasProjectUnsavedChanges(createProjectSnapshot(media, { ...reopened, noiseReductionEnabled: false }), afterOpen)).toBe(true);
  });

  it("safely defaults missing legacy cursor settings and bounds invalid values", () => {
    expect(normalizeProjectEditor({}).cursorSize).toBe(1.5);
    expect(normalizeProjectEditor({}).showCursor).toBe(true);
    expect(normalizeProjectEditor({ cursorSize: Infinity, cursorSmoothing: -1, cursorMotionBlur: 2, cursorClickBounce: 99 })).toMatchObject({ cursorSize: 1.5, cursorSmoothing: 0, cursorMotionBlur: 1, cursorClickBounce: 5 });
  });

	it("accepts legacy projects with a single videoPath", () => {
		const project = {
			version: 1,
			videoPath: "/tmp/screen.webm",
			editor: {},
		};

		expect(validateProjectData(project)).toBe(true);
		expect(resolveProjectMedia(project)).toEqual({
			screenVideoPath: "/tmp/screen.webm",
		});
	});

	it("creates version 2 projects with explicit media", () => {
		const project = createProjectData(
			{
				screenVideoPath: "/tmp/screen.webm",
				webcamVideoPath: "/tmp/webcam.webm",
			},
			{
				wallpaper: "/wallpapers/wallpaper1.jpg",
				shadowIntensity: 0,
				showBlur: false,
				motionBlurAmount: 0,
				borderRadius: 0,
				padding: 50,
				cropRegion: { x: 0, y: 0, width: 1, height: 1 },
				zoomRegions: [],
				trimRegions: [],
				speedRegions: [],
				annotationRegions: [],
				aspectRatio: "16:9",
				webcamLayoutPreset: "picture-in-picture",
				webcamMaskShape: "circle",
				webcamMirrored: true,
				webcamSizePreset: 25,
				webcamPosition: null,
				exportQuality: "good",
				exportFormat: "mp4",
				noiseReductionEnabled: false,
				noiseReductionAmount: 50,
				gifFrameRate: 15,
				gifLoop: true,
				gifSizePreset: "medium",
				autoZoomEnabled: false,
				autoFocusAll: false,
				showTrimWaveform: true,
				webcamReactiveZoom: false,
				cursorTheme: "default",
			},
		);

		expect(project.version).toBe(PROJECT_VERSION);
		expect(project.media).toEqual({
			screenVideoPath: "/tmp/screen.webm",
			webcamVideoPath: "/tmp/webcam.webm",
		});
		expect(validateProjectData(project)).toBe(true);
	});

	it("normalizes webcam mask shape values safely", () => {
		expect(normalizeProjectEditor({ webcamMaskShape: "rounded" }).webcamMaskShape).toBe("rounded");
		expect(
			normalizeProjectEditor({ webcamMaskShape: "not-a-real-shape" as never }).webcamMaskShape,
		).toBe("rectangle");
	});

	it("normalizes webcam mirroring safely", () => {
		expect(normalizeProjectEditor({ webcamMirrored: true }).webcamMirrored).toBe(true);
		expect(normalizeProjectEditor({ webcamMirrored: false }).webcamMirrored).toBe(false);
		expect(normalizeProjectEditor({ webcamMirrored: "yes" as never }).webcamMirrored).toBe(false);
	});

	it("normalizes blur region type and mosaic block size safely", () => {
		const editor = normalizeProjectEditor({
			annotationRegions: [
				{
					id: "annotation-1",
					startMs: 0,
					endMs: 500,
					type: "blur",
					content: "",
					position: { x: 10, y: 10 },
					size: { width: 20, height: 20 },
					style: {
						color: "#fff",
						backgroundColor: "transparent",
						fontSize: 32,
						fontFamily: "Inter",
						fontWeight: "bold",
						fontStyle: "normal",
						textDecoration: "none",
						textAlign: "center",
					},
					zIndex: 1,
					blurData: {
						type: "mosaic",
						shape: "rectangle",
						color: "black",
						intensity: 999,
						blockSize: 999,
					},
				},
				{
					id: "annotation-2",
					startMs: 0,
					endMs: 500,
					type: "blur",
					content: "",
					position: { x: 10, y: 10 },
					size: { width: 20, height: 20 },
					style: {
						color: "#fff",
						backgroundColor: "transparent",
						fontSize: 32,
						fontFamily: "Inter",
						fontWeight: "bold",
						fontStyle: "normal",
						textDecoration: "none",
						textAlign: "center",
					},
					zIndex: 2,
					blurData: {
						type: "invalid" as never,
						shape: "rectangle",
						color: "invalid" as never,
						intensity: 10,
						blockSize: 0,
					},
				},
			],
		});

		expect(editor.annotationRegions[0].blurData?.type).toBe("mosaic");
		expect(editor.annotationRegions[0].blurData?.color).toBe("black");
		expect(editor.annotationRegions[0].blurData?.intensity).toBe(40);
		expect(editor.annotationRegions[0].blurData?.blockSize).toBe(48);
		expect(editor.annotationRegions[1].blurData?.type).toBe("mosaic");
		expect(editor.annotationRegions[1].blurData?.color).toBe("white");
		expect(editor.annotationRegions[1].blurData?.blockSize).toBe(4);
	});

	it("accepts the dual frame webcam layout preset", () => {
		expect(normalizeProjectEditor({ webcamLayoutPreset: "dual-frame" }).webcamLayoutPreset).toBe(
			"dual-frame",
		);
	});

	it("falls back from dual frame to picture in picture for portrait aspect ratios", () => {
		expect(
			normalizeProjectEditor({
				aspectRatio: "9:16",
				webcamLayoutPreset: "dual-frame",
			}).webcamLayoutPreset,
		).toBe("picture-in-picture");
	});

	it("clears webcamPosition when the normalized preset is not picture in picture", () => {
		expect(
			normalizeProjectEditor({
				webcamLayoutPreset: "dual-frame",
				webcamPosition: { cx: 0.2, cy: 0.8 },
			}).webcamPosition,
		).toBeNull();
	});
});

it("creates stable snapshots for identical project state", () => {
	const media = {
		screenVideoPath: "/tmp/screen.webm",
		webcamVideoPath: "/tmp/webcam.webm",
	};
	const editor = normalizeProjectEditor({
		wallpaper: "/wallpapers/wallpaper1.jpg",
		shadowIntensity: 0,
		showBlur: false,
		motionBlurAmount: 0,
		borderRadius: 0,
		padding: 50,
		cropRegion: { x: 0, y: 0, width: 1, height: 1 },
		zoomRegions: [],
		trimRegions: [],
		speedRegions: [],
		annotationRegions: [],
		aspectRatio: "16:9",
		webcamLayoutPreset: "picture-in-picture",
		webcamMaskShape: "circle",
		exportQuality: "good",
		exportFormat: "mp4",
		gifFrameRate: 15,
		gifLoop: true,
		gifSizePreset: "medium",
	});

	expect(createProjectSnapshot(media, editor)).toBe(createProjectSnapshot(media, editor));
});

it("detects unsaved changes from differing snapshots", () => {
	expect(hasProjectUnsavedChanges(null, null)).toBe(false);
	expect(hasProjectUnsavedChanges("same", "same")).toBe(false);
	expect(hasProjectUnsavedChanges("current", "baseline")).toBe(true);
});

describe("wallpaper legacy normalization", () => {
	it("rewrites pre-fix packaged paths (resources/assets/wallpapers/…)", () => {
		const normalized = normalizeProjectEditor({
			wallpaper: "file:///opt/Openscreen/resources/assets/wallpapers/wallpaper5.jpg",
		});
		expect(normalized.wallpaper).toBe("/wallp/05.jpg");
	});

	it("rewrites new packaged layout (resources/wallpapers/…)", () => {
		const normalized = normalizeProjectEditor({
			wallpaper: "file:///opt/Openscreen/resources/wallpapers/wallpaper3.jpg",
		});
		expect(normalized.wallpaper).toBe("/wallp/03.jpg");
	});

	it("rewrites unpackaged dev layout (public/wallpapers/…)", () => {
		const normalized = normalizeProjectEditor({
			wallpaper: "file:///home/user/project/public/wallpapers/wallpaper1.jpg",
		});
		expect(normalized.wallpaper).toBe("/wallp/01.jpg");
	});

	it("rewrites Windows-style file URLs with drive letter", () => {
		const normalized = normalizeProjectEditor({
			wallpaper: "file:///C:/Users/me/openscreen/resources/wallpapers/wallpaper2.jpg",
		});
		expect(normalized.wallpaper).toBe("/wallp/02.jpg");
	});

	it("leaves canonical relative paths untouched", () => {
		const normalized = normalizeProjectEditor({ wallpaper: "/wallpapers/wallpaper2.jpg" });
		expect(normalized.wallpaper).toBe("/wallpapers/wallpaper2.jpg");
	});

	it("leaves data URIs untouched", () => {
		const dataUri = "data:image/png;base64,AAA";
		expect(normalizeProjectEditor({ wallpaper: dataUri }).wallpaper).toBe(dataUri);
	});

	it("leaves colors and gradients untouched", () => {
		expect(normalizeProjectEditor({ wallpaper: "#1a1a2e" }).wallpaper).toBe("#1a1a2e");
		expect(
			normalizeProjectEditor({ wallpaper: "linear-gradient(90deg, red, blue)" }).wallpaper,
		).toBe("linear-gradient(90deg, red, blue)");
	});

	it("does NOT rewrite user files outside the known install layout", () => {
		const userPath = "file:///home/user/Pictures/wallpapers/wallpaper1.jpg";
		expect(normalizeProjectEditor({ wallpaper: userPath }).wallpaper).toBe(userPath);
	});

	it("falls back to default for bundled paths outside WALLPAPER_PATHS", () => {
		const normalized = normalizeProjectEditor({
			wallpaper: "file:///opt/Openscreen/resources/wallpapers/wallpaper99.jpg",
		});
		expect(normalized.wallpaper).toBe("/wallp/01.jpg");
	});
});

it("preserves camera cutout, fullscreen camera, and timeline cameraLayoutRegions", () => {
  expect(normalizeProjectEditor({ webcamLayoutPreset: "camera-cutout" }).webcamLayoutPreset).toBe("camera-cutout");
  expect(normalizeProjectEditor({ webcamLayoutPreset: "camera-only" }).webcamLayoutPreset).toBe("camera-only");
  const withRegions = normalizeProjectEditor({
    cameraLayoutRegions: [
      { id: "cl-1", startMs: 1000, endMs: 4000, layoutPreset: "camera-cutout" },
      { id: "cl-2", startMs: 4000, endMs: 8000, layoutPreset: "split-screen", webcamSizePreset: 30 },
    ],
  });
  expect(withRegions.cameraLayoutRegions).toHaveLength(2);
  expect(withRegions.cameraLayoutRegions?.[0].layoutPreset).toBe("camera-cutout");
  for (const preset of ["screen-left-webcam-right", "webcam-left-screen-right", "webcam-top-screen-bottom", "screen-top-webcam-bottom", "split-screen", "camera-cutout"] as const) {
    const saved = createProjectData({ screenVideoPath: "C:/screen.mp4", webcamVideoPath: "C:/camera.webm" }, { webcamLayoutPreset: preset, webcamSizePreset: 36 });
    expect(normalizeProjectEditor(JSON.parse(JSON.stringify(saved)).editor)).toMatchObject({ webcamLayoutPreset: preset, webcamSizePreset: 36 });
  }
});

it("saves, loads, filters by source path, and clears recovery snapshots", () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  });

  clearRecoverySnapshot();
  expect(loadRecoverySnapshot()).toBeNull();

  const project = createProjectData({ screenVideoPath: "C:/demo/take.mp4" }, { padding: 32 });
  expect(saveRecoverySnapshot(project)).toBe(true);
  expect(loadRecoverySnapshot("C:/demo/take.mp4")?.project.editor.padding).toBe(32);
  expect(loadRecoverySnapshot("C:/demo/other.mp4")).toBeNull();

  clearRecoverySnapshot();
  expect(loadRecoverySnapshot()).toBeNull();
});
