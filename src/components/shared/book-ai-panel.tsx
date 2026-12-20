"use client";

import { useState, useEffect, useRef } from "react";
import { Sparkles, Send, Bot, RotateCcw, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import { ChatFormattedMessage } from "@/components/shared/chat-formatted-message";

export interface BookAiPanelProps {
  bookTitle: string;
  author: string;
  category?: string;
  description?: string;
  fileUrl?: string;
  markdownContent?: string;
  trigger?: React.ReactNode;
  variant?: "embedded" | "sheet";
  className?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  isTyping?: boolean;
  citations?: string[];
  markitdownMetrics?: {
    sectionsUsed: string[];
    tokensUsed: number;
    estimatedOriginalTokens: number;
    percentSaved: number;
  };
}

const PRESET_PROMPTS = [
  "Summarize this book",
  "Key takeaways",
  "Explain core topics",
];

function getBookAnalysisStage(seconds: number): string {
  if (seconds < 2) return "Loading book metadata & indexed sections...";
  if (seconds < 5) return "Extracting relevant chapters & key points...";
  if (seconds < 9) return "Synthesizing answer with LibraCore AI...";
  return "Formatting response...";
}

export function BookAiPanel({
  bookTitle,
  author,
  category = "General",
  description,
  fileUrl,
  markdownContent,
  trigger,
  variant = "sheet",
  className,
}: BookAiPanelProps) {
  const { t } = useLanguage();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "init-1",
      role: "assistant",
      text: `Hello! I'm ready to help you explore **${bookTitle}** by ${author}. Ask me any question about its topics, key takeaways, or synopsis.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const typeIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (typeIntervalRef.current) clearInterval(typeIntervalRef.current);
    };
  }, []);

  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    if (loading) {
      setElapsedSeconds(0);
      timer = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      setElapsedSeconds(0);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [loading]);

  const sendMessage = async (textToSend: string) => {
    const q = textToSend.trim();
    if (!q || loading) return;

    const userMsg: ChatMessage = {
      id: String(Date.now()),
      role: "user",
      text: q,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "book-qa",
          bookTitle,
          author,
          category,
          description,
          question: q,
          fileUrl,
          markdownContent,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.result) {
        setLoading(false);
        setMessages((prev) => [
          ...prev,
          {
            id: String(Date.now() + 1),
            role: "assistant",
            text: data?.error || "Unable to generate a response right now. Please try again.",
          },
        ]);
        return;
      }

      const replyText = data.result;

      setLoading(false);

      const assistantId = String(Date.now() + 1);
      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: "assistant",
          text: "",
          isTyping: true,
          markitdownMetrics: data?.markitdownMetrics,
        },
      ]);

      if (typeIntervalRef.current) clearInterval(typeIntervalRef.current);

      let currentIndex = 0;
      const totalLength = replyText.length;
      const step = Math.max(2, Math.ceil(totalLength / 60));

      typeIntervalRef.current = setInterval(() => {
        currentIndex += step;
        if (currentIndex >= totalLength) {
          if (typeIntervalRef.current) clearInterval(typeIntervalRef.current);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, text: replyText, isTyping: false } : m
            )
          );
        } else {
          const slice = replyText.slice(0, currentIndex);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, text: slice, isTyping: true } : m
            )
          );
        }
      }, 20);
    } catch {
      setLoading(false);
      const fallback = "Unable to reach LibraCore AI right now. Please check your connection and try again.";
      const assistantId = String(Date.now() + 1);
      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: "assistant",
          text: "",
          isTyping: true,
        },
      ]);

      if (typeIntervalRef.current) clearInterval(typeIntervalRef.current);

      let currentIndex = 0;
      const step = Math.max(2, Math.ceil(fallback.length / 40));

      typeIntervalRef.current = setInterval(() => {
        currentIndex += step;
        if (currentIndex >= fallback.length) {
          if (typeIntervalRef.current) clearInterval(typeIntervalRef.current);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, text: fallback, isTyping: false } : m
            )
          );
        } else {
          const slice = fallback.slice(0, currentIndex);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, text: slice, isTyping: true } : m
            )
          );
        }
      }, 20);
    }
  };

  const handleReset = () => {
    if (typeIntervalRef.current) clearInterval(typeIntervalRef.current);
    setMessages([
      {
        id: "init-reset",
        role: "assistant",
        text: `Conversation reset. I am ready to explore **${bookTitle}** with you.`,
      },
    ]);
  };

  const chatUI = (
    <div className={cn("flex flex-col h-full bg-card rounded-2xl border border-border/80 shadow-2xs overflow-hidden", className)}>
      {/* Header matching Image 2 */}
      <div className="flex items-center justify-between border-b border-border/70 p-4 bg-muted/20">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-primary shadow-2xs">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-foreground tracking-tight">{t("book.askAiTitle")}</h3>
          </div>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          title="Reset conversation"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Suggested Prompts Pills */}
      <div className="flex flex-wrap items-center gap-1.5 px-4 py-2.5 border-b border-border/50 bg-background/50">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground shrink-0">
          {t("ai.suggested")}
        </span>
        {PRESET_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => sendMessage(prompt)}
            className="rounded-full border border-border/80 bg-card hover:bg-accent hover:border-primary/40 px-2.5 py-1 text-[11px] font-medium text-foreground transition-all shrink-0 whitespace-nowrap shadow-2xs"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Message Stream */}
      <ScrollArea className="flex-1 p-4 max-h-[520px]">
        <div className="space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                "flex flex-col gap-1 text-xs sm:text-sm leading-relaxed",
                m.role === "user" ? "items-end" : "items-start"
              )}
            >
              <div
                className={cn(
                  "rounded-2xl px-4 py-3 max-w-[90%] shadow-2xs",
                  m.role === "user"
                    ? "bg-primary text-primary-foreground dark:bg-primary/25 dark:text-primary-foreground dark:border dark:border-primary/40 font-medium rounded-tr-xs whitespace-pre-wrap"
                    : "bg-muted/50 text-foreground border border-border/70 rounded-tl-xs"
                )}
              >
                {m.role === "assistant" ? (
                  <ChatFormattedMessage content={m.text} isTyping={m.isTyping} />
                ) : (
                  <span>{m.text}</span>
                )}
              </div>

              {/* Citations Tag - revealed when typing finishes */}
              {m.citations && m.citations.length > 0 && !m.isTyping && (
                <div className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground px-1 mt-0.5 animate-in fade-in duration-300">
                  <span className="font-semibold text-primary">{t("ai.source")}</span>
                  <span>{m.citations.join("; ")}</span>
                </div>
              )}

              {/* LibraCore AI Token Savings Badge - shown only when real token savings exist */}
              {m.markitdownMetrics && !m.isTyping && (m.markitdownMetrics.percentSaved ?? 0) > 0 && (
                <div className="flex items-center flex-wrap gap-1.5 text-[10px] font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 rounded-md px-2 py-0.5 mt-0.5 animate-in fade-in duration-300">
                  <span className="font-semibold">⚡ LibraCore AI:</span>
                  <span>
                    Saved {m.markitdownMetrics.percentSaved ?? 0}% tokens ({(m.markitdownMetrics.tokensUsed ?? 0).toLocaleString()} used vs ~{(m.markitdownMetrics.estimatedOriginalTokens ?? 0).toLocaleString()})
                  </span>
                  {(m.markitdownMetrics.sectionsUsed?.length ?? 0) > 0 && (
                    <span className="text-[9px] text-muted-foreground">
                      • {m.markitdownMetrics.sectionsUsed!.slice(0, 2).join(", ")}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex flex-col gap-1 items-start animate-in fade-in slide-in-from-bottom-2 duration-300">
              <div className="rounded-2xl rounded-tl-xs px-3.5 py-3 max-w-[90%] bg-card text-foreground border border-border/70 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between gap-3 border-b border-border/50 pb-1.5">
                  <div className="flex items-center gap-1.5">
                    <div className="flex h-5 w-5 items-center justify-center rounded-md bg-primary/10 border border-primary/20 text-primary">
                      <Sparkles className="h-3 w-3 animate-pulse text-primary" />
                    </div>
                    <span className="text-[11px] font-bold text-foreground">LibraCore AI</span>
                    <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-primary/10 text-primary font-mono font-medium">
                      {t("ai.analyzing")}
                    </span>
                  </div>
                  <span className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground bg-muted/60 px-2 py-0.5 rounded-full border border-border/50">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-ping inline-block" />
                    <span>{elapsedSeconds}s</span>
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 py-0.5 shrink-0">
                      <span className="h-2 w-2 rounded-full bg-primary animate-bounce [animation-delay:-0.32s]" />
                      <span className="h-2 w-2 rounded-full bg-primary/75 animate-bounce [animation-delay:-0.16s]" />
                      <span className="h-2 w-2 rounded-full bg-primary/50 animate-bounce" />
                    </div>
                    <span className="text-[11px] text-muted-foreground font-medium truncate">
                      {getBookAnalysisStage(elapsedSeconds)}
                    </span>
                  </div>

                  <div className="h-1 w-full bg-muted/80 rounded-full overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-primary/30 via-primary to-primary/30 w-full animate-pulse rounded-full" />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Input Form & Footer stats matching Image 2 */}
      <div className="border-t border-border/70 p-3 bg-card space-y-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex items-center gap-2"
        >
          <Input
            placeholder={
              loading
                ? t("ai.analyzingPlaceholder")
                : t("ai.askPlaceholder")
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            className="h-10 text-xs rounded-xl bg-muted/40 border-border/70 focus-visible:bg-background"
          />
          <Button
            type="submit"
            size="icon"
            disabled={!input.trim() || loading}
            aria-label="Send question"
            title="Send question"
            className="h-10 w-10 shrink-0 rounded-xl bg-primary text-primary-foreground shadow-2xs"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin text-primary-foreground" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </form>

        <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {t("ai.groundedInBook")}
          </span>
          <span>{t("ai.contextualAi")}</span>
        </div>
      </div>
    </div>
  );

  if (variant === "embedded") {
    return chatUI;
  }

  return (
    <Sheet>
      <SheetTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm" className="gap-2 text-xs font-semibold">
            <Sparkles className="h-3.5 w-3.5 text-primary" /> {t("chat.askAi")}
          </Button>
        )}
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col h-full bg-background">
        <SheetHeader className="sr-only">
          <SheetTitle>Ask LibraCore AI</SheetTitle>
          <SheetDescription>Context-aware academic assistant</SheetDescription>
        </SheetHeader>
        {chatUI}
      </SheetContent>
    </Sheet>
  );
}
