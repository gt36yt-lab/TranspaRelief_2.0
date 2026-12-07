import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, MessageCircle, ShieldCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useMessages } from "../../context/MessageContext";
import { formatDate } from "../../lib/format";
import { notifyToast } from "../../lib/toast";

export function FamilyMessageThread({ familyId }: { familyId: string }) {
  const { user } = useAuth();
  const { messages, sendFamilyMessage, markThreadRead } = useMessages();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const matchingFamilyAccount = user?.role === "family"
    && user.familyId?.toUpperCase() === familyId.toUpperCase();
  const canSend = !user || matchingFamilyAccount;
  const threadMessages = messages.filter((message) => message.familyId.toUpperCase() === familyId.toUpperCase());
  const recipientRole = matchingFamilyAccount ? "family" : null;

  useEffect(() => {
    markThreadRead(familyId);
    const messageList = messagesEndRef.current?.parentElement;
    messageList?.scrollTo({ top: messageList.scrollHeight, behavior: "smooth" });
  }, [familyId, markThreadRead, threadMessages.length]);

  function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      sendFamilyMessage(familyId, text);
      setText("");
      notifyToast("Message sent to the LGU response team.");
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "The message could not be sent.");
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-paper-300 bg-paper-50 p-5 shadow-sm transition-all duration-200 hover:shadow-lg sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-signal-600" />
            <h2 className="font-display text-lg font-bold text-slate-950">Direct Message with LGU Response Team</h2>
          </div>
          <p className="mt-1 text-xs text-slate-700">Private family support thread for {familyId}. Replies appear here in real time on this browser.</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-800">
          <ShieldCheck className="h-3 w-3" /> Family thread
        </span>
      </div>

      <div className="mt-4 max-h-80 space-y-3 overflow-y-auto rounded-xl border border-paper-200 bg-paper-100 p-3" aria-live="polite" aria-label="Family and LGU message history">
        {threadMessages.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-600">No messages yet. Send a question about distribution, inspection coordination, or an urgent update.</p>
        ) : threadMessages.map((message) => {
          const isFamilyMessage = message.senderRole === "family";
          return (
            <article key={message.id} className={`max-w-[88%] rounded-2xl border p-3 ${isFamilyMessage ? "ml-auto border-slate-700 bg-slate-900" : "mr-auto border-amber-300 bg-amber-50"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`text-xs font-bold ${isFamilyMessage ? "!text-amber-300" : "!text-slate-950"}`}>{message.senderLabel}</span>
                <span className={`flex items-center gap-2 text-xs ${isFamilyMessage ? "!text-slate-300" : "!text-slate-600"}`}>
                  {recipientRole && message.unreadFor.includes(recipientRole) && <span className="rounded-full bg-alert-500/10 px-2 py-0.5 font-semibold text-rose-300">Unread</span>}
                  {formatDate(message.sentAt)}
                </span>
              </div>
              <p className={`mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed ${isFamilyMessage ? "!text-white" : "!text-slate-900"}`}>{message.text}</p>
            </article>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {canSend ? (
        <form onSubmit={submitMessage} className="mt-4 space-y-2">
          <label className="block text-xs font-medium text-slate-900">
            Send a message as Family #{familyId}
            <textarea
              required
              maxLength={2000}
              rows={3}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Ask about relief distribution, inspection scheduling, or update your urgent needs…"
              className="mt-1.5 w-full resize-y rounded-lg border border-paper-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500"
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] text-slate-600">{text.length}/2000 characters</span>
            <button type="submit" disabled={!text.trim()} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-50">
              Send to LGU <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
        </form>
      ) : (
        <p className="mt-3 text-xs text-slate-600">Sign in to the matching family account to reply in this thread.</p>
      )}
    </section>
  );
}
