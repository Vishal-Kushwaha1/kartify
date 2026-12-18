import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/utils/Axios";
import type { Product } from "@/types/type";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import {
  Sparkles,
  X,
  Send,
  Loader2,
  Bot,
  ArrowRight,
  Package,
} from "lucide-react";

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  products?: Product[];
};

const QUICK_PROMPTS = [
  "Best deals under ₹2000",
  "Track my last order",
  "Show trending electronics",
];

export const AiChatbot = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Hi! I'm Kartify AI. Ask me to find products, compare prices, or check your order status.",
    },
  ]);

  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || loading) return;

    const nextMessages: ChatMessage[] = [
      ...messages,
      { role: "user", text: trimmed },
    ];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    try {
      const res = await api.post(
        "/ai/chat",
        {
          message: trimmed,
          history: nextMessages.map((m) => ({ role: m.role, text: m.text })),
        },
        { withCredentials: true },
      );

      const data = res.data?.data;
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data?.reply || "Here is what I found.",
          products: data?.products || [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: "Sorry, I couldn't connect to Kartify AI right now. Please try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed right-5 bottom-5 z-50">
      {open ? (
        <Card className="bg-background border-border flex h-[500px] w-[350px] flex-col overflow-hidden rounded-2xl border shadow-2xl sm:w-[380px]">
          {/* Header */}
          <div className="bg-primary text-primary-foreground flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold">Kartify AI Assistant</p>
                <p className="text-[11px] opacity-80">Powered by Gemini</p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setOpen(false)}
              className="text-primary-foreground h-8 w-8 rounded-full hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto p-4 text-sm"
          >
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-br-sm"
                      : "bg-muted text-foreground rounded-bl-sm"
                  }`}
                >
                  {msg.text}
                </div>

                {msg.products && msg.products.length > 0 && (
                  <div className="mt-2 w-full space-y-2">
                    {msg.products.map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => {
                          navigate(`/products/${prod.id}`);
                          setOpen(false);
                        }}
                        className="bg-background hover:bg-muted/50 border-border flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-colors"
                      >
                        <div className="bg-muted h-12 w-12 shrink-0 overflow-hidden rounded-lg">
                          {prod.image?.[0] ? (
                            <img
                              src={prod.image[0]}
                              alt={prod.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <Package className="text-muted-foreground h-4 w-4" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold">
                            {prod.name}
                          </p>
                          <p className="text-primary text-xs font-bold">
                            ₹{Number(prod.price).toLocaleString("en-IN")}
                          </p>
                        </div>
                        <ArrowRight className="text-muted-foreground h-4 w-4 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Thinking...
              </div>
            )}
          </div>

          {/* Quick prompts */}
          {messages.length <= 2 && !loading && (
            <div className="flex flex-wrap gap-1.5 border-t px-3 py-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="bg-muted hover:bg-muted/80 text-foreground rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2 border-t p-3"
          >
            <Input
              placeholder="Ask anything about products or orders..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="rounded-xl text-sm"
            />
            <Button
              type="submit"
              size="icon"
              disabled={loading || !input.trim()}
              className="shrink-0 rounded-xl"
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </Card>
      ) : (
        <Button
          onClick={() => setOpen(true)}
          size="lg"
          className="bg-primary hover:bg-primary/90 h-14 gap-2 rounded-full px-5 shadow-xl transition-transform hover:scale-105"
        >
          <Sparkles className="h-5 w-5" />
          <span className="font-semibold">Ask Kartify AI</span>
        </Button>
      )}
    </div>
  );
};
