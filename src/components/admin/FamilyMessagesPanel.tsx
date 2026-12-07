import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { MessageCircle, Send } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useFamilyRegistry } from "../../context/FamilyRegistryContext";
import { useMessages } from "../../context/MessageContext";
import { formatDate } from "../../lib/format";
import { notifyToast } from "../../lib/toast";

export function FamilyMessagesPanel() {
  const { user } = useAuth();
  const { families } = useFamilyRegistry();
  const { messages, sendAdminMessage, markThreadRead } = useMessages();
  const activeFamilies = useMemo(
    () => Array.from(new Set(
      [...messages]
        .sort((first, second) => new Date(second.sentAt).getTime() - new Date(first.sentAt).getTime())
        .map((message) => message.familyId),
    )),
    [messages],
  );
  const [selectedFamilyId, setSelectedFamilyId] = useState(activeFamilies[0] ?? families[0]?.id ?? "");
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const selectedFamily = families.find((family) => family.id === selectedFamilyId);
  const selectedMessages = messages
    .filter((message) => message.familyId.toUpperCase() === selectedFamilyId.toUpperCase())
    .sort((first, second) => new Date(first.sentAt).getTime() - new Date(second.sentAt).getTime());
  const unreadRole = user?.role === "super_admin" || user?.role === "lgu" ? user.role : null;

  useEffect(() => {
    if (selectedFamilyId) markThreadRead(selectedFamilyId);
    const messageList = messagesEndRef.current?.parentElement;
    messageList?.scrollTo({ top: messageList.scrollHeight, behavior: "smooth" });
  }, [markThreadRead, selectedFamilyId, messages.length]);

  function unreadCount(familyId: string): number {
    if (!unreadRole) return 0;
    return messages.filter((message) =>
      message.familyId.toUpperCase() === familyId.toUpperCase()
      && message.unreadFor.includes(unreadRole),
    ).length;
  }

  function submitReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      sendAdminMessage(selectedFamilyId, reply);
      setReply("");
      notifyToast(`Reply sent to ${selectedFamilyId}.`);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "The reply could not be sent.");
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold text-ink-950">Family Inquiries / Messages</h2>
        <p className="mt-1 text-sm text-khaki-700">Two-way household conversations for distribution schedules, inspections, and urgent updates.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[250px_1fr]">
        <aside className="rounded-2xl border border-paper-300 bg-white/60 p-3 shadow-sm">
          <h3 className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-khaki-600">Active threads</h3>
          {activeFamilies.length === 0 ? (
            <p className="px-2 py-3 text-xs text-khaki-600">No family messages yet.</p>
          ) : (
            <div className="mt-2 space-y-1">
              {activeFamilies.map((familyId) => {
                const latest = messages
                  .filter((message) => message.familyId === familyId)
                  .sort((first, second) => new Date(second.sentAt).getTime() - new Date(first.sentAt).getTime())[0];
                const unread = unreadCount(familyId);
                return (
                  <button
                    key={familyId}
                    type="button"
                    onClick={() => setSelectedFamilyId(familyId)}
                    className={`w-full rounded-xl border p-2.5 text-left ${selectedFamilyId === familyId ? "border-slate-700 bg-slate-900" : "border-transparent text-ink-950 hover:bg-paper-100"}`}
                  >
                    <span className="flex items-center justify-between gap-2 text-xs font-semibold">
                      <span className={selectedFamilyId === familyId ? "!text-white font-bold" : "text-ink-950"}>{familyId}</span>
                      {unread > 0 && <span className="rounded-full bg-alert-500 px-2 py-0.5 text-[10px] text-ink-1000">{unread} unread</span>}
                    </span>
                    <span className={`mt-1 block truncate text-[10px] ${selectedFamilyId === familyId ? "!text-slate-300" : "text-khaki-600"}`}>
                      {latest?.senderLabel}: {latest?.text}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        <section className="min-w-0 rounded-2xl border border-paper-300 bg-white/60 p-4 shadow-sm sm:p-5">
          <label className="block text-xs font-medium text-ink-950">
            Select household
            <select
              value={selectedFamilyId}
              onChange={(event) => setSelectedFamilyId(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
            >
              {families.map((family) => <option key={family.id} value={family.id}>{family.id} · {family.alias}</option>)}
            </select>
          </label>
          {selectedFamily ? (
            <>
              <div className="mt-3 flex items-center justify-between gap-2 border-b border-paper-200 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-ink-950">{selectedFamily.id} · {selectedFamily.barangay}</h3>
                  <p className="mt-0.5 text-[10px] text-khaki-600">{selectedFamily.verificationStatus === "verified" ? "Verified family" : "Verification pending or rejected"}</p>
                </div>
                <MessageCircle className="h-4 w-4 text-signal-600" />
              </div>

              <div className="mt-3 max-h-96 space-y-3 overflow-y-auto rounded-xl border border-paper-200 bg-paper-100 p-3" aria-live="polite" aria-label="Family and LGU message history">
                {selectedMessages.length === 0 ? (
                  <p className="py-8 text-center text-xs text-khaki-600">No messages in this thread. You can send the first response or follow-up.</p>
                ) : selectedMessages.map((message) => {
                  const isFamilyMessage = message.senderRole === "family";
                  return (
                    <article key={message.id} className={`max-w-[88%] rounded-2xl border p-3 ${isFamilyMessage ? "mr-auto border-slate-700 bg-slate-900" : "ml-auto border-amber-300 bg-amber-50"}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`text-xs font-bold ${isFamilyMessage ? "!text-amber-300" : "!text-slate-950"}`}>{message.senderLabel}</span>
                        <span className={`flex items-center gap-2 text-xs ${isFamilyMessage ? "!text-slate-300" : "!text-slate-600"}`}>
                          {unreadRole && message.unreadFor.includes(unreadRole) && <span className="rounded-full bg-alert-500/10 px-2 py-0.5 font-semibold text-alert-700">Unread</span>}
                          {formatDate(message.sentAt)}
                        </span>
                      </div>
                      <p className={`mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed ${isFamilyMessage ? "!text-white" : "!text-slate-900"}`}>{message.text}</p>
                    </article>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              <form onSubmit={submitReply} className="mt-4 space-y-2 border-t border-paper-200 pt-4">
                <label className="block text-xs font-medium text-ink-950">
                  Reply as {user?.role === "lgu" ? `${user.agency ?? "LGU"} · ${user.officeName ?? user.position ?? user.name}` : "National Interagency Command"}
                  <textarea
                    required
                    maxLength={2000}
                    rows={3}
                    value={reply}
                    onChange={(event) => setReply(event.target.value)}
                    placeholder={`Write a reply to ${selectedFamily.id}…`}
                    className="mt-1.5 w-full resize-y rounded-lg border border-paper-300 bg-paper-50 px-3 py-2 text-sm"
                  />
                </label>
                <button type="submit" disabled={!reply.trim()} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-50">
                  <Send className="h-3.5 w-3.5" /> Send reply
                </button>
                {error && <p role="alert" className="text-xs text-alert-700">{error}</p>}
              </form>
            </>
          ) : <p className="mt-4 text-xs text-khaki-600">No family records are available.</p>}
        </section>
      </div>
    </div>
  );
}
