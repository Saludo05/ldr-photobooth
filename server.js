const http = require("http");
const next = require("next");
const { Server } = require("socket.io");

const dev = !process.argv.includes("--prod") && process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "localhost";
const port = parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

// In-memory room state for active WebRTC peers & synchronized photo sessions
const rooms = new Map();

function getRoomState(roomCode) {
  if (!rooms.has(roomCode)) {
    rooms.set(roomCode, {
      peers: [], // [{ socketId, name, isHost }]
      filterId: "original",
      sessionActive: false,
      timers: [],
    });
  }
  return rooms.get(roomCode);
}

function clearRoomTimers(room) {
  if (!room) return;
  for (const t of room.timers) {
    clearTimeout(t);
  }
  room.timers = [];
  room.sessionActive = false;
}

app.prepare().then(() => {
  const httpServer = http.createServer((req, res) => {
    handle(req, res);
  });

  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
    },
  });

  io.on("connection", (socket) => {
    let currentRoom = null;

    socket.on("join-room", ({ roomCode, name }) => {
      const code = String(roomCode || "").toUpperCase().trim();
      if (!/^[A-Z0-9]{6}$/.test(code)) {
        socket.emit("room-error", { message: "Invalid 6-character room code." });
        return;
      }

      const room = getRoomState(code);

      // Remove stale entry if same socket rejoins
      room.peers = room.peers.filter((p) => p.socketId !== socket.id);

      if (room.peers.length >= 2) {
        socket.emit("room-full", { message: "This photobooth room already has 2 people." });
        return;
      }

      currentRoom = code;
      socket.join(code);

      const isHost = room.peers.length === 0;
      const peerInfo = {
        socketId: socket.id,
        name: (name && String(name).trim().slice(0, 24)) || (isHost ? "Partner A" : "Partner B"),
        isHost,
      };
      room.peers.push(peerInfo);

      socket.emit("room-joined", {
        roomCode: code,
        isHost,
        peers: room.peers,
        filterId: room.filterId,
      });

      // Notify the other partner so WebRTC negotiation can begin
      socket.to(code).emit("partner-joined", {
        peer: peerInfo,
        peers: room.peers,
      });
    });

    // WebRTC Signaling
    socket.on("webrtc-offer", ({ roomCode, offer }) => {
      socket.to(roomCode).emit("webrtc-offer", { offer, from: socket.id });
    });

    socket.on("webrtc-answer", ({ roomCode, answer }) => {
      socket.to(roomCode).emit("webrtc-answer", { answer, from: socket.id });
    });

    socket.on("webrtc-ice-candidate", ({ roomCode, candidate }) => {
      socket.to(roomCode).emit("webrtc-ice-candidate", { candidate, from: socket.id });
    });

    // Filter synchronization
    socket.on("filter-change", ({ roomCode, filterId }) => {
      const room = rooms.get(roomCode);
      if (!room) return;
      room.filterId = filterId;
      socket.to(roomCode).emit("filter-changed", { filterId });
    });

    // Synchronized 4-shot photobooth session
    socket.on("session-start", ({ roomCode }) => {
      const room = rooms.get(roomCode);
      if (!room || room.sessionActive || room.peers.length < 2) return;

      room.sessionActive = true;
      const totalShots = 4;
      let delay = 0;

      for (let shot = 1; shot <= totalShots; shot++) {
        // Countdown: 3, 2, 1
        for (let count = 3; count >= 1; count--) {
          const t = setTimeout(() => {
            io.to(roomCode).emit("session-state", {
              status: "countdown",
              shot,
              totalShots,
              count,
            });
          }, delay);
          room.timers.push(t);
          delay += 1000;
        }

        // Capture + Flash
        const captureTimer = setTimeout(() => {
          io.to(roomCode).emit("session-state", {
            status: "capture",
            shot,
            totalShots,
            count: 0,
          });
        }, delay);
        room.timers.push(captureTimer);
        delay += 450;

        // 2-second break between shots
        if (shot < totalShots) {
          const breakTimer = setTimeout(() => {
            io.to(roomCode).emit("session-state", {
              status: "break",
              shot,
              totalShots,
              count: 0,
            });
          }, delay);
          room.timers.push(breakTimer);
          delay += 2000;
        }
      }

      // Session complete
      const doneTimer = setTimeout(() => {
        room.sessionActive = false;
        room.timers = [];
        io.to(roomCode).emit("session-state", {
          status: "complete",
          shot: totalShots,
          totalShots,
          count: 0,
        });
      }, delay + 500);
      room.timers.push(doneTimer);
    });

    socket.on("strip-saved", ({ roomCode }) => {
      socket.to(roomCode).emit("strip-saved");
    });

    socket.on("disconnect", () => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room) return;

      clearRoomTimers(room);
      room.peers = room.peers.filter((p) => p.socketId !== socket.id);

      // Reassign host if remaining peer is left
      if (room.peers.length === 1) {
        room.peers[0].isHost = true;
      }

      if (room.peers.length === 0) {
        rooms.delete(currentRoom);
      } else {
        socket.to(currentRoom).emit("partner-left", {
          peers: room.peers,
        });
      }
    });
  });

  httpServer.listen(port, () => {
    console.log(`> LDR Photobooth ready on http://${hostname}:${port}`);
  });
});
