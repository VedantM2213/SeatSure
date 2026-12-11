import { Server } from "socket.io";

let io = null;

// Start Socket.IO on the same HTTP server as Express
export function startRealtime(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: process.env.CLIENT_URL },
  });

  io.on("connection", (socket) => {
    // A browser opened a seat page: put it in that event's "room"
    socket.on("join-event", (eventId) => {
      if (Number.isInteger(eventId)) {
        socket.join(`event:${eventId}`);
      }
    });

    // The browser left the seat page
    socket.on("leave-event", (eventId) => {
      if (Number.isInteger(eventId)) {
        socket.leave(`event:${eventId}`);
      }
    });
  });
}

// Tell everyone looking at this event's seats that something changed
export function notifySeatsChanged(eventId) {
  if (io) {
    io.to(`event:${eventId}`).emit("seats-changed", { event_id: eventId });
  }
}