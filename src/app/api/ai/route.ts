import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/integrations/supabase/server";
import {
  askBookContextualQuestion,
  generateBookDescription,
} from "@/lib/chatbot.server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = await req.json();
    const { action } = body;

    // 1. Contextual Book Q&A
    if (action === "book-qa") {
      const { bookTitle, author, category, description, question, fileUrl, markdownContent } = body;
      if (!bookTitle || !question) {
        return NextResponse.json(
          { error: "Missing required fields (bookTitle, question)" },
          { status: 400 }
        );
      }
      const result = await askBookContextualQuestion({
        bookTitle,
        author: author || "Unknown Author",
        category,
        description,
        question,
        fileUrl,
        markdownContent,
      });
      return NextResponse.json({
        success: true,
        result: result.reply,
        markitdownMetrics: result.markitdownMetrics,
      });
    }

    // Helper to verify admin role for privileged catalog AI actions
    const requireAdmin = async (): Promise<boolean> => {
      const { data: roleRow } = await (supabase.from("user_roles") as any)
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (roleRow) return true;
      const { data: profRow } = await (supabase.from("profiles") as any)
        .select("role")
        .eq("id", user.id)
        .eq("role", "admin")
        .maybeSingle();
      return Boolean(profRow);
    };

    // 2. Admin One-Click Description Generator
    if (action === "generate-summary") {
      if (!(await requireAdmin())) {
        return NextResponse.json(
          { error: "Admin privileges required for description generation." },
          { status: 403 }
        );
      }
      const { title, author, category } = body;
      if (!title) {
        return NextResponse.json(
          { error: "Title is required for description generation" },
          { status: 400 }
        );
      }
      const description = await generateBookDescription({
        title,
        author: author || "Unknown Author",
        category,
      });
      return NextResponse.json({
        success: true,
        result: {
          description: description || "",
          aiSummary:
            typeof description === "string" && description.length > 0
              ? description.slice(0, 140) + "..."
              : "",
        },
      });
    }

    return NextResponse.json({ error: "Invalid action requested" }, { status: 400 });
  } catch (error) {
    console.error("API /api/ai route error:", error);
    return NextResponse.json(
      { error: "Internal Server Error in Gemini API handler" },
      { status: 500 }
    );
  }
}
