/**
 * The text behind /llms.txt and /llms-full.txt (https://llmstxt.org), kept
 * apart from the endpoints in src/pages so the tests can check it directly.
 */

export const SITE = "https://heybible.org";

export interface LlmsPost {
  slug: string;
  title: string;
  description: string;
  pubDate: Date;
  author: string;
  body: string;
}

const SUMMARY =
  "Hey Bible is an AI-powered Bible companion: an iOS and Android app for searching Scripture in plain language, " +
  "saving favorites, writing notes, chatting with AI about a passage, and turning verses into art and widgets, " +
  "across translations including ESV, KJV, CSB, NASB, NKJV, NLT and the WEB. It is also the gateway for giving " +
  "AI agents access to the Bible and to a reader's own Hey Bible account, through an OpenClaw skill, an MCP server, " +
  "a CLI, a typed TypeScript SDK and a REST API.";

function day(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Published posts, newest first. */
export function newestFirst<T extends { pubDate: Date }>(posts: T[]): T[] {
  return [...posts].sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf());
}

export function postUrl(slug: string): string {
  return `${SITE}/blog/${slug}/`;
}

function header(): string[] {
  return ["# Hey Bible", "", `> ${SUMMARY}`, ""];
}

export function buildLlmsTxt(posts: LlmsPost[]): string {
  const lines = [
    ...header(),
    "## Site",
    "",
    `- [Hey Bible for AI Agents](${SITE}/agents/): Connect an agent to your Hey Bible account with the OpenClaw skill, the MCP server, the CLI, the SDK or the REST API`,
    `- [Features](${SITE}/features/): Search, favorites, notes, AI chat, widgets, verse art and sharing`,
    `- [Download](${SITE}/download/): Get the app from the App Store or Google Play`,
    "",
    "## Docs",
    "",
    "- [Hey Bible Docs](https://docs.heybible.app): Guides and reference for the app and the developer tools",
    "- [Docs llms.txt](https://docs.heybible.app/llms.txt): The docs index for LLMs",
    "- [Docs llms-full.txt](https://docs.heybible.app/llms-full.txt): The full docs as one text file",
    "- [OpenAPI spec](https://raw.githubusercontent.com/Hey-Bible/hey-bible-client/main/openapi.yaml): The Hey Bible REST API",
    "",
    "## Packages and skills",
    "",
    "- [@hey-bible/client](https://www.npmjs.com/package/@hey-bible/client): Typed TypeScript SDK for the Hey Bible API",
    "- [@hey-bible/mcp](https://www.npmjs.com/package/@hey-bible/mcp): MCP server that gives an agent the Bible and your Hey Bible account",
    "- [@hey-bible/cli](https://www.npmjs.com/package/@hey-bible/cli): Command-line interface for Hey Bible",
    "- [Hey Bible skill on ClawHub](https://clawhub.ai/hey-bible/skills/hey-bible): Agent skill for OpenClaw and compatible agents",
    "",
    "## Podcast",
    "",
    "- [Hey Bible Podcast](https://podcast.heybible.org): The whole World English Bible read aloud, one book at a time",
    "",
    "## Blog",
    "",
    ...newestFirst(posts).map(
      (post) => `- [${post.title}](${postUrl(post.slug)}): ${day(post.pubDate)}. ${post.description}`,
    ),
    "",
    "## Optional",
    "",
    `- [llms-full.txt](${SITE}/llms-full.txt): Every blog post in full, newest first`,
    "",
  ];
  return lines.join("\n");
}

function attribute(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
}

function absolute(path: string): string {
  return path.startsWith("/") ? `${SITE}${path}` : path;
}

const VALUE = String.raw`(?:"[^"]*"|'[^']*'|\{[^{}]*\})`;
const ATTRIBUTE = String.raw`(?:[\w:.-]+(?:=${VALUE})?|\{[^{}]*\})`;
/** Whitespace inside a tag: at most one line break, since a tag never holds a blank line. */
const GAP = String.raw`[ \t]*\n?[ \t]*`;
const SPACE = String.raw`(?:[ \t]+|[ \t]*\n[ \t]*)`;

/**
 * An opening or closing tag named by `name`. On one line anything up to the
 * next `>` counts. A tag may only span lines when what follows its name is
 * shaped like attributes, at least one of them `name="value"`, with no blank
 * line inside, so a stray `<b` in prose can't reach down to a later `> quote`
 * line and delete what's between.
 */
function tagPattern(name: string): string {
  const oneLine = String.raw`<\/?${name}\b[^<>\n]*>`;
  const multiLine = String.raw`<${name}\b(?:${SPACE}${ATTRIBUTE})*?${SPACE}[\w:.-]+=${VALUE}(?:${SPACE}${ATTRIBUTE})*${GAP}\/?>`;
  return `(?:${oneLine}|${multiLine})`;
}

const VIDEO = new RegExp(String.raw`${tagPattern("video")}(?:\s*<\/video>)?`, "g");
const TAG = new RegExp(tagPattern("[A-Za-z][\\w.:-]*"), "g");

/** Rewrites prose: names videos, drops other markup, makes site links absolute. */
function cleanProse(text: string): string {
  return text
    .replace(VIDEO, (tag) => {
      const label = attribute(tag, "aria-label");
      const src = attribute(tag, "src");
      return `[Video${label ? `: ${label}` : ""}]${src ? `(${absolute(src)})` : ""}`;
    })
    .replace(TAG, "")
    .replace(/\]\((\/[^)\s]*)/g, (_m, path: string) => `](${absolute(path)}`);
}

/**
 * A run of prose lines, rewritten as one piece so a tag whose attributes span
 * several lines is still matched. Inline code spans (`...`, ``...``) are left
 * exactly as written.
 */
function cleanProseBlock(lines: string[]): string[] {
  const kept = lines.filter(
    (line) => !/^(import|export)\s.*\sfrom\s/.test(line) && !/^export\s+(const|default|function)\s/.test(line),
  );
  return kept
    .join("\n")
    .split(/((`+)[^\n]*?\2)/)
    .map((part, i) => (i % 3 === 0 ? cleanProse(part) : i % 3 === 1 ? part : ""))
    .join("")
    .split("\n");
}

/**
 * A post's MDX source as Markdown that reads on its own: site-relative links
 * made absolute, a <video> replaced by a line naming it, and any other markup
 * dropped. Code blocks and inline code are left exactly as written.
 */
export function mdxToText(source: string): string {
  const out: string[] = [];
  let prose: string[] = [];
  let fence: string | null = null;
  for (const line of source.split("\n")) {
    const marker = line.match(/^\s*(```+|~~~+)/)?.[1];
    if (fence) {
      out.push(line);
      if (marker && marker[0] === fence[0] && marker.length >= fence.length) fence = null;
      continue;
    }
    if (marker) {
      out.push(...cleanProseBlock(prose));
      prose = [];
      fence = marker;
      out.push(line);
      continue;
    }
    prose.push(line);
  }
  out.push(...cleanProseBlock(prose));
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function buildLlmsFullTxt(posts: LlmsPost[]): string {
  const parts = [...header(), "This file holds every post on the Hey Bible blog in full, newest first.", ""];
  for (const post of newestFirst(posts)) {
    parts.push(
      "---",
      "",
      `# ${post.title}`,
      "",
      `URL: ${postUrl(post.slug)}`,
      `Published: ${day(post.pubDate)}`,
      `Author: ${post.author}`,
      "",
      `> ${post.description}`,
      "",
      mdxToText(post.body),
      "",
    );
  }
  return parts.join("\n");
}
