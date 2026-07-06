import { showToast, Toast } from "@raycast/api";
import type { DocEntry } from "./types";

const LLMS_URL = "https://orpc.dev/llms.txt";
const SITEMAP_URL = "https://orpc.dev/sitemap.xml";
const BASE_URL = "https://orpc.dev";

const contentCache = new Map<string, string>();

export async function fetchDocs(): Promise<DocEntry[]> {
  try {
    const response = await fetch(LLMS_URL);
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`);
    }
    const text = await response.text();
    const entries = dedupeEntries(parseLlmsTxt(text));
    if (entries.length === 0) {
      throw new Error("No entries found in llms.txt");
    }
    return entries;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await showToast(Toast.Style.Failure, "Falling back to sitemap", `llms.txt failed: ${message}`);

    const response = await fetch(SITEMAP_URL);
    if (!response.ok) {
      throw new Error(`Sitemap fetch failed: ${response.status} ${response.statusText}`);
    }
    const xml = await response.text();
    const entries = dedupeEntries(parseSitemap(xml));
    if (entries.length === 0) {
      throw new Error("No entries found in fallback sitemap");
    }
    return entries;
  }
}

export async function fetchDocContent(markdownUrl: string): Promise<string> {
  const cached = contentCache.get(markdownUrl);
  if (cached !== undefined) {
    return cached;
  }

  let response: Response;
  try {
    response = await fetch(markdownUrl);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to fetch documentation content from ${markdownUrl}: ${message}`);
  }

  if (!response.ok) {
    throw new Error(
      `Failed to fetch documentation content from ${markdownUrl}: ${response.status} ${response.statusText}`,
    );
  }

  const text = await response.text();
  const content = stripFrontmatter(text);
  contentCache.set(markdownUrl, content);
  return content;
}

function stripFrontmatter(text: string): string {
  return text.replace(/^---\n[\s\S]*?\n---\n?/, "");
}

function parseLlmsTxt(text: string): DocEntry[] {
  const entries: DocEntry[] = [];
  const lines = text.split("\n");
  let currentSection = "";

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (line.startsWith("### ")) {
      currentSection = line.slice(4).trim();
      continue;
    }

    if (!line.startsWith("- [") || !line.includes("](")) {
      continue;
    }

    const match = line.match(/^-\s*\[([^\]]+)\]\(([^)]+)\)\s*:?\s*(.*)$/);
    if (!match) {
      continue;
    }

    const [, title, rawPath, description] = match;
    const markdownUrl = rawPath.endsWith(".md")
      ? `${BASE_URL}${rawPath}`
      : `${BASE_URL}${rawPath}.md`;
    const url = rawPath.endsWith(".md")
      ? `${BASE_URL}${rawPath.slice(0, -3)}`
      : `${BASE_URL}${rawPath}`;

    entries.push({
      title: title.trim(),
      url,
      markdownUrl,
      section: currentSection || "Other",
      description: description.trim(),
    });
  }

  return entries;
}

function parseSitemap(xml: string): DocEntry[] {
  const entries: DocEntry[] = [];
  const matches = xml.matchAll(/<loc>([^<]+)<\/loc>/g);

  for (const match of matches) {
    const url = match[1].trim();
    if (!url.startsWith(`${BASE_URL}/docs/`)) {
      continue;
    }

    const normalizedUrl = url.replace(/\/$/, "");
    const markdownUrl = `${normalizedUrl}.md`;
    const path = normalizedUrl.replace(`${BASE_URL}/`, "");
    const segments = path.split("/").filter(Boolean);
    const section = segments.length > 1 ? capitalize(segments[0]) : "Documentation";
    const slug = segments[segments.length - 1] || "";
    const title = slug
      .split("-")
      .map((word) => capitalize(word))
      .join(" ");

    entries.push({
      title,
      url: normalizedUrl,
      markdownUrl,
      section,
      description: "",
    });
  }

  return entries;
}

function capitalize(word: string): string {
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : "";
}

// URLをキーにして重複エントリを除去し、最初の出現を保持する
function dedupeEntries(entries: DocEntry[]): DocEntry[] {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    if (seen.has(entry.url)) {
      return false;
    }
    seen.add(entry.url);
    return true;
  });
}
