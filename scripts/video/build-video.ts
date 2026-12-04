import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import type { SceneManifestEntry, ZoomEvent } from "./record-system-demo";

const CLIPS_DIR = resolve("output/videos/clips");
const OUT_DIR = resolve("output/videos");
const WIDTH = 1920;
const HEIGHT = 1080;

function ffprobeDuration(filePath: string): number {
  const out = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath,
    ],
    { encoding: "utf8" }
  ).trim();
  const parsed = Number.parseFloat(out);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 10;
}

function buildZoomFilter(zoomEvents: ZoomEvent[], actualDuration: number): string {
  const z: ZoomEvent = zoomEvents[0] ?? {
    startSec: Math.min(4.0, Math.max(1.0, actualDuration * 0.2)),
    endSec: Math.min(actualDuration - 1.0, Math.max(6.0, actualDuration * 0.6)),
    x: 960,
    y: 480,
    w: 960,
    h: 540,
    scale: 1.35,
  };
  const ramp = 0.6;
  const s = z.startSec.toFixed(2);
  const sIn = (z.startSec + ramp).toFixed(2);
  const eOut = Math.max(z.startSec + ramp, z.endSec - ramp).toFixed(2);
  const e = z.endSec.toFixed(2);
  const targetScale = Math.min(1.55, Math.max(1.2, z.scale));

  // Clamp center so zoomed crop stays strictly inside 1920x1080
  const cx = Math.min(WIDTH - 100, Math.max(100, Math.round(z.x)));
  const cy = Math.min(HEIGHT - 100, Math.max(100, Math.round(z.y)));

  // Piecewise linear progress p(t) in [0, 1]
  const pExpr = `if(lt(t,${s}),0,if(lt(t,${sIn}),(t-${s})/${ramp},if(lt(t,${eOut}),1,if(lt(t,${e}),(${e}-t)/${ramp},0))))`;
  const zoomFactorExpr = `(1+(${(targetScale - 1).toFixed(3)})*(${pExpr}))`;
  const wExpr = `max(640,trunc(${WIDTH}/(${zoomFactorExpr})/2)*2)`;
  const hExpr = `max(360,trunc(${HEIGHT}/(${zoomFactorExpr})/2)*2)`;
  const xExpr = `min(max(0,${cx}-(${wExpr})/2),${WIDTH}-(${wExpr}))`;
  const yExpr = `min(max(0,${cy}-(${hExpr})/2),${HEIGHT}-(${hExpr}))`;

  return `fps=30,scale=${WIDTH}:${HEIGHT}:flags=lanczos,crop=w='${wExpr}':h='${hExpr}':x='${xExpr}':y='${yExpr}':exact=1,scale=${WIDTH}:${HEIGHT}:flags=lanczos,setsar=1`;
}

function formatSrtTime(sec: number): string {
  const totalMs = Math.max(0, Math.round(sec * 1000));
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const s = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const manifestPath = join(CLIPS_DIR, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as SceneManifestEntry[];

  const mp4Paths: string[] = [];
  const srtBlocks: string[] = [];
  let srtIndex = 1;
  let timelineOffset = 0;

  for (const scene of manifest) {
    const outMp4 = join(CLIPS_DIR, `${scene.id}.mp4`);
    const actualDuration = ffprobeDuration(scene.webmPath);
    const vf = buildZoomFilter(scene.zoomEvents, actualDuration);

    console.log(`🎞️  Rendering [${scene.id}] (${actualDuration.toFixed(1)}s, zoomEvents=${scene.zoomEvents.length}) -> ${outMp4}`);
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-i",
        scene.webmPath,
        "-vf",
        vf,
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        outMp4,
      ],
      { stdio: "inherit" }
    );
    mp4Paths.push(outMp4);

    for (const cue of scene.captions) {
      const start = timelineOffset + Math.min(cue.startSec, Math.max(0, actualDuration - 0.5));
      const end = timelineOffset + Math.min(cue.endSec, actualDuration);
      if (end > start) {
        srtBlocks.push(`${srtIndex++}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${cue.text}\n`);
      }
    }
    timelineOffset += actualDuration;
  }

  const concatListPath = join(CLIPS_DIR, "concat.txt");
  writeFileSync(
    concatListPath,
    mp4Paths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n") + "\n",
    "utf8"
  );

  const srtPath = join(OUT_DIR, "cha-bagan-ops-full-demo-5min.srt");
  writeFileSync(srtPath, srtBlocks.join("\n"), "utf8");

  const finalMp4 = join(OUT_DIR, "cha-bagan-ops-full-demo-5min.mp4");
  console.log(`\n🚀 Concatenating ${mp4Paths.length} clips into ${finalMp4} (~${timelineOffset.toFixed(1)}s)...`);
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "concat",
      "-safe",
      "0",
      "-i",
      concatListPath,
      "-i",
      srtPath,
      "-c:v",
      "copy",
      "-c:s",
      "mov_text",
      "-metadata:s:s:0",
      "language=eng",
      "-movflags",
      "+faststart",
      finalMp4,
    ],
    { stdio: "inherit" }
  );

  console.log(`\n✅ Master video ready: ${finalMp4}`);
  console.log(`✅ Subtitles ready: ${srtPath}`);
}

main();
