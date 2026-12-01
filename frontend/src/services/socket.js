import { io } from "socket.io-client";

let socketInstance = null;
let currentToken = null;

/**
 * Returns or initializes the shared Socket.IO client instance.
 * Automatically synchronizes authentication credentials if the local storage
 * token changes between calls (e.g., after login/logout).
 */
export const getSocket = () => {
  const URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";
  const activeToken =
    typeof window !== "undefined" ? localStorage.getItem("token") : null;

  if (!socketInstance) {
    currentToken = activeToken;
    socketInstance = io(URL, {
      transports: ["websocket", "polling"],
      autoConnect: true,
      withCredentials: true,
      auth: {
        token: activeToken || undefined,
      },
    });

    socketInstance.on("connect_error", (err) => {
      console.warn("[Socket.io] Connection error:", err.message);
    });

    socketInstance.on("socket_error", (errData) => {
      console.warn("[Socket.io] Operational error:", errData?.message);
    });

    return socketInstance;
  }

  // If token has changed since initialization (e.g. login or logout took place), reconfigure socket
  if (currentToken !== activeToken) {
    currentToken = activeToken;
    socketInstance.auth = {
      token: activeToken || undefined,
    };
    if (socketInstance.connected) {
      socketInstance.disconnect().connect();
    }
  }

  return socketInstance;
};

/**
 * Explicitly updates the authentication token on the active socket instance
 * and reconnects to trigger the server-side handshake authorization with the new identity.
 * @param {string|null} token - JWT token or null
 */
export const updateSocketAuth = (token) => {
  currentToken = token;
  if (socketInstance) {
    socketInstance.auth = {
      token: token || undefined,
    };
    if (socketInstance.connected) {
      socketInstance.disconnect().connect();
    }
  } else {
    getSocket();
  }
};

/**
 * Disconnects and destroys the active socket instance to prevent stale sessions
 * or credential persistence across logouts.
 */
export const disconnectSocket = () => {
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
    currentToken = null;
  }
};

export const resetSocket = disconnectSocket;

export default getSocket;
