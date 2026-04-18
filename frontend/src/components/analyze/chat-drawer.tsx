"use client";

import { useEffect, useRef, useState } from "react";
import { ChatCircleText, X, PaperPlaneTilt, SpinnerGap } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { API_BASE } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface ChatDrawerProps {
  analysisId: string;
}

interface Msg {
  role: "user" | "assistant";
  content: string;
}

const STARTER_PROMPTS = [
  "Why this risk score?",
  "What should I do first?",
  "Explain the weather impact.",
];

export function ChatDrawer({ analysisId }: ChatDrawerProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    fetch(`${API_BASE}/api/chat/${analysisId}/history`)
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.messages) && data.messages.length > 0) {
          setMessages(data.messages);
        }
      })
      .catch(() => {});
  }, [open, analysisId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming]);

  async function sendMessage(textArg?: string) {
    const text = (textArg ?? input).trim();
    if (!text || streaming) return;
    setInput("");
    const nextMessages: Msg[] = [...messages, { role: "user", content: text }];
    setMessages([...nextMessages, { role: "assistant", content: "" }]);
    setStreaming(true);

    try {
      const res = await fetch(`${API_BASE}/api/chat/${analysisId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history: nextMessages.slice(0, -1) }),
      });
      if (!res.ok || !res.body) {
        throw new Error(await res.text().catch(() => "Chat failed"));
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let assistant = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload) continue;
          try {
            const obj = JSON.parse(payload);
            if (obj.delta) {
              assistant += obj.delta;
              setMessages((prev) => {
                const copy = [...prev];
                copy[copy.length - 1] = { role: "assistant", content: assistant };
                return copy;
              });
            }
            if (obj.error) {
              assistant += `\n\n[Error: ${obj.error}]`;
              setMessages((prev) => {
                const copy = [...prev];
                copy[copy.length - 1] = { role: "assistant", content: assistant };
                return copy;
              });
            }
          } catch {
            /* ignore */
          }
        }
      }
    } catch (err) {
      setMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = {
          role: "assistant",
          content: `Sorry — chat failed. ${err instanceof Error ? err.message : ""}`,
        };
        return copy;
      });
    } finally {
      setStreaming(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full gradient-primary text-white shadow-[var(--shadow-ambient)] flex items-center justify-center hover:scale-105 transition-transform"
        aria-label="Ask AI"
      >
        <ChatCircleText size={24} weight="duotone" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-[1px]"
            onClick={() => setOpen(false)}
          />
          <aside className="relative w-full max-w-md h-full bg-surface-container-lowest shadow-2xl flex flex-col animate-in slide-in-from-right">
            <header className="flex items-center justify-between p-4 border-b border-border/40">
              <div className="flex items-center gap-2">
                <ChatCircleText size={18} className="text-primary" weight="duotone" />
                <span className="font-semibold">Ask AI about this analysis</span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-8 w-8 rounded-xl hover:bg-surface-container flex items-center justify-center"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </header>

            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground/70">
                    Ask a question grounded in this analysis. Try:
                  </p>
                  <div className="flex flex-col gap-2">
                    {STARTER_PROMPTS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => sendMessage(p)}
                        className="text-left text-sm rounded-xl px-3 py-2 bg-surface-container hover:bg-surface-container-high transition-colors"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={cn(
                    "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap",
                    m.role === "user"
                      ? "ml-auto gradient-primary text-white"
                      : "mr-auto bg-surface-container text-foreground",
                  )}
                >
                  {m.content || (streaming && i === messages.length - 1 ? "…" : "")}
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="border-t border-border/40 p-3 flex gap-2"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about this field…"
                className="flex-1 rounded-xl bg-surface-container px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/40"
                disabled={streaming}
              />
              <Button type="submit" size="sm" disabled={streaming || !input.trim()}>
                {streaming ? (
                  <SpinnerGap size={14} className="animate-spin" />
                ) : (
                  <PaperPlaneTilt size={14} weight="bold" />
                )}
              </Button>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}
