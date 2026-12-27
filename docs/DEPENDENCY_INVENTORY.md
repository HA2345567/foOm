# Dependency, Asset & GPLv3 FFmpeg Inventory

Generated: 2026-12-16T14:04:54.878Z

## 1. FFmpeg Sidecar (Windows & macOS)

- `--enable-gpl`: present
- `--enable-version3`: present
- `--enable-nonfree`: not present

```text
ffmpeg version 9.0.2-full_build-www.gyan.dev Copyright (c) 2000-2026 the FFmpeg developers
built with gcc 16.2.0 (Rev3, Built by MSYS2 project)
configuration: --enable-gpl --enable-version3 --enable-static --disable-w32threads --disable-autodetect --enable-cairo --enable-fontconfig --enable-iconv --enable-gnutls --enable-lcms2 --enable-libxml2 --enable-gmp --enable-bzlib --enable-lzma --enable-libsnappy --enable-zlib --enable-librist --enable-libsrt --enable-libssh --enable-libzmq --enable-avisynth --enable-libbluray --enable-libcaca --enable-libdvdnav --enable-libdvdread --enable-sdl2 --enable-libaribb24 --enable-libaribcaption --enable-libdav1d --enable-libdavs2 --enable-libopenjpeg --enable-libquirc --enable-libuavs3d --enable-libxevd --enable-libzvbi --enable-liboapv --enable-libqrencode --enable-librav1e --enable-libsvtav1 --enable-libvvenc --enable-libwebp --enable-libx264 --enable-libx265 --enable-libxavs2 --enable-libxeve --enable-libxvid --enable-libaom --enable-libjxl --enable-libsvtjpegxs --enable-libvpx --enable-mediafoundation --enable-libass --enable-frei0r --enable-libfreetype --enable-libfribidi --enable-libharfbuzz --enable-liblensfun --enable-libvidstab --enable-libvmaf --enable-libzimg --enable-amf --enable-cuda-llvm --enable-cuvid --enable-dxva2 --enable-d3d11va --enable-d3d12va --enable-ffnvcodec --enable-libvpl --enable-nvdec --enable-nvenc --enable-vaapi --enable-vulkan --enable-libplacebo --enable-opencl --enable-libcdio --enable-openal --enable-libgme --enable-libmodplug --enable-libopenmpt --enable-libopencore-amrwb --enable-libmp3lame --enable-libshine --enable-libtheora --enable-libtwolame --enable-libvo-amrwbenc --enable-libcodec2 --enable-libilbc --enable-libgsm --enable-liblc3 --enable-libopencore-amrnb --enable-libopus --enable-libspeex --enable-libvorbis --enable-ladspa --enable-libbs2b --enable-libflite --enable-libmysofa --enable-librubberband --enable-libsoxr --enable-chromaprint --enable-whisper
libavutil      61.  1.102 / 61.  1.102
libavcodec     63.  1.102 / 63.  1.102
libavformat    63.  1.102 / 63.  1.102
libavdevice    63.  1.102 / 63.  1.102
libavfilter    12.  1.102 / 12.  1.102
libswscale     10.  1.102 / 10.  1.102
libswresample   7.  1.102 /  7.  1.102

Exiting with exit code 0
```

## 2. Desktop UI Dependencies (`apps/desktop/ui-react/package.json`)

| Package | Version Spec |
| --- | --- |
| `@ffmpeg/ffmpeg` | `^0.12.15` |
| `@ffmpeg/util` | `^0.12.2` |
| `@fix-webm-duration/fix` | `^1.0.1` |
| `@google/generative-ai` | `^0.24.1` |
| `@hookform/resolvers` | `^5.2.2` |
| `@huggingface/transformers` | `^4.3.2` |
| `@mediapipe/tasks-vision` | `^1.2.2` |
| `@radix-ui/react-accordion` | `^1.2.12` |
| `@radix-ui/react-alert-dialog` | `^1.1.15` |
| `@radix-ui/react-aspect-ratio` | `^1.1.8` |
| `@radix-ui/react-avatar` | `^1.1.11` |
| `@radix-ui/react-checkbox` | `^1.3.3` |
| `@radix-ui/react-collapsible` | `^1.1.12` |
| `@radix-ui/react-context-menu` | `^2.2.16` |
| `@radix-ui/react-dialog` | `^1.1.15` |
| `@radix-ui/react-dropdown-menu` | `^2.1.16` |
| `@radix-ui/react-hover-card` | `^1.1.15` |
| `@radix-ui/react-label` | `^2.1.8` |
| `@radix-ui/react-menubar` | `^1.1.16` |
| `@radix-ui/react-navigation-menu` | `^1.2.14` |
| `@radix-ui/react-popover` | `^1.1.15` |
| `@radix-ui/react-progress` | `^1.1.8` |
| `@radix-ui/react-radio-group` | `^1.3.8` |
| `@radix-ui/react-scroll-area` | `^1.2.10` |
| `@radix-ui/react-select` | `^2.2.6` |
| `@radix-ui/react-separator` | `^1.1.8` |
| `@radix-ui/react-slider` | `^1.3.6` |
| `@radix-ui/react-slot` | `^1.2.4` |
| `@radix-ui/react-switch` | `^1.2.6` |
| `@radix-ui/react-tabs` | `^1.1.13` |
| `@radix-ui/react-toggle` | `^1.1.10` |
| `@radix-ui/react-toggle-group` | `^1.1.11` |
| `@radix-ui/react-tooltip` | `^1.2.8` |
| `@tailwindcss/vite` | `^4.2.1` |
| `@tanstack/react-query` | `^5.83.0` |
| `@tanstack/react-router` | `^1.168.0` |
| `@tanstack/router-plugin` | `^1.167.10` |
| `@tauri-apps/api` | `^2.11.0` |
| `@testing-library/react` | `^16.3.2` |
| `@types/uuid` | `^11.0.0` |
| `@uiw/color-convert` | `^2.10.3` |
| `@uiw/react-color-block` | `^2.10.3` |
| `@uiw/react-color-colorful` | `^2.10.3` |
| `class-variance-authority` | `^0.7.1` |
| `clsx` | `^2.1.1` |
| `cmdk` | `^1.1.1` |
| `date-fns` | `^4.1.0` |
| `dnd-timeline` | `^3.1.1` |
| `embla-carousel-react` | `^8.6.0` |
| `framer-motion` | `^12.38.0` |
| `gif.js` | `^0.2.0` |
| `hls.js` | `^1.6.16` |
| `input-otp` | `^1.4.2` |
| `mediabunny` | `^1.45.4` |
| `motion` | `^12.40.0` |
| `mp4-muxer` | `^5.2.2` |
| `pixi-filters` | `^6.1.5` |
| `pixi.js` | `^8.14.0` |
| `react` | `^19.2.0` |
| `react-day-picker` | `^9.14.0` |
| `react-dom` | `^19.2.0` |
| `react-hook-form` | `^7.71.2` |
| `react-icons` | `^5.6.0` |
| `react-resizable-panels` | `^4.6.5` |
| `react-rnd` | `^10.5.3` |
| `recharts` | `^2.15.4` |
| `sonner` | `^2.0.7` |
| `tailwind-merge` | `^3.5.0` |
| `tailwindcss` | `^4.2.1` |
| `tw-animate-css` | `^1.3.4` |
| `uuid` | `^14.0.0` |
| `vaul` | `^1.1.2` |
| `vite-tsconfig-paths` | `^6.0.2` |
| `vitest` | `^4.1.7` |
| `webm-muxer` | `^5.1.4` |
| `zod` | `^3.24.2` |

## 3. Rust Workspace & Lockfile Crates (`Cargo.lock`)

Total locked crates: **504**

| Crate | Version | Source |
| --- | --- | --- |
| `export-engine` | `0.2.0` | workspace |
| `foOm` | `0.2.0` | workspace |
| `motion-engine` | `0.2.0` | workspace |
| `rusqlite` | `0.32.1` | crates.io |
| `rust-core` | `0.2.0` | workspace |
| `serde` | `1.0.229` | crates.io |
| `shared-core` | `0.1.0` | workspace |
| `tauri` | `2.12.5` | crates.io |
| `tokio` | `1.54.1` | crates.io |
| `windows-sys` | `0.45.0` | crates.io |
| `windows-sys` | `0.59.0` | crates.io |
| `windows-sys` | `0.61.2` | crates.io |

## 4. Bundled Runtime Assets

- `apps/desktop/ui-react/public/mediapipe/` — MediaPipe Selfie Segmentation (Apache-2.0)
- `apps/desktop/ui-react/public/models/` & `onnxruntime-web` WASM — Whisper Tiny local transcription runtime (Apache-2.0 / MIT)
- `apps/desktop/ui-react/public/fonts/` — Bundled UI typography assets
