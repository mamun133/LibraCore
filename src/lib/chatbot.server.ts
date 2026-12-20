import { GoogleGenAI } from "@google/genai";
import { createClient as createServerSupabase } from "@/integrations/supabase/server";
import {
  convertDocumentWithMarkItDown,
  extractRelevantSections,
  type SectionExtractionResult,
} from "@/lib/markitdown.server";

export type ChatHistoryItem = {
  role: "user" | "assistant" | "model" | "system";
  text: string;
};

export type ChatbotResponse = {
  reply: string;
  suggestions: string[];
};

type CatalogBookSummary = {
  id: string;
  title: string;
  author: string;
  category: string;
  file_type: string;
  description: string | null;
};

const DEFAULT_SUGGESTIONS = [
  "📚 What books are in the catalog right now?",
  "🔍 Help me find a book by topic or author",
  "🎧 Are there any audiobooks available?",
  "💡 How do I borrow, bookmark, or download books?",
];

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";

let cachedCatalog: CatalogBookSummary[] | null = null;
let lastCacheTimestamp = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Fetch books and categories from Supabase with in-memory caching
 */
export async function fetchCatalogContext(): Promise<CatalogBookSummary[]> {
  const now = Date.now();
  if (cachedCatalog && now - lastCacheTimestamp < CACHE_TTL_MS) {
    return cachedCatalog;
  }

  try {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase
      .from("books")
      .select("id, title, author, description, file_type, categories ( name )")
      .eq("is_archived", false)
      .limit(16);

    if (!error && data && data.length > 0) {
      cachedCatalog = (data as any[]).map((b: any) => ({
        id: b.id,
        title: b.title,
        author: b.author,
        category: b.categories?.name || "General",
        file_type: b.file_type?.toUpperCase() || "PDF",
        description: b.description ? b.description.slice(0, 120) : null,
      }));
      lastCacheTimestamp = now;
      return cachedCatalog;
    }
  } catch (err) {
    console.warn("[Chatbot] Could not query catalog context from Supabase:", err);
  }

  return [];
}

let geminiClientInstance: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!geminiClientInstance) {
    const apiKey = process.env.GEMINI_API_KEY || "";
    geminiClientInstance = new GoogleGenAI({ apiKey });
  }
  return geminiClientInstance;
}

/**
 * High-speed generation with speculative execution (gemini-3.5-flash with staggered gemini-3.5-flash-lite backup)
 * Never invokes gemini-flash-latest (known timeout/queue bug on Google AI Studio endpoint)
 */
async function generateWithFallback(contents: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const abortController = new AbortController();

  const fetchModel = async (model: string, timeoutMs = 9000): Promise<string> => {
    const tStart = Date.now();
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    // Combine component abort with timeout
    const combinedSignal = AbortSignal.any
      ? AbortSignal.any([abortController.signal, timeoutSignal])
      : abortController.signal;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: combinedSignal,
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: contents }] }],
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(`HTTP ${res.status}: ${err?.error?.message || "Error"}`);
    }

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("Empty candidate");

    console.log(`[Gemini REST] Model ${model} succeeded in ${Date.now() - tStart}ms`);
    return text;
  };

  try {
    // 1. Immediately fire primary model: gemini-3.5-flash
    const primary = fetchModel(GEMINI_MODEL, 9500);

    // 2. If primary hasn't resolved within 3200ms, launch fast gemini-3.5-flash-lite in parallel
    let timer: NodeJS.Timeout | null = null;
    const backup = new Promise<string>((resolve, reject) => {
      timer = setTimeout(() => {
        fetchModel("gemini-3.5-flash-lite", 7500).then(resolve).catch(reject);
      }, 3200);
    });

    // Whichever finishes first fulfills the request
    const winner = await Promise.any([primary, backup]);
    if (timer) clearTimeout(timer);
    abortController.abort();
    return winner;
  } catch (err: any) {
    console.warn("[Gemini REST] Speculative race error, trying SDK fallback:", err?.message || err);
  }

  // 3. Resilient SDK fallback
  try {
    const ai = getGeminiClient();
    const res = await ai.models.generateContent({ model: "gemini-3.5-flash-lite", contents });
    if (res.text) return res.text;
  } catch (err: any) {
    console.warn("[Gemini SDK] SDK fallback error:", err?.message || err);
  }

  return null;
}

/**
 * Global AI Librarian Chat Handler
 */
export async function chatWithLibrarian(
  messages: ChatHistoryItem[],
  userContext?: { userName?: string; role?: string }
): Promise<ChatbotResponse> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      reply:
        "Hello! I am your **LibraCore AI Librarian**. (Notice: `GEMINI_API_KEY` is not set yet in `.env.local`. " +
        "Once configured with your Google AI Studio key, I can answer questions and recommend exact books from the library.)\n\n" +
        "You can explore our academic holdings:\n" +
        "- [Browse Library Catalog](/)\n" +
        "- [Academic Disciplines & Taxonomies](/categories)\n" +
        "- [Scholar Research Workspace](/dashboard)",
      suggestions: DEFAULT_SUGGESTIONS,
    };
  }

  try {
    const catalog = await fetchCatalogContext();
    const catalogSummary = catalog
      .map(
        (b) =>
          `- [${b.title}](/books/${b.id}) by ${b.author} [Format: ${b.file_type}, Category: ${b.category}]: ${b.description || "Academic text"}`
      )
      .join("\n");

    const systemPrompt = `You are LibraCore AI, an erudite, helpful academic digital librarian and research assistant.
Always format resource recommendations with markdown links using the EXACT relative path format: [Book Title](/books/BOOK_ID).
Available Books in LibraCore Repository:
${catalogSummary}

Guidelines:
1. When recommending books from the catalog, strictly use the link format [Title](/books/<id>) so users can navigate directly to the book.
2. Be intellectual, concise, encouraging, and clear.
3. If asked about study topics, explain the concept simply and cite the best matching book from the catalog.
4. Current user: ${userContext?.userName || "Reader"}.`;

    const chatHistory = messages
      .map((m) => `${m.role === "assistant" || m.role === "model" ? "LIBRARIAN" : "USER"}: ${m.text}`)
      .join("\n\n");

    const prompt = `${systemPrompt}\n\nChat History:\n${chatHistory}\n\nLIBRARIAN:`;
    const reply = await generateWithFallback(prompt);

    // Generate dynamic suggestions
    const suggestions: string[] = [
      "📖 Tell me more about this recommendation",
      "🔍 What other formats are available?",
      "📚 Show related academic papers",
    ];

    return {
      reply: reply || "I was unable to retrieve a response from the library archive at this moment.",
      suggestions,
    };
  } catch (error) {
    console.error("[Chatbot Error]:", error);
    return {
      reply:
        "The LibraCore AI Librarian service is temporarily unavailable. Please verify your connection or GEMINI_API_KEY.",
      suggestions: DEFAULT_SUGGESTIONS,
    };
  }
}

/**
 * Contextual Book Q&A for /books/[id] grounded with Microsoft MarkItDown
 */
export async function askBookContextualQuestion({
  bookTitle,
  author,
  category,
  description,
  question,
  fileUrl,
  markdownContent,
}: {
  bookTitle: string;
  author: string;
  category?: string;
  description?: string;
  question: string;
  fileUrl?: string;
  markdownContent?: string;
}): Promise<{ reply: string; markitdownMetrics?: SectionExtractionResult }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      reply: `Contextual Q&A for "${bookTitle}" by ${author}: Please set GEMINI_API_KEY in .env.local to activate live book analysis.`,
    };
  }

  try {
    let markitdownMetrics: SectionExtractionResult | undefined;
    let manuscriptContext = "";

    // 1. Process with MarkItDown to prevent wasting Gemini tokens
    if (markdownContent) {
      markitdownMetrics = extractRelevantSections(markdownContent, question, 1500);
      manuscriptContext = `
Grounded Document Excerpt (Extracted via LibraCore AI Intelligence — Saved ${markitdownMetrics.percentSaved}% prompt tokens):
Sections Selected: ${markitdownMetrics.sectionsUsed.join(", ")}
${markitdownMetrics.excerptMarkdown}
`;
    } else if (fileUrl) {
      try {
        const mdResult = await convertDocumentWithMarkItDown(fileUrl, {
          title: bookTitle,
          author,
          category,
          description,
        });
        if (mdResult.success && mdResult.markdown) {
          markitdownMetrics = extractRelevantSections(mdResult.markdown, question, 1500);
          manuscriptContext = `
Grounded Document Excerpt (Extracted via LibraCore AI Intelligence — Saved ${markitdownMetrics.percentSaved}% prompt tokens):
Sections Selected: ${markitdownMetrics.sectionsUsed.join(", ")}
${markitdownMetrics.excerptMarkdown}
`;
        }
      } catch (err) {
        console.warn("[MarkItDown Q&A] Fallback to standard context:", err);
      }
    }

    const prompt = `You are an expert academic specialist reviewing the following library resource:
Title: "${bookTitle}"
Author: ${author}
Category: ${category || "General"}
Overview: ${description || "No description provided"}
${manuscriptContext}

Reader's Inquiry: "${question}"

Instructions:
1. Ground your answer in the extracted document sections above whenever relevant, referencing exact section titles or theorems.
2. Provide a direct, intellectually rigorous, and helpful answer in 2-3 concise paragraphs.
3. Be accurate, cite formulas or definitions precisely, and do not invent facts outside the manuscript context.`;

    const reply = await generateWithFallback(prompt);
    return {
      reply: reply || "No insights could be formulated for this inquiry.",
      markitdownMetrics,
    };
  } catch (error) {
    console.error("[Book Q&A Error]:", error);
    return {
      reply: "The contextual analysis engine is currently offline. Please try again shortly.",
    };
  }
}

/**
 * Admin One-Click Description Generator
 */
export async function generateBookDescription({
  title,
  author,
  category,
}: {
  title: string;
  author: string;
  category?: string;
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return `A comprehensive academic work on ${category || "foundational concepts"} authored by ${author}, providing essential theory, practical methodologies, and critical insights.`;
  }

  try {
    const prompt = `Write a concise, engaging, and professional 3-sentence academic library catalog description for this book:
Title: "${title}"
Author: "${author}"
Category: "${category || "General"}"

Requirements:
- Exactly 3 sentences.
- High intellectual polish and academic clarity.
- No introductory filler (e.g. "Here is the description").`;

    const reply = await generateWithFallback(prompt);
    return reply?.trim() || `${title} by ${author}.`;
  } catch (error) {
    console.error("Gemini book description error:", error);
    return `An authoritative guide to ${title} by ${author}.`;
  }
}
