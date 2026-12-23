"use strict";

// Eşek Arena FPS - çok oyunculu lobi ve maç sunucusu
// Protokol (JSON, t = tür):
//   istemci -> sunucu : browse, quick, create, join, leave, ready, state, hit, chat, ping
//   sunucu -> istemci : hello, lobbies, joined, lobby, count, start, snap, dmg, kill, respawn, end, chat, err, pong

const WebSocket = require("ws");

const COUNTDOWN_MS = 10000;
const RESPAWN_MS = 3000;
const RESTART_MS = 15000;
const HEARTBEAT_MS = 25000;
const MAX_MSG_PER_SEC = 90;
const SHIELD_MS = 3000;
const TICK_MS = 100;
const SNAP_MS = 80;
const MAX_LOBBIES = 60;
const MAX_PLAYERS = 10;
const MAX_TIME_MIN = 20;
const MAX_KILL = 50;

// Hasar SUNUCUDA hesaplanir: istemcinin yolladigi "dmg" degeri artik kullanilmaz.
const PART_DMG = { head: 100, neck: 55, body: 34, leg: 22 };
const WEAPONS = {
    r: { k: 1, gap: 65, melee: false },
    p: { k: 0.9, gap: 110, melee: false },
    k: { k: 1, gap: 280, melee: true }
};
const KNIFE_DMG = { head: 130, leg: 42, body: 64, neck: 64 };
const KNIFE_RANGE = 6;
const MAX_RANGE = 140;
const WORLD_LIMIT = 400;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const cleanName = (s, n) =>
    String(s == null ? "" : s)
        .replace(/[<>&"'`\\\r\n\t]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, n || 22);

function createArena(options = {}) {
    const resolveAccountName = typeof options.resolveAccountName === "function" ? options.resolveAccountName : () => "";
    const wss = new WebSocket.Server({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
    const lobbies = new Map();
    const browsers = new Set();
    let lobbySeq = 0;
    let playerSeq = 0;
    let guestSeq = 0;

    function playerName(message) {
        const token = String(message && message.token || "").slice(0, 256);
        if (token) {
            try {
                const accountName = cleanName(resolveAccountName(token), 20);
                if (accountName) return accountName;
            } catch (e) {}
        }
        guestSeq++;
        return "Guest-" + String(guestSeq).padStart(3, "0");
    }

    /* ---------- yardımcılar ---------- */

    function sendJson(ws, msg) {
        if (ws && ws.readyState === 1) {
            try {
                ws.send(JSON.stringify(msg));
            } catch (e) {}
        }
    }
    function sendAll(players, msg) {
        const raw = JSON.stringify(msg);
        for (const p of players) {
            if (p.ws && p.ws.readyState === 1) {
                try {
                    p.ws.send(raw);
                } catch (e) {}
            }
        }
    }
    function broadcast(lobby, msg) {
        sendAll([...lobby.players.values()], msg);
    }
    function playersOf(lobby) {
        return [...lobby.players.values()];
    }
    function stateOf(lobby) {
        return {
            id: lobby.id,
            name: lobby.name,
            max: lobby.max,
            mode: lobby.mode,
            limit: lobby.limit,
            state: lobby.state,
            count: lobby.players.size,
            endsAt: lobby.endsAt,
            // istemci saati sunucudan farkli olabilir: kalan sureyi ms olarak da yolla
            left: lobby.state === "playing" && lobby.endsAt ? Math.max(0, lobby.endsAt - Date.now()) : 0,
            restartIn: lobby.state === "ended" ? Math.max(0, Math.ceil((lobby.restartAt - Date.now()) / 1000)) : 0,
            players: playersOf(lobby).map((p) => ({
                id: p.id,
                name: p.name,
                kills: p.kills,
                deaths: p.deaths,
                hp: p.hp,
                dead: p.dead,
                ready: !!p.ready
            }))
        };
    }
    function listRow(lobby) {
        return {
            id: lobby.id,
            name: lobby.name,
            max: lobby.max,
            count: lobby.players.size,
            state: lobby.state,
            mode: lobby.mode,
            limit: lobby.limit
        };
    }
    function broadcastList() {
        const msg = { t: "lobbies", list: [...lobbies.values()].map(listRow) };
        for (const ws of browsers) sendJson(ws, msg);
    }
    function needed(lobby) {
        return lobby.max === 1 ? 1 : 2;
    }

    /* ---------- maç akışı ---------- */

    function beginCountdown(lobby) {
        lobby.state = "countdown";
        lobby.countdownEnds = Date.now() + COUNTDOWN_MS;
        broadcast(lobby, { t: "lobby", lobby: stateOf(lobby) });
        broadcast(lobby, { t: "count", secs: COUNTDOWN_MS / 1000, endsAt: lobby.countdownEnds });
        broadcastList();
    }

    function startMatch(lobby) {
        const now = Date.now();
        lobby.state = "playing";
        lobby.startedAt = now;
        lobby.endsAt = lobby.mode === "time" ? now + lobby.limit * 60000 : 0;
        for (const p of lobby.players.values()) {
            p.kills = 0;
            p.deaths = 0;
            p.hp = 100;
            p.dead = false;
            p.respawnAt = 0;
            p.shieldUntil = now;
            p.lastHit = 0;
            p.streak = 0;
            p.bestStreak = 0;
            p.headshots = 0;
            p.ready = false;
        }
        broadcast(lobby, {
            t: "start",
            mode: lobby.mode,
            limit: lobby.limit,
            endsAt: lobby.endsAt,
            left: lobby.endsAt ? lobby.endsAt - now : 0
        });
        broadcast(lobby, { t: "lobby", lobby: stateOf(lobby) });
        broadcastList();
    }

    function endMatch(lobby, reason) {
        if (lobby.state === "ended") return;
        lobby.state = "ended";
        lobby.restartAt = Date.now() + RESTART_MS;
        for (const p of lobby.players.values()) p.ready = false;
        const ranking = playersOf(lobby)
            .map((p) => ({
                id: p.id,
                name: p.name,
                kills: p.kills,
                deaths: p.deaths,
                hs: p.headshots || 0,
                streak: p.bestStreak || 0
            }))
            .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.name.localeCompare(b.name));
        // kazanan: en cok kill; esitlik varsa kazanan yok (berabere)
        let winnerId = null;
        let tie = false;
        if (ranking.length) {
            const top = ranking[0];
            const second = ranking[1];
            if (second && second.kills === top.kills && second.deaths === top.deaths) tie = true;
            else if (top.kills > 0 || ranking.length === 1) winnerId = top.id;
            else tie = ranking.length > 1;
        }
        broadcast(lobby, {
            t: "end",
            reason,
            ranking,
            winnerId,
            tie,
            mode: lobby.mode,
            limit: lobby.limit,
            restartIn: RESTART_MS / 1000
        });
        broadcast(lobby, { t: "lobby", lobby: stateOf(lobby) });
        broadcastList();
    }

    /* ---------- oyuncu ekleme / çıkarma ---------- */

    function uniqueName(lobby, wanted) {
        const base = cleanName(wanted, 16) || "Eşek " + (lobby.players.size + 1);
        const taken = new Set([...lobby.players.values()].map((p) => p.name.toLowerCase()));
        if (!taken.has(base.toLowerCase())) return base;
        for (let i = 2; i < 100; i++) {
            const n = base.slice(0, 13) + " " + i;
            if (!taken.has(n.toLowerCase())) return n;
        }
        return base + " " + Math.floor(Math.random() * 900 + 100);
    }

    function addPlayer(lobby, ws, wantedName) {
        const id = "p" + (++playerSeq).toString(36);
        const player = {
            id,
            name: uniqueName(lobby, wantedName),
            ws,
            kills: 0,
            deaths: 0,
            hp: 100,
            dead: false,
            respawnAt: 0,
            shieldUntil: Date.now() + SHIELD_MS,
            lastHit: 0,
            x: 0,
            y: 0,
            z: 0,
            yaw: 0,
            pitch: 0,
            wp: "r",
            anim: 0,
            lastState: 0,
            streak: 0,
            bestStreak: 0,
            headshots: 0,
            ready: false
        };
        lobby.players.set(id, player);
        ws._arena = { lobbyId: lobby.id, playerId: id };
        browsers.delete(ws);
        return player;
    }

    function removePlayer(ws) {
        const meta = ws._arena;
        if (!meta) return;
        const lobby = lobbies.get(meta.lobbyId);
        ws._arena = null;
        if (!lobby) return;
        lobby.players.delete(meta.playerId);
        if (lobby.players.size === 0) {
            lobbies.delete(lobby.id);
            broadcastList();
            return;
        }
        if (lobby.state === "countdown" && lobby.players.size < needed(lobby)) {
            lobby.state = "waiting";
            lobby.countdownEnds = 0;
        }
        // mac sirasinda herkes ciktiysa (tek kisi kaldiysa) maci bitir, bekleme odasina don
        if (lobby.state === "playing" && lobby.max > 1 && lobby.players.size < 2) {
            endMatch(lobby, "alone");
            return;
        }
        // herkes "hazirim" dediyse sonraki mac beklemesin
        broadcast(lobby, { t: "lobby", lobby: stateOf(lobby) });
        broadcastList();
    }

    /* ---------- ağ olayları ---------- */

    function handleCreate(ws, m) {
        if (ws._arena) return sendJson(ws, { t: "err", msg: "Zaten bir lobidesin." });
        if (lobbies.size >= MAX_LOBBIES) return sendJson(ws, { t: "err", msg: "Sunucu dolu, biraz sonra dene." });
        const max = clamp(Math.round(Number(m.max) || 2), 1, MAX_PLAYERS);
        const mode = m.mode === "kill" ? "kill" : "time";
        const limit =
            mode === "time"
                ? clamp(Math.round(Number(m.limit) || 5), 1, MAX_TIME_MIN)
                : clamp(Math.round(Number(m.limit) || 10), 1, MAX_KILL);
        const lobby = {
            id: "l" + (++lobbySeq).toString(36),
            name: cleanName(m.name, 22) || "Eşek Lobisi",
            max,
            mode,
            limit,
            state: "waiting",
            players: new Map(),
            chat: [],
            countdownEnds: 0,
            startedAt: 0,
            endsAt: 0,
            restartAt: 0
        };
        lobbies.set(lobby.id, lobby);
        const player = addPlayer(lobby, ws, playerName(m));
        sendJson(ws, { t: "joined", you: player.id, lobby: stateOf(lobby) });
        sendJson(ws, { t: "chat", history: lobby.chat });
        broadcastList();
        if (max === 1) startMatch(lobby);
        else broadcast(lobby, { t: "lobby", lobby: stateOf(lobby) });
    }

    function handleJoin(ws, m) {
        if (ws._arena) return sendJson(ws, { t: "err", msg: "Zaten bir lobidesin." });
        const lobby = lobbies.get(String(m.id));
        if (!lobby) return sendJson(ws, { t: "err", msg: "Lobi bulunamadı (kapanmış olabilir)." });
        if (lobby.players.size >= lobby.max) return sendJson(ws, { t: "err", msg: "Lobi dolu." });
        const player = addPlayer(lobby, ws, playerName(m));
        player.kills = 0;
        player.deaths = 0;
        player.hp = 100;
        player.dead = false;
        player.shieldUntil = Date.now() + SHIELD_MS;
        sendJson(ws, { t: "joined", you: player.id, lobby: stateOf(lobby) });
        sendJson(ws, { t: "chat", history: lobby.chat });
        broadcast(lobby, { t: "lobby", lobby: stateOf(lobby) });
        broadcastList();
        if (lobby.state === "waiting" && lobby.players.size >= needed(lobby)) beginCountdown(lobby);
    }

    // Hizli mac: uygun bir lobiye otomatik gir, yoksa yenisini kur
    function handleQuick(ws, m) {
        if (ws._arena) return sendJson(ws, { t: "err", msg: "Zaten bir lobidesin." });
        let best = null;
        let bestScore = -1;
        for (const lobby of lobbies.values()) {
            if (lobby.max < 2 || lobby.players.size >= lobby.max) continue;
            if (lobby.state === "ended") continue;
            // dolmaya yakin + yeni baslamamis lobiler once
            let score = lobby.players.size * 10;
            if (lobby.state === "countdown" || lobby.state === "waiting") score += 5;
            if (lobby.state === "playing" && lobby.mode === "time" && lobby.endsAt && lobby.endsAt - Date.now() < 45000) score -= 20;
            if (score > bestScore) {
                bestScore = score;
                best = lobby;
            }
        }
        if (best) return handleJoin(ws, { id: best.id, token: m.token });
        return handleCreate(ws, { name: "Hızlı Maç", max: 6, mode: "time", limit: 5, token: m.token });
    }

    function handleReady(ws) {
        const meta = ws._arena;
        if (!meta) return;
        const lobby = lobbies.get(meta.lobbyId);
        if (!lobby || lobby.state !== "ended") return;
        const p = lobby.players.get(meta.playerId);
        if (!p) return;
        p.ready = true;
        broadcast(lobby, { t: "lobby", lobby: stateOf(lobby) });
    }

    function handleState(ws, m) {
        const meta = ws._arena;
        if (!meta) return;
        const lobby = lobbies.get(meta.lobbyId);
        if (!lobby) return;
        const p = lobby.players.get(meta.playerId);
        if (!p) return;
        const now = Date.now();
        if (now - p.lastState < 40) return; // en fazla ~25 paket/sn
        p.lastState = now;
        p.x = clamp(Number(m.x) || 0, -WORLD_LIMIT, WORLD_LIMIT);
        p.y = clamp(Number(m.y) || 0, -50, 200);
        p.z = clamp(Number(m.z) || 0, -WORLD_LIMIT, WORLD_LIMIT);
        p.yaw = Number(m.yaw) || 0;
        p.pitch = clamp(Number(m.pitch) || 0, -1.6, 1.6);
        p.wp = m.w === "p" ? "p" : m.w === "k" ? "k" : "r";
        p.anim = clamp(Math.round(Number(m.a) || 0), 0, 511);
        // can sunucuda tutulur: istemcinin gönderdiği hp dikkate alınmaz
    }

    function handleHit(ws, m) {
        const meta = ws._arena;
        if (!meta) return;
        const lobby = lobbies.get(meta.lobbyId);
        if (!lobby || lobby.state !== "playing") return;
        const shooter = lobby.players.get(meta.playerId);
        const victim = lobby.players.get(String(m.target));
        if (!shooter || !victim || shooter === victim) return;
        const now = Date.now();
        if (shooter.dead || victim.dead) return;
        if (now < (victim.shieldUntil || 0)) return;
        if (now < (shooter.shieldUntil || 0) - SHIELD_MS + 300) return;

        // silah: istemcinin son bildirdigi silah (state) ya da hit paketindeki w
        const wKey = m.w === "p" || m.w === "k" || m.w === "r" ? m.w : shooter.wp || "r";
        const weapon = WEAPONS[wKey] || WEAPONS.r;
        if (now - (shooter.lastHit || 0) < weapon.gap) return; // silaha gore atis hizi siniri
        const dx = victim.x - shooter.x;
        const dz = victim.z - shooter.z;
        const dist = Math.hypot(dx, dz);
        if (weapon.melee ? dist > KNIFE_RANGE : dist > MAX_RANGE) return; // menzil disi
        shooter.lastHit = now;

        const part = PART_DMG[m.part] ? String(m.part) : "body";
        const dmg = weapon.melee ? KNIFE_DMG[part] : Math.round(PART_DMG[part] * weapon.k);
        victim.hp = Math.max(0, victim.hp - dmg);
        sendJson(victim.ws, { t: "dmg", amount: dmg, name: shooter.name, x: shooter.x, z: shooter.z });
        if (victim.hp <= 0) {
            victim.dead = true;
            victim.deaths++;
            victim.streak = 0;
            victim.respawnAt = now + RESPAWN_MS;
            shooter.kills++;
            shooter.streak = (shooter.streak || 0) + 1;
            if (shooter.streak > (shooter.bestStreak || 0)) shooter.bestStreak = shooter.streak;
            if (part === "head") shooter.headshots = (shooter.headshots || 0) + 1;
            sendAll(playersOf(lobby), {
                t: "kill",
                killer: shooter.name,
                victim: victim.name,
                killerId: shooter.id,
                victimId: victim.id,
                kills: shooter.kills,
                hs: part === "head"
            });
            broadcast(lobby, { t: "lobby", lobby: stateOf(lobby) });
            if (lobby.mode === "kill" && shooter.kills >= lobby.limit) endMatch(lobby, "kill");
        }
    }

    function handleChat(ws, m) {
        const meta = ws._arena;
        if (!meta) return;
        const lobby = lobbies.get(meta.lobbyId);
        if (!lobby) return;
        const p = lobby.players.get(meta.playerId);
        if (!p) return;
        const now = Date.now();
        if (now - (p.lastChat || 0) < 400) return; // spam koruması
        const text = cleanName(m.text, 140);
        if (!text) return;
        p.lastChat = now;
        const msg = { t: "chat", id: p.id, name: p.name, text };
        lobby.chat.push(msg);
        while (lobby.chat.length > 30) lobby.chat.shift();
        broadcast(lobby, msg);
    }

    /* ---------- döngüler ---------- */

    const tick = setInterval(() => {
        const now = Date.now();
        for (const lobby of [...lobbies.values()]) {
            if (lobby.state === "countdown") {
                if (lobby.players.size < needed(lobby)) {
                    lobby.state = "waiting";
                    lobby.countdownEnds = 0;
                    broadcast(lobby, { t: "lobby", lobby: stateOf(lobby) });
                } else if (now >= lobby.countdownEnds) {
                    startMatch(lobby);
                }
            } else if (lobby.state === "playing") {
                for (const p of lobby.players.values()) {
                    if (p.dead && p.respawnAt && now >= p.respawnAt) {
                        p.dead = false;
                        p.hp = 100;
                        p.respawnAt = 0;
                        p.shieldUntil = now + SHIELD_MS;
                        sendJson(p.ws, { t: "respawn" });
                        broadcast(lobby, { t: "lobby", lobby: stateOf(lobby) });
                    }
                }
                if (lobby.mode === "time" && lobby.endsAt && now >= lobby.endsAt) endMatch(lobby, "time");
                else if (lobby.mode === "kill" && playersOf(lobby).some((p) => p.kills >= lobby.limit)) endMatch(lobby, "kill");
            } else if (lobby.state === "ended") {
                const allReady = lobby.players.size > 0 && playersOf(lobby).every((p) => p.ready);
                if (now >= lobby.restartAt || allReady) {
                    if (lobby.players.size < needed(lobby)) {
                        lobby.state = "waiting";
                        broadcast(lobby, { t: "lobby", lobby: stateOf(lobby) });
                    } else {
                        startMatch(lobby);
                    }
                }
            }
        }
    }, TICK_MS);
    if (tick.unref) tick.unref();

    const snap = setInterval(() => {
        for (const lobby of lobbies.values()) {
            if (lobby.state !== "playing" && lobby.state !== "countdown") continue;
            const d = [];
            const s = [];
            for (const p of lobby.players.values()) {
                d.push([p.id, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), r2(p.pitch), p.dead ? 1 : 0, p.wp || "r", p.anim || 0]);
                s.push([p.id, p.kills, p.deaths]);
            }
            sendAll(playersOf(lobby), { t: "snap", d, s });
        }
    }, SNAP_MS);
    if (snap.unref) snap.unref();

    // Olu baglantilari temizle + Render proxy'si bosta kalan baglantiyi kapatmasin
    const beat = setInterval(() => {
        for (const ws of wss.clients) {
            if (ws._alive === false) {
                try {
                    ws.terminate();
                } catch (e) {}
                continue;
            }
            ws._alive = false;
            try {
                ws.ping();
            } catch (e) {}
        }
    }, HEARTBEAT_MS);
    if (beat.unref) beat.unref();

    /* ---------- bağlantı ---------- */

    wss.on("connection", (ws) => {
        ws._arena = null;
        ws._alive = true;
        browsers.add(ws);
        ws._rate = { sec: 0, n: 0 };
        ws.on("pong", () => {
            ws._alive = true;
        });
        sendJson(ws, { t: "hello", v: 2, now: Date.now() });
        broadcastList();

        ws.on("message", (buf) => {
            ws._alive = true;
            const sec = Math.floor(Date.now() / 1000);
            if (ws._rate.sec !== sec) {
                ws._rate.sec = sec;
                ws._rate.n = 0;
            }
            if (++ws._rate.n > MAX_MSG_PER_SEC) return; // flood korumasi
            let m;
            try {
                m = JSON.parse(String(buf));
            } catch (e) {
                return;
            }
            if (!m || typeof m !== "object") return;
            switch (m.t) {
                case "browse":
                    browsers.add(ws);
                    broadcastList();
                    break;
                case "create":
                    handleCreate(ws, m);
                    break;
                case "quick":
                    handleQuick(ws, m);
                    break;
                case "ready":
                    handleReady(ws);
                    break;
                case "join":
                    handleJoin(ws, m);
                    break;
                case "leave":
                    removePlayer(ws);
                    browsers.add(ws);
                    broadcastList();
                    break;
                case "state":
                    handleState(ws, m);
                    break;
                case "hit":
                    handleHit(ws, m);
                    break;
                case "chat":
                    handleChat(ws, m);
                    break;
                case "ping":
                    sendJson(ws, { t: "pong", c: m.c });
                    break;
                default:
                    break;
            }
        });

        ws.on("close", () => {
            browsers.delete(ws);
            removePlayer(ws);
        });
        ws.on("error", () => {
            browsers.delete(ws);
            removePlayer(ws);
        });
    });

    return {
        mountPath: "/games/esekfps/ws",
        handleUpgrade(req, socket, head) {
            wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
        },
        handleClose() {
            clearInterval(tick);
            clearInterval(snap);
            clearInterval(beat);
        }
    };
}

module.exports = { createArena };
