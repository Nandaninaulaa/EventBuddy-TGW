import { io } from "socket.io-client";

let socketInstance = null;

export const getSocket = () => {
  if (!socketInstance) {
    const URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

    socketInstance = io(URL, {
      transports: ["websocket", "polling"],
      autoConnect: true,
      withCredentials: true,
      auth: {
        token: token || undefined,
      },
    });
  }
  return socketInstance;
};

export default getSocket;
