import { io } from "socket.io-client";

let socketInstance = null;

export const getSocket = () => {
  if (!socketInstance) {
    const URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";
    socketInstance = io(URL, {
      transports: ["websocket", "polling"],
      autoConnect: true,
      withCredentials: true,
    });
  }
  return socketInstance;
};

export default getSocket;
