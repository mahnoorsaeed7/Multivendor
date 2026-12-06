import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { useAuth } from "./AuthContext.jsx";

const SocketContext = createContext(null);
const SOCKET_URL = (import.meta.env?.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");

export const SocketProvider = ({ children }) => {
  const { user, loading: authLoading } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [connectionError, setConnectionError] = useState(null);
  const socketRef = useRef(null);
  const userId = user?._id || user?.id || null;

  useEffect(() => {
    if (authLoading) return undefined;

    if (!userId) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocket(null);
      setConnected(false);
      setConnectionError(null);
      return undefined;
    }

    const client = io(SOCKET_URL, {
      withCredentials: true,
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    socketRef.current = client;
    setSocket(client);

    const onConnect = () => {
      setConnected(true);
      setConnectionError(null);
    };
    const onDisconnect = () => {
      setConnected(false);
    };
    const onConnectError = (err) => {
      setConnected(false);
      setConnectionError(err?.message || "Real-time connection unavailable");
    };

    client.on("connect", onConnect);
    client.on("disconnect", onDisconnect);
    client.on("connect_error", onConnectError);

    return () => {
      client.off("connect", onConnect);
      client.off("disconnect", onDisconnect);
      client.off("connect_error", onConnectError);
      client.disconnect();
      if (socketRef.current === client) {
        socketRef.current = null;
      }
      setSocket(null);
      setConnected(false);
    };
  }, [authLoading, userId]);

  const joinConversation = useCallback((conversationId) => {
    return new Promise((resolve, reject) => {
      const current = socketRef.current;
      if (!current || !current.connected || !conversationId) {
        resolve({ skipped: true });
        return;
      }
      current.emit("conversation:join", { conversationId }, (ack) => {
        if (ack?.ok) resolve(ack);
        else reject(new Error(ack?.message || "Could not join conversation"));
      });
    });
  }, []);

  const leaveConversation = useCallback((conversationId) => {
    const current = socketRef.current;
    if (!current || !current.connected || !conversationId) return;
    current.emit("conversation:leave", { conversationId });
  }, []);

  const value = useMemo(
    () => ({
      socket,
      connected,
      connectionError,
      joinConversation,
      leaveConversation,
    }),
    [socket, connected, connectionError, joinConversation, leaveConversation]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error("useSocket must be used inside SocketProvider");
  }
  return context;
};
