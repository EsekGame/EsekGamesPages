"use strict";

const WebSocket = require("ws");

const MAX_PLAYERS = 32;
const MAX_MESSAGE_BYTES = 2048;
const MAX_POSES_PER_SECOND = 28;
const MIN_XZ = -820;
const MAX_XZ = 820;
const STALE_MS = 12000;
const PARKING_SLOT_COUNT = 36;
const MAX_HIT_DISTANCE = 9;
const MAX_HIT_PUSH = 2;
const MAX_HIT_IMPULSE = 22;
const HIT_COOLDOWN_MS = 250;
const PARKING_CENTER = 160;
const PARKING_GRID_SIDE = 6;
const PARKING_SPACING = 7;

function cleanName(value) {
    return String(value || "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 20) || "Sürücü";
}

function cleanColor(value) {
    const color = Number(value);
    return Number.isInteger(color) && color >= 0 && color <= 0xffffff ? color : 0xd81f2a;
}

function createCarWorld() {
    const wss = new WebSocket.Server({ noServer: true, maxPayload: MAX_MESSAGE_BYTES, perMessageDeflate: false });
    const players = new Map();
    let sequence = 0;

    function send(ws, payload) {
        if (!ws || ws.readyState !== WebSocket.OPEN) return;
        try { ws.send(JSON.stringify(payload)); } catch (_) {}
    }

    function playerState(player) {
        return {
            id: player.id,
            name: player.name,
            color: player.color,
            x: player.x,
            y: player.y,
            z: player.z,
            yaw: player.yaw,
            speed: player.speed,
            steer: player.steer,
            revision: player.revision,
            spawnSlot: player.spawnSlot,
            spawn: player.spawn
        };
    }

    function broadcast(payload, except = null) {
        const raw = JSON.stringify(payload);
        for (const player of players.values()) {
            if (player.ws === except || player.ws.readyState !== WebSocket.OPEN) continue;
            try { player.ws.send(raw); } catch (_) {}
        }
    }

    function remove(ws) {
        const player = ws._carPlayer;
        if (!player) return;
        ws._carPlayer = null;
        players.delete(player.id);
        for (const key of lastHitAt.keys()) {
            if (key.split(":").includes(player.id)) lastHitAt.delete(key);
        }
        broadcast({ t: "leave", id: player.id });
    }

    function firstOpenParkingSlot() {
        const used = new Set([...players.values()].map((player) => player.spawnSlot));
        for (let slot = 0; slot < PARKING_SLOT_COUNT; slot++) if (!used.has(slot)) return slot;
        return -1;
    }
    function parkingSpawn(slot) {
        const col = slot % PARKING_GRID_SIDE;
        const row = Math.floor(slot / PARKING_GRID_SIDE);
        return {
            x: PARKING_CENTER + (col - (PARKING_GRID_SIDE - 1) / 2) * PARKING_SPACING,
            y: 0,
            z: PARKING_CENTER + (row - (PARKING_GRID_SIDE - 1) / 2) * PARKING_SPACING,
            yaw: 0
        };
    }
    const lastHitAt = new Map();

    wss.on("connection", (ws) => {
        ws._carPlayer = null;
        ws._carRateSecond = 0;
        ws._carRateCount = 0;
        ws._carLastSeen = Date.now();
        const joinTimeout = setTimeout(() => {
            if (!ws._carPlayer && ws.readyState === WebSocket.OPEN) ws.close(1008, "join required");
        }, 8000);
        if (joinTimeout.unref) joinTimeout.unref();

        ws.on("message", (buffer) => {
            ws._carLastSeen = Date.now();
            let message;
            try { message = JSON.parse(String(buffer)); } catch (_) { return; }
            if (!message || typeof message !== "object" || Array.isArray(message)) return;

            if (message.t === "join" && !ws._carPlayer) {
                if (players.size >= MAX_PLAYERS) {
                    send(ws, { t: "error", code: "full", message: "Dünya şu anda dolu." });
                    ws.close(1008, "world full");
                    return;
                }
                clearTimeout(joinTimeout);
                const spawnSlot = firstOpenParkingSlot();
                const spawn = parkingSpawn(spawnSlot);
                const player = {
                    id: `car-${(++sequence).toString(36)}`,
                    spawnSlot,
                    spawn,
                    ws,
                    name: cleanName(message.name),
                    color: cleanColor(message.color),
                    x: spawn.x, y: spawn.y, z: spawn.z, yaw: spawn.yaw, speed: 0, steer: 0,
                    revision: 0,
                    lastPoseAt: 0,
                    lastSeen: Date.now()
                };
                ws._carPlayer = player;
                const others = [...players.values()].map(playerState);
                players.set(player.id, player);
                send(ws, { t: "welcome", id: player.id, spawn: player.spawn, spawnSlot: player.spawnSlot, players: others, count: players.size, maxPlayers: MAX_PLAYERS });
                broadcast({ t: "join", player: playerState(player), count: players.size }, ws);
                return;
            }

            const player = ws._carPlayer;
            if (!player) return;
            const now = Date.now();
            if (message.t === "hit") {
                const target = players.get(String(message.target || ""));
                if (!target || target === player) return;
                if (!player.lastPoseAt || !target.lastPoseAt || now - player.lastPoseAt > 2000 || now - target.lastPoseAt > 2000) return;
                const distance = Math.hypot(player.x - target.x, player.z - target.z);
                if (distance > MAX_HIT_DISTANCE) return;
                const second = Math.floor(now / 1000);
                if (second !== ws._carHitSecond) {
                    ws._carHitSecond = second;
                    ws._carHitCount = 0;
                }
                if (++ws._carHitCount > 8) return;
                const dx = Number(message.dx), dz = Number(message.dz);
                const dvx = Number(message.dvx), dvz = Number(message.dvz);
                if (![dx, dz, dvx, dvz].every(Number.isFinite)) return;
                if (Math.hypot(dx, dz) > MAX_HIT_PUSH || Math.hypot(dvx, dvz) > MAX_HIT_IMPULSE) return;
                const key = [player.id, target.id].sort().join(":");
                if (now - (lastHitAt.get(key) || 0) < HIT_COOLDOWN_MS) return;
                lastHitAt.set(key, now);
                send(target.ws, { t: "impact", from: player.id, dx, dz, dvx, dvz });
                return;
            }
            if (message.t !== "pose") return;
            const second = Math.floor(now / 1000);
            if (second !== ws._carRateSecond) {
                ws._carRateSecond = second;
                ws._carRateCount = 0;
            }
            if (++ws._carRateCount > MAX_POSES_PER_SECOND) return;

            const p = message.p;
            if (!p || typeof p !== "object") return;
            const x = Number(p.x), y = Number(p.y), z = Number(p.z);
            const yaw = Number(p.yaw), speed = Number(p.speed), steer = Number(p.steer);
            if (![x, y, z, yaw, speed, steer].every(Number.isFinite)) return;
            if (x < MIN_XZ || x > MAX_XZ || z < MIN_XZ || z > MAX_XZ || y < -20 || y > 100) return;

            player.x = x;
            player.y = y;
            player.z = z;
            player.yaw = Math.max(-1000, Math.min(1000, yaw));
            player.speed = Math.max(-80, Math.min(120, speed));
            player.steer = Math.max(-1.5, Math.min(1.5, steer));
            player.revision++;
            player.lastPoseAt = now;
            player.lastSeen = now;
            broadcast({ t: "pose", p: playerState(player) }, ws);
        });

        const drop = () => {
            clearTimeout(joinTimeout);
            remove(ws);
        };
        ws.on("close", drop);
        ws.on("error", drop);
    });

    const sweep = setInterval(() => {
        const now = Date.now();
        for (const player of [...players.values()]) {
            if (now - player.lastSeen <= STALE_MS) continue;
            // Uzun sure sessiz kalan (kapanmis sekme/yarim baglanti) surucuyu kaldir.
            try { player.ws.close(1000, "stale"); } catch (_) {}
            remove(player.ws);
        }
    }, 5000);
    if (sweep.unref) sweep.unref();

    return {
        mountPath: "/games/arabaoyunu/ws",
        playerCount: () => players.size,
        handleUpgrade(req, socket, head) {
            const origin = req && req.headers && req.headers.origin;
            if (origin) {
                try {
                    const parsed = new URL(origin);
                    const host = String(req.headers.host || "").toLowerCase();
                    if (parsed.host.toLowerCase() !== host || !["http:", "https:"].includes(parsed.protocol)) {
                        socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
                        return;
                    }
                } catch (_) {
                    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
                    return;
                }
            }
            wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
        },
        close() {
            clearInterval(sweep);
            for (const player of players.values()) {
                try { player.ws.close(1001, "server closing"); } catch (_) {}
            }
            wss.close();
        }
    };
}

module.exports = { createCarWorld, cleanName, cleanColor };
