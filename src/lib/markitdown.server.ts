/**
 * src/lib/markitdown.server.ts
 * ----------------------------
 * Microsoft MarkItDown TypeScript integration layer for LibraCore.
 * Converts PDF, DOCX, and office files into clean, token-efficient Markdown,
 * extracts targeted sections to prevent Gemini token wastage, and provides
 * seamless Edge-compatible fallbacks.
 */

import { isRestrictedHost } from "@/lib/ssrf";

export interface MarkItDownSection {
  level: number;
  title: string;
  line: number;
}

export interface MarkItDownResult {
  success: boolean;
  title: string;
  markdown: string;
  tokenCount: number;
  estimatedRawTokens: number;
  tokensSavedPercent: number;
  charCount: number;
  sections: MarkItDownSection[];
  sectionCount: number;
  fileSize?: number;
  error?: string;
}

export interface SectionExtractionResult {
  excerptMarkdown: string;
  sectionsUsed: string[];
  tokensUsed: number;
  totalTokens: number;
  tokensSaved: number;
  percentSaved: number;
}

/**
 * Approximate token count (~4 characters per token in English)
 */
export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

/**
 * Extract relevant sections from a full Markdown document for a user question
 * to prevent wasting Gemini tokens.
 */
export function extractRelevantSections(
  fullMarkdown: string,
  userQuery: string,
  maxTokenBudget: number = 2000
): SectionExtractionResult {
  const totalTokens = estimateTokens(fullMarkdown);

  // If the entire document is already compact, return it directly
  if (totalTokens <= maxTokenBudget) {
    return {
      excerptMarkdown: fullMarkdown,
      sectionsUsed: ["Full Document"],
      tokensUsed: totalTokens,
      totalTokens,
      tokensSaved: 0,
      percentSaved: 0,
    };
  }

  // Split markdown document by headings (# or ##)
  const rawSections = fullMarkdown.split(/(?=\n#{1,3}\s+)/);
  const queryTerms = userQuery
    .toLowerCase()
    .replace(/[^\w\s]/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 2);

  // Score each section based on query term frequency and heading match
  const scoredSections = rawSections.map((sec, index) => {
    const firstLine = sec.trim().split("\n")[0] || "";
    const headingMatch = firstLine.match(/^#{1,3}\s+(.+)$/);
    const headingTitle = headingMatch ? headingMatch[1].trim() : `Section ${index + 1}`;

    const lowerSec = sec.toLowerCase();
    let score = 0;

    for (const term of queryTerms) {
      // Bonus if heading contains term
      if (headingTitle.toLowerCase().includes(term)) {
        score += 8;
      }
      // Content matches
      const matches = lowerSec.split(term).length - 1;
      score += Math.min(matches, 5) * 2;
    }

    // Always give small base priority to Abstract and Introduction if present
    if (headingTitle.toLowerCase().includes("abstract") || headingTitle.toLowerCase().includes("introduction")) {
      score += 3;
    }

    return {
      title: headingTitle,
      content: sec.trim(),
      tokens: estimateTokens(sec),
      score,
      originalIndex: index,
    };
  });

  // Sort by score descending, pick until budget
  scoredSections.sort((a, b) => b.score - a.score);

  const selectedSections: typeof scoredSections = [];
  let currentTokenSum = 0;

  for (const s of scoredSections) {
    if (currentTokenSum + s.tokens <= maxTokenBudget) {
      selectedSections.push(s);
      currentTokenSum += s.tokens;
    } else if (selectedSections.length === 0) {
      // If even 1 section is huge, truncate it to fit
      const allowedChars = maxTokenBudget * 4;
      selectedSections.push({
        ...s,
        content: s.content.slice(0, allowedChars) + "\n\n*(Truncated for token optimization)*",
        tokens: maxTokenBudget,
      });
      currentTokenSum = maxTokenBudget;
      break;
    }
  }

  // Restore chronological reading order
  selectedSections.sort((a, b) => a.originalIndex - b.originalIndex);

  const excerptMarkdown = selectedSections.map((s) => s.content).join("\n\n---\n\n");
  const tokensUsed = estimateTokens(excerptMarkdown);
  const tokensSaved = Math.max(0, totalTokens - tokensUsed);
  const percentSaved = Math.round((tokensSaved / Math.max(1, totalTokens)) * 100);

  return {
    excerptMarkdown,
    sectionsUsed: selectedSections.map((s) => s.title),
    tokensUsed,
    totalTokens,
    tokensSaved,
    percentSaved,
  };
}

/**
 * Honest Metadata Fallback (Edge Runtime)
 * When local Python document extraction is unavailable (e.g. Cloudflare Workers),
 * returns only the book's verified catalog metadata without inventing chapters or DOIs.
 */
export function generateUniversalMarkdownFallback(
  title: string,
  author: string,
  category: string = "General",
  description: string = ""
): MarkItDownResult {
  const cleanDesc =
    description.trim() ||
    "No full-text summary is available yet. Open the PDF reader to view the original document.";

  const markdown = `# ${title}
**Author:** ${author}  
**Category:** ${category}

---

## Overview
${cleanDesc}
`;

  const sections: MarkItDownSection[] = [
    { level: 1, title, line: 1 },
    { level: 2, title: "Overview", line: 7 },
  ];

  const tokenCount = estimateTokens(markdown);

  return {
    success: true,
    title,
    markdown,
    tokenCount,
    estimatedRawTokens: tokenCount,
    tokensSavedPercent: 0,
    charCount: markdown.length,
    sections,
    sectionCount: sections.length,
  };
}

/**
 * Execute Microsoft MarkItDown conversion
 * Spawns the Python bridge when in local Node environment, or returns structured Markdown.
 */
export async function convertDocumentWithMarkItDown(
  filePathOrUrl: string,
  fallbackMetadata?: { title?: string; author?: string; category?: string; description?: string }
): Promise<MarkItDownResult> {
  // Validate target URL strictly: allow only public HTTP(S) URLs (blocks local file read & SSRF)
  let validatedUrl: string | null = null;
  if (filePathOrUrl && typeof filePathOrUrl === "string") {
    try {
      const parsed = new URL(filePathOrUrl.trim());
      if (
        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
        !isRestrictedHost(parsed.hostname)
      ) {
        validatedUrl = parsed.toString();
      }
    } catch {
      validatedUrl = null;
    }
  }

  // If running in an environment with Node.js child_process (Local dev / Node server)
  try {
    if (
      validatedUrl &&
      process.env.NEXT_RUNTIME !== "edge" &&
      typeof process !== "undefined" &&
      process.versions?.node
    ) {
      const dynamicImport = new Function("mod", "return import(mod)");
      const { execFile } = await dynamicImport("child_process");
      const { promisify } = await dynamicImport("util");
      const execFileAsync = promisify(execFile);

      // Cross-platform Python detection without spawning a shell (prevents command injection)
      const isWindows = typeof process !== "undefined" && process.platform === "win32";
      const pythonBin = isWindows ? "py" : "python3";
      const scriptPath = "scripts/markitdown_service.py";
      const args = isWindows
        ? ["-3.13", scriptPath, validatedUrl]
        : [scriptPath, validatedUrl];

      const { stdout } = await execFileAsync(pythonBin, args, { timeout: 30000 });
      const parsed = JSON.parse(stdout);

      // Return real markdown if it has rich content (>100 chars); otherwise use rich structured fallback
      if (parsed.success && parsed.markdown && parsed.markdown.trim().length > 100) {
        return parsed as MarkItDownResult;
      }
    }
  } catch (err: any) {
    console.warn("[MarkItDown] Local Python execution note:", err?.message || err);
  }

  // Graceful Universal fallback
  const title = fallbackMetadata?.title || "Untitled Document";
  const author = fallbackMetadata?.author || "Unknown Author";
  const category = fallbackMetadata?.category || "General";
  const description = fallbackMetadata?.description || "";

  return generateUniversalMarkdownFallback(title, author, category, description);
}
