const WebSocket = require("ws");
const http = require("http");
const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 16;
const rooms = new Map();

const server = http.createServer((req, res) => {
  res.writeHead(200, {"content-type":"text/plain; charset=utf-8"});
  res.end("Shiba & Bacon multiplayer server online");
});
const wss = new WebSocket.Server({ server });

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}
function broadcast(room, data, except) {
  for (const player of room.players.values()) {
    if (player.ws !== except) send(player.ws, data);
  }
}
wss.on("connection", ws => {
  ws.roomCode = null;
  ws.playerId = Math.random().toString(36).slice(2, 10);
  ws.on("message", raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.t === "join") {
      const code = String(msg.room || "").toUpperCase();
      const nick = String(msg.n || "Aventureiro").replace(/[<>]/g, "").slice(0, 14) || "Aventureiro";
      if (!/^[A-Z0-9]{6}$/.test(code)) return send(ws, {t:"err", message:"Código de mundo inválido."});
      if (ws.roomCode) return;
      let room = rooms.get(code);
      if (!room) { room = { players: new Map() }; rooms.set(code, room); }
      if (room.players.size >= MAX_PLAYERS) return send(ws, {t:"err", message:"Este mundo já está cheio (16/16)."});
      ws.roomCode = code;
      const player = { id:ws.playerId, n:nick, x:3, z:16, y:0, r:0, a:0, ws };
      for (const existing of room.players.values()) {
        send(ws, {t:"s", id:existing.id, n:existing.n, x:existing.x, z:existing.z, y:existing.y, r:existing.r, a:existing.a});
      }
      room.players.set(player.id, player);
      send(ws, {t:"welcome", id:player.id, count:room.players.size, max:MAX_PLAYERS});
      broadcast(room, {t:"s", id:player.id, n:player.n, x:player.x, z:player.z, y:player.y, r:player.r, a:player.a}, ws);
      return;
    }

    if (msg.t === "s" && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const player = room && room.players.get(ws.playerId);
      if (!player) return;
      player.x = clamp(msg.x, -450, 450);
      player.z = clamp(msg.z, -450, 450);
      player.y = clamp(msg.y, -10, 30);
      player.r = clamp(msg.r, -1000, 1000);
      player.a = msg.a === 1 ? 1 : 0;
      broadcast(room, {t:"s", id:player.id, n:player.n, x:player.x, z:player.z, y:player.y, r:player.r, a:player.a}, ws);
    }
  });
  ws.on("close", () => {
    if (!ws.roomCode) return;
    const room = rooms.get(ws.roomCode);
    if (!room) return;
    room.players.delete(ws.playerId);
    broadcast(room, {t:"l", id:ws.playerId});
    if (room.players.size === 0) rooms.delete(ws.roomCode);
  });
});
function clamp(value, min, max) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : 0;
}
server.listen(PORT, "0.0.0.0", () => console.log(`Shiba & Bacon server listening on ${PORT}`));
