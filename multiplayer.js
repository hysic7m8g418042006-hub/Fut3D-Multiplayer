(() => {
  const panel = document.getElementById("mpPanel");
  const status = document.getElementById("mpStatus");
  const codeBox = document.getElementById("mpCode");
  const roomCode = document.getElementById("mpRoomCode");
  const startBtn = document.getElementById("mpStart");
  const closeBtn = document.getElementById("mpClose");
  const createBtn = document.getElementById("mpCreate");
  const joinBtn = document.getElementById("mpJoin");

  const MP = window.FUT3D_MP = {
    socket: null, role: null, code: null, isGuest: false,
    lastSnapshot: null, lastSent: 0,
    applySnapshot() {
      const s = this.lastSnapshot;
      if (!s || !window.P || !window.B) return;
      if (Array.isArray(s.players)) {
        for (let i = 0; i < Math.min(s.players.length, P.length); i++) {
          const q = s.players[i], p = P[i];
          if (!q || !p) continue;
          p.x = q.x; p.z = q.z; p.vx = q.vx; p.vz = q.vz;
          if (p.g && p.g.position) p.g.position.set(p.x, p.g.position.y, p.z);
        }
      }
      if (s.ball) Object.assign(B, s.ball);
      if (s.score && Array.isArray(s.score)) { try { score = s.score.slice(); } catch (_) {} window.score = s.score.slice(); }
    }
  };

  function connect() {
    if (MP.socket) return Promise.resolve(MP.socket);
    if (!window.io) {
      status.textContent = "Não foi possível carregar a conexão. Verifique a internet.";
      return Promise.reject(new Error("Socket.IO indisponível"));
    }
    MP.socket = io();
    return new Promise((resolve, reject) => {
      MP.socket.once("connect", () => {
        status.textContent = "Conectado ao servidor.";
        resolve(MP.socket);
      });
      MP.socket.once("connect_error", () => {
        status.textContent = "Servidor indisponível. Hospede o projeto online primeiro.";
        reject(new Error("Servidor indisponível"));
      });
      MP.socket.on("game:snapshot", s => { MP.lastSnapshot = s; });
      MP.socket.on("game:input", input => {
        // Input relay is exposed for the next gameplay-control integration.
        window.FUT3D_MP.remoteInput = input;
      });
      MP.socket.on("room:peer", d => {
        status.textContent = d.connected ? "Seu amigo entrou na sala." : "Seu amigo desconectou.";
      });
      MP.socket.on("room:closed", () => {
        status.textContent = "O anfitrião encerrou a sala.";
        MP.isGuest = false;
      });
    });
  }

  createBtn.onclick = async () => {
    try {
      const s = await connect();
      s.emit("room:create", {}, result => {
        if (!result?.ok) return status.textContent = "Não foi possível criar a sala.";
        MP.role = result.role; MP.code = result.code; MP.isGuest = false;
        roomCode.textContent = result.code;
        status.textContent = "Sala criada! Envie esse código para seu amigo.";
        startBtn.style.display = closeBtn.style.display = "block";
      });
    } catch (_) {}
  };

  joinBtn.onclick = async () => {
    try {
      const s = await connect();
      s.emit("room:join", codeBox.value, result => {
        if (!result?.ok) return status.textContent = result?.error || "Erro ao entrar.";
        MP.role = result.role; MP.code = result.code; MP.isGuest = true;
        roomCode.textContent = result.code;
        status.textContent = "Você entrou na sala. Aguardando o anfitrião iniciar.";
        startBtn.style.display = closeBtn.style.display = "block";
      });
    } catch (_) {}
  };

  startBtn.onclick = () => {
    panel.style.display = "none";
    if (MP.role === "host") {
      const go = document.getElementById("go");
      if (go) go.click();
    }
  };
  closeBtn.onclick = () => {
    panel.style.display = "none";
    status.textContent = "Painel fechado.";
  };

  // Host publishes compact authoritative snapshots; guest sends control state for integration.
  setInterval(() => {
    if (!MP.socket?.connected || !MP.role) return;
    if (MP.role === "host" && Array.isArray(window.P) && window.B) {
      const now = performance.now();
      if (now - MP.lastSent < 50) return;
      MP.lastSent = now;
      MP.socket.emit("game:snapshot", {
        players: P.map(p => ({ x:p.x, z:p.z, vx:p.vx, vz:p.vz })),
        ball: { x:B.x, y:B.y, z:B.z, vx:B.vx, vy:B.vy, vz:B.vz },
        score: Array.isArray(window.score) ? score : [0,0]
      });
    }
  }, 30);

  // Relay keyboard/joystick state. The existing game currently needs a dedicated
  // team-2 controller hook before these inputs can drive the opposing team.
  window.addEventListener("keydown", e => {
    if (MP.isGuest && MP.socket?.connected)
      MP.socket.emit("game:input", { key:e.code, down:true });
  });
  window.addEventListener("keyup", e => {
    if (MP.isGuest && MP.socket?.connected)
      MP.socket.emit("game:input", { key:e.code, down:false });
  });

  connect().catch(() => {});
})();
