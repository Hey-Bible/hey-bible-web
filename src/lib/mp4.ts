import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Pixel size of an MP4's first picture track, read from its tkhd box. Sound
 * tracks have a 0×0 tkhd and are skipped. Undefined when there is no picture.
 */
export function videoSize(mp4: Uint8Array): { width: number; height: number } | undefined {
  const view = new DataView(mp4.buffer, mp4.byteOffset, mp4.byteLength);
  const latin1 = new TextDecoder("latin1").decode(mp4);
  for (let at = latin1.indexOf("tkhd"); at >= 4; at = latin1.indexOf("tkhd", at + 4)) {
    // Width and height are 16.16 fixed point, the last 8 bytes of the box.
    const end = at - 4 + view.getUint32(at - 4);
    const width = view.getUint32(end - 8) >>> 16;
    const height = view.getUint32(end - 4) >>> 16;
    if (width > 0 && height > 0) return { width, height };
  }
  return undefined;
}

/** The pixel size of a video the site serves from public/, such as "/video/og.mp4". */
export function publicVideoSize(path: string, publicDir = join(process.cwd(), "public")) {
  const size = videoSize(readFileSync(join(publicDir, path)));
  if (!size) throw new Error(`${path} has no video track`);
  return size;
}
