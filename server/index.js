import { createServer } from "node:http";
import app from "./app.js";
import { startRealtime } from "./realtime.js";

const PORT = process.env.PORT || 4000;

// Express and Socket.IO share one HTTP server (one port)
const httpServer = createServer(app);
startRealtime(httpServer);

httpServer.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});