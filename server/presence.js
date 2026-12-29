const connections = new Map(); // userId -> Set of socket ids

export function connect(userId, socketId) {
  if (!connections.has(userId)) connections.set(userId, new Set());
  connections.get(userId).add(socketId);
}

export function disconnect(userId, socketId) {
  const set = connections.get(userId);
  if (!set) return;
  set.delete(socketId);
  if (set.size === 0) connections.delete(userId);
}

export const isOnline = (userId) => connections.has(userId);
export const onlineIds = () => [...connections.keys()];
