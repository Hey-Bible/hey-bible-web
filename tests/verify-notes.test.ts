import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf-8");

describe("Verification notes", () => {
  const config = read(".supermog.yml");
  const notesPath = config.match(/^\s+notes:\s*(\S+)/m)?.[1];

  it("points supermog at a notes file that exists", () => {
    expect(notesPath).toBe("docs/VERIFY.md");
    expect(existsSync(join(root, notesPath!))).toBe(true);
  });

  it("brings the site up with the project's package manager and wrangler dev", () => {
    const notes = read(notesPath!);
    expect(existsSync(join(root, "package-lock.json"))).toBe(true);
    expect(notes).toContain("npm ci");
    expect(notes).toContain("npm run build");
    expect(notes).toMatch(/wrangler@\d+ dev/);
  });

  it("names the Wrangler settings the notes say only wrangler dev applies", () => {
    const notes = read(notesPath!);
    const wrangler = read("wrangler.jsonc");
    for (const setting of ["not_found_handling", "run_worker_first"]) {
      expect(wrangler).toContain(setting);
      expect(notes).toContain(setting);
    }
  });

  it("gates verification on the notes and the config themselves", () => {
    expect(config).toContain('"docs/VERIFY.md"');
    expect(config).toContain('".supermog.yml"');
  });
});
