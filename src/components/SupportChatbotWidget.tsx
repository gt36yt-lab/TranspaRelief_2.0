import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import {
  Bot,
  Headset,
  MessageCircle,
  Minus,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  getSupportBotReply,
  SUPPORT_QUICK_REPLIES,
} from "../data/transpaReliefSupportKB";
import type {
  SupportBotReply,
  SupportRouteAction,
} from "../data/transpaReliefSupportKB";

interface ChatMessage {
  id: number;
  sender: "user" | "assistant";
  text: string;
  actions: SupportRouteAction[];
  timestamp: string;
}

const WELCOME_MESSAGE =
  "Hi! I’m the TranspaRelief Support Assistant. I can guide you through relief tracking, donations, app navigation, and common technical issues. What would you like help with?";
const REPLY_DELAY_MS = 540;

function timestampNow() {
  return new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function createMessage(
  sender: ChatMessage["sender"],
  text: string,
  actions: SupportRouteAction[] = [],
): ChatMessage {
  return {
    id: Date.now() + Math.random(),
    sender,
    text,
    actions,
    timestamp: timestampNow(),
  };
}

function renderInline(text: string) {
  return text.split(/(\*\*.*?\*\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function RichText({ text }: { text: string }) {
  return (
    <div className="space-y-2 text-[13px] leading-[1.55]">
      {text.split("\n").map((line, index) => {
        if (!line.trim()) return null;
        const bullet = line.match(/^- (.*)$/);
        const numbered = line.match(/^(\d+)\. (.*)$/);
        if (bullet) {
          return (
            <div key={index} className="flex gap-2 pl-1">
              <span aria-hidden="true" className="mt-0.5 text-[#D94832]">•</span>
              <p>{renderInline(bullet[1])}</p>
            </div>
          );
        }
        if (numbered) {
          return (
            <div key={index} className="flex gap-2">
              <span className="font-semibold text-[#D94832]">{numbered[1]}.</span>
              <p>{renderInline(numbered[2])}</p>
            </div>
          );
        }
        return <p key={index}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

export function SupportChatbotWidget() {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [showTooltip, setShowTooltip] = useState(true);
  const [hasUnread, setHasUnread] = useState(true);
  const [isTyping, setIsTyping] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    createMessage("assistant", WELCOME_MESSAGE),
  ]);
  const feedEndRef = useRef<HTMLDivElement>(null);
  const replyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isTyping, isOpen, isMinimized]);

  useEffect(() => () => {
    if (replyTimerRef.current) clearTimeout(replyTimerRef.current);
  }, []);

  function openChat() {
    setIsOpen(true);
    setIsMinimized(false);
    setHasUnread(false);
    setShowTooltip(false);
  }

  function submitPrompt(value: string) {
    const prompt = value.trim();
    if (!prompt || isTyping) return;

    setMessages((current) => [...current, createMessage("user", prompt)]);
    setInput("");
    setIsTyping(true);
    const reply: SupportBotReply = getSupportBotReply(prompt);
    replyTimerRef.current = setTimeout(() => {
      setMessages((current) => [
        ...current,
        createMessage("assistant", reply.text, reply.actions),
      ]);
      setIsTyping(false);
      if (!isOpen || isMinimized) setHasUnread(true);
      replyTimerRef.current = null;
    }, REPLY_DELAY_MS);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitPrompt(input);
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submitPrompt(input);
    }
  }

  function resetChat() {
    if (replyTimerRef.current) clearTimeout(replyTimerRef.current);
    replyTimerRef.current = null;
    setMessages([createMessage("assistant", WELCOME_MESSAGE)]);
    setIsTyping(false);
    setInput("");
  }

  function followAction(route: string) {
    navigate(route);
    setIsOpen(false);
    setIsMinimized(false);
  }

  return (
    <>
      {isOpen && !isMinimized && (
        <section
          aria-label="TranspaRelief support chat"
          className="fixed bottom-5 right-5 z-50 flex h-[560px] max-h-[82vh] w-[390px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl shadow-slate-950/30"
        >
          <header className="flex shrink-0 items-center gap-3 bg-[#0B121E] px-4 py-3.5 text-white">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10">
              <ShieldCheck className="h-5 w-5 text-[#ff9582]" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-bold">TranspaRelief Support Assistant</h2>
              <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-300">
                <span className="h-1.5 w-1.5 rounded-full bg-green-400" />
                <span>Online · Instant Guide</span>
              </p>
            </div>
            <button
              type="button"
              onClick={resetChat}
              aria-label="Reset chat"
              title="Reset Chat"
              className="rounded-lg p-2 text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-white"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setIsMinimized(true)}
              aria-label="Minimize chat"
              className="rounded-lg p-2 text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-white"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close chat"
              className="rounded-lg p-2 text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </header>

          <div
            className="min-h-0 flex-1 overflow-y-auto bg-[#f7f8fa] px-3.5 py-4"
            aria-live="polite"
            aria-relevant="additions"
          >
            <div className="space-y-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${message.sender === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div className={`max-w-[88%] ${message.sender === "user" ? "items-end" : "items-start"} flex flex-col`}>
                    <div className="mb-1 flex items-center gap-1.5 px-1 text-[10px] text-slate-500">
                      {message.sender === "assistant" ? (
                        <>
                          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#0B121E] text-white">
                            <Bot className="h-2.5 w-2.5" aria-hidden="true" />
                          </span>
                          <span>Support Assistant</span>
                        </>
                      ) : <span>You</span>}
                    </div>
                    <div
                      className={`rounded-2xl px-3.5 py-3 ${
                        message.sender === "user"
                          ? "rounded-br-md bg-[#D94832] text-white"
                          : "rounded-bl-md border border-slate-200 bg-white text-slate-800 shadow-sm"
                      }`}
                    >
                      <RichText text={message.text} />
                      {message.actions.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-200 pt-2.5">
                          {message.actions.map((action) => (
                            <button
                              type="button"
                              key={`${action.route}-${action.label}`}
                              onClick={() => followAction(action.route)}
                              className="rounded-full border border-[#D94832]/25 bg-[#fff7f5] px-2.5 py-1.5 text-left text-[11px] font-semibold text-[#a83425] transition hover:bg-[#ffe9e4] focus-visible:outline-[#D94832]"
                            >
                              {action.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <time className="mt-1 px-1 text-[10px] text-slate-400">{message.timestamp}</time>
                  </div>
                </div>
              ))}
              {isTyping && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm">
                    <span className="sr-only">Assistant is typing...</span>
                    <span aria-hidden="true" className="flex items-center gap-1">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.2s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.1s]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                    </span>
                    <span className="ml-2 text-[11px] text-slate-500">Assistant is typing...</span>
                  </div>
                </div>
              )}
              <div ref={feedEndRef} />
            </div>
          </div>

          <div className="shrink-0 border-t border-slate-200 bg-white px-3 pt-2.5">
            <div className="mb-2 flex gap-2 overflow-x-auto pb-2 [scrollbar-width:thin]">
              {SUPPORT_QUICK_REPLIES.map((prompt) => (
                <button
                  type="button"
                  key={prompt}
                  disabled={isTyping}
                  onClick={() => submitPrompt(prompt)}
                  className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:border-[#D94832]/50 hover:bg-[#fff7f5] hover:text-[#a83425] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <form onSubmit={handleSubmit} className="flex items-center gap-2 pb-3">
              <label className="sr-only" htmlFor="support-chat-input">Ask the support assistant</label>
              <input
                id="support-chat-input"
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleInputKeyDown}
                disabled={isTyping}
                placeholder="Ask about relief tracking, donations, or navigation..."
                className="min-w-0 flex-1 rounded-xl border px-3 py-2.5 text-xs outline-none transition focus:border-[#D94832] focus:ring-2 focus:ring-[#D94832]/15 disabled:opacity-60"
                style={{ backgroundColor: "#fff", color: "#0f172a", borderColor: "#cbd5e1" }}
              />
              <button
                type="submit"
                disabled={!input.trim() || isTyping}
                aria-label="Send message"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D94832] text-white transition hover:bg-[#b83a29] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </section>
      )}

      {isOpen && isMinimized && (
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-full bg-[#0B121E] px-4 py-3 text-sm font-semibold text-white shadow-xl"
        >
          <Headset className="h-4 w-4 text-[#ff9582]" aria-hidden="true" />
          Support Assistant
          {hasUnread && <span className="h-2 w-2 rounded-full bg-[#D94832]" />}
        </button>
      )}

      {!isOpen && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3">
          {showTooltip && (
            <div className="hidden items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0B121E] shadow-lg sm:inline-flex">
              <span>Need Help?</span>
              <button
                type="button"
                onClick={() => setShowTooltip(false)}
                aria-label="Dismiss help tip"
                className="ml-1 rounded-full p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={openChat}
            aria-label="Open TranspaRelief Support Assistant"
            aria-expanded={false}
            className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#D94832] text-white shadow-lg shadow-[#0B121E]/30 transition hover:scale-105 hover:bg-[#bd3928] focus-visible:outline-[#0B121E]"
          >
            <Headset className="h-6 w-6" aria-hidden="true" />
            {!showTooltip && <span className="sr-only">Need Help?</span>}
            {hasUnread && (
              <span className="absolute right-0 top-0 h-3.5 w-3.5 rounded-full border-2 border-white bg-green-400" />
            )}
            <MessageCircle className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-[#0B121E] p-0.5 text-white" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
