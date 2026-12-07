const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
app.use(express.static("public"));

const rooms = new Map();
const makeCode = () => crypto.randomBytes(3).toString("hex").toUpperCase();

io.on("connection", socket => {
  socket.on("room:create", (_, reply) => {
    let code;
    do { code = makeCode(); } while (rooms.has(code));
    rooms.set(code, { host: socket.id, guest: null });
    socket.join(code);
    socket.data.room = code;
    socket.data.role = "host";
    reply?.({ ok: true, code, role: "host" });
  });

  socket.on("room:join", (rawCode, reply) => {
    const code = String(rawCode || "").trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return reply?.({ ok: false, error: "Sala não encontrada." });
    if (room.guest) return reply?.({ ok: false, error: "Essa sala já está cheia." });
    room.guest = socket.id;
    socket.join(code);
    socket.data.room = code;
    socket.data.role = "guest";
    reply?.({ ok: true, code, role: "guest" });
    io.to(room.host).emit("room:peer", { connected: true });
  });

  socket.on("game:snapshot", snapshot => {
    if (socket.data.role !== "host" || !socket.data.room) return;
    socket.to(socket.data.room).emit("game:snapshot", snapshot);
  });

  socket.on("game:input", input => {
    if (socket.data.role !== "guest" || !socket.data.room) return;
    const room = rooms.get(socket.data.room);
    if (room?.host) io.to(room.host).emit("game:input", input);
  });

  socket.on("room:leave", () => leaveRoom(socket));
  socket.on("disconnect", () => leaveRoom(socket));
});

function leaveRoom(socket) {
  const code = socket.data.room;
  if (!code) return;
  const room = rooms.get(code);
  if (room) {
    if (room.host === socket.id) {
      io.to(code).emit("room:closed");
      rooms.delete(code);
    } else if (room.guest === socket.id) {
      room.guest = null;
      if (room.host) io.to(room.host).emit("room:peer", { connected: false });
    }
  }
  socket.data.room = null;
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Fut3D Multiplayer em http://localhost:${PORT}`));
