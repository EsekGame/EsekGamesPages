"use strict";

// EsekGames - çevrimiçi sayaç
// İstemci /ws/presence?game=<oyun> adresine bağlanır ve görünürlük durumunu bildirir.
// Yalnızca sekmesi görünür VE odakta olan bağlantılar sayılır; sekme kapanınca ya da
// başka sekmeye geçilince sayı düşer.

const WebSocket = require("ws");

const STALE_MS = 70000; // istemci 20 sn'de bir nabız atar
const BROADCAST_MS = 2500;
const SWEEP_MS = 15000;

function cleanGame(value) {
    return String(value == null ? "" : value)
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, "")
        .slice(0, 24);
}

function createPresence() {
    const wss = new WebSocket.Server({ noServer: true });
    const conns = new Set();

    function snapshot() {
        const games = {};
        let total = 0;
        for (const conn of conns) {
            if (!conn.online) continue;
            total++;
            if (conn.game) games[conn.game] = (games[conn.game] || 0) + 1;
        }
        return { total, games };
    }

    function sendJson(ws, msg) {
        if (!ws || ws.readyState !== 1) return;
        try {
            ws.send(JSON.stringify(msg));
        } catch (e) {}
    }

    function broadcast() {
        const data = snapshot();
        const raw = JSON.stringify({ t: "counts", total: data.total, games: data.games });
        for (const conn of conns) {
            if (conn.ws.readyState !== 1) continue;
            try {
                conn.ws.send(raw);
            } catch (e) {}
        }
    }

    const broadcastTimer = setInterval(broadcast, BROADCAST_MS);
    if (broadcastTimer.unref) broadcastTimer.unref();

    const sweepTimer = setInterval(() => {
        const now = Date.now();
        for (const conn of [...conns]) {
            if (now - conn.lastSeen <= STALE_MS) continue;
            conns.delete(conn);
            try {
                conn.ws.terminate();
            } catch (e) {}
        }
    }, SWEEP_MS);
    if (sweepTimer.unref) sweepTimer.unref();

    wss.on("connection", (ws, req) => {
        let game = "";
        try {
            game = cleanGame(new URL(String((req && req.url) || "/"), "http://localhost").searchParams.get("game"));
        } catch (e) {}

        const conn = { ws, game, online: false, lastSeen: Date.now() };
        conns.add(conn);
        sendJson(ws, { t: "counts", ...snapshot() });

        ws.on("message", (buf) => {
            conn.lastSeen = Date.now();
            let msg;
            try {
                msg = JSON.parse(String(buf));
            } catch (e) {
                return;
            }
            if (!msg || typeof msg !== "object") return;
            if (msg.t === "vis") {
                const online = msg.online === true;
                if (online !== conn.online) {
                    conn.online = online;
                    broadcast();
                }
            } else if (msg.t === "game") {
                const next = cleanGame(msg.game);
                if (next !== conn.game) {
                    conn.game = next;
                    broadcast();
                }
            } else if (msg.t === "ping") {
                sendJson(ws, { t: "pong", ...snapshot() });
            }
        });

        const drop = () => {
            if (conns.delete(conn)) broadcast();
        };
        ws.on("close", drop);
        ws.on("error", drop);
    });

    return {
        mountPath: "/ws/presence",
        snapshot,
        handleUpgrade(req, socket, head) {
            wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
        },
        handleClose() {
            clearInterval(broadcastTimer);
            clearInterval(sweepTimer);
        }
    };
}

module.exports = { createPresence };
