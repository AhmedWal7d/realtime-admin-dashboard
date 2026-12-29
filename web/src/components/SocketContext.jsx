import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';

const SocketContext = createContext(null);

export function SocketProvider({ token, user, children }) {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [online, setOnline] = useState(() => new Set([user.id]));

  useEffect(() => {
    const next = io({ auth: { token }, transports: ['websocket', 'polling'] });
    setSocket(next);

    next.on('connect', () => {
      setConnected(true);
      setOnline((prev) => new Set(prev).add(user.id));
    });
    next.on('disconnect', () => setConnected(false));
    next.on('presence:update', ({ online: ids }) => setOnline(new Set(ids)));

    return () => {
      next.removeAllListeners();
      next.disconnect();
    };
  }, [token, user.id]);

  const value = useMemo(() => ({ socket, connected, online }), [socket, connected, online]);
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export const useSocket = () => useContext(SocketContext);
