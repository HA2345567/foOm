#!/usr/bin/env node
/**
 * @file screenstudio-agent-cli.mjs
 * @description Agent Automation CLI for foOom screen recorder projects.
 * Provides programmatic read/write control over project documents, timeline slices,
 * and zoom keyframes — achieving full parity with Screen Studio's CDP/CLI automation
 * (ShawnPana/screenstudio-cli) on foOom's Tauri 2 + Rust architecture.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

function resolveAppDataRoot() {
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'foOm');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'foOm');
  }
  return path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'foom');
}

function resolveRecordingsDir() {
  return path.join(resolveAppDataRoot(), 'recordings');
}

function listProjects() {
  const dir = resolveRecordingsDir();
  if (!fs.existsSync(dir)) {
    return [];
  }
  const files = fs.readdirSync(dir);
  const projects = [];
  for (const file of files) {
    if (file.endsWith('.json')) {
      try {
        const raw = fs.readFileSync(path.join(dir, file), 'utf8');
        const doc = JSON.parse(raw);
        if (doc && doc.id) {
          const videoPath = path.join(dir, `${doc.id}.mp4`);
          projects.push({
            id: doc.id,
            name: doc.name || 'Untitled',
            duration: doc.duration || 0,
            hasVideo: fs.existsSync(videoPath),
            filePath: path.join(dir, file),
            zoomCount: doc.editorState?.zoomRegions?.length || 0,
            sliceCount: doc.editorState?.speedRegions?.length || 0,
          });
        }
      } catch {
        // Skip unparseable files
      }
    }
  }
  return projects;
}

function loadProject(projectId) {
  const dir = resolveRecordingsDir();
  const filePath = path.join(dir, `${projectId}.json`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Project file not found: ${filePath}`);
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  return { doc: JSON.parse(raw), filePath };
}

function saveProject(filePath, doc) {
  doc.updatedAt = new Date().toISOString();
  fs.writeFileSync(filePath, JSON.stringify(doc, null, 2), 'utf8');
}

function printUsage() {
  console.log(`
foOom Agent Automation CLI (Screen Studio Parity)
Usage:
  node scripts/screenstudio-agent-cli.mjs list
  node scripts/screenstudio-agent-cli.mjs inspect <projectId> [--json]
  node scripts/screenstudio-agent-cli.mjs zoom:list <projectId>
  node scripts/screenstudio-agent-cli.mjs zoom:add <projectId> --time <ms> [--scale <num>] [--x <0..1>] [--y <0..1>] [--duration <ms>]
  node scripts/screenstudio-agent-cli.mjs zoom:remove <projectId> --id <zoomId>
  node scripts/screenstudio-agent-cli.mjs slice:speed <projectId> --start <ms> --end <ms> --speed <multiplier>
  node scripts/screenstudio-agent-cli.mjs export:summary <projectId>
`);
}

function parseArgs(args) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (next && !next.startsWith('--')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

async function main() {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.length === 0) {
    printUsage();
    process.exit(0);
  }

  const { positional, flags } = parseArgs(rawArgs);
  const command = positional[0];
  const targetId = positional[1];

  switch (command) {
    case 'list': {
      const projects = listProjects();
      console.log(`Found ${projects.length} project(s) in ${resolveRecordingsDir()}:`);
      console.table(projects);
      break;
    }

    case 'inspect': {
      if (!targetId) {
        console.error('Error: Project ID required');
        process.exit(1);
      }
      const { doc } = loadProject(targetId);
      if (flags.json) {
        console.log(JSON.stringify(doc, null, 2));
      } else {
        console.log(`\nProject: ${doc.name} (${doc.id})`);
        console.log(`Duration: ${(doc.duration / 1000).toFixed(2)}s | Resolution: ${doc.width}x${doc.height}`);
        console.log(`Zooms: ${doc.editorState?.zoomRegions?.length || 0}`);
        console.log(`Speed Regions: ${doc.editorState?.speedRegions?.length || 0}`);
        console.log(`Wallpaper: ${doc.editorState?.wallpaper || 'default'}`);
        console.log(`Cursor Smoothing: ${doc.editorState?.cursorVisualSettings?.smoothing ?? 'default'}`);
      }
      break;
    }

    case 'zoom:list': {
      if (!targetId) {
        console.error('Error: Project ID required');
        process.exit(1);
      }
      const { doc } = loadProject(targetId);
      const zooms = doc.editorState?.zoomRegions || [];
      console.log(`Zoom Regions (${zooms.length}):`);
      console.table(
        zooms.map((z) => ({
          id: z.id,
          startMs: z.startMs,
          endMs: z.endMs,
          duration: `${((z.endMs - z.startMs) / 1000).toFixed(2)}s`,
          depth: z.depth,
          focus: `(${z.focus.cx.toFixed(3)}, ${z.focus.cy.toFixed(3)})`,
          source: z.source || 'manual',
        }))
      );
      break;
    }

    case 'zoom:add': {
      if (!targetId) {
        console.error('Error: Project ID required');
        process.exit(1);
      }
      const timeMs = Number.parseInt(flags.time, 10);
      if (Number.isNaN(timeMs)) {
        console.error('Error: --time <ms> is required');
        process.exit(1);
      }
      const durationMs = Number.parseInt(flags.duration || '3200', 10);
      const cx = Number.parseFloat(flags.x || '0.5');
      const cy = Number.parseFloat(flags.y || '0.5');
      const depth = flags.scale && Number.parseFloat(flags.scale) > 1.8 ? 'deep' : 'standard';

      const { doc, filePath } = loadProject(targetId);
      if (!doc.editorState) doc.editorState = {};
      if (!doc.editorState.zoomRegions) doc.editorState.zoomRegions = [];

      // Screen Studio Lead-in Anticipation: start camera pan 500ms before action
      const leadInMs = 500;
      const startMs = Math.max(0, timeMs - leadInMs);
      const endMs = startMs + durationMs;

      const newRegion = {
        id: `zoom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        startMs,
        endMs,
        depth,
        focus: { cx, cy },
        source: 'manual',
        anchorTimeMs: timeMs,
      };

      doc.editorState.zoomRegions.push(newRegion);
      doc.editorState.zoomRegions.sort((a, b) => a.startMs - b.startMs);
      saveProject(filePath, doc);

      console.log(`Added zoom region [${startMs}ms - ${endMs}ms] focus (${cx}, ${cy}) to project ${targetId}`);
      break;
    }

    case 'zoom:remove': {
      if (!targetId) {
        console.error('Error: Project ID required');
        process.exit(1);
      }
      const zoomId = flags.id;
      if (!zoomId) {
        console.error('Error: --id <zoomId> is required');
        process.exit(1);
      }
      const { doc, filePath } = loadProject(targetId);
      const initialCount = doc.editorState?.zoomRegions?.length || 0;
      if (doc.editorState?.zoomRegions) {
        doc.editorState.zoomRegions = doc.editorState.zoomRegions.filter((z) => z.id !== zoomId);
      }
      if (doc.editorState?.zoomRegions?.length === initialCount) {
        console.warn(`Zoom ID ${zoomId} not found.`);
      } else {
        saveProject(filePath, doc);
        console.log(`Removed zoom region ${zoomId} from project ${targetId}`);
      }
      break;
    }

    case 'slice:speed': {
      if (!targetId) {
        console.error('Error: Project ID required');
        process.exit(1);
      }
      const startMs = Number.parseInt(flags.start, 10);
      const endMs = Number.parseInt(flags.end, 10);
      const speed = Number.parseFloat(flags.speed || '2.0');
      if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
        console.error('Error: --start <ms> and --end <ms> are required');
        process.exit(1);
      }

      const { doc, filePath } = loadProject(targetId);
      if (!doc.editorState) doc.editorState = {};
      if (!doc.editorState.speedRegions) doc.editorState.speedRegions = [];

      doc.editorState.speedRegions.push({
        id: `speed-${Date.now()}`,
        startMs,
        endMs,
        speed,
      });
      saveProject(filePath, doc);
      console.log(`Set speed ${speed}x for interval [${startMs}ms - ${endMs}ms] in project ${targetId}`);
      break;
    }

    case 'export:summary': {
      if (!targetId) {
        console.error('Error: Project ID required');
        process.exit(1);
      }
      const { doc } = loadProject(targetId);
      const est = {
        projectId: doc.id,
        durationSeconds: (doc.duration / 1000).toFixed(2),
        aspectRatio: doc.editorState?.aspectRatio || '16:9',
        resolution: `${doc.width}x${doc.height}`,
        exportFormat: doc.editorState?.exportSettings?.format || 'mp4',
        exportQuality: doc.editorState?.exportSettings?.quality || 'good',
        totalZooms: doc.editorState?.zoomRegions?.length || 0,
        totalSpeedRegions: doc.editorState?.speedRegions?.length || 0,
        noiseReduction: doc.editorState?.exportSettings?.noiseReduction?.enabled || false,
      };
      console.log('\nExport Readiness & Parameters:');
      console.table([est]);
      break;
    }

    default:
      console.error(`Unknown command: ${command}`);
      printUsage();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error('CLI Execution Error:', err.message);
  process.exit(1);
});
