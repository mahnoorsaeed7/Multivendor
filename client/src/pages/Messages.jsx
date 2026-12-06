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
    <main className="py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
            Marketplace inbox
          </p>
          <h1 className="mt-2 font-serif text-4xl text-neutral-900 dark:text-neutral-100">
            Messages
          </h1>
          <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
            Real-time buyer and seller messaging powered by Socket.IO with REST history recovery.
          </p>
        </div>

        <div className="flex items-center gap-2 border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-neutral-800 dark:bg-neutral-900">
          <span
            className={`h-2 w-2 rounded-full ${
              connected ? "bg-emerald-500" : "bg-amber-500"
            }`}
          />
          <span className="text-neutral-700 dark:text-neutral-300">
            {connected ? "Live connected" : connectionError ? "REST fallback" : "Connecting…"}
          </span>
        </div>
      </header>

      {error && (
        <p className="mb-3 border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
          {error}
        </p>
      )}

      <div className="grid min-h-[520px] border border-neutral-200 bg-white md:grid-cols-[280px_1fr] dark:border-neutral-800 dark:bg-neutral-900">
        <aside className="border-b border-neutral-200 md:border-b-0 md:border-r dark:border-neutral-800">
          <h2 className="p-4 font-semibold text-neutral-900 dark:text-neutral-100">
            Conversations
          </h2>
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
                className={`block w-full border-t border-neutral-200 p-4 text-left transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-800/60 ${
                  active ? "bg-neutral-100 dark:bg-neutral-800" : ""
                }`}
              >
                <b className="text-sm text-neutral-900 dark:text-neutral-100">
                  {other?.shopName || other?.name || "Member"}
                </b>
                <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                  {conversation.product?.title ||
                    conversation.productTitleSnapshot ||
                    "General conversation"}{" "}
                  · {conversation.lastMessage || "No messages yet"}
                </p>
              </button>
            );
          })}
          {!conversations.length && (
            <p className="px-4 pb-4 text-sm text-neutral-500 dark:text-neutral-400">
              No messages yet. Open a product and select Message seller.
            </p>
          )}
        </aside>

        <section className="flex min-h-[520px] flex-col">
          <div className="border-b border-neutral-200 p-4 font-semibold text-neutral-900 dark:border-neutral-800 dark:text-neutral-100">
            {selected
              ? selected.product?.title || selected.productTitleSnapshot || "Conversation"
              : "Choose a conversation"}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.map((message) => {
              const isMine = String(message.sender?._id || message.sender) === String(userId);
              return (
                <div
                  key={message._id}
                  className={`max-w-[85%] rounded p-3 text-sm ${
                    isMine
                      ? "ml-auto bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950"
                      : "bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100"
                  }`}
                >
                  <p>{message.text}</p>
                  <p className="mt-1 text-[10px] opacity-65">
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
              className="flex gap-2 border-t border-neutral-200 p-3 dark:border-neutral-800"
            >
              <input
                className="min-w-0 flex-1 border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Write a message…"
                maxLength={3000}
              />
              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="bg-black px-4 py-2 text-xs font-bold uppercase text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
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
