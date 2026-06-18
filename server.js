const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

const PORT = process.env.PORT || 3000;

// ── Static files ──
app.use(express.static(path.join(__dirname)));

// ── Party system ──
const parties = {};
const PARTY_CODE_LENGTH = 4;
const PARTY_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generatePartyCode() {
  let code;
  do {
    code = '';
    for (let i = 0; i < PARTY_CODE_LENGTH; i++) {
      code += PARTY_CODE_CHARS[crypto.randomInt(PARTY_CODE_CHARS.length)];
    }
  } while (parties[code]);
  return code;
}

// ── Socket.IO ──
io.on('connection', (socket) => {
  console.log(`[connect] ${socket.id}`);

  // ── Party: create ──
  socket.on('createParty', (callback) => {
    if (socket.partyCode) {
      return callback?.({ error: 'Already in a party' });
    }
    const code = generatePartyCode();
    parties[code] = {
      host: socket.id,
      players: [socket.id],
      code
    };
    socket.partyCode = code;
    socket.join(`party:${code}`);
    socket.emit('partyCreated', { code, players: [socket.id] });
    callback?.({ code });
    console.log(`[party] ${socket.id} created ${code}`);
  });

  // ── Party: join ──
  socket.on('joinParty', (code, callback) => {
    if (socket.partyCode) {
      return callback?.({ error: 'Already in a party' });
    }
    const party = parties[code];
    if (!party) {
      return callback?.({ error: 'Party not found' });
    }
    if (party.players.length >= 4) {
      return callback?.({ error: 'Party is full (max 4)' });
    }
    if (party.started) {
      return callback?.({ error: 'Game already started' });
    }
    party.players.push(socket.id);
    socket.partyCode = code;
    socket.join(`party:${code}`);
    const playerList = party.players;
    io.to(`party:${code}`).emit('partyUpdate', { players: playerList });
    callback?.({ success: true, players: playerList });
    console.log(`[party] ${socket.id} joined ${code}`);
  });

  // ── Party: leave ──
  socket.on('leaveParty', () => {
    leaveParty(socket);
  });

  function leaveParty(sock) {
    const code = sock.partyCode;
    if (!code) return;
    const party = parties[code];
    if (!party) { sock.partyCode = null; return; }
    party.players = party.players.filter(id => id !== sock.id);
    sock.leave(`party:${code}`);
    sock.partyCode = null;
    if (party.players.length === 0) {
      delete parties[code];
      console.log(`[party] ${code} disbanded (empty)`);
    } else {
      if (party.host === sock.id) {
        party.host = party.players[0];
      }
      io.to(`party:${code}`).emit('partyUpdate', { players: party.players });
    }
  }

  // ── Party: start game ──
  socket.on('startPartyGame', (mode) => {
    const code = socket.partyCode;
    const party = parties[code];
    if (!party) return;
    if (party.host !== socket.id) return;
    party.started = true;
    io.to(`party:${code}`).emit('partyGameStarted', { mode, difficulty: 2 });
    console.log(`[party] ${code} started ${mode}`);
  });

  // ── Legacy room system ──
  socket.on('joinRoom', (room, name) => {
    socket.room = room;
    socket.playerName = name;
    socket.join(room);
    io.to(room).emit('roomUpdate', {
      players: getRoomPlayers(room)
    });
  });

  socket.on('playerMoved', (data) => {
    const room = socket.room || 'default';
    socket.to(room).emit('playerMoved', {
      id: socket.id,
      x: data.x,
      y: data.y,
      angle: data.angle,
      hp: data.hp,
      name: socket.playerName
    });
  });

  socket.on('bossSpawned', (data) => {
    const room = socket.room || 'default';
    socket.to(room).emit('bossSpawned', { id: socket.id, ...data });
  });

  socket.on('bossMoved', (data) => {
    const room = socket.room || 'default';
    socket.to(room).emit('bossMoved', data);
  });

  socket.on('bossHpUpdate', (data) => {
    const room = socket.room || 'default';
    socket.to(room).emit('bossHpUpdate', data);
  });

  socket.on('bossDefeated', () => {
    const room = socket.room || 'default';
    socket.to(room).emit('bossDefeated');
  });

  socket.on('projectileSpawned', (data) => {
    const room = socket.room || 'default';
    socket.to(room).emit('projectileSpawned', data);
  });

  socket.on('chatMessage', (text) => {
    const room = socket.room || 'default';
    io.to(room).emit('chatMessage', {
      playerName: socket.playerName || 'Player',
      text
    });
  });

  // ── Disconnect ──
  socket.on('disconnect', () => {
    console.log(`[disconnect] ${socket.id}`);
    // Leave party
    leaveParty(socket);
    // Leave room
    const room = socket.room;
    if (room) {
      socket.to(room).emit('playerLeft', socket.id);
      io.to(room).emit('roomUpdate', {
        players: getRoomPlayers(room)
      });
    }
  });
});

function getRoomPlayers(room) {
  const map = {};
  const roomSockets = io.sockets.adapter.rooms.get(room);
  if (!roomSockets) return map;
  for (const id of roomSockets) {
    const s = io.sockets.sockets.get(id);
    if (s) map[id] = { name: s.playerName || 'Player' };
  }
  return map;
}

// ── Start ──
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
