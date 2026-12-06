import { useCallback, useEffect, useRef, useState } from "react";
import { getMessages, getConversationMessages, sendMessage } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useSocket } from "../context/SocketContext.jsx";

export default function Messages() {
  const { user } = useAuth();
  const { socket, connected, connectionError, joinConversation, leaveConversation } = useSocket();
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const selectedIdRef = useRef(null);
  const bottomRef = useRef(null);
  const userId = user?._id || user?.id;

  selectedIdRef.current = selected?._id || null;

  const loadConversations = useCallback(async () => {
    const data = await getMessages();
    setConversations(Array.isArray(data) ? data : []);
  }, []);

  const loadMessages = useCallback(async (id) => {
    if (!id) return;
    const data = await getConversationMessages(id);
    setMessages(Array.isArray(data) ? data : []);
  }, []);

  useEffect(() => {
    loadConversations().catch((e) => setError(e.message));
  }, [loadConversations]);

  // Load REST history and join authorized Socket.IO room when conversation changes or socket reconnects
  useEffect(() => {
    const conversationId = selected?._id;
    if (!conversationId) return undefined;

    let active = true;
    loadMessages(conversationId).catch((e) => {
      if (active) setError(e.message);
    });

    if (connected) {
      joinConversation(conversationId).catch((e) => {
        if (active) setError(e.message);
      });
    }

    return () => {
      active = false;
      leaveConversation(conversationId);
    };
  }, [selected?._id, connected, loadMessages, joinConversation, leaveConversation]);

  // Recover missed messages from REST on reconnect
  useEffect(() => {
    if (!connected) return;
    loadConversations().catch(() => {});
    if (selectedIdRef.current) {
      loadMessages(selectedIdRef.current).catch(() => {});
    }
  }, [connected, loadConversations, loadMessages]);

  // Subscribe once per socket instance; deduplicate incoming messages by _id
  useEffect(() => {
    if (!socket) return undefined;

    const handleNewMessage = (payload) => {
      const incoming = payload?.message;
      const conversationId = String(payload?.conversationId || incoming?.conversation || "");
      if (!incoming?._id) return;

      if (selectedIdRef.current && String(selectedIdRef.current) === conversationId) {
        setMessages((prev) => {
          if (prev.some((row) => String(row._id) === String(incoming._id))) {
            return prev;
          }
          return [...prev, incoming];
        });
      }
    };

    const handleConversationUpdated = (payload) => {
      const conversationId = String(payload?.conversationId || "");
      if (!conversationId) return;
      setConversations((prev) => {
        const idx = prev.findIndex((item) => String(item._id) === conversationId);
        if (idx === -1) {
          loadConversations().catch(() => {});
          return prev;
        }
        const updated = {
          ...prev[idx],
          lastMessage: payload.lastMessage ?? prev[idx].lastMessage,
          lastMessageAt: payload.lastMessageAt ?? prev[idx].lastMessageAt,
        };
        const rest = prev.filter((_, i) => i !== idx);
        return [updated, ...rest];
      });
    };

    socket.on("message:new", handleNewMessage);
    socket.on("conversation:updated", handleConversationUpdated);

    return () => {
      socket.off("message:new", handleNewMessage);
      socket.off("conversation:updated", handleConversationUpdated);
    };
  }, [socket, loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [messages.length]);

  const submit = async (e) => {
    e.preventDefault();
    if (!selected?._id || !text.trim() || sending) return;
    try {
      setSending(true);
      setError("");
      const saved = await sendMessage(selected._id, text.trim());
      setText("");
      if (saved?._id) {
        setMessages((prev) =>
          prev.some((row) => String(row._id) === String(saved._id)) ? prev : [...prev, saved]
        );
      }
      await loadConversations();
    } catch (e2) {
      setError(e2.message || "Could not send message");
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="py-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="ui-eyebrow">
            Marketplace inbox
          </p>
          <h1 className="ui-page-title mt-1.5">
            Messages
          </h1>
          <p className="mt-2 text-sm text-[#5B626E] dark:text-[#A4AAB5]">
            Real-time buyer and seller messaging powered by Socket.IO with REST history recovery.
          </p>
        </div>

        <div className="glass-surface flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium">
          <span
            className={`h-2 w-2 rounded-full ${
              connected ? "bg-emerald-500" : "bg-amber-500"
            }`}
          />
          <span className="text-[#3B4250] dark:text-[#D5D2CA]">
            {connected ? "Live connected" : connectionError ? "REST fallback" : "Connecting…"}
          </span>
        </div>
      </header>

      {error && (
        <p className="mb-4 rounded-xl border border-rose-300/80 bg-rose-50/80 p-3.5 text-sm text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
          {error}
        </p>
      )}

      <div className="glass-surface grid min-h-[520px] overflow-hidden rounded-2xl md:grid-cols-[290px_1fr]">
        <aside className="border-b border-stone-900/8 md:border-b-0 md:border-r dark:border-white/8">
          <h2 className="p-4 text-sm font-semibold uppercase tracking-wider text-[#5B626E] dark:text-[#A4AAB5]">
            Conversations
          </h2>
          <div className="space-y-1 px-2 pb-3">
            {conversations.map((conversation) => {
              const other = conversation.participants.find(
                (participant) => String(participant._id) !== String(userId)
              );
              const active = selected?._id === conversation._id;
              return (
                <button
                  key={conversation._id}
                  type="button"
                  onClick={() => setSelected(conversation)}
                  className={`block w-full rounded-xl p-3.5 text-left transition-colors ${
                    active
                      ? "bg-[#273647]/10 dark:bg-white/10"
                      : "hover:bg-stone-900/5 dark:hover:bg-white/6"
                  }`}
                >
                  <b className="text-sm font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                    {other?.shopName || other?.name || "Member"}
                  </b>
                  <p className="mt-0.5 truncate text-xs text-[#5B626E] dark:text-[#A4AAB5]">
                    {conversation.product?.title ||
                      conversation.productTitleSnapshot ||
                      "General conversation"}{" "}
                    · {conversation.lastMessage || "No messages yet"}
                  </p>
                </button>
              );
            })}
          </div>
          {!conversations.length && (
            <p className="px-4 pb-4 text-sm text-[#5B626E] dark:text-[#A4AAB5]">
              No messages yet. Open a product and select Message seller.
            </p>
          )}
        </aside>

        <section className="flex min-h-[520px] flex-col">
          <div className="border-b border-stone-900/8 px-5 py-4 text-sm font-semibold text-[#1F242D] dark:border-white/8 dark:text-[#ECEAE3]">
            {selected
              ? selected.product?.title || selected.productTitleSnapshot || "Conversation"
              : "Choose a conversation"}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-5">
            {messages.map((message) => {
              const isMine = String(message.sender?._id || message.sender) === String(userId);
              return (
                <div
                  key={message._id}
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    isMine
                      ? "ml-auto bg-[#273647] text-[#F8F7F4] shadow-xs dark:bg-[#E7E4DC] dark:text-[#15181E]"
                      : "glass-subtle text-[#1F242D] dark:text-[#ECEAE3]"
                  }`}
                >
                  <p>{message.text}</p>
                  <p className="mt-1.5 text-[10px] opacity-65">
                    {message.sender?.name || "Member"} ·{" "}
                    {new Date(message.createdAt).toLocaleString()}
                  </p>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          {selected && (
            <form
              onSubmit={submit}
              className="flex gap-2.5 border-t border-stone-900/8 p-3.5 dark:border-white/8"
            >
              <input
                className="ui-input min-w-0 flex-1"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Write a message…"
                maxLength={3000}
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="ui-btn-primary px-5"
              >
                {sending ? "Sending" : "Send"}
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
