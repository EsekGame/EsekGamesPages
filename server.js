// server.js
// ESEKGAMES - Eşek Game Online Server
// Node.js + Express + WebSocket
// index.html'in konuştuğu protokole göre yazıldı:
//   init, join_request(token), join_accepted{state}, players{}, move,
//   chat/chat_message/chat_history/chat_reset, pong, ping_result,
//   needs, apple_*, carrot_*, animal_*, combat_hit, player_death,
//   respawn/respawned, weapon_equip/weapon_attack/weapon_result

const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { pathToFileURL } = require("url");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ noServer: true });

// Online Futbol modulu (games/futbol) ESM oldugu icin dinamik yuklenir.
// Yuklenene kadar WebSocket upgrade istekleri 503 doner.
let futbol = null;

// Esek Arena FPS lobi/mac sunucusu (games/esekfps/arena-server.js)
const { createArena } = require("./games/esekfps/arena-server");
const { createCarWorld } = require("./games/arabaoyunu/server");
const arenaFps = createArena({
    resolveAccountName(token) {
        const found = findAccountByToken(token);
        return found ? found.account.username : "";
    }
});
const carWorld = createCarWorld();

// Site geneli çevrimiçi sayaç (yalnızca görünür ve odakta olan sekmeler)
const { createPresence } = require("./presence-server");
const presence = createPresence();

server.on("upgrade", (req, socket, head) => {
    const requestPath = String(req.url || "").split("?")[0];
    if (requestPath === "/games/esekus" || requestPath.startsWith("/games/esekus/")) {
        socket.end("HTTP/1.1 410 Gone\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
        return;
    }
    if (requestPath === "/games/esekfps/ws" || requestPath.startsWith("/games/esekfps/ws/")) {
        arenaFps.handleUpgrade(req, socket, head);
        return;
    }
    if (requestPath === "/games/arabaoyunu/ws" || requestPath.startsWith("/games/arabaoyunu/ws/")) {
        carWorld.handleUpgrade(req, socket, head);
        return;
    }
    if (requestPath === "/ws/presence" || requestPath.startsWith("/ws/presence/")) {
        presence.handleUpgrade(req, socket, head);
        return;
    }
    if (requestPath === "/games/futbol/ws" || requestPath.startsWith("/games/futbol/ws/")) {
        if (!futbol) {
            socket.end("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
            return;
        }
        futbol.handleUpgrade(req, socket, head);
        return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
    });
});

const PORT = process.env.PORT || 10000;
const SERVER_VERSION = "1.0.0";


// ============================================================
// SUNUCU LOBİLERİ / HARİTALAR
// ============================================================
const ROOM_MAPS = Object.freeze({
    city: {
        id: "city", name: "Şehir", icon: "🏙️",
        description: "Geniş mahalleler, ara sokaklar ve dağlık şehir sınırı.",
        boundary: "Dağlık şehir sınırı", boundaryRadius: 240
    },
    overworld: {
        id: "overworld", name: "EsekCraft Dünyası", icon: "🌍",
        description: "Seed tabanlı voxel dünyası.", boundary: "Dünya sınırı", boundaryRadius: 240
    }
});
const rooms = new Map();
const ROOM_NAME_MAX = 32;
const ROOM_TTL_MS = 30 * 60 * 1000;
const EMPTY_ROOM_TTL_MS = 5 * 60 * 1000;
const ROOM_MAX_PLAYERS = 10;
const ESEKCRAFT_MAX_PLAYERS = 6;
const CITY_DOOR_IDS = new Set([
    "icecream-shop", "weapons-shop", "cafe", "market", "grocery",
    "tool-shop", "clothing-shop", "home-one", "home-two", "city-hospital"
]);

function normalizeRoomName(value) {
    return String(value || "").trim().replace(/\s+/g, " ").slice(0, ROOM_NAME_MAX);
}
function makeRoomId() {
    let id = "";
    do { id = `E${crypto.randomBytes(2).toString("hex").toUpperCase()}`; } while (rooms.has(id));
    return id;
}
function roomPlayerCount(room) {
    for (const id of [...room.members]) if (!players.has(id)) room.members.delete(id);
    return room.members.size;
}
function roomGameId(room) {
    return room && room.gameId === "esekcraft" ? "esekcraft" : "city";
}
function isRoomAdmin(player, room) {
    return !!(player && room && roomGameId(room) === "esekcraft" && (room.hostId === player.id || (room.hostName && player.name === room.hostName)));
}
function publicRoom(room, viewer = null) {
    const map = ROOM_MAPS[room.mapId] || ROOM_MAPS.city;
    const host = players.get(room.hostId);
    const currentPlayers = roomPlayerCount(room);
    return {
        id: room.id,
        name: room.name,
        gameId: roomGameId(room),
        maxPlayers: room.maxPlayers,
        currentPlayers,
        mapId: map.id,
        mapName: map.name,
        mapIcon: map.icon,
        mapDescription: map.description,
        boundary: map.boundary,
        hostName: room.hostName || (host && host.name ? host.name : "Oyuncu"),
        isAdmin: viewer ? isRoomAdmin(viewer, room) : false,
        worldOptions: room.worldOptions || null,
        isOpen: currentPlayers < room.maxPlayers
    };
}
function sendRoomList(player, requestedGameId) {
    if (!player) return;
    const gameId = requestedGameId === "esekcraft" ? "esekcraft" : (player.lobbyGame || "city");
    player.lobbyGame = gameId;
    const list = [...rooms.values()]
        .filter(room => roomPlayerCount(room) > 0 && roomGameId(room) === gameId)
        .sort((a, b) => b.lastActivityAt - a.lastActivityAt)
        .map(publicRoom);
    sendTo(player, { type: "rooms_list", rooms: list, maps: ROOM_MAPS });
}
function broadcastRoomLists() {
    for (const player of players.values()) if (!player.inGame) sendRoomList(player);
}
function removePlayerFromRoom(player) {
    if (!player || !player.roomId) return;
    const room = rooms.get(player.roomId);
    player.roomId = null;
    player.mapId = null;
    if (!room) return;
    room.members.delete(player.id);
    // The original host identity is preserved. If they reconnect with the same name,
    // admin status returns; meanwhile the room intentionally has no active admin.
    room.lastActivityAt = Date.now();
    room.emptySince = room.members.size ? null : (room.emptySince || Date.now());
    if (roomGameId(room) === "esekcraft") {
        for (const id of room.members) {
            const member = players.get(id);
            if (member) sendTo(member, { type: "room_admin", isAdmin: isRoomAdmin(member, room) });
        }
    }
    broadcastRoomLists();
}
function getPlayerRoom(player) {
    return player && player.roomId ? rooms.get(player.roomId) || null : null;
}
function handleBuildingDoorState(player, data) {
    const room = getPlayerRoom(player);
    const buildingId = String(data && data.buildingId || "");
    if (!player || !player.inGame || !room || !room.members.has(player.id) || !CITY_DOOR_IDS.has(buildingId)) return;
    if (typeof data.open !== "boolean") return;
    const now = Date.now();
    if (now - (player.lastDoorStateAt || 0) < 120) return;
    player.lastDoorStateAt = now;
    room.doorStates.set(buildingId, data.open);
    room.lastActivityAt = now;
    broadcastToRoom(room.id, { type: "building_door_state", buildingId, open: data.open });
}
function handleAttack(player, data = {}) {
    const room = getPlayerRoom(player);
    if (!player || !player.inGame || !player.alive || !room || !room.members.has(player.id)) return;
    const now = Date.now();
    if (now - (player.lastAttackAt || 0) < 420) return;
    player.lastAttackAt = now;
    room.lastActivityAt = now;
    broadcastToRoom(room.id, { type: "attack", id: player.id });
    if (data && (data.targetCitizenId || Array.isArray(data.targetCitizenIds))) handleCityCitizenHit(player, data);
}
function handleRoomsRequest(player, data = {}) {
    const requested = String(data.gameId || "").toLowerCase();
    player.lobbyGame = requested === "esekcraft" ? "esekcraft" : "city";
    sendRoomList(player, player.lobbyGame);
}
function sanitizeEsekCraftWorldOptions(data) {
    const options = data && data.worldOptions && typeof data.worldOptions === "object" ? data.worldOptions : {};
    return {
        name: normalizeRoomName(options.name) || "Çevrimiçi Dünya",
        seed: String(options.seed || `online-${Date.now()}`).trim().slice(0, 32),
        difficulty: Math.max(0, Math.min(2, Math.round(Number(options.difficulty) || 0))),
        gameMode: options.gameMode === "creative" ? "creative" : "survival"
    };
}
function handleCreateRoom(player, data) {
    if (!player || player.inGame) return;
    const gameId = String((data && data.gameId) || "city").toLowerCase() === "esekcraft" ? "esekcraft" : "city";
    const name = normalizeRoomName(data && data.name);
    const limit = gameId === "esekcraft" ? ESEKCRAFT_MAX_PLAYERS : ROOM_MAX_PLAYERS;
    const maxPlayers = Math.max(1, Math.min(limit, Math.round(Number(data && data.maxPlayers) || 1)));
    const mapId = gameId === "esekcraft" ? "overworld" : String((data && data.mapId) || "city");
    if (name.length < 2) {
        sendTo(player, { type: "room_error", message: "Sunucu adı en az 2 karakter olmalı." });
        return;
    }
    if (!ROOM_MAPS[mapId]) {
        sendTo(player, { type: "room_error", message: "Bu harita seçimi geçersiz." });
        return;
    }
    if (player.roomId) removePlayerFromRoom(player);
    const room = {
        id: makeRoomId(), gameId, name, maxPlayers, mapId,
        worldOptions: gameId === "esekcraft" ? sanitizeEsekCraftWorldOptions(data) : null,
        esekcraftBlocks: new Map(),
        esekcraftTileState: { furnaces: {}, chests: {} },
        esekcraftDrops: new Map(),
        hostId: player.id, hostName: null, members: new Set([player.id]), doorStates: new Map(), cityCitizens: createCityCitizenStates(),
        lastActivityAt: Date.now(), emptySince: null
    };
    rooms.set(room.id, room);
    player.roomId = room.id;
    player.mapId = mapId;
    player.lobbyGame = gameId;
    sendTo(player, { type: "room_created", room: publicRoom(room) });
    broadcastRoomLists();
}
function joinEsekCraftGame(player, data = {}) {
    const room = getPlayerRoom(player);
    if (!room || roomGameId(room) !== "esekcraft") return;
    if (roomPlayerCount(room) > room.maxPlayers) return;
    const platform = data.platform === "mobile" ? "mobile" : "pc";
    player.name = player.name || allocateGuestName();
    if (!room.hostName) room.hostName = player.name;
    player.platform = platform;
    player.inGame = true;
    player.alive = true;
    player.health = 20;
    player.armor = 0;
    player.esekcraftArmor = [null, null, null, null];
    player.hunger = MAX_NEED;
    player.mapId = "overworld";
    player.x = 40.5;
    player.y = 30;
    player.z = 40.5;
    player.yaw = 0;
    player.pitch = 0;
    room.lastActivityAt = Date.now();
    sendTo(player, { type: "esekcraft_joined", id: player.id, name: player.name, roomId: room.id, isAdmin: isRoomAdmin(player, room) });
    const changes = [...(room.esekcraftBlocks || new Map())].map(([key, blockId]) => {
        const [x, y, z] = key.split(",").map(Number);
        return { x, y, z, blockId };
    });
    if (changes.length) sendTo(player, { type: "esekcraft_block_changes", changes });
    const tileState = room.esekcraftTileState || { furnaces: {}, chests: {} };
    sendTo(player, { type: "esekcraft_tile_state", furnaces: tileState.furnaces, chests: tileState.chests });
    const now = Date.now();
    const drops = [...(room.esekcraftDrops || new Map()).values()].map((drop) => ({
        ...drop,
        pickupDelay: Math.max(0, (drop.pickupReadyAt - now) / 1000)
    }));
    sendTo(player, { type: "esekcraft_drops_state", drops });
    broadcastPlayers();
    broadcastRoomLists();
}
function handleEsekCraftAttack(player, data = {}) {
    if (!player || !player.inGame || !player.alive) return;
    const room = getPlayerRoom(player);
    if (!room || roomGameId(room) !== "esekcraft") return;
    const now = Date.now();
    if (now - (player.esekcraftLastAttackAt || 0) < ESEKCRAFT_ATTACK_COOLDOWN_MS) return;
    player.esekcraftLastAttackAt = now;
    const weaponType = String(data.weaponType || "fist").toLowerCase();
    const baseDamage = ESEKCRAFT_DAMAGE_BY_WEAPON[weaponType] || ESEKCRAFT_DAMAGE_BY_WEAPON.fist;
    const facingX = -Math.sin(Number(player.yaw) || 0);
    const facingZ = -Math.cos(Number(player.yaw) || 0);
    let target = null;
    let bestDistance = Infinity;
    for (const candidate of players.values()) {
        if (candidate.id === player.id || !candidate.inGame || !candidate.alive || candidate.roomId !== player.roomId) continue;
        if (room.worldOptions?.gameMode === "creative") continue;
        const dx = candidate.x - player.x;
        const dz = candidate.z - player.z;
        const horizontalDistance = Math.hypot(dx, dz);
        // Capsule hitbox: body radius ~0.42 plus a small melee margin.
        if (horizontalDistance > ESEKCRAFT_ATTACK_REACH + 0.5) continue;
        const verticalOverlap = candidate.y < player.y + 2.15 && candidate.y + 1.85 > player.y + 0.15;
        if (!verticalOverlap) continue;
        const dot = horizontalDistance > 0 ? (dx / horizontalDistance) * facingX + (dz / horizontalDistance) * facingZ : 1;
        if (dot < 0.08) continue;
        if (horizontalDistance < bestDistance) { bestDistance = horizontalDistance; target = candidate; }
    }
    broadcastToRoom(room.id, { type: "esekcraft_attack", attackerId: player.id });
    if (!target) return;
    const defenseById = { 160: 2, 161: 6, 162: 5, 163: 2, 164: 8, 175: 1, 176: 3, 177: 2, 178: 1, 179: 2, 180: 5, 181: 3, 182: 1, 183: 3, 184: 6, 185: 3 };
    const defensePoints = (Array.isArray(target.esekcraftArmor) ? target.esekcraftArmor : []).reduce((sum, id) => sum + (defenseById[Number(id)] || 0), 0);
    const damage = Math.max(1, Math.round(baseDamage * Math.max(0.2, 1 - defensePoints * 0.04)));
    damagePlayer(target, damage, player.id, player.name, `${player.name || "Oyuncu"} sana vurdu.`);
    broadcastToRoom(room.id, {
        type: "esekcraft_hit_confirmed", attackerId: player.id, targetId: target.id,
        damage, health: target.health, maxHealth: 20
    });
}
function handleEsekCraftKick(player, data = {}) {
    const room = getPlayerRoom(player);
    if (!player || !player.inGame || !room || roomGameId(room) !== "esekcraft" || !isRoomAdmin(player, room)) return;
    const targetId = String(data.targetId || "");
    const target = players.get(targetId);
    if (!target || target.id === player.id || target.roomId !== room.id) return;
    sendTo(target, { type: "esekcraft_kicked", message: "Oda yöneticisi tarafından çıkarıldın." });
    if (target.inGame) leaveGame(target);
    removePlayerFromRoom(target);
    broadcastPlayers();
    broadcastRoomLists();
}
function handleEsekCraftTileState(player, data = {}) {
    if (!player || !player.inGame) return;
    const room = getPlayerRoom(player);
    if (!room || roomGameId(room) !== "esekcraft") return;
    const furnaces = data.furnaces && typeof data.furnaces === "object" ? data.furnaces : {};
    const chests = data.chests && typeof data.chests === "object" ? data.chests : {};
    const current = room.esekcraftTileState || { furnaces: {}, chests: {} };
    room.esekcraftTileState = {
        furnaces: { ...current.furnaces, ...furnaces },
        chests: { ...current.chests, ...chests }
    };
    room.lastActivityAt = Date.now();
    broadcastToRoom(room.id, {
        type: "esekcraft_tile_state", sourceId: player.id,
        furnaces: room.esekcraftTileState.furnaces, chests: room.esekcraftTileState.chests
    });
}
function handleEsekCraftItemDrop(player, data = {}) {
    if (!player || !player.inGame) return;
    const room = getPlayerRoom(player);
    if (!room || roomGameId(room) !== "esekcraft") return;
    const dropId = String(data.dropId || "").slice(0, 120);
    const id = Math.floor(Number(data.id));
    const count = Math.max(1, Math.min(64, Math.floor(Number(data.count))));
    const x = Number(data.x), y = Number(data.y), z = Number(data.z);
    if (!dropId.startsWith(`${player.id}:`) || !Number.isInteger(id) || id < 0 || id > 255 ||
        !Number.isInteger(count) || ![x, y, z].every(Number.isFinite) ||
        x < -1 || x > 81 || y < -4 || y > 70 || z < -1 || z > 81) return;
    const rawVelocity = data.velocity && typeof data.velocity === "object" ? data.velocity : {};
    const velocity = {
        x: Math.max(-5, Math.min(5, Number(rawVelocity.x) || 0)),
        y: Math.max(-5, Math.min(5, Number(rawVelocity.y) || 0)),
        z: Math.max(-5, Math.min(5, Number(rawVelocity.z) || 0))
    };
    const requestedDelay = Number(data.pickupDelay);
    const pickupDelay = Number.isFinite(requestedDelay) ? Math.max(0, Math.min(2, requestedDelay)) : 0.5;
    const now = Date.now();
    if (!room.esekcraftDrops) room.esekcraftDrops = new Map();
    if (!room.esekcraftDrops.has(dropId) && room.esekcraftDrops.size >= 500) {
        const oldest = room.esekcraftDrops.keys().next().value;
        if (oldest) room.esekcraftDrops.delete(oldest);
    }
    const drop = {
        dropId, id, count, x, y, z, velocity, pickupDelay,
        createdAt: now, pickupReadyAt: now + pickupDelay * 1000,
        lastPositionAt: now, ownerId: player.id
    };
    room.esekcraftDrops.set(dropId, drop);
    room.lastActivityAt = Date.now();
    broadcastToRoom(room.id, { type: "esekcraft_item_drop", sourceId: player.id, drop });
}
function handleEsekCraftItemDropPosition(player, data = {}) {
    if (!player || !player.inGame) return;
    const room = getPlayerRoom(player);
    if (!room || roomGameId(room) !== "esekcraft") return;
    const dropId = String(data.dropId || "").slice(0, 120);
    const drop = room.esekcraftDrops && room.esekcraftDrops.get(dropId);
    if (!drop || drop.ownerId !== player.id) return;
    const x = Number(data.x), y = Number(data.y), z = Number(data.z);
    if (![x, y, z].every(Number.isFinite) || x < -1 || x > 81 || y < -4 || y > 70 || z < -1 || z > 81) return;
    const now = Date.now();
    const elapsed = Math.max(0.05, (now - (drop.lastPositionAt || drop.createdAt || now)) / 1000);
    const maxStep = 0.8 + elapsed * 10;
    if (Math.hypot(x - drop.x, z - drop.z) > maxStep || Math.abs(y - drop.y) > maxStep) return;
    drop.x = x; drop.y = y; drop.z = z; drop.lastPositionAt = now;
    room.lastActivityAt = now;
    broadcastToRoom(room.id, { type: "esekcraft_item_drop_position", sourceId: player.id, dropId, x, y, z });
}
function isPlayerInsideEsekCraftDropPickupBox(player, drop) {
    const reach = 0.3 + 1 + 0.125;
    const playerHeight = player.isCrouching ? 1.5 : 1.8;
    const itemHalfHeight = 0.125;
    return Math.abs(drop.x - player.x) <= reach &&
        Math.abs(drop.z - player.z) <= reach &&
        drop.y + itemHalfHeight > player.y - 0.5 &&
        drop.y - itemHalfHeight < player.y + playerHeight + 0.5;
}
function rejectEsekCraftDropPickup(player, dropId) {
    sendTo(player, { type: "esekcraft_item_drop_pickup_rejected", dropId });
}
function handleEsekCraftItemDropPickup(player, data = {}) {
    if (!player || !player.inGame) return;
    const room = getPlayerRoom(player);
    if (!room || roomGameId(room) !== "esekcraft") return;
    const dropId = String(data.dropId || "").slice(0, 120);
    const drop = room.esekcraftDrops && room.esekcraftDrops.get(dropId);
    if (!drop) { rejectEsekCraftDropPickup(player, dropId); return; }
    const now = Date.now();
    if (drop.claimedBy && drop.claimExpiresAt > now) { rejectEsekCraftDropPickup(player, dropId); return; }
    drop.claimedBy = null;
    drop.claimExpiresAt = 0;
    if (now < drop.pickupReadyAt || !isPlayerInsideEsekCraftDropPickupBox(player, drop)) {
        rejectEsekCraftDropPickup(player, dropId);
        return;
    }
    drop.claimedBy = player.id;
    drop.claimExpiresAt = now + 4500;
    sendTo(player, {
        type: "esekcraft_item_drop_pickup_offer",
        drop: { dropId: drop.dropId, id: drop.id, count: drop.count }
    });
}
function handleEsekCraftItemDropPickupResult(player, data = {}) {
    if (!player || !player.inGame) return;
    const room = getPlayerRoom(player);
    if (!room || roomGameId(room) !== "esekcraft") return;
    const dropId = String(data.dropId || "").slice(0, 120);
    const drop = room.esekcraftDrops && room.esekcraftDrops.get(dropId);
    const now = Date.now();
    if (!drop || drop.claimedBy !== player.id || drop.claimExpiresAt < now) {
        rejectEsekCraftDropPickup(player, dropId);
        return;
    }
    const remainingCount = Number(data.remainingCount);
    if (!Number.isInteger(remainingCount) || remainingCount < 0 || remainingCount > drop.count) {
        drop.claimedBy = null; drop.claimExpiresAt = 0;
        rejectEsekCraftDropPickup(player, dropId);
        return;
    }
    if (remainingCount === drop.count) {
        drop.claimedBy = null; drop.claimExpiresAt = 0;
        rejectEsekCraftDropPickup(player, dropId);
        return;
    }
    if (remainingCount === 0) {
        room.esekcraftDrops.delete(dropId);
        broadcastToRoom(room.id, { type: "esekcraft_item_drop_remove", sourceId: player.id, dropId });
    } else {
        drop.count = remainingCount;
        drop.claimedBy = null; drop.claimExpiresAt = 0;
        broadcastToRoom(room.id, { type: "esekcraft_item_drop_update", sourceId: player.id, dropId, count: remainingCount });
    }
    room.lastActivityAt = now;
}
function handleEsekCraftItemDropUpdate(player, data = {}) {
    if (!player || !player.inGame) return;
    const room = getPlayerRoom(player);
    if (!room || roomGameId(room) !== "esekcraft") return;
    const dropId = String(data.dropId || "").slice(0, 120);
    const drop = room.esekcraftDrops && room.esekcraftDrops.get(dropId);
    if (!drop || drop.ownerId !== player.id || (drop.claimedBy && drop.claimExpiresAt > Date.now())) return;
    const count = Math.floor(Number(data.count));
    if (!Number.isInteger(count) || count < 1 || count > 64) return;
    drop.count = count;
    room.lastActivityAt = Date.now();
    broadcastToRoom(room.id, { type: "esekcraft_item_drop_update", sourceId: player.id, dropId, count });
}
function handleEsekCraftItemDropRemove(player, data = {}) {
    if (!player || !player.inGame) return;
    const room = getPlayerRoom(player);
    if (!room || roomGameId(room) !== "esekcraft") return;
    const dropId = String(data.dropId || "").slice(0, 120);
    const drop = room.esekcraftDrops && room.esekcraftDrops.get(dropId);
    if (!drop || drop.ownerId !== player.id || (drop.claimedBy && drop.claimExpiresAt > Date.now())) return;
    room.esekcraftDrops.delete(dropId);
    room.lastActivityAt = Date.now();
    broadcastToRoom(room.id, { type: "esekcraft_item_drop_remove", sourceId: player.id, dropId });
}
function parseWhisperCommand(text) {
    const match = String(text).match(/^\/msg\s+(?:"([^"\r\n]{1,48})"|(\S+))\s+([\s\S]+)$/i);
    if (!match) return null;
    const toName = String(match[1] || match[2] || "").trim();
    let message = String(match[3] || "").trim();
    const quoted = message.match(/^"([\s\S]*)"$/);
    if (message.startsWith('"') && !quoted) return null;
    if (quoted) message = quoted[1].trim();
    if (!toName || !message || message.length > 200) return null;
    return { toName, message };
}
function sendEsekCraftPrivateChat(player, text) {
    sendTo(player, {
        type: "esekcraft_chat_message", senderId: "server", sender: "Sunucu",
        text, timestamp: Date.now()
    });
}
function handleEsekCraftChat(player, data = {}) {
    if (!player || !player.inGame) return;
    const room = getPlayerRoom(player);
    if (!room || roomGameId(room) !== "esekcraft" || !room.members.has(player.id)) return;
    const now = Date.now();
    if (now - (player.lastEsekCraftChatAt || 0) < 450) return;
    const rawText = String(data.text || "").replace(/[\r\n\t]+/g, " ").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
    const text = Array.from(rawText).slice(0, 200).join("");
    if (!text) return;
    const sender = Array.from(String(player.name || "Oyuncu").replace(/[\u0000-\u001F\u007F]/g, "").trim()).slice(0, 24).join("") || "Oyuncu";
    player.lastEsekCraftChatAt = now;
    room.lastActivityAt = now;
    if (/^\/msg(?:\s|$)/i.test(text)) {
        const whisper = parseWhisperCommand(text);
        if (!whisper) {
            sendEsekCraftPrivateChat(player, 'Kullanım: /msg <oyuncu> "mesaj"');
            return;
        }
        const target = [...room.members]
            .map((id) => players.get(id))
            .find((candidate) => candidate && candidate.id !== player.id && candidate.inGame && candidate.roomId === room.id &&
                String(candidate.name || "").toLowerCase() === whisper.toName.toLowerCase());
        if (!target) {
            sendEsekCraftPrivateChat(player, `"${whisper.toName}" adlı oyuncu bu odada bulunamadı.`);
            return;
        }
        sendTo(target, {
            type: "esekcraft_chat_message", senderId: player.id,
            sender: `${sender} (fısıltı)`, text: whisper.message, timestamp: now, private: true
        });
        return;
    }
    if (text.startsWith("/")) {
        const commandMatch = text.match(/^\/(\S+)(?:\s+([\s\S]*))?$/);
        const command = String(commandMatch?.[1] || "").toLowerCase();
        const argument = String(commandMatch?.[2] || "").trim();
        if (!isRoomAdmin(player, room)) {
            sendEsekCraftPrivateChat(player, "Bu komut yalnızca oda yöneticisine açıktır.");
            return;
        }
        if (command === "help" && !argument) {
            sendEsekCraftPrivateChat(player, 'Yönetici komutları: /gamemode <creative|survival> [oyuncu] · /kick <oyuncu> · Ortak komut: /msg <oyuncu> "mesaj"');
            return;
        }
        if (command === "gamemode") {
            const modeMatch = argument.match(/^(creative|survival)(?:\s+([\s\S]+))?$/i);
            if (!modeMatch) {
                sendEsekCraftPrivateChat(player, 'Kullanım: /gamemode <creative|survival> [oyuncu]');
                return;
            }
            const gameMode = modeMatch[1].toLowerCase();
            const rawTargetName = String(modeMatch[2] || '').trim();
            const targetName = rawTargetName.startsWith('"') && rawTargetName.endsWith('"')
                ? rawTargetName.slice(1, -1).trim()
                : rawTargetName;
            const target = targetName
                ? [...room.members]
                    .map((id) => players.get(id))
                    .find((candidate) => candidate && candidate.inGame && candidate.roomId === room.id &&
                        String(candidate.name || '').trim().toLowerCase() === targetName.toLowerCase())
                : player;
            if (!target) {
                sendEsekCraftPrivateChat(player, `"${targetName}" adlı oyuncu bu odada bulunamadı.`);
                return;
            }
            room.lastActivityAt = now;
            sendTo(target, { type: "esekcraft_gamemode", gameMode });
            const label = gameMode === 'creative' ? 'Creative' : 'Hayatta Kalma';
            if (target.id === player.id) {
                sendEsekCraftPrivateChat(player, `Oyun modun ${label} olarak değiştirildi.`);
            } else {
                sendEsekCraftPrivateChat(player, `${target.name || 'Oyuncu'} için oyun modu ${label} oldu.`);
                sendEsekCraftPrivateChat(target, `${sender} oyun modunu senin için ${label} yaptı.`);
            }
            return;
        }
        if (command === "kick" && argument) {
            const targetName = argument.startsWith('"') && argument.endsWith('"') ? argument.slice(1, -1).trim() : argument;
            const target = [...room.members]
                .map((id) => players.get(id))
                .find((candidate) => candidate && candidate.id !== player.id && candidate.inGame && candidate.roomId === room.id &&
                    String(candidate.name || "").toLowerCase() === targetName.toLowerCase());
            if (target) {
                handleEsekCraftKick(player, { targetId: target.id });
                sendEsekCraftPrivateChat(player, `${target.name || "Oyuncu"} odadan çıkarıldı.`);
                return;
            }
        }
        sendEsekCraftPrivateChat(player, "Komut yanlış. /help yazarak yönetici komutlarını görebilirsin.");
        return;
    }
    broadcastToRoom(room.id, { type: "esekcraft_chat_message", senderId: player.id, sender, text, timestamp: now });
}
function handleEsekCraftBlockChange(player, data = {}) {
    if (!player || !player.inGame) return;
    const room = getPlayerRoom(player);
    if (!room || roomGameId(room) !== "esekcraft") return;
    const x = Math.floor(Number(data.x));
    const y = Math.floor(Number(data.y));
    const z = Math.floor(Number(data.z));
    const blockId = Math.floor(Number(data.blockId));
    if (![x, y, z, blockId].every(Number.isFinite) || x < 0 || x >= 80 || y < 0 || y >= 64 || z < 0 || z >= 80 || blockId < 0 || blockId > 255) return;
    if (!room.esekcraftBlocks) room.esekcraftBlocks = new Map();
    room.esekcraftBlocks.set(`${x},${y},${z}`, blockId);
    room.lastActivityAt = Date.now();
    broadcastToRoom(room.id, { type: "esekcraft_block_change", sourceId: player.id, x, y, z, blockId });
    const tileState = room.esekcraftTileState || (room.esekcraftTileState = { furnaces: {}, chests: {} });
    const tileIndex = (y * 80 + z) * 80 + x;
    let tileStateChanged = false;
    if (blockId !== 10 && blockId !== 11 && tileState.furnaces[tileIndex] !== undefined) {
        delete tileState.furnaces[tileIndex];
        tileStateChanged = true;
    }
    if (blockId !== 12 && tileState.chests[tileIndex] !== undefined) {
        const removedChest = tileState.chests[tileIndex];
        if (Number.isInteger(removedChest && removedChest.pairedWith)) {
            const partnerIndex = removedChest.pairedWith;
            const partner = tileState.chests[partnerIndex];
            if (partner && partner.pairedWith === tileIndex) {
                const unpaired = { ...partner };
                delete unpaired.pairedWith;
                tileState.chests[partnerIndex] = unpaired;
            }
        }
        delete tileState.chests[tileIndex];
        for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const nx = x + dx, nz = z + dz;
            if (nx < 0 || nx >= 80 || nz < 0 || nz >= 80) continue;
            const neighborIndex = (y * 80 + nz) * 80 + nx;
            const neighbor = tileState.chests[neighborIndex];
            if (neighbor && neighbor.pairedWith === null) {
                const unmarked = { ...neighbor };
                delete unmarked.pairedWith;
                tileState.chests[neighborIndex] = unmarked;
            }
        }
        tileStateChanged = true;
    }
    if (tileStateChanged) {
        broadcastToRoom(room.id, {
            type: "esekcraft_tile_state", sourceId: player.id,
            furnaces: tileState.furnaces, chests: tileState.chests
        });
    }
}
function handleJoinRoom(player, data) {
    if (!player || player.inGame) return;
    const roomId = String((data && data.roomId) || "").trim().toUpperCase();
    const room = rooms.get(roomId);
    if (!room) {
        sendTo(player, { type: "room_error", message: "Bu sunucu artık mevcut değil." });
        sendRoomList(player, player.lobbyGame);
        return;
    }
    const gameId = roomGameId(room);
    if (data && data.gameId && String(data.gameId).toLowerCase() !== gameId) {
        sendTo(player, { type: "room_error", message: "Bu sunucu farklı bir oyun için oluşturulmuş." });
        return;
    }
    if (roomPlayerCount(room) >= room.maxPlayers && !room.members.has(player.id)) {
        sendTo(player, { type: "room_error", message: "Bu sunucu dolu. Başka bir sunucu seç." });
        return;
    }
    if (player.roomId && player.roomId !== room.id) removePlayerFromRoom(player);
    room.members.add(player.id);
    room.emptySince = null;
    player.roomId = room.id;
    player.mapId = room.mapId;
    player.lobbyGame = gameId;
    room.lastActivityAt = Date.now();
    sendTo(player, { type: "room_joined", room: publicRoom(room) });
    if (gameId === "city") {
        joinGame(player, { ...data, roomId: room.id });
        if (player.inGame) sendTo(player, { type: "building_door_states", doors: [...room.doorStates].map(([buildingId, open]) => ({ buildingId, open })) });
    } else {
        joinEsekCraftGame(player, data);
    }
    broadcastRoomLists();
}
function handleLeaveRoom(player) {
    if (!player) return;
    if (player.inGame) leaveGame(player);
    removePlayerFromRoom(player);
    sendRoomList(player, player.lobbyGame);
}
function getRoomBoundaryRadius(player) {
    const room = getPlayerRoom(player);
    const map = room ? ROOM_MAPS[room.mapId] : ROOM_MAPS.city;
    return Math.max(60, Number(map && map.boundaryRadius) || ROOM_MAPS.city.boundaryRadius);
}
function clampPlayerToRoom(player, x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return { x: 0, z: 0 };
    const boundary = getRoomBoundaryRadius(player) - 0.5;
    return {
        x: Math.max(-boundary, Math.min(boundary, x)),
        z: Math.max(-boundary, Math.min(boundary, z))
    };
}

// ============================================================
// DOSYALAR
// ============================================================

const ROOT = __dirname;
const RPG_DATA = require(path.join(ROOT, "games", "eseksimulator", "rpg-data.js"));
const CITY_DATA = require(path.join(ROOT, "games", "eseksimulator", "city-data.js"));
const CITY_ITEMS = new Map(CITY_DATA.items.map(item => [item.id, item]));
const CITY_SHOPS = new Map(CITY_DATA.shops.map(shop => [shop.id, shop]));
const CITY_CITIZENS = new Map(CITY_DATA.citizens.map(citizen => [citizen.id, citizen]));
const CITY_BUILDINGS_BY_ID = new Map(CITY_DATA.getAllBuildingFootprints().map(building => [building.id, building]));
for (const id of CITY_BUILDINGS_BY_ID.keys()) CITY_DOOR_IDS.add(id);
const CITY_HIDE_SPOTS = CITY_DATA.getAllStreetProps().filter(prop => prop.hideSpot);
function cityFootprintCollider(building, padding = 0.18) {
    const c = Math.cos(Number(building.face ?? building.rotation) || 0), sn = Math.sin(Number(building.face ?? building.rotation) || 0);
    const halfX = (Math.abs(c) * building.width + Math.abs(sn) * building.depth) / 2 + padding;
    const halfZ = (Math.abs(sn) * building.width + Math.abs(c) * building.depth) / 2 + padding;
    return { minX: building.x - halfX, maxX: building.x + halfX, minZ: building.z - halfZ, maxZ: building.z + halfZ };
}
const CITY_WALL_COLLIDERS = [...CITY_BUILDINGS_BY_ID.values(), ...CITY_HIDE_SPOTS].map(building => cityFootprintCollider(building));
function cityLineClear(from, to) {
    const distance = Math.hypot(to.x - from.x, to.z - from.z);
    const samples = Math.max(8, Math.ceil(distance / 0.75));
    for (let index = 1; index < samples; index += 1) {
        const progress = index / samples;
        const x = from.x + (to.x - from.x) * progress;
        const z = from.z + (to.z - from.z) * progress;
        if (CITY_WALL_COLLIDERS.some(wall => x > wall.minX && x < wall.maxX && z > wall.minZ && z < wall.maxZ)) return false;
    }
    return true;
}
function policeHasLineOfSight(player) {
    const candidates = [];
    for (const line of CITY_DATA.roadLines) {
        const width = CITY_DATA.roadWidth(line), offset = width / 2 + 2.25;
        for (const side of [-1, 1]) {
            candidates.push({ x: line + side * offset, z: player.z });
            candidates.push({ x: player.x, z: line + side * offset });
        }
    }
    return candidates.some(origin => {
        if (Math.hypot(origin.x - player.x, origin.z - player.z) > CITY_DATA.policeVisionRange) return false;
        return cityLineClear(origin, { x: player.x, z: player.z });
    });
}

const DATA_DIR = path.join(ROOT, "data");
const ACCOUNTS_FILE = path.join(DATA_DIR, "accounts.json");
const PLAYER_PETS_FILE = path.join(DATA_DIR, "player-pets.json");

const MAIN_INDEX = path.join(ROOT, "index.html");
const SIMULATOR_INDEX = path.join(ROOT, "games", "eseksimulator", "index.html");
const ESEKCRAFT_DIST = path.join(ROOT, "games", "esekcraft", "dist");
const FUTBOL_DIR = path.join(ROOT, "games", "futbol");
const FUTBOL_PUBLIC = path.join(FUTBOL_DIR, "public");
const FUTBOL_SHARED = path.join(FUTBOL_DIR, "shared");
const FUTBOL_ENTRY = path.join(FUTBOL_DIR, "server", "football.js");

if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

if (!fs.existsSync(ACCOUNTS_FILE)) {
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify({ accounts: {} }, null, 2), "utf8");
}

function loadPlayerPetsStore() {
    try {
        const data = JSON.parse(fs.readFileSync(PLAYER_PETS_FILE, "utf8"));
        return data && data.profiles && typeof data.profiles === "object" ? data : { profiles: {} };
    } catch (_) {
        return { profiles: {} };
    }
}
let playerPetsStore = loadPlayerPetsStore();
function persistPlayerPetsStore() {
    const tempFile = `${PLAYER_PETS_FILE}.tmp`;
    try {
        fs.writeFileSync(tempFile, JSON.stringify(playerPetsStore, null, 2), { encoding: "utf8", mode: 0o600 });
        fs.renameSync(tempFile, PLAYER_PETS_FILE);
    } catch (err) {
        try { if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile); } catch (_) {}
        console.error("Pet seçimi kaydedilemedi:", err.message);
    }
}

// ============================================================
// EXPRESS
// ============================================================

app.use(express.json({ limit: "1mb" }));
app.use("/games/esekcraft/source", (_req, res) => res.sendStatus(404));
app.use("/games/esekcraft", express.static(ESEKCRAFT_DIST));
app.use("/games/esekus", (_req, res) => res.sendStatus(404));

// Online Futbol (games/futbol) - API + statik dosyalar
app.get("/games/futbol/api/rooms", (_req, res) => {
    res.json({ rooms: futbol ? futbol.listRooms() : [] });
});
app.get("/games/futbol/health", (_req, res) => {
    res.json({ ok: true, loaded: Boolean(futbol), rooms: futbol ? futbol.manager.rooms.size : 0 });
});
app.get("/games/arabaoyunu/health", (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ ok: true, onlineDrivers: carWorld.playerCount() });
});
app.use("/games/futbol/shared", express.static(FUTBOL_SHARED));
app.use("/games/futbol", express.static(FUTBOL_PUBLIC));

// Kaynak kodu ve hassas dosyalarin tarayicidan dogrudan indirilmesini engelle.
const BLOCKED_FILES = new Set([
    "server.js", "presence-server.js", "arena-server.js",
    "package.json", "package-lock.json", "render.yaml", "README.txt",
    ".gitignore", "gitignore", "Webity.spec", "app.py", "serve.py",
    "accounts.json", "player-pets.json"
]);
const BLOCKED_DIRS = new Set([
    "data", "node_modules", ".git", "tests", "research", "Yedek",
    "__pycache__", ".freebuff"
]);
function isBlockedSourcePath(urlPath) {
    let clean;
    try { clean = decodeURIComponent(String(urlPath || "").split("?")[0]); } catch (_) { clean = String(urlPath || "").split("?")[0]; }
    const parts = clean.split("/").filter(Boolean);
    if (!parts.length) return false;
    if (parts.some((p) => p.startsWith("."))) return true;
    if (BLOCKED_DIRS.has(parts[0])) return true;
    if (parts.some((p) => p === "source" || p === "server" || p === "node_modules")) return true;
    if (parts.length === 1 && BLOCKED_FILES.has(parts[0])) return true;
    const last = parts[parts.length - 1].toLowerCase();
    if (BLOCKED_FILES.has(last)) return true;
    if (last.endsWith(".map")) return true;
    return false;
}
app.use((req, res, next) => {
    if (isBlockedSourcePath(req.path)) return res.status(404).send("Not found");
    next();
});

// Unity WebGL gzip derlemeleri (.data.gz, .wasm.gz, .framework.js.gz):
// Bu basliklar olmadan tarayici dosyayi cozemez ve Unity
// "Unable to parse Build/....wasm.gz" hatasi verir.
const GZ_CONTENT_TYPES = {
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".wasm": "application/wasm",
    ".data": "application/octet-stream",
    ".mem": "application/octet-stream",
    ".unityweb": "application/octet-stream",
    ".json": "application/json",
    ".txt": "text/plain; charset=utf-8"
};
app.use((req, res, next) => {
    const clean = String(req.path || "").split("?")[0].toLowerCase();
    if (!clean.endsWith(".gz")) return next();
    const innerExt = path.extname(clean.slice(0, -3));
    res.setHeader("Content-Type", GZ_CONTENT_TYPES[innerExt] || "application/octet-stream");
    res.setHeader("Content-Encoding", "gzip");
    res.setHeader("Vary", "Accept-Encoding");
    next();
});

/* Koruma scripti her zaman guncel kalsin (tarayici eski surumu onbellekten acmasin). */
app.get("/context-menu.js", (_req, res) => {
    res.set("Cache-Control", "no-store, max-age=0");
    res.sendFile(path.join(ROOT, "context-menu.js"));
});

// GrabPack'in 205 MB'lik WebGL verisi sunucuya yuklenemediyse (ornek: ucretsiz barindirma)
// oyun yerine kisa bir bilgi sayfasi goster. Masaustu uygulamasinda veri gomulu oldugu icin oyun acilir.
const GRABPACK_DIR = path.join(ROOT, "games", "grabpack");
const GRABPACK_DATA = path.join(GRABPACK_DIR, "Build", "WebGLBuild.data.gz");
app.get(["/games/grabpack", "/games/grabpack/"], (_req, res) => {
    if (fs.existsSync(GRABPACK_DATA)) return res.sendFile(path.join(GRABPACK_DIR, "index.html"));
    res.set("Cache-Control", "no-store").status(200).type("html").send(
        '<!DOCTYPE html><html lang="tr"><head><meta charset="UTF-8">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
        '<title>GrabPack | EsekGames</title>' +
        '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d11;color:#eef1f5;' +
        'font-family:Segoe UI,Arial,sans-serif;text-align:center;padding:24px}' +
        'a{color:#f5c542;font-weight:700}</style></head><body><div>' +
        '<h1>GrabPack</h1>' +
        '<p>GrabPack dosyasi buyuk oldugu icin cevrimici sitede yok.<br>' +
        'Bu oyun EsekGames uygulamasinda gomulu olarak, internet olmadan da oynanir.</p>' +
        '<p><a href="/">EsekGames ana sayfasina don</a></p>' +
        '</div></body></html>'
    );
});

app.use(express.static(ROOT, { dotfiles: "ignore" }));

app.get("/", (req, res) => {
    if (fs.existsSync(MAIN_INDEX)) return res.sendFile(MAIN_INDEX);
    return res.status(404).send("EsekGames ana sayfa dosyası bulunamadı: index.html");
});

app.get("/games/eseksimulator", (req, res) => {
    if (fs.existsSync(SIMULATOR_INDEX)) return res.sendFile(SIMULATOR_INDEX);
    return res.status(404).send("Eşek Simulator dosyası bulunamadı: games/eseksimulator/index.html");
});

// games/ klasöründeki oyunları otomatik listeler.
// Her oyun klasörüne isteğe bağlı game.json eklenebilir:
// { "title": "Ad", "description": "...", "icon": "🎮", "cover": "/games/x/kapak.png", "hidden": false }
app.get("/api/games", (_req, res) => {
    const gamesDir = path.join(ROOT, "games");
    let games = [];
    try {
        const entries = fs.readdirSync(gamesDir, { withFileTypes: true });
        for (const entry of entries) {
            if (!entry.isDirectory()) continue;
            const id = entry.name;
            const dir = path.join(gamesDir, id);
            const indexCandidates = [
                path.join(dir, "index.html"),
                path.join(dir, "dist", "index.html"),
                path.join(dir, "public", "index.html")
            ];
            if (!indexCandidates.some((file) => fs.existsSync(file))) continue;
            let info = {};
            try { info = JSON.parse(fs.readFileSync(path.join(dir, "game.json"), "utf8")); } catch (_) {}
            if (info.hidden) continue;
            const title = info.title || id.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
            games.push({
                id,
                title,
                description: info.description || "",
                icon: info.icon || "🎮",
                cover: info.cover || "",
                path: info.path || `/games/${id}/`
            });
        }
    } catch (_) {}
    res.set("Cache-Control", "no-store");
    res.json({ ok: true, games });
});

app.get("/api/presence", (_req, res) => {
    const counts = presence.snapshot();
    res.set("Cache-Control", "no-store");
    res.json({ ok: true, total: counts.total, games: counts.games });
});

app.get("/health", (req, res) => {
    res.json({ ok: true, players: activePlayerCount(), uptime: process.uptime() });
});

// ============================================================
// ACCOUNT SİSTEMİ (token'lı)
// ============================================================

function loadAccounts() {
    try {
        const data = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, "utf8"));
        if (!data.accounts || typeof data.accounts !== "object") data.accounts = {};
        return data;
    } catch (err) {
        console.error("accounts.json okunamadı:", err);
        return { accounts: {} };
    }
}

function saveAccounts(data) {
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(data, null, 2), "utf8");
}

function hashPassword(password) {
    return crypto.createHash("sha256").update(String(password)).digest("hex");
}

function makeToken() {
    return crypto.randomBytes(24).toString("hex");
}

function normalizeUsername(username) {
    return String(username || "").trim().replace(/\s+/g, " ");
}

function validUsername(username) {
    return (
        username.length >= 3 &&
        username.length <= 20 &&
        /^[a-zA-Z0-9_ğüşöçıİĞÜŞÖÇ-]+$/.test(username)
    );
}

const MIN_PASSWORD = 6;

function findAccount(username) {
    const db = loadAccounts();
    const target = String(username || "").toLowerCase();
    for (const key of Object.keys(db.accounts)) {
        if (key.toLowerCase() === target) {
            return { key, account: db.accounts[key] };
        }
    }
    return null;
}

function findAccountByToken(token) {
    if (!token) return null;
    const db = loadAccounts();
    for (const key of Object.keys(db.accounts)) {
        if (db.accounts[key].token === token) {
            return { key, account: db.accounts[key] };
        }
    }
    return null;
}

// REGISTER
app.post("/api/register", (req, res) => {
    const username = normalizeUsername(req.body.username);
    const password = String(req.body.password || "");

    if (!validUsername(username)) {
        return res.status(400).json({ ok: false, error: "Kullanıcı adı 3-20 karakter olmalı." });
    }
    if (password.length < MIN_PASSWORD) {
        return res.status(400).json({ ok: false, error: "Şifre en az 6 karakter olmalı." });
    }
    if (findAccount(username)) {
        return res.status(409).json({ ok: false, error: "Bu kullanıcı adı zaten kullanılıyor." });
    }

    const db = loadAccounts();
    const token = makeToken();

    db.accounts[username] = {
        username,
        password: hashPassword(password),
        token,
        createdAt: Date.now()
    };
    saveAccounts(db);

    return res.json({ ok: true, username, token });
});

// LOGIN
app.post("/api/login", (req, res) => {
    const username = normalizeUsername(req.body.username);
    const password = String(req.body.password || "");

    const found = findAccount(username);

    if (!found || found.account.password !== hashPassword(password)) {
        return res.status(401).json({ ok: false, error: "Kullanıcı adı veya şifre yanlış." });
    }

    const db = loadAccounts();
    const token = makeToken();
    db.accounts[found.key].token = token;
    saveAccounts(db);

    return res.json({ ok: true, username: found.account.username, token });
});

// ŞİFRE DEĞİŞTİR
app.post("/api/change-password", (req, res) => {
    const username = normalizeUsername(req.body.username);
    const oldPassword = String(req.body.oldPassword || "");
    const newPassword = String(req.body.newPassword || "");

    const found = findAccount(username);
    if (!found) return res.status(404).json({ ok: false, error: "Hesap bulunamadı." });
    if (found.account.password !== hashPassword(oldPassword)) {
        return res.status(401).json({ ok: false, error: "Mevcut şifre yanlış." });
    }
    if (newPassword.length < 4) {
        return res.status(400).json({ ok: false, error: "Yeni şifre en az 4 karakter olmalı." });
    }

    const db = loadAccounts();
    db.accounts[found.key].password = hashPassword(newPassword);
    saveAccounts(db);

    return res.json({ ok: true });
});

// KULLANICI ADI DEĞİŞTİR
app.post("/api/change-username", (req, res) => {
    const oldUsername = normalizeUsername(req.body.username);
    const newUsername = normalizeUsername(req.body.newUsername);
    const password = String(req.body.password || "");

    if (!validUsername(newUsername)) {
        return res.status(400).json({ ok: false, error: "Yeni kullanıcı adı geçersiz." });
    }

    const found = findAccount(oldUsername);
    if (!found) return res.status(404).json({ ok: false, error: "Hesap bulunamadı." });
    if (found.account.password !== hashPassword(password)) {
        return res.status(401).json({ ok: false, error: "Şifre yanlış." });
    }
    if (findAccount(newUsername)) {
        return res.status(409).json({ ok: false, error: "Bu kullanıcı adı zaten kullanılıyor." });
    }

    const db = loadAccounts();
    db.accounts[newUsername] = {
        ...db.accounts[found.key],
        username: newUsername,
        updatedAt: Date.now()
    };
    delete db.accounts[found.key];
    saveAccounts(db);

    return res.json({ ok: true, username: newUsername });
});

// ============================================================
// HUB (EsekGames sitesi) UYUMLU AUTH UÇLARI
// Hub /api/auth/* çağırır ve hataları { message } olarak okur.
// ============================================================

function authFail(res, status, message) {
    return res.status(status).json({ ok: false, message });
}

// HUB REGISTER
app.post("/api/auth/register", (req, res) => {
    const username = normalizeUsername(req.body.username);
    const password = String(req.body.password || "");
    const confirm = String(req.body.passwordConfirm || "");

    if (!validUsername(username)) {
        return authFail(res, 400, "Kullanıcı adı 3-20 karakter olmalı.");
    }
    if (password.length < MIN_PASSWORD) {
        return authFail(res, 400, "Şifre en az 6 karakter olmalı.");
    }
    if (confirm && password !== confirm) {
        return authFail(res, 400, "Şifreler aynı değil.");
    }
    if (findAccount(username)) {
        return authFail(res, 409, "Bu kullanıcı adı zaten kullanılıyor.");
    }

    const db = loadAccounts();
    const token = makeToken();

    db.accounts[username] = {
        username,
        password: hashPassword(password),
        token,
        createdAt: Date.now()
    };
    saveAccounts(db);

    return res.json({ ok: true, username, token });
});

// HUB LOGIN
app.post("/api/auth/login", (req, res) => {
    const username = normalizeUsername(req.body.username);
    const password = String(req.body.password || "");

    const found = findAccount(username);

    if (!found || found.account.password !== hashPassword(password)) {
        return authFail(res, 401, "Kullanıcı adı veya şifre yanlış.");
    }

    const db = loadAccounts();
    const token = makeToken();
    db.accounts[found.key].token = token;
    saveAccounts(db);

    return res.json({ ok: true, username: found.account.username, token });
});

// HUB AD DEĞİŞTİR: { token, username(yeni ad) }
app.post("/api/auth/change-name", (req, res) => {
    const token = String(req.body.token || "");
    const newUsername = normalizeUsername(req.body.username);

    const found = findAccountByToken(token);
    if (!found) return authFail(res, 401, "Oturum bulunamadı, tekrar giriş yap.");

    if (!validUsername(newUsername)) {
        return authFail(res, 400, "Kullanıcı adı 3-20 karakter olmalı.");
    }
    if (newUsername.toLowerCase() === found.account.username.toLowerCase()) {
        return res.json({ ok: true, username: found.account.username, token });
    }
    if (findAccount(newUsername)) {
        return authFail(res, 409, "Bu kullanıcı adı zaten kullanılıyor.");
    }

    const db = loadAccounts();
    db.accounts[newUsername] = {
        ...db.accounts[found.key],
        username: newUsername,
        updatedAt: Date.now()
    };
    delete db.accounts[found.key];
    saveAccounts(db);

    return res.json({ ok: true, username: newUsername, token });
});

// HUB ŞİFRE DEĞİŞTİR: { token, oldPassword, newPassword, newPasswordConfirm }
app.post("/api/auth/change-password", (req, res) => {
    const token = String(req.body.token || "");
    const oldPassword = String(req.body.oldPassword || "");
    const newPassword = String(req.body.newPassword || "");
    const confirm = String(req.body.newPasswordConfirm || "");

    const found = findAccountByToken(token);
    if (!found) return authFail(res, 401, "Oturum bulunamadı, tekrar giriş yap.");

    if (found.account.password !== hashPassword(oldPassword)) {
        return authFail(res, 401, "Mevcut şifre yanlış.");
    }
    if (newPassword.length < MIN_PASSWORD) {
        return authFail(res, 400, "Yeni şifre en az 6 karakter olmalı.");
    }
    if (confirm && newPassword !== confirm) {
        return authFail(res, 400, "Yeni şifreler aynı değil.");
    }

    const db = loadAccounts();
    db.accounts[found.key].password = hashPassword(newPassword);
    saveAccounts(db);

    return res.json({ ok: true, username: found.account.username, token });
});

// HUB SURUM KONTROLÜ
app.get("/api/version", (req, res) => {
    res.json({ ok: true, version: SERVER_VERSION });
});

// ============================================================
// OYUN SABİTLERİ
// ============================================================

const MAX_NEED = 9;
const SPAWN = { x: 22, y: 0, z: 18 }; // Şehir haritası kendi doğma noktasını kullanır.

const APPLE_MAX = 4;
const APPLE_RESPAWN_MS = 45000;

const CARROT_RESPAWN_MS = 5 * 60 * 1000; // istemcideki CARROT_RESPAWN_MS ile aynı

const FIST_DAMAGE = 1.5;
const SWORD_DAMAGE = 3;
const ESEKCRAFT_ATTACK_REACH = 3.4;
const ESEKCRAFT_ATTACK_COOLDOWN_MS = 500;
const ESEKCRAFT_DAMAGE_BY_WEAPON = Object.freeze({ fist: 1.5, sword: 4, axe: 5, pickaxe: 2, shovel: 1 });
const GUN_DAMAGE = 4;
const ANIMAL_ATTACK_DAMAGE = 3;
const ANIMAL_BITE_DAMAGE = 1;

const GUN_MAGAZINE = 12;
const AMMO_ITEM_ID = 'ammo_magazine';
const STARTER_MAGAZINES = 3;
const SUPPLY_STATION = { x: 165, z: 268 };
const SUPPLY_STATION_RANGE = 12;
const ARMOR_PICKUP_COOLDOWN_MS = 60000;
const BERRY_RESPAWN_MS = 90000;
const CAVE_BEAR_CENTER = { x: 423, z: 45 };
const CAVE_BEAR_ATTACK_RADIUS = 50;
const CAVE_BEAR_DAMAGE = 2;
const CAMP_SITE = { x: 245, z: -205 };
const CAMPFIRE_RANGE = 10;
const CAMPFIRE_INTERACT_RANGE = 8;
const HUNTER_MAX_HEALTH = 12;
const HUNTER_RESPAWN_MS = 5 * 60 * 1000;
const HUNTER_SHOT_RANGE = 34;
const HUNTER_SHOT_INTERVAL_MS = 3000;
const HUNTER_SHOT_DAMAGE = 1;
const HUNTER_SPAWNS = [
    { id: 'camp-hunter-1', x: 235, z: -205 },
    { id: 'camp-hunter-2', x: 255, z: -205 },
    { id: 'camp-hunter-3', x: 245, z: -193 }
];
let campfireLit = false;

const PET_SHOP = RPG_DATA.trader;
const PET_SHOP_RANGE = RPG_DATA.trader.range;
const PET_TYPES = Object.freeze({
    dog: { name: "Bekçi Köpek", damageMultiplier: 1.25, damageTakenMultiplier: 1, maxStaminaBonus: 0, sprintCostMultiplier: 1, staminaRegenMultiplier: 1 },
    rabbit: { name: "Çevik Tavşan", damageMultiplier: 1, damageTakenMultiplier: 1, maxStaminaBonus: 20, sprintCostMultiplier: 0.8, staminaRegenMultiplier: 1.4 },
    turtle: { name: "Sağlam Kaplumbağa", damageMultiplier: 1, damageTakenMultiplier: 0.8, maxStaminaBonus: 0, sprintCostMultiplier: 1, staminaRegenMultiplier: 1 }
});

function getCatalogItem(id) { return RPG_DATA.items.find(item => item.id === String(id || "")) || null; }
function inventoryHas(progress, id) { return !!progress && Array.isArray(progress.inventory) && progress.inventory.some(entry => entry.id === id && entry.quantity > 0); }
function getBagCapacity(progress) { return RPG_DATA.bagSlotsBase + Math.max(0, Math.min(3, Number(progress && progress.bagLevel) || 0)) * RPG_DATA.bagSlotsPerUpgrade; }
function xpForLevel(level) { return level >= RPG_DATA.maxLevel ? 0 : RPG_DATA.xpBase + Math.max(0, level - 1) * RPG_DATA.xpPerLevel; }
function totalXpForLevel(level) { let total = 0; for (let current = 1; current < Math.min(level, RPG_DATA.maxLevel); current++) total += xpForLevel(current); return total; }
function getPlayerLevel(xp) { let level = 1, remaining = Math.max(0, Number(xp) || 0); while (level < RPG_DATA.maxLevel && remaining >= xpForLevel(level)) { remaining -= xpForLevel(level); level++; } return level; }
function getXpWithinLevel(xp) { let remaining = Math.max(0, Number(xp) || 0), level = 1; while (level < RPG_DATA.maxLevel && remaining >= xpForLevel(level)) { remaining -= xpForLevel(level); level++; } return { level, current: level >= RPG_DATA.maxLevel ? 0 : remaining, next: xpForLevel(level) }; }
function getArmorItem(progress) { const item = getCatalogItem(progress && progress.equippedArmor); return item && item.kind === "armor" ? item : null; }
function getBuffMultiplier(progress, key, now = Date.now()) { const buff = progress && progress.buffs && progress.buffs[key]; return buff && buff.expiresAt > now ? Math.max(0.5, Math.min(3, Number(buff.multiplier) || 1)) : 1; }
function getMaxHealth(player) {
    if (player && player.mapId === "overworld") return 20;
    const armor = getArmorItem(player && player.progress);
    return MAX_NEED + (armor ? Number(armor.healthBonus) || 0 : 0);
}
function createDefaultProgress() {
    return { petId: null, stamina: 100, xp: 0, coins: RPG_DATA.startingCoins, bagLevel: 0, inventory: [], equippedWeapon: null, equippedArmor: null, ammo: 0, buffs: {}, cityCash: 0, cityInventory: [], cityEquippedWeapon: null, cityEquippedArmor: null, cityFriendlyGifts: [] };
}
function normalizeProgress(raw) {
    const p = createDefaultProgress();
    if (!raw || typeof raw !== "object") return p;
    p.xp = Math.max(0, Math.min(totalXpForLevel(RPG_DATA.maxLevel), Math.floor(Number(raw.xp) || 0)));
    p.coins = Math.max(0, Math.min(999999999, Math.floor(Number.isFinite(Number(raw.coins)) ? Number(raw.coins) : RPG_DATA.startingCoins)));
    p.bagLevel = Math.max(0, Math.min(3, Math.floor(Number(raw.bagLevel) || 0)));
    const merged = new Map();
    for (const entry of Array.isArray(raw.inventory) ? raw.inventory : []) {
        const item = getCatalogItem(entry && entry.id);
        if (!item || item.kind === "bag") continue;
        const quantity = ['food', 'ammo'].includes(item.kind) ? Math.max(1, Math.min(999, Math.floor(Number(entry.quantity) || 1))) : 1;
        merged.set(item.id, Math.min(['food', 'ammo'].includes(item.kind) ? 999 : 1, (merged.get(item.id) || 0) + quantity));
    }
    p.inventory = Array.from(merged, ([id, quantity]) => ({ id, quantity })).slice(0, getBagCapacity(p));
    const legacyPetId = Object.prototype.hasOwnProperty.call(PET_TYPES, String(raw.petId || "")) ? String(raw.petId) : null;
    if (legacyPetId && !inventoryHas(p, legacyPetId) && p.inventory.length < getBagCapacity(p)) p.inventory.push({ id: legacyPetId, quantity: 1 });
    const hasKind = (id, kind) => !!id && inventoryHas(p, id) && getCatalogItem(id)?.kind === kind;
    p.petId = hasKind(raw.petId, "pet") ? String(raw.petId) : (legacyPetId && hasKind(legacyPetId, "pet") ? legacyPetId : null);
    p.equippedWeapon = hasKind(raw.equippedWeapon, "weapon") ? String(raw.equippedWeapon) : null;
    p.equippedArmor = hasKind(raw.equippedArmor, "armor") ? String(raw.equippedArmor) : null;
    p.ammo = Math.max(0, Math.min(GUN_MAGAZINE, Math.floor(Number(raw.ammo) || 0)));
    p.buffs = {};
    for (const key of ["damage", "speed", "staminaRegen"]) {
        const buff = raw.buffs && raw.buffs[key], expiresAt = Number(buff && buff.expiresAt), multiplier = Number(buff && buff.multiplier);
        if (Number.isFinite(expiresAt) && expiresAt > Date.now() && Number.isFinite(multiplier)) p.buffs[key] = { expiresAt, multiplier: Math.max(0.5, Math.min(3, multiplier)), label: String(buff.label || key).slice(0, 32) };
    }
    const armor = getArmorItem(p);
    const maxStamina = 100 + (p.petId ? PET_TYPES[p.petId].maxStaminaBonus : 0) + (armor ? Number(armor.staminaBonus) || 0 : 0);
    const storedStamina = Number(raw.stamina);
    p.stamina = Number.isFinite(storedStamina) ? Math.max(0, Math.min(maxStamina, storedStamina)) : maxStamina;
    p.cityCash = Math.max(CITY_DATA.cashMin, Math.min(CITY_DATA.cashMax, Math.floor(Number.isFinite(Number(raw.cityCash)) ? Number(raw.cityCash) : 0)));
    const cityMerged = new Map();
    for (const entry of Array.isArray(raw.cityInventory) ? raw.cityInventory : []) {
        const item = CITY_ITEMS.get(String(entry && entry.id || ""));
        if (!item) continue;
        const quantity = item.stackable ? Math.max(1, Math.min(999, Math.floor(Number(entry.quantity) || 1))) : 1;
        cityMerged.set(item.id, Math.min(item.stackable ? 999 : 1, (cityMerged.get(item.id) || 0) + quantity));
    }
    p.cityInventory = Array.from(cityMerged, ([id, quantity]) => ({ id, quantity })).slice(0, CITY_DATA.bagCapacity);
    const hasCityKind = (id, kind) => !!id && p.cityInventory.some(entry => entry.id === id && entry.quantity > 0) && CITY_ITEMS.get(id)?.kind === kind;
    p.cityEquippedWeapon = hasCityKind(raw.cityEquippedWeapon, "weapon") ? String(raw.cityEquippedWeapon) : null;
    p.cityEquippedArmor = hasCityKind(raw.cityEquippedArmor, "armor") ? String(raw.cityEquippedArmor) : null;
    p.cityFriendlyGifts = [...new Set((Array.isArray(raw.cityFriendlyGifts) ? raw.cityFriendlyGifts : []).map(String).filter(id => CITY_CITIZENS.has(id)))].slice(0, CITY_DATA.citizens.length);
    return p;
}
function loadProgressForKey(key) { return normalizeProgress(playerPetsStore.profiles[key]); }
function savePlayerProgress(player) {
    if (!player || !player.progressKey || !player.progress) return;
    playerPetsStore.profiles[player.progressKey] = normalizeProgress(player.progress);
    persistPlayerPetsStore();
}

function createCityCitizenStates() {
    return new Map(CITY_DATA.citizens.map(citizen => [citizen.id, {
        id: citizen.id, health: CITY_DATA.npcHealth, alive: true, hostileUntil: 0,
        behavior: citizen.behavior || (citizen.disposition === "aggressive" ? "attack" : "flee"),
        respawnAt: 0, nextAttackAt: 0,
        nextProvocationAt: Date.now() + 18000 + Math.floor(Math.random() * 22000),
        reportedBy: new Set()
    }]));
}
function getCitySnapshot(player) {
    const progress = player && player.progress || createDefaultProgress();
    return {
        cash: progress.cityCash, inventory: progress.cityInventory.map(entry => ({ ...entry })),
        capacity: CITY_DATA.bagCapacity, health: player.health, maxHealth: getMaxHealth(player),
        wantedLevel: player.cityWantedLevel || 0,
        policeActive: !!player.cityPoliceActive,
        policeSearchEndsAt: player.cityPoliceSearchUntil || 0,
        equippedWeapon: progress.cityEquippedWeapon, equippedArmor: progress.cityEquippedArmor
    };
}
function sendCityState(player) {
    if (player && player.inGame && player.mapId === "city") sendTo(player, { type: "city_state", state: getCitySnapshot(player) });
}
function getCityBuildingPosition(id) {
    const building = CITY_BUILDINGS_BY_ID.get(id);
    if (!building) return null;
    const clerkOffset = -building.depth * 0.34;
    return {
        x: building.x + Math.sin(building.face) * clerkOffset,
        z: building.z + Math.cos(building.face) * clerkOffset
    };
}
function isCityGameplayPlayer(player) {
    const room = getPlayerRoom(player);
    return !!(player && player.inGame && player.alive && player.mapId === "city" && room && room.mapId === "city" && room.members.has(player.id));
}
function nearCityBuilding(player, id, radius = 5.2) {
    const position = getCityBuildingPosition(id);
    return !!position && Math.hypot(player.x - position.x, player.z - position.z) <= radius;
}
function sendCityActionResult(player, ok, message) {
    sendTo(player, { type: "city_action_result", ok: !!ok, message: String(message || "").slice(0, 180), state: getCitySnapshot(player) });
}
function sendCityCitizenState(room, npcId) {
    const citizen = room && room.cityCitizens && room.cityCitizens.get(npcId);
    if (!citizen) return;
    broadcastToRoom(room.id, { type: "city_citizen_state", citizen: { id: npcId, health: citizen.health, alive: citizen.alive, hostileUntil: citizen.hostileUntil } });
}
function sendCityCitizenStates(player) {
    const room = getPlayerRoom(player);
    if (!room || room.mapId !== "city" || !room.cityCitizens) return;
    sendTo(player, { type: "city_citizens", citizens: [...room.cityCitizens.values()].map(citizen => ({ id: citizen.id, health: citizen.health, alive: citizen.alive, hostileUntil: citizen.hostileUntil })) });
}
function handleCityHide(player, data) {
    if (!isCityGameplayPlayer(player)) return;
    const requestedHidden = !!(data && data.hidden);
    if (requestedHidden && !CITY_HIDE_SPOTS.some(spot => Math.hypot(player.x - spot.x, player.z - spot.z) <= 2.9)) {
        player.cityHidden = false;
        sendTo(player, { type: "city_hide_state", hidden: false });
        return;
    }
    player.cityHidden = requestedHidden;
    sendTo(player, { type: "city_hide_state", hidden: player.cityHidden });
    sendCityState(player);
}
function handleCityPoliceVision(player, data) {
    if (!isCityGameplayPlayer(player) || !player.cityPoliceActive) return;
    const now = Date.now();
    if (now - (player.cityPoliceVisionReceivedAt || 0) < 500) return;
    player.cityPoliceVisionReceivedAt = now;
    if (!player.cityPoliceSearchUntil || now >= player.cityPoliceSearchUntil) return;
    const visible = !!(data && data.visible) && !player.cityHidden && policeHasLineOfSight(player);
    if (visible) {
        player.cityLostSightAt = 0;
        player.cityPoliceLastSeenAt = now;
        player.cityPoliceSearchUntil = now + CITY_DATA.policeSearchMs;
        sendTo(player, { type: "city_police_timer", searchEndsAt: player.cityPoliceSearchUntil });
    } else {
        player.cityLostSightAt = player.cityLostSightAt || now;
    }
}
function handleCityPoliceBulletHit(player) {
    if (!isCityGameplayPlayer(player)) return;
    const now = Date.now();
    if (!player.cityPoliceActive || !player.cityWantedLevel || player.cityHidden
        || !player.cityPoliceSearchUntil || now >= player.cityPoliceSearchUntil
        || now - (player.cityPoliceLastSeenAt || 0) > 2200 || !policeHasLineOfSight(player)) return;
    if (now - (player.cityLastPoliceBulletAt || 0) < 650) return;
    player.cityLastPoliceBulletAt = now;
    damagePlayer(player, 1.1 + player.cityWantedLevel * 0.3, null, "Polis", "Polis kurşunu sana isabet etti.");
}
function handleCityPoliceHit(player) {
    if (!isCityGameplayPlayer(player)) return;
    addCityWanted(player, 1);
}
function addCityWanted(player, amount = 1) {
    const now = Date.now();
    player.cityWantedLevel = Math.max(0, Math.min(5, (player.cityWantedLevel || 0) + amount));
    player.cityLastCrimeAt = now;
    player.cityNextWantedDecayAt = 0;
    if (!player.cityPoliceActive) {
        player.cityPoliceActive = true;
        player.cityPoliceSearchStartedAt = now;
        player.cityPoliceSearchUntil = now + CITY_DATA.policeSearchMs;
    } else if (!player.cityPoliceSearchUntil) player.cityPoliceSearchUntil = now + CITY_DATA.policeSearchMs;
    if (!player.cityPoliceArrivalAt) player.cityPoliceArrivalAt = now + 5500;
    sendCityState(player);
    return player.cityWantedLevel;
}
function handleCityShopRequest(player, data) {
    if (!isCityGameplayPlayer(player)) return;
    const shopId = String(data && data.shopId || "");
    const shop = CITY_SHOPS.get(shopId);
    if (!shop || !nearCityBuilding(player, shopId)) {
        sendCityActionResult(player, false, "Alışveriş için dükkâna yaklaşmalısın."); return;
    }
    sendTo(player, { type: "city_shop_open", shopId, items: shop.items.map(id => CITY_ITEMS.get(id)).filter(Boolean), state: getCitySnapshot(player) });
}
function handleCityBuy(player, data) {
    if (!isCityGameplayPlayer(player) || !player.progress) return;
    const shopId = String(data && data.shopId || ""), itemId = String(data && data.itemId || "");
    const shop = CITY_SHOPS.get(shopId), item = CITY_ITEMS.get(itemId), progress = player.progress;
    if (!shop || !nearCityBuilding(player, shopId)) { sendCityActionResult(player, false, "Alışveriş için dükkânın yanında olmalısın."); return; }
    if (!item || !shop.items.includes(itemId)) { sendCityActionResult(player, false, "Bu ürün bu dükkânda satılmıyor."); return; }
    const existing = progress.cityInventory.find(entry => entry.id === item.id);
    if (existing && !item.stackable) { sendCityActionResult(player, false, "Bu eşyaya zaten sahipsin."); return; }
    if (!existing && progress.cityInventory.length >= CITY_DATA.bagCapacity) { sendCityActionResult(player, false, "Çantan dolu. Önce bir eşyayı kullan veya çıkar."); return; }
    if (progress.cityCash < item.price) { sendCityActionResult(player, false, `Yeterli paran yok. Fiyat ₺${item.price}.`); return; }
    progress.cityCash -= item.price;
    if (existing) existing.quantity = Math.min(999, existing.quantity + 1);
    else progress.cityInventory.push({ id: item.id, quantity: 1 });
    if (item.kind === "weapon" && !progress.cityEquippedWeapon) progress.cityEquippedWeapon = item.id;
    if (item.kind === "armor" && !progress.cityEquippedArmor) progress.cityEquippedArmor = item.id;
    savePlayerProgress(player);
    sendCityActionResult(player, true, `${item.name} çantana eklendi.`);
}
function handleCityEquip(player, data) {
    if (!isCityGameplayPlayer(player) || !player.progress) return;
    const itemId = String(data && data.itemId || ""), item = CITY_ITEMS.get(itemId), progress = player.progress;
    if (!item || !progress.cityInventory.some(entry => entry.id === itemId)) { sendCityActionResult(player, false, "Bu eşya çantanda yok."); return; }
    if (item.kind === "weapon") progress.cityEquippedWeapon = itemId;
    else if (item.kind === "armor") progress.cityEquippedArmor = itemId;
    else { sendCityActionResult(player, false, "Bu eşya kuşanılamaz."); return; }
    savePlayerProgress(player);
    sendCityActionResult(player, true, `${item.name} kuşanıldı.`);
}
function handleCityUse(player, data) {
    if (!isCityGameplayPlayer(player) || !player.progress) return;
    const itemId = String(data && data.itemId || ""), item = CITY_ITEMS.get(itemId), progress = player.progress;
    const entry = progress.cityInventory.find(value => value.id === itemId);
    if (!item || item.kind !== "food" || !entry) { sendCityActionResult(player, false, "Kullanılabilir bir yiyecek seç."); return; }
    if (player.health >= getMaxHealth(player) - 0.01) { sendCityActionResult(player, false, "Canın zaten dolu."); return; }
    player.health = Math.min(getMaxHealth(player), player.health + Math.max(1, (Number(item.heal) || 0.25) * getMaxHealth(player)));
    entry.quantity -= 1;
    if (entry.quantity <= 0) progress.cityInventory = progress.cityInventory.filter(value => value.id !== itemId);
    savePlayerProgress(player);
    sendNeeds(player);
    sendCityActionResult(player, true, `${item.name} kullandın; canın yenilendi.`);
}
function handleCityHospitalHeal(player) {
    if (!isCityGameplayPlayer(player) || !player.progress) return;
    if (!nearCityBuilding(player, "city-hospital", 5.5)) { sendCityActionResult(player, false, "Tedavi için Şehir Hastanesinin içine girmelisin."); return; }
    const cost = 35;
    if (player.progress.cityCash < cost) { sendCityActionResult(player, false, `Tedavi ₺${cost}. Şu an paran yetmiyor.`); return; }
    player.progress.cityCash -= cost;
    player.health = getMaxHealth(player);
    player.armor = 0;
    savePlayerProgress(player);
    sendNeeds(player);
    sendCityActionResult(player, true, "Tedavi tamamlandı. Canın tamamen doldu.");
}
function handleCityNpcInteract(player, data) {
    if (!isCityGameplayPlayer(player) || !player.progress) return;
    const npcId = String(data && data.npcId || ""), npc = CITY_CITIZENS.get(npcId);
    const room = getPlayerRoom(player);
    if (!npc || !room || Math.hypot(player.x - npc.x, player.z - npc.z) > 4.5) {
        sendTo(player, { type: "city_npc_dialogue", npcId, line: "Biraz daha yaklaş ki seni duyabilsin." }); return;
    }
    let line = npc.dialogue;
    if (npc.disposition === "friendly" && !player.progress.cityFriendlyGifts.includes(npcId)) {
        player.progress.cityFriendlyGifts.push(npcId);
        player.progress.cityCash = Math.min(CITY_DATA.cashMax, player.progress.cityCash + 5);
        savePlayerProgress(player);
        line += " Sana ₺5 mahalle harçlığı verdi.";
        sendCityState(player);
    } else if (npc.disposition === "aggressive") {
        line += " Bu kişi gergin; mesafeni koru.";
    }
    sendTo(player, { type: "city_npc_dialogue", npcId, line });
}
function handleCityLocalCashDrop(player, data) {
    if (!isCityGameplayPlayer(player) || !player.progress) return;
    const now = Date.now();
    if (now - (player.lastLocalCashDropAt || 0) < 450) return;
    player.lastLocalCashDropAt = now;
    const amount = Math.max(5, Math.min(30, Math.floor(Number(data && data.amount) || 10)));
    player.progress.cityCash = Math.min(CITY_DATA.cashMax, player.progress.cityCash + amount);
    savePlayerProgress(player);
    sendCityState(player);
}

function handleCityCitizenHit(player, data) {
    if (Array.isArray(data && data.targetCitizenIds)) {
        const ids = [...new Set(data.targetCitizenIds.map(String))].slice(0, 12);
        for (const id of ids) handleCityCitizenHit(player, { targetCitizenId: id, batch: true });
        return;
    }
    if (!isCityGameplayPlayer(player)) return;
    const npcId = String(data && data.targetCitizenId || ""), npc = CITY_CITIZENS.get(npcId), room = getPlayerRoom(player);
    const state = room && room.cityCitizens && room.cityCitizens.get(npcId);
    if (!npc || !state || !state.alive) return;
    const dx = npc.x - player.x;
    const dz = npc.z - player.z;
    const distance = Math.hypot(dx, dz);
    const forwardX = Math.sin(Number(player.yaw) || 0);
    const forwardZ = Math.cos(Number(player.yaw) || 0);
    const facing = (dx * forwardX + dz * forwardZ) / Math.max(distance, 0.001);
    // A short melee reach: attacks cannot hit through buildings or from behind.
    if (distance > CITY_DATA.meleeRange + 0.62 || facing < -0.15 || !cityLineClear(player, npc)) return;
    const now = Date.now();
    if (!data.batch && now - (player.lastCityAttackAt || 0) < 400) return;
    player.lastCityAttackAt = now;
    state.hostileUntil = now + 15000;
    const weapon = CITY_ITEMS.get(player.progress && player.progress.cityEquippedWeapon);
    const damage = Math.max(1, Math.min(12, Number(weapon && weapon.damage) || 1));
    state.health = Math.max(0, state.health - damage);
    if (!state.reportedBy.has(player.id)) {
        state.reportedBy.add(player.id);
        addCityWanted(player, 1);
    }
    broadcastToRoom(room.id, { type: "city_citizen_attack", npcId, attackerId: player.id });
    if (state.health <= 0) {
        state.alive = false;
        state.respawnAt = now + CITY_DATA.npcRespawnMs;
        state.hostileUntil = 0;
        const cashDrop = Math.max(0, Math.floor(Number(npc.cashDrop) || 0));
        player.progress.cityCash = Math.min(CITY_DATA.cashMax, player.progress.cityCash + cashDrop);
        addCityWanted(player, 1);
        savePlayerProgress(player);
        sendCityActionResult(player, true, `${npc.name} yenildi; ₺${cashDrop} aldın. Aranma seviyesi yükseldi.`);
    } else {
        sendCityActionResult(player, true, `${npc.name} darbe aldı (${state.health}/${CITY_DATA.npcHealth} can).`);
    }
    sendCityCitizenState(room, npcId);
    room.lastActivityAt = now;
}
function tickCityGameplay() {
    const now = Date.now();
    for (const room of rooms.values()) {
        if (room.mapId !== "city" || !room.cityCitizens) continue;
        const roomPlayers = [...room.members].map(id => players.get(id)).filter(player => player && player.inGame && player.alive && player.mapId === "city");
        for (const [npcId, state] of room.cityCitizens) {
            const npc = CITY_CITIZENS.get(npcId);
            if (!npc) continue;
            if (!state.alive && state.respawnAt <= now) {
                state.health = CITY_DATA.npcHealth; state.alive = true; state.respawnAt = 0; state.hostileUntil = 0; state.nextAttackAt = 0; state.nextProvocationAt = now + 25000 + Math.floor(Math.random() * 25000); state.reportedBy.clear();
                sendCityCitizenState(room, npcId);
            }
            if (!state.alive) continue;
            if (npc.disposition === "neutral" && now >= state.nextProvocationAt) {
                if (Math.random() < 0.35) state.hostileUntil = now + 9000;
                state.nextProvocationAt = now + 45000 + Math.floor(Math.random() * 45000);
            }
            const isAggressive = npc.disposition === "aggressive" || state.hostileUntil > now;
            if (!isAggressive || now < state.nextAttackAt) continue;
            if (state.behavior !== "attack" && state.hostileUntil <= now) continue;
            const target = roomPlayers.find(player => {
                const distance = Math.hypot(player.x - npc.x, player.z - npc.z);
                return distance <= 3.15 && cityLineClear(npc, player);
            });
            if (!target) continue;
            state.nextAttackAt = now + 1850;
            broadcastToRoom(room.id, { type: "city_citizen_attack", npcId, targetId: target.id });
            damagePlayer(target, 1.25, null, npc.name, `${npc.name} sana saldırdı.`);
        }
    }
    for (const player of players.values()) {
        if (!player.inGame || !player.alive || player.mapId !== "city") continue;
        if (player.cityPoliceActive && player.cityPoliceSearchUntil && now >= player.cityPoliceSearchUntil) {
            player.cityPoliceActive = false;
            player.cityWantedLevel = 0;
            player.cityPoliceSearchUntil = 0;
            player.cityPoliceSearchStartedAt = 0;
            player.cityPoliceLastSeenAt = 0;
            player.cityLostSightAt = 0;
            player.cityPoliceArrivalAt = 0;
            player.cityNextPoliceAttackAt = 0;
            sendCityState(player);
        }
        if (!player.cityHidden && player.cityPoliceActive && player.cityWantedLevel > 0 && now >= player.cityPoliceArrivalAt && now >= player.cityNextPoliceAttackAt) {
            player.cityNextPoliceAttackAt = now + Math.max(1300, 2250 - player.cityWantedLevel * 150);
        }
    }
}
setInterval(tickCityGameplay, 700);
function getMaxStamina(player) {
    const pet = player && player.progress && PET_TYPES[player.progress.petId], armor = getArmorItem(player && player.progress);
    return 100 + (pet ? pet.maxStaminaBonus : 0) + (armor ? Number(armor.staminaBonus) || 0 : 0);
}
function getPetDamageMultiplier(player) {
    const pet = player && player.progress && PET_TYPES[player.progress.petId];
    return (pet ? pet.damageMultiplier : 1) * getBuffMultiplier(player && player.progress, "damage");
}
function getPetDamageTakenMultiplier(player) {
    const pet = player && player.progress && PET_TYPES[player.progress.petId], armor = getArmorItem(player && player.progress);
    return (pet ? pet.damageTakenMultiplier : 1) * (armor ? 1 - Math.max(0, Math.min(0.75, Number(armor.damageReduction) || 0)) : 1);
}
function getStaminaCostMultiplier(player) {
    const pet = player && player.progress && PET_TYPES[player.progress.petId], armor = getArmorItem(player && player.progress);
    return (pet ? pet.sprintCostMultiplier : 1) * (armor ? Number(armor.staminaCostMultiplier) || 1 : 1);
}
function getStaminaRegenMultiplier(player) {
    const pet = player && player.progress && PET_TYPES[player.progress.petId], armor = getArmorItem(player && player.progress);
    return (pet ? pet.staminaRegenMultiplier : 1) * (armor ? Number(armor.staminaRegenMultiplier) || 1 : 1) * getBuffMultiplier(player && player.progress, "staminaRegen");
}
function getSpeedMultiplier(player) {
    const armor = getArmorItem(player && player.progress);
    return (armor ? Number(armor.speedMultiplier) || 1 : 1) * getBuffMultiplier(player && player.progress, "speed");
}
function getRpgSnapshot(player) {
    const p = player && player.progress || createDefaultProgress(), levelData = getXpWithinLevel(p.xp), weapon = getCatalogItem(p.equippedWeapon), armor = getArmorItem(p);
    return {
        xp: p.xp, level: levelData.level, xpInLevel: levelData.current, xpToNext: levelData.next, coins: p.coins,
        bagLevel: p.bagLevel, bagCapacity: getBagCapacity(p), inventory: p.inventory.map(entry => ({ ...entry })),
        equippedWeapon: p.equippedWeapon, equippedWeaponType: weapon ? weapon.weaponType : "none", ammo: p.ammo, magazines: (p.inventory.find(entry => entry.id === AMMO_ITEM_ID)?.quantity || 0),
        equippedArmor: p.equippedArmor, petId: p.petId, buffs: { ...p.buffs },
        stats: { maxHealth: getMaxHealth(player), maxStamina: getMaxStamina(player), speedMultiplier: getSpeedMultiplier(player), staminaRegenBuffMultiplier: getBuffMultiplier(p, "staminaRegen") }
    };
}
function sendRpgState(player) { if (player && player.inGame) sendTo(player, { type: "rpg_state", state: getRpgSnapshot(player) }); }
function handleRpgResetProgress(player) {
    if (!player.inGame || !player.alive || !player.progressKey) return;
    player.progress = createDefaultProgress();
    player.progress.stamina = getMaxStamina(player);
    player.weapon = 'none';
    player.ammo = 0;
    player.armor = 0;
    player.health = getMaxHealth(player);
    player.hunger = MAX_NEED;
    player.thirst = MAX_NEED;
    savePlayerProgress(player);
    sendTo(player, { type: 'rpg_reset_result', ok: true, message: 'Bütün ilerlemelerin sıfırlandı.' });
    sendRpgState(player);
    sendNeeds(player);
    broadcastPlayers();
}
function inventorySlotCount(progress) { return (progress.inventory || []).length; }
function nearTrader(player) { return Math.hypot(player.x - PET_SHOP.x, player.z - PET_SHOP.z) <= PET_SHOP_RANGE; }
function handleRpgShopRequest(player) {
    if (!player.inGame || !player.alive) return;
    if (!nearTrader(player)) { sendTo(player, { type: "rpg_action_result", ok: false, message: "Tüccar menüsünü açmak için çiftlikteki tezgâha yaklaş." }); return; }
    sendTo(player, { type: "rpg_shop_open", categories: RPG_DATA.categories, items: RPG_DATA.items, state: getRpgSnapshot(player) });
}
function handleRpgBuy(player, data) {
    if (!player.inGame || !player.alive || !player.progress) return;
    if (!nearTrader(player)) { sendTo(player, { type: "rpg_action_result", ok: false, message: "Alışveriş için tüccarın yanında olmalısın." }); return; }
    const item = getCatalogItem(data && data.itemId), p = player.progress;
    if (!item) { sendTo(player, { type: "rpg_action_result", ok: false, message: "Bu ürün tüccarda yok." }); return; }
    if (getPlayerLevel(p.xp) < item.requiredLevel) { sendTo(player, { type: "rpg_action_result", ok: false, message: `Bu ürün için seviye ${item.requiredLevel} olmalısın.` }); return; }
    const exactItem = p.inventory.find(entry => entry.id === item.id);
    if (!['food', 'ammo'].includes(item.kind) && item.kind !== 'bag' && exactItem) { sendTo(player, { type: "rpg_action_result", ok: false, message: "Bu ürüne zaten sahipsin." }); return; }
    const replacements = item.kind === "weapon"
        ? p.inventory.filter(entry => { const old = getCatalogItem(entry.id); return old && old.kind === "weapon" && old.weaponType === item.weaponType; })
        : item.kind === "armor" ? p.inventory.filter(entry => getCatalogItem(entry.id)?.kind === "armor") : [];
    const tradeInCoins = replacements.reduce((total, entry) => total + Math.floor((getCatalogItem(entry.id)?.price || 0) * 0.25), 0);
    if (p.coins + tradeInCoins < item.price) { sendTo(player, { type: "rpg_action_result", ok: false, message: "Yeterli coin'in yok." }); return; }
    if (item.kind === "bag") {
        if (item.bagLevel !== p.bagLevel + 1) { sendTo(player, { type: "rpg_action_result", ok: false, message: "Çantaları sırayla yükseltmelisin." }); return; }
        p.bagLevel = item.bagLevel;
    } else {
        const existing = p.inventory.find(entry => entry.id === item.id);
        const giftMagazineSlot = item.kind === 'weapon' && item.weaponType === 'gun' && !p.inventory.some(entry => entry.id === AMMO_ITEM_ID) ? 1 : 0;
        if (!existing && inventorySlotCount(p) - replacements.length + giftMagazineSlot >= getBagCapacity(p)) { sendTo(player, { type: "rpg_action_result", ok: false, message: "Çantan dolu. Bir çanta yükseltmesi al veya yiyeceklerini kullan." }); return; }
        const oldWeapon = replacements.some(entry => entry.id === p.equippedWeapon);
        const oldArmor = replacements.some(entry => entry.id === p.equippedArmor);
        const oldMaxHealth = getMaxHealth(player), oldMaxStamina = getMaxStamina(player);
        if (replacements.length) p.inventory = p.inventory.filter(entry => !replacements.some(old => old.id === entry.id));
        if (['food', 'ammo'].includes(item.kind) && existing) existing.quantity = Math.min(999, existing.quantity + 1);
        else p.inventory.push({ id: item.id, quantity: 1 });
        if (item.kind === "weapon" && item.weaponType === 'gun') {
            const gift = p.inventory.find(entry => entry.id === AMMO_ITEM_ID);
            if (gift) gift.quantity = Math.min(999, gift.quantity + STARTER_MAGAZINES);
            else p.inventory.push({ id: AMMO_ITEM_ID, quantity: STARTER_MAGAZINES });
        }
        if (item.kind === "weapon" && (oldWeapon || !p.equippedWeapon)) {
            p.equippedWeapon = item.id; player.weapon = item.weaponType; p.ammo = item.weaponType === "gun" ? (item.ammo || GUN_MAGAZINE) : 0;
        }
        if (item.kind === "armor" && (oldArmor || !p.equippedArmor)) p.equippedArmor = item.id;
        if (item.kind === "pet" && !p.petId) p.petId = item.id;
        player.health = Math.min(getMaxHealth(player), player.health + Math.max(0, getMaxHealth(player) - oldMaxHealth));
        p.stamina = Math.min(getMaxStamina(player), p.stamina + Math.max(0, getMaxStamina(player) - oldMaxStamina));
    }
    p.coins = Math.max(0, p.coins + tradeInCoins - item.price);
    savePlayerProgress(player);
    sendTo(player, { type: "rpg_action_result", ok: true, message: `${item.name} alındı.${item.kind === 'weapon' && item.weaponType === 'gun' ? ` ${STARTER_MAGAZINES} yedek şarjör hediye edildi.` : ''}${tradeInCoins ? ` Eski ekipman takası: +${tradeInCoins} coin.` : ""}` });
    sendRpgState(player); sendNeeds(player); broadcastPlayers();
}
function handleRpgEquip(player, data) {
    if (!player.inGame || !player.alive || !player.progress) return;
    const p = player.progress, slot = String(data && data.slot || ""), itemId = String(data && data.itemId || ""), item = itemId ? getCatalogItem(itemId) : null;
    if (slot === "weapon") {
        if (item && (item.kind !== "weapon" || !inventoryHas(p, item.id))) return;
        p.equippedWeapon = item ? item.id : null; player.weapon = item ? item.weaponType : "none";
        sendTo(player, { type: "weapon_equipped", weapon: player.weapon, ammo: p.ammo, magazine: GUN_MAGAZINE });
    } else if (slot === "armor") {
        if (item && (item.kind !== "armor" || !inventoryHas(p, item.id))) return;
        const oldMaxHealth = getMaxHealth(player), oldMaxStamina = getMaxStamina(player); p.equippedArmor = item ? item.id : null;
        player.health = Math.min(getMaxHealth(player), player.health + Math.max(0, getMaxHealth(player) - oldMaxHealth));
        p.stamina = Math.min(getMaxStamina(player), p.stamina + Math.max(0, getMaxStamina(player) - oldMaxStamina));
    } else if (slot === "pet") {
        if (item && (item.kind !== "pet" || !inventoryHas(p, item.id))) return;
        const oldMax = getMaxStamina(player); p.petId = item ? item.id : null;
        p.stamina = Math.min(getMaxStamina(player), p.stamina + Math.max(0, getMaxStamina(player) - oldMax));
    } else return;
    savePlayerProgress(player); sendRpgState(player); sendNeeds(player); broadcastPlayers();
}
function handleRpgUse(player, data) {
    if (!player.inGame || !player.alive || !player.progress) return;
    const p = player.progress, itemId = String(data && data.itemId || ""), item = getCatalogItem(itemId);
    if (!item || !['food', 'ammo'].includes(item.kind) || !inventoryHas(p, itemId)) { sendTo(player, { type: "rpg_action_result", ok: false, message: "Bu eşya çantanda yok." }); return; }
    const entry = p.inventory.find(value => value.id === itemId);
    if (item.kind === 'ammo') {
        if (player.weapon !== 'gun') { sendTo(player, { type: 'rpg_action_result', ok: false, message: 'Şarjör doldurmak için silahı kuşan.' }); return; }
        if (player.ammo >= GUN_MAGAZINE) { sendTo(player, { type: 'rpg_action_result', ok: false, message: 'Mevcut şarjörün zaten dolu.' }); return; }
        entry.quantity--;
        if (entry.quantity <= 0) p.inventory = p.inventory.filter(value => value.id !== itemId);
        player.ammo = GUN_MAGAZINE; p.ammo = player.ammo;
        savePlayerProgress(player);
        sendTo(player, { type: 'rpg_action_result', ok: true, message: 'Şarjör takıldı: 12 mermi hazır.' });
        sendTo(player, { type: 'weapon_result', ok: true, ammo: player.ammo, magazine: GUN_MAGAZINE });
        sendRpgState(player); return;
    }
    entry.quantity--;
    if (entry.quantity <= 0) p.inventory = p.inventory.filter(value => value.id !== itemId);
    player.hunger = clampNeed(player.hunger + (Number(item.hunger) || 0)); player.thirst = clampNeed(player.thirst + (Number(item.thirst) || 0));
    if (Number(item.stamina) > 0) p.stamina = Math.min(getMaxStamina(player), p.stamina + Number(item.stamina));
    if (item.buffs && Number(item.durationMs) > 0) {
        const expiresAt = Date.now() + Number(item.durationMs);
        for (const [key, multiplier] of Object.entries(item.buffs)) {
            const previous = p.buffs[key];
            p.buffs[key] = { expiresAt, multiplier: Math.max(Number(multiplier) || 1, previous && previous.expiresAt > Date.now() ? previous.multiplier : 1), label: item.name };
        }
    }
    savePlayerProgress(player); sendTo(player, { type: "rpg_action_result", ok: true, message: `${item.name} kullanıldı.` }); sendNeeds(player); sendRpgState(player);
}
function handleRpgStateRequest(player) { if (player.inGame) sendRpgState(player); }
function handlePetSelect(player, data) { handleRpgEquip(player, { slot: "pet", itemId: data && data.petId }); }

function berryMulberry32(seed){return function(){let t=seed+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function makeBerryBushSpots(){
    const rand=berryMulberry32(0xB37D5EED),spots=[];
    for(let attempt=0;attempt<12000&&spots.length<30;attempt++){
        const a=rand()*Math.PI*2,r=62+rand()*92,x=255+Math.cos(a)*r,z=35+Math.sin(a)*r;
        if(x<215||x>450||z<-105||z>205)continue;
        if(Math.hypot((x-330)/31,(z-100)/25)<1.20)continue;
        if(Math.hypot(x-423,z-45)<48)continue;
        if(Math.hypot(x-300,z+8)<22)continue;
        if(spots.some(q=>Math.hypot(q.x-x,q.z-z)<9))continue;
        spots.push({id:`berry-bush-${spots.length}`,x,z});
    }
    return spots;
}
const BERRY_BUSH_SPOTS=makeBerryBushSpots();
const berryBushStates=new Map();

const CHAT_RESET_MS = 10 * 60 * 1000; // 10 dakika
const CHAT_HISTORY_LIMIT = 100;

// ============================================================
// OYUNCULAR
// ============================================================

const players = new Map(); // id (string) -> player
let nextPlayerId = 1;
const MAX_WS_BUFFERED_BYTES = 256 * 1024;
const MOVE_MIN_INTERVAL_MS = 25;

function createPlayer(ws) {
    const id = "p" + nextPlayerId++;

    const player = {
        id,
        ws,

        name: null,
        isAccount: false,
        guestNumber: null,

        inGame: false,
        platform: "pc",
        pingMs: null,

        x: SPAWN.x,
        y: SPAWN.y,
        z: SPAWN.z,
        yaw: 0,
        pitch: 0,

        isMoving: false,
        isJumping: false,
        isCrouching: false,
        isSprinting: false,
        lastMoveAcceptedAt: 0,

        health: MAX_NEED,
        hunger: MAX_NEED,
        thirst: MAX_NEED,
        armor: 0,
        alive: true,
        progressKey: null,
        progress: createDefaultProgress(),
        lastStaminaUpdateAt: Date.now(),

        weapon: "none",
        ammo: GUN_MAGAZINE,
        nextRpgAttackAt: 0,
        nextWeaponShotAt: 0,
        nextArmorPickupAt: 0,
        nextBearBiteAt: 0,
        lastDamageAt: Date.now(),
        cityWantedLevel: 0,
        cityPoliceActive: false,
        cityPoliceSearchStartedAt: 0,
        cityPoliceSearchUntil: 0,
        cityPoliceLastSeenAt: 0,
        cityPoliceVisionReceivedAt: 0,
        cityLastCrimeAt: 0,
        cityNextWantedDecayAt: 0,
        cityPoliceArrivalAt: 0,
        cityNextPoliceAttackAt: 0,
        cityHidden: false,
        cityLostSightAt: 0,
        cityLastPoliceBulletAt: 0,
        cityDeathProcessed: false,
        lastCityAttackAt: 0,

        roomId: null,
        mapId: "farm",
        lobbyGame: "city",

        connectedAt: Date.now()
    };

    players.set(id, player);
    return player;
}

function activePlayerCount() {
    let count = 0;
    for (const p of players.values()) if (p.inGame) count++;
    return count;
}

// ============================================================
// DÜNYA DURUMU (elma / havuç / hayvan)
// ============================================================

const apples = new Map();   // treeId -> count
const carrots = new Map();  // carrotId -> { available, respawnAt }
const animals = new Map();  // animalId -> { health, hunger, thirst, alive }
const hunters = new Map(HUNTER_SPAWNS.map(h => [h.id, {
    health: HUNTER_MAX_HEALTH, alive: true, respawnAt: 0, nextShotAt: 0
}]));
const HOSTILE_SAFE_RADIUS = Math.max(100, Number(RPG_DATA.enemySafeRadius) || 410);
function clampHostilePosition(x, z) {
    const distance = Math.hypot(x, z);
    if (distance <= HOSTILE_SAFE_RADIUS) return { x, z };
    const scale = HOSTILE_SAFE_RADIUS / distance;
    return { x: x * scale, z: z * scale };
}
function clampEnemyToZone(enemy, x, z) {
    const zone = RPG_DATA.enemyZones.find(value => value.id === enemy.zoneId);
    if (!zone) return clampHostilePosition(x, z);
    const leash = Math.max(4, Number(zone.radius) || 44) * 0.92;
    const dx = x - zone.x, dz = z - zone.z, distance = Math.hypot(dx, dz);
    if (distance <= leash) return clampHostilePosition(x, z);
    const scale = leash / distance;
    return clampHostilePosition(zone.x + dx * scale, zone.z + dz * scale);
}
function createHostileDonkeys() {
    const enemies = new Map();
    for (const zone of RPG_DATA.enemyZones) {
        for (let i = 0; i < zone.count; i++) {
            const angle = i * 2.399963229728653;
            const maxOffset = Math.min(22, (Number(zone.radius) || 36) * 0.52);
            const distance = 8 + (maxOffset - 8) * Math.sqrt((i + 1) / (zone.count + 1));
            const spawn = clampEnemyToZone({ zoneId: zone.id }, zone.x + Math.cos(angle) * distance, zone.z + Math.sin(angle) * distance);
            const id = `${zone.id}-donkey-${i + 1}`;
            const x = spawn.x, z = spawn.z;
            const maxHealth = Math.round(12 + zone.level * 0.72);
            enemies.set(id, { id, zoneId: zone.id, level: zone.level, name: zone.name, color: zone.color, armorColor: zone.armorColor, boss: false, spawnX: x, spawnZ: z, x, z, health: maxHealth, maxHealth, alive: true, respawnAt: 0, nextAttackAt: 0 });
        }
        if (zone.boss) {
            const spawn = clampEnemyToZone({ zoneId: zone.id }, zone.x, zone.z);
            const id = `${zone.id}-boss`, x = spawn.x, z = spawn.z;
            const maxHealth = Math.round(12 + zone.level * 0.72 + 90);
            enemies.set(id, { id, zoneId: zone.id, level: zone.level, name: zone.bossName || zone.name, color: zone.bossColor || zone.color, armorColor: zone.bossArmorColor || zone.armorColor, boss: true, spawnX: x, spawnZ: z, x, z, health: maxHealth, maxHealth, alive: true, respawnAt: 0, nextAttackAt: 0 });
        }
    }
    return enemies;
}
const hostileDonkeys = createHostileDonkeys();
function hostileDonkeyPublicState(enemy) {
    return { id: enemy.id, zoneId: enemy.zoneId, level: enemy.level, name: enemy.name, color: enemy.color, armorColor: enemy.armorColor, boss: enemy.boss, x: enemy.x, z: enemy.z, health: enemy.health, maxHealth: enemy.maxHealth, alive: enemy.alive, respawnAt: enemy.respawnAt };
}
function sendHostileDonkeyStates(player) {
    if (!player || !player.inGame) return;
    sendTo(player, { type: "hostile_donkeys", zones: RPG_DATA.enemyZones, enemies: Array.from(hostileDonkeys.values(), hostileDonkeyPublicState) });
}
function broadcastHostileDonkey(enemy) { broadcast({ type: "hostile_donkey_state", enemy: hostileDonkeyPublicState(enemy) }); }

function getAppleCount(treeId) {
    if (!apples.has(treeId)) apples.set(treeId, APPLE_MAX);
    return apples.get(treeId);
}

function getCarrot(carrotId) {
    if (!carrots.has(carrotId)) carrots.set(carrotId, { available: true, respawnAt: 0 });
    return carrots.get(carrotId);
}

function getBerryBush(berryId) {
    if (!berryBushStates.has(berryId)) berryBushStates.set(berryId, { available: true, respawnAt: 0 });
    return berryBushStates.get(berryId);
}

function getAnimal(animalId) {
    if (!animals.has(animalId)) {
        animals.set(animalId, { health: MAX_NEED, hunger: MAX_NEED, thirst: MAX_NEED, alive: true });
    }
    return animals.get(animalId);
}

// ============================================================
// SOHBET GEÇMİŞİ
// ============================================================

let chatHistory = [];
const roomChatHistories = new Map();
function getRoomChatHistory(roomId) {
    if (!roomChatHistories.has(roomId)) roomChatHistories.set(roomId, []);
    return roomChatHistories.get(roomId);
}

// ============================================================
// WEBSOCKET YARDIMCILARI
// ============================================================

function send(ws, data) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
        ws.send(JSON.stringify(data));
    } catch (err) {
        console.error("WS gönderme hatası:", err.message);
    }
}

function sendSerialized(ws, payload, dropIfBackedUp = false) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    // Snapshot packets are replaced by the next tick, so don't queue stale positions
    // behind a slow connection. Reliable game events still use send().
    if (dropIfBackedUp && ws.bufferedAmount > MAX_WS_BUFFERED_BYTES) return;
    try {
        ws.send(payload);
    } catch (err) {
        console.error("WS gönderme hatası:", err.message);
    }
}

function sendTo(player, data) {
    send(player.ws, data);
}

function broadcast(data) {
    for (const p of players.values()) {
        if (!p.inGame) continue;
        send(p.ws, data);
    }
}
function broadcastToRoom(roomId, data) {
    for (const p of players.values()) {
        if (!p.inGame || p.roomId !== roomId) continue;
        send(p.ws, data);
    }
}

function broadcastExcept(data, exceptId) {
    const source = players.get(exceptId);
    const roomId = source && source.roomId;
    for (const p of players.values()) {
        if (!p.inGame || p.id === exceptId || (roomId && p.roomId !== roomId)) continue;
        send(p.ws, data);
    }
}

function getPublicPlayer(p) {
    return {
        inGame: p.inGame,
        name: p.name,
        platform: p.platform,
        pingMs: p.pingMs,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        pitch: p.pitch,
        isMoving: p.isMoving,
        isJumping: p.isJumping,
        isCrouching: p.isCrouching,
        isSprinting: p.isSprinting,
        health: p.health,
        armor: p.armor,
        esekcraftHp: p.health,
        esekcraftMaxHp: 20,
        esekcraftArmor: Array.isArray(p.esekcraftArmor) ? p.esekcraftArmor : [],
        stamina: p.progress ? p.progress.stamina : 100,
        maxStamina: getMaxStamina(p),
        petId: p.progress ? p.progress.petId : null,
        roomId: p.roomId,
        mapId: p.mapId,
        level: p.progress ? getPlayerLevel(p.progress.xp) : 1,
        equippedArmor: p.progress ? p.progress.equippedArmor : null,
        alive: p.alive,
        isAdmin: isRoomAdmin(p, getPlayerRoom(p))
    };
}

function broadcastPlayers() {
    const byRoom = new Map();
    for (const p of players.values()) {
        if (!p.inGame) continue;
        if (!byRoom.has(p.roomId)) byRoom.set(p.roomId, []);
        byRoom.get(p.roomId).push(p);
    }
    for (const roomPlayers of byRoom.values()) {
        const obj = {};
        for (const p of roomPlayers) obj[p.id] = getPublicPlayer(p);
        const payload = JSON.stringify({ type: "players", players: obj, count: roomPlayers.length });
        for (const p of roomPlayers) sendSerialized(p.ws, payload, true);
    }
}

function broadcastOnlineCount() {
    const count = activePlayerCount();
    for (const p of players.values()) sendTo(p, { type: "online_count", count });
}

function sendNeeds(player) {
    const rpg = getRpgSnapshot(player);
    sendTo(player, {
        type: "needs",
        health: player.health,
        maxHealth: getMaxHealth(player),
        armor: player.armor,
        hunger: player.hunger,
        thirst: player.thirst,
        stamina: player.progress ? player.progress.stamina : 100,
        maxStamina: getMaxStamina(player),
        petId: player.progress ? player.progress.petId : null,
        xp: rpg.xp,
        level: rpg.level,
        xpInLevel: rpg.xpInLevel,
        xpToNext: rpg.xpToNext,
        coins: rpg.coins,
        buffs: rpg.buffs,
        speedMultiplier: rpg.stats.speedMultiplier,
        staminaRegenBuffMultiplier: rpg.stats.staminaRegenBuffMultiplier,
        alive: player.alive
    });
}

function clampNeed(v) {
    return Math.max(0, Math.min(MAX_NEED, Number(v) || 0));
}

// ============================================================
// GUEST İSİM
// ============================================================

function guestName(number) {
    return "Guest-" + String(number).padStart(3, "0");
}

function isNameUsed(name, exceptId = null) {
    for (const p of players.values()) {
        if (p.inGame && p.id !== exceptId && p.name === name) return true;
    }
    return false;
}

function allocateGuestName(extraNameIsUsed = null) {
    let number = 0;
    while (isNameUsed(guestName(number)) || (typeof extraNameIsUsed === "function" && extraNameIsUsed(guestName(number)))) number++;
    return guestName(number);
}

// ============================================================
// JOIN / LEAVE
// ============================================================

function joinGame(player, data) {
    const roomId = String((data && data.roomId) || player.roomId || "").trim().toUpperCase();
    const room = rooms.get(roomId);
    if (!room) {
        sendTo(player, { type: "join_denied", message: "Önce bir sunucu oluşturmalı veya listeden bir sunucuya katılmalısın." });
        return;
    }
    if (roomPlayerCount(room) >= room.maxPlayers && !room.members.has(player.id)) {
        sendTo(player, { type: "join_denied", message: "Bu sunucu dolu." });
        return;
    }
    room.members.add(player.id);
    room.lastActivityAt = Date.now();
    player.roomId = room.id;
    player.mapId = room.mapId;

    const token = String((data && data.token) || "");
    const platform = data && data.platform === "mobile" ? "mobile" : "pc";

    let name = null;
    let isAccount = false;

    const found = findAccountByToken(token);
    if (found) {
        name = found.account.username;
        isAccount = true;
    }

    if (name && isNameUsed(name, player.id)) {
        sendTo(player, {
            type: "join_denied",
            message: "Bu oyuncu adı şu an kullanılıyor. Başka bir cihazda açık kalmış olabilir."
        });
        return;
    }

    if (!name) {
        name = allocateGuestName();
        isAccount = false;
    }

    player.name = name;
    player.isAccount = isAccount;
    player.platform = platform;
    player.inGame = true;
    player.alive = true;

    if (isAccount && found) {
        player.progressKey = `account:${String(found.key).toLowerCase()}`;
    } else {
        const clientProgressId = String((data && data.progressId) || "").trim();
        const safeProgressId = /^[a-zA-Z0-9_-]{20,64}$/.test(clientProgressId) ? clientProgressId : player.id;
        const progressHash = crypto.createHash("sha256").update(safeProgressId).digest("hex").slice(0, 32);
        player.progressKey = `guest:${progressHash}`;
    }
    player.progress = loadProgressForKey(player.progressKey);
    player.progress.stamina = getMaxStamina(player);
    player.lastStaminaUpdateAt = Date.now();

    player.health = getMaxHealth(player);
    player.hunger = MAX_NEED;
    player.thirst = MAX_NEED;
    player.armor = 0;
    player.lastDamageAt = Date.now();

    const playerSpawn = player.mapId === "city" ? CITY_DATA.spawnPosition : SPAWN;
    player.x = playerSpawn.x;
    player.y = playerSpawn.y;
    player.z = playerSpawn.z;
    player.yaw = 0;
    player.pitch = 0;

    const savedWeapon = getCatalogItem(player.progress.equippedWeapon);
    player.weapon = savedWeapon ? savedWeapon.weaponType : "none";
    player.ammo = player.progress.ammo;
    // Do not silently refill a spent magazine on reconnect; spare magazines live in inventory.
    player.nextRpgAttackAt = 0;
    player.nextWeaponShotAt = 0;
    player.nextBearBiteAt = 0;
    sendTo(player, {
        type: "join_accepted",
        spawn: { x: playerSpawn.x, y: playerSpawn.y, z: playerSpawn.z },
        state: {
            name: player.name,
            health: player.health,
            hunger: player.hunger,
            thirst: player.thirst,
            armor: player.armor,
            maxHealth: getMaxHealth(player),
            stamina: player.progress.stamina,
            maxStamina: getMaxStamina(player),
            petId: player.progress.petId,
            roomId: room.id,
            mapId: room.mapId,
            mapName: (ROOM_MAPS[room.mapId] || ROOM_MAPS.city).name,
            boundary: (ROOM_MAPS[room.mapId] || ROOM_MAPS.city).boundary
        }
    });

    sendRpgState(player);
    sendCityState(player);
    sendCityCitizenStates(player);
    sendHostileDonkeyStates(player);

    sendTo(player, { type: "chat_history", messages: getRoomChatHistory(player.roomId).slice(-CHAT_HISTORY_LIMIT) });

    broadcastPlayers();
    broadcastOnlineCount();
}

function leaveGame(player) {
    if (!player.inGame) return;
    player.inGame = false;
    player.name = null;
    player.isAccount = false;
    broadcastPlayers();
    broadcastOnlineCount();
}

// ============================================================
// HASAR / ÖLÜM
// ============================================================

function applyPlayerDamage(target, amount) {
    const cityArmor = target && target.mapId === "city" && target.progress ? CITY_ITEMS.get(target.progress.cityEquippedArmor) : null;
    const cityArmorMultiplier = cityArmor && cityArmor.kind === "armor" ? 1 - Math.max(0, Math.min(0.75, Number(cityArmor.damageReduction) || 0)) : 1;
    const damage = Math.max(0, Number(amount) || 0) * getPetDamageTakenMultiplier(target) * cityArmorMultiplier;
    if (damage <= 0) return;
    target.lastDamageAt = Date.now();
    const armor = clampNeed(target.armor);
    if (armor > 0) {
        // Kalkan hasarı önce kendi dayanıklılığından karşılar; kalan hasar %50 azaltılarak cana gider.
        const absorbed = Math.min(armor, damage);
        const overflow = damage - absorbed;
        target.armor = clampNeed(armor - absorbed);
        target.health = Math.max(0, Math.min(getMaxHealth(target), target.health - overflow * 0.5));
    } else {
        target.health = Math.max(0, Math.min(getMaxHealth(target), target.health - damage));
    }
}
function damagePlayer(target, amount, attackerId, killerName, reason) {
    if (!target.inGame || !target.alive) return;

    applyPlayerDamage(target, amount);

    broadcastToRoom(target.roomId, {
        type: "combat_hit",
        attackerId: attackerId || null,
        targetId: target.id,
        health: target.health,
        armor: target.armor
    });

    sendNeeds(target);
    if (target.mapId === "city") sendCityState(target);

    if (target.health <= 0) {
        target.alive = false;
        if (target.mapId === "city" && !target.cityDeathProcessed) {
            target.cityDeathProcessed = true;
            const cash = Math.max(0, Math.floor(Number(target.progress && target.progress.cityCash) || 0));
            const fine = cash > 0 ? Math.min(cash, Math.max(1, Math.ceil(cash * 0.15))) : 0;
            if (target.progress) target.progress.cityCash = Math.max(0, cash - fine);
            target.cityWantedLevel = 0;
            target.cityPoliceActive = false;
            target.cityPoliceSearchStartedAt = 0;
            target.cityPoliceSearchUntil = 0;
            target.cityPoliceLastSeenAt = 0;
            target.cityPoliceArrivalAt = 0;
            target.cityNextPoliceAttackAt = 0;
            target.cityNextWantedDecayAt = 0;
            savePlayerProgress(target);
            sendCityState(target);
            sendTo(target, { type: "city_death", fine, cash: target.progress ? target.progress.cityCash : 0, reason: reason || (killerName ? `${killerName} seni yendi.` : "Canın tükendi.") });
        }

        broadcastToRoom(target.roomId, {
            type: "player_death",
            id: target.id,
            reason: reason || (killerName ? `${killerName} seni yendi.` : "Canın tükendi."),
            killerName: killerName || null
        });

        broadcastPlayers();
    }
}

function damageAnimal(animalId, amount) {
    const animal = getAnimal(animalId);
    if (!animal.alive) return;

    animal.health = clampNeed(animal.health - amount);
    if (animal.health <= 0) animal.alive = false;

    broadcast({
        type: "animal_state",
        id: animalId,
        health: animal.health,
        hunger: animal.hunger,
        thirst: animal.thirst,
        alive: animal.alive
    });
}

// ============================================================
// MESAJ İŞLEYİCİLER
// ============================================================

function handleMove(player, data) {
    if (!player.inGame) return;
    if (player.mapId === "overworld" && !player.alive) return;

    const now = Date.now();
    if (now - player.lastMoveAcceptedAt < MOVE_MIN_INTERVAL_MS) return;
    player.lastMoveAcceptedAt = now;
    const elapsed = Math.max(0, Math.min(0.35, (now - (player.lastStaminaUpdateAt || now)) / 1000));
    const sprintRequested = !!data.isSprinting && !!data.isMoving && !data.isCrouching;
    if (player.progress) {
        if (sprintRequested && player.progress.stamina > 0) {
            player.progress.stamina = Math.max(0, player.progress.stamina - 22 * getStaminaCostMultiplier(player) * elapsed);
        } else {
            player.progress.stamina = Math.min(getMaxStamina(player), player.progress.stamina + 12 * getStaminaRegenMultiplier(player) * elapsed);
        }
    }
    player.lastStaminaUpdateAt = now;

    const requestedX = Number(data.x);
    const requestedZ = Number(data.z);
    if (Number.isFinite(requestedX) && Number.isFinite(requestedZ)) {
        const safePosition = clampPlayerToRoom(player, requestedX, requestedZ);
        player.x = safePosition.x;
        player.z = safePosition.z;
    }
    if (typeof data.y === "number" && Number.isFinite(data.y)) player.y = Math.max(-30, Math.min(120, data.y));
    if (typeof data.yaw === "number" && Number.isFinite(data.yaw)) player.yaw = data.yaw;
    if (typeof data.pitch === "number") player.pitch = data.pitch;

    player.isMoving = !!data.isMoving;
    player.isJumping = !!data.isJumping;
    player.isCrouching = !!data.isCrouching;
    player.isSprinting = sprintRequested && player.progress.stamina > 0;

    const room = getPlayerRoom(player);
    if (room && roomGameId(room) === "esekcraft") {
        if (Array.isArray(data.esekcraftArmor)) {
            const validArmorBySlot = [
                new Set([160, 175, 179, 183]), new Set([161, 164, 176, 180]),
                new Set([162, 177, 181, 184]), new Set([163, 178, 182, 185])
            ];
            player.esekcraftArmor = data.esekcraftArmor.slice(0, 4).map((raw, index) => {
                const id = Number(raw);
                return Number.isInteger(id) && validArmorBySlot[index]?.has(id) ? id : null;
            });
            while (player.esekcraftArmor.length < 4) player.esekcraftArmor.push(null);
        }
        const requestedHp = Number(data.esekcraftHp);
        if (Number.isFinite(requestedHp)) {
            const nextHp = Math.max(0, Math.min(20, requestedHp));
            if (nextHp < player.health || (nextHp > player.health && Date.now() - (player.lastDamageAt || 0) >= 250)) {
                player.health = nextHp;
                if (player.health <= 0 && player.alive) {
                    player.alive = false;
                    broadcastToRoom(room.id, { type: "player_death", id: player.id, reason: "Canın tükendi.", killerName: null });
                    broadcastPlayers();
                }
            }
        }
    }

    if (data.platform === "mobile" || data.platform === "pc") player.platform = data.platform;
    if (Number.isFinite(Number(data.pingMs))) player.pingMs = Number(data.pingMs);
}

function handlePresence(player, data) {
    if (!data) return;

    if (data.platform === "mobile" || data.platform === "pc") player.platform = data.platform;

    if (data.active) {
        if (player.inGame) broadcastPlayers();
        return;
    }

    leaveGame(player);
}

function handleChat(player, data) {
    if (!player.inGame) return;

    let text = String(data.text || "").trim();
    if (!text) return;
    if (text.length > 220) text = text.slice(0, 220);

    const clientId = String(data.clientId || "");
    const time = new Date().toISOString();

    // Fısıltı: /msg isim "mesaj" — sadece hedef oyuncuya iletilir.
    if (/^\/msg(?:\s|$)/i.test(text)) {
        const whisper = parseWhisperCommand(text);
        if (!whisper) {
            sendTo(player, { type: "chat_error", message: 'Kullanım: /msg <oyuncu> "mesaj"' });
            return;
        }
        const toName = whisper.toName;
        const whisperText = whisper.message;

        let target = null;
        for (const p of players.values()) {
            if (p.inGame && p.roomId === player.roomId && p.name && p.name.toLowerCase() === toName.toLowerCase()) {
                target = p;
                break;
            }
        }

        if (!target) {
            sendTo(player, { type: "chat_error", message: `"${toName}" adında bir oyuncu bulunamadı.` });
            return;
        }

        const message = {
            name: player.name,
            toName: target.name,
            text: whisperText,
            time,
            clientId,
            private: true
        };

        sendTo(target, { type: "chat_message", message });
        return;
    }

    const message = { name: player.name, text, time, clientId };

    const roomHistory = getRoomChatHistory(player.roomId);
    roomHistory.push(message);
    if (roomHistory.length > CHAT_HISTORY_LIMIT) {
        roomHistory.splice(0, roomHistory.length - CHAT_HISTORY_LIMIT);
    }

    broadcastToRoom(player.roomId, { type: "chat_message", message });
}

function handleAppleStateRequest(player, data) {
    const trees = (data && data.trees) || [];
    const states = {};

    for (const tree of trees) {
        const id = String(tree.id || "");
        if (!id) continue;
        states[id] = getAppleCount(id);
    }

    sendTo(player, { type: "apple_states", states });
}

function handleApplePick(player, data) {
    if (!player.inGame || !player.alive) return;

    const treeId = String((data && data.treeId) || "");
    if (!treeId) return;
    if (player.hunger >= MAX_NEED) {
        sendTo(player, { type: "apple_pick_result", ok: false, message: "Karnın zaten tok, daha fazla elma yiyemezsin." });
        return;
    }
    const count = getAppleCount(treeId);

    if (count <= 0) {
        sendTo(player, { type: "apple_pick_result", ok: false, message: "Bu ağaçta elma kalmamış." });
        return;
    }

    apples.set(treeId, count - 1);

    player.hunger = clampNeed(player.hunger + 1.5);
    sendNeeds(player);

    sendTo(player, {
        type: "apple_pick_result",
        ok: true,
        health: player.health,
        hunger: player.hunger,
        thirst: player.thirst
    });

    broadcast({ type: "apple_update", treeId, apples: apples.get(treeId) });
}

function handleDrink(player) {
    if (!player.inGame || !player.alive) return;

    if (player.thirst >= MAX_NEED) {
        sendTo(player, { type: "action_denied", action: "drink", message: "Susuzluğun zaten dolu, daha fazla su içemezsin." });
        return;
    }
    player.thirst = clampNeed(player.thirst + 2);
    sendNeeds(player);

    sendTo(player, {
        type: "action_ok",
        action: "drink",
        health: player.health,
        hunger: player.hunger,
        thirst: player.thirst
    });
}

function handleCarrotStateRequest(player, data) {
    const list = (data && data.carrots) || [];
    const states = {};

    for (const c of list) {
        const id = String(c.id || "");
        if (!id) continue;
        states[id] = getCarrot(id).available;
    }

    sendTo(player, { type: "carrot_states", states });
}

function handleCarrotPick(player, data) {
    if (!player.inGame || !player.alive) return;

    const carrotId = String((data && data.carrotId) || "");
    if (!carrotId) return;
    if (player.hunger >= MAX_NEED) {
        sendTo(player, { type: "carrot_pick_result", carrotId, ok: false, message: "Karnın zaten tok, havucu şimdi alamazsın." });
        return;
    }
    const carrot = getCarrot(carrotId);

    if (!carrot.available) {
        sendTo(player, { type: "carrot_pick_result", carrotId, ok: false });
        return;
    }

    carrot.available = false;
    carrot.respawnAt = Date.now() + CARROT_RESPAWN_MS;

    player.hunger = clampNeed(player.hunger + 2);
    sendNeeds(player);
    sendTo(player, { type: "carrot_pick_result", carrotId, ok: true, health: player.health, hunger: player.hunger, thirst: player.thirst });
    broadcast({ type: "carrot_update", carrotId, available: false });
}

function handleBerryStateRequest(player) {
    const states={};
    for(const spot of BERRY_BUSH_SPOTS){const state=getBerryBush(spot.id);states[spot.id]={available:state.available,respawnAt:state.respawnAt};}
    sendTo(player,{type:"berry_states",states});
}
function handleBerryPick(player,data) {
    if(!player.inGame||!player.alive)return;
    const berryId=String((data&&data.berryId)||""),spot=BERRY_BUSH_SPOTS.find(x=>x.id===berryId);
    if(!spot){sendTo(player,{type:"berry_pick_result",berryId,ok:false,message:"Bu dut çalısı bulunamadı."});return;}
    if(Math.hypot(player.x-spot.x,player.z-spot.z)>6.5){sendTo(player,{type:"berry_pick_result",berryId,ok:false,message:"Dut çalısına yaklaş."});return;}
    if(player.hunger>=MAX_NEED){sendTo(player,{type:"berry_pick_result",berryId,ok:false,message:"Karnın zaten tok; dut yiyemezsin."});return;}
    const state=getBerryBush(berryId);
    if(!state.available){sendTo(player,{type:"berry_pick_result",berryId,ok:false,message:"Bu çalıdaki dutlar henüz yetişmedi."});return;}
    state.available=false;state.respawnAt=Date.now()+BERRY_RESPAWN_MS;
    player.hunger=clampNeed(player.hunger+1.5);sendNeeds(player);
    sendTo(player,{type:"berry_pick_result",berryId,ok:true,health:player.health,hunger:player.hunger,thirst:player.thirst});
    broadcast({type:"berry_update",berryId,available:false,respawnAt:state.respawnAt});
    setTimeout(()=>{if(state.respawnAt&&Date.now()>=state.respawnAt){state.available=true;state.respawnAt=0;broadcast({type:"berry_update",berryId,available:true,respawnAt:0});}},BERRY_RESPAWN_MS+25);
}

function handleAnimalStatesRequest(player, data) {
    const ids = (data && data.ids) || [];
    const states = {};

    for (const rawId of ids) {
        const id = String(rawId || "");
        if (!id) continue;
        const a = getAnimal(id);
        states[id] = { health: a.health, hunger: a.hunger, thirst: a.thirst, alive: a.alive };
    }

    sendTo(player, { type: "animal_states", states });
}

function handleAnimalCare(player, data) {
    if (!player.inGame || !player.alive) return;

    const animalId = String((data && data.animalId) || "");
    if (!animalId) return;

    const animal = getAnimal(animalId);
    if (!animal.alive) return;

    const action = String((data && data.action) || "");

    if (action === "feed") animal.hunger = clampNeed(animal.hunger + 2);
    else if (action === "water" || action === "drink") animal.thirst = clampNeed(animal.thirst + 2);
    else if (action === "heal") animal.health = clampNeed(animal.health + 1);

    broadcast({
        type: "animal_state",
        id: animalId,
        health: animal.health,
        hunger: animal.hunger,
        thirst: animal.thirst,
        alive: animal.alive,
        care: action
    });
}

function damageHostileDonkey(player, enemyId, baseDamage, weaponType) {
    if (!player.inGame || !player.alive || !player.progress) return false;
    const enemy = hostileDonkeys.get(String(enemyId || ""));
    if (!enemy || !enemy.alive) return false;
    const range = weaponType === "gun" ? 42 : weaponType === "sword" ? 7 : 5.5;
    if (Math.hypot(player.x - enemy.x, player.z - enemy.z) > range) return false;
    const now = Date.now(), cooldown = weaponType === "gun" ? 350 : weaponType === "sword" ? 480 : 650;
    if (now < player.nextRpgAttackAt) return false;
    player.nextRpgAttackAt = now + cooldown;
    const weapon = getCatalogItem(player.progress.equippedWeapon);
    const weaponMultiplier = weapon && weapon.weaponType === weaponType ? Number(weapon.damageMultiplier) || 1 : 1;
    enemy.health = Math.max(0, enemy.health - Math.max(0.5, Number(baseDamage) || 0) * getPetDamageMultiplier(player) * weaponMultiplier);
    if (enemy.health <= 0) {
        enemy.alive = false;
        enemy.respawnAt = now + RPG_DATA.respawnMs;
        const oldLevel = getPlayerLevel(player.progress.xp), levelGap = oldLevel - enemy.level;
        const xpScale = levelGap <= 0 ? 1.1 : Math.max(0.08, 1 - levelGap * 0.035);
        const coinScale = levelGap <= 0 ? 1 : Math.max(0.12, 1 - levelGap * 0.025);
        const earnedXp = Math.round(enemy.level * 5 * xpScale * (enemy.boss ? 2 : 1)), oldXp = player.progress.xp;
        const earnedCoins = Math.max(2, Math.round((4 + enemy.level * 2) * coinScale * (enemy.boss ? 3 : 1)));
        player.progress.xp = Math.min(totalXpForLevel(RPG_DATA.maxLevel), player.progress.xp + earnedXp);
        const xpGranted = player.progress.xp - oldXp;
        player.progress.coins = Math.min(999999999, player.progress.coins + earnedCoins);
        const newLevel = getPlayerLevel(player.progress.xp);
        savePlayerProgress(player);
        sendTo(player, { type: "rpg_reward", xp: xpGranted, coins: earnedCoins, enemyLevel: enemy.level, level: newLevel, levelUp: newLevel > oldLevel, message: `${enemy.boss ? "BOSS YENİLDİ! " : ""}Lv ${enemy.level} ${enemy.name} yenildi · +${xpGranted} XP · +${earnedCoins} coin` });
        if (newLevel > oldLevel) sendTo(player, { type: "rpg_level_up", level: newLevel, message: `Seviye atladın! Yeni seviyen ${newLevel}.` });
        sendNeeds(player); sendRpgState(player); broadcastPlayers();
    }
    broadcastHostileDonkey(enemy);
    return true;
}

function handleAttackAnimal(player, data) {
    if (!player.inGame || !player.alive) return;

    if (data && data.hostileDonkeyId) {
        damageHostileDonkey(player, data.hostileDonkeyId, FIST_DAMAGE, "fist");
        return;
    }

    const animalId = String((data && data.animalId) || "");
    if (!animalId) return;

    damageAnimal(animalId, ANIMAL_ATTACK_DAMAGE * getPetDamageMultiplier(player));
}

function handleAnimalAttack(player, data) {
    if (!player.inGame || !player.alive) return;

    // Vahşi hayvan saldırdı: yakındaki oyuncuyu ısır.
    const x = Number(data && data.x);
    const z = Number(data && data.z);

    if (!Number.isFinite(x) || !Number.isFinite(z)) return;

    for (const p of players.values()) {
        if (!p.inGame || !p.alive || p.roomId !== player.roomId) continue;

        const d = Math.hypot(p.x - x, p.z - z);
        if (d <= 4.5) {
            applyPlayerDamage(p, ANIMAL_BITE_DAMAGE);

            sendTo(p, {
                type: "animal_bite",
                targetId: p.id,
                animalId: String((data && data.animalId) || ""),
                health: p.health,
                armor: p.armor
            });

            sendNeeds(p);

            if (p.health <= 0) {
                p.alive = false;
                broadcastToRoom(p.roomId, { type: "player_death", id: p.id, reason: "Vahşi bir hayvan seni alt etti.", killerName: null });
                broadcastPlayers();
            }
            break;
        }
    }
}

function handleAttackPlayer(player, data) {
    if (!player.inGame || !player.alive) return;

    const targetId = String((data && data.targetId) || "");
    const target = players.get(targetId);

    if (!target || !target.inGame || !target.alive || target.roomId !== player.roomId) return;

    damagePlayer(target, FIST_DAMAGE, player.id, player.name);
}

function isNearSupplyStation(player) {
    return Math.hypot(player.x - SUPPLY_STATION.x, player.z - SUPPLY_STATION.z) <= SUPPLY_STATION_RANGE;
}
function handleAmmoPick(player) {
    if (!player.inGame || !player.alive) return;
    sendTo(player, { type: 'ammo_pick_result', ok: false, ammo: player.ammo, message: 'Mermi kutusu artık ücretsiz değil. Tüccardan şarjör satın alıp çantandan kullan.' });
}
function handleArmorPick(player) {
    if (!player.inGame || !player.alive) return;
    if (!isNearSupplyStation(player)) {
        sendTo(player, { type: "armor_pick_result", ok: false, armor: player.armor, message: "Zırh almak için çiftlikteki istasyona yaklaş." });
        return;
    }
    if (player.armor >= MAX_NEED) {
        sendTo(player, { type: "armor_pick_result", ok: false, armor: player.armor, message: "Zırhın zaten dolu." });
        return;
    }
    const now = Date.now();
    if (now < player.nextArmorPickupAt) {
        sendTo(player, { type: "armor_pick_result", ok: false, armor: player.armor, message: `Zırh istasyonu ${Math.ceil((player.nextArmorPickupAt - now) / 1000)} sn sonra hazır.` });
        return;
    }
    player.armor = MAX_NEED;
    player.nextArmorPickupAt = now + ARMOR_PICKUP_COOLDOWN_MS;
    sendNeeds(player);
    sendTo(player, { type: "armor_pick_result", ok: true, armor: player.armor, health: player.health, hunger: player.hunger, thirst: player.thirst, respawnMs: ARMOR_PICKUP_COOLDOWN_MS });
}
function handleBearAttack(player,data) {
    if(!player.inGame||!player.alive)return;
    const bearId=String((data&&data.bearId)||"");
    if(!/^cave-bear-[1-3]$/.test(bearId))return;
    if(Math.hypot(player.x-CAVE_BEAR_CENTER.x,player.z-CAVE_BEAR_CENTER.z)>CAVE_BEAR_ATTACK_RADIUS)return;
    const now=Date.now();if(now<(player.nextBearBiteAt||0))return;
    player.nextBearBiteAt=now+1250;
    damagePlayer(player,CAVE_BEAR_DAMAGE,null,null,"Mağaradaki ayı seni ısırdı.");
}
function hunterPublicState(id, state) {
    return { id, health: state.health, alive: state.alive, respawnAt: state.respawnAt || 0 };
}
function handleHunterStateRequest(player) {
    if (!player.inGame) return;
    const states = {};
    for (const [id, state] of hunters) states[id] = hunterPublicState(id, state);
    sendTo(player, { type: "hunter_states", states, campfireLit });
}
function damageHunter(player, hunterId, amount, weapon) {
    const spawn = HUNTER_SPAWNS.find(h => h.id === hunterId);
    const state = hunters.get(hunterId);
    if (!spawn || !state || !state.alive || !player.inGame || !player.alive) return false;
    const limit = weapon === "gun" ? 42 : weapon === "sword" ? 10.5 : 7.5;
    if (Math.hypot(player.x - spawn.x, player.z - spawn.z) > limit) return false;
    state.health = Math.max(0, state.health - amount * getPetDamageMultiplier(player));
    if (state.health <= 0) {
        state.alive = false;
        state.respawnAt = Date.now() + HUNTER_RESPAWN_MS;
    }
    broadcast({ type: "hunter_state", ...hunterPublicState(hunterId, state) });
    return true;
}
function handleAttackHunter(player, data) {
    if (!player.inGame || !player.alive || player.weapon !== "none") return;
    const hunterId = String((data && data.hunterId) || "");
    damageHunter(player, hunterId, FIST_DAMAGE, "fist");
}
function handleCampfireToggle(player) {
    if (!player.inGame || !player.alive) return;
    if (Math.hypot(player.x - CAMP_SITE.x, player.z - CAMP_SITE.z) > CAMPFIRE_RANGE) {
        sendTo(player, { type: "action_denied", message: "Kamp ateşi için kamp alanına yaklaş." });
        return;
    }
    campfireLit = !campfireLit;
    broadcast({ type: "campfire_state", lit: campfireLit });
}

function handleWeaponEquip(player, data) {
    if (!player.inGame || !player.alive || !player.progress) return;
    const weapon = String((data && data.weapon) || "none");
    if (weapon === "none") {
        player.weapon = "none";
        player.progress.equippedWeapon = null;
    } else {
        const owned = getCatalogItem(player.progress.equippedWeapon);
        if (!owned || owned.kind !== "weapon" || owned.weaponType !== weapon || !inventoryHas(player.progress, owned.id)) {
            sendTo(player, { type: "weapon_result", ok: false, message: "Önce tüccardan bu silahı almalısın." });
            return;
        }
        player.weapon = owned.weaponType;
        if (weapon === "gun") player.ammo = Math.max(0, Math.min(GUN_MAGAZINE, Number(player.progress.ammo) || 0));
    }
    if (weapon === "none") {
        player.weapon = "none";
    }
    player.progress.ammo = player.ammo;
    savePlayerProgress(player);
    sendTo(player, { type: "weapon_equipped", weapon: player.weapon, ammo: player.ammo, magazine: GUN_MAGAZINE });
    sendRpgState(player);
}

function handleWeaponAttack(player, data) {
    if (!player.inGame || !player.alive) return;

    const weapon = String((data && data.weapon) || "");

    if (weapon === "gun") {
        const now = Date.now();
        if (now < player.nextWeaponShotAt) {
            sendTo(player, { type: 'weapon_result', ok: false, cooldown: true, ammo: player.ammo, magazines: (player.progress.inventory.find(entry => entry.id === AMMO_ITEM_ID)?.quantity || 0), magazine: GUN_MAGAZINE });
            return;
        }
        player.nextWeaponShotAt = now + 350;
        if (player.weapon !== "gun") {
            sendTo(player, { type: "weapon_result", ok: false, message: "Elinde silah yok.", ammo: player.ammo, magazine: GUN_MAGAZINE });
            return;
        }
        if (player.ammo <= 0) {
            sendTo(player, { type: "weapon_result", ok: false, message: "Mermi bitti. Tüccardan şarjör satın alıp çantandan tak.", ammo: 0, magazine: GUN_MAGAZINE });
            return;
        }
        player.ammo = Math.max(0, player.ammo - 1);
        player.progress.ammo = player.ammo;
        savePlayerProgress(player);
        sendTo(player, { type: "weapon_result", ok: true, ammo: player.ammo, magazines: (player.progress.inventory.find(entry => entry.id === AMMO_ITEM_ID)?.quantity || 0), magazine: GUN_MAGAZINE });
        const targetId = data.targetId ? String(data.targetId) : null;
        const targetAnimalId = data.targetAnimalId ? String(data.targetAnimalId) : null;
        const targetHunterId = data.targetHunterId ? String(data.targetHunterId) : null;
        const targetHostileDonkeyId = data.targetHostileDonkeyId ? String(data.targetHostileDonkeyId) : null;
        if (targetId) {
            const target = players.get(targetId);
            if (target && target.inGame && target.alive && target.roomId === player.roomId) damagePlayer(target, GUN_DAMAGE, player.id, player.name);
        } else if (targetHostileDonkeyId) {
            damageHostileDonkey(player, targetHostileDonkeyId, GUN_DAMAGE, "gun");
        } else if (targetAnimalId) {
            damageAnimal(targetAnimalId, GUN_DAMAGE * getPetDamageMultiplier(player));
        } else if (targetHunterId) {
            damageHunter(player, targetHunterId, GUN_DAMAGE, "gun");
        }
        return;
    }

    if (weapon === "sword") {
        if (player.weapon !== "sword") {
            sendTo(player, { type: "weapon_result", ok: false, message: "Elinde kılıç yok.", ammo: player.ammo });
            return;
        }

        const targetId = data.targetId ? String(data.targetId) : null;
        const targetAnimalId = data.targetAnimalId ? String(data.targetAnimalId) : null;
        const targetHunterId = data.targetHunterId ? String(data.targetHunterId) : null;
        const targetHostileDonkeyId = data.targetHostileDonkeyId ? String(data.targetHostileDonkeyId) : null;

        if (targetId) {
            const target = players.get(targetId);
            if (target && target.inGame && target.alive && target.roomId === player.roomId) {
                damagePlayer(target, SWORD_DAMAGE, player.id, player.name);
            }
        } else if (targetHostileDonkeyId) {
            damageHostileDonkey(player, targetHostileDonkeyId, SWORD_DAMAGE, "sword");
        } else if (targetAnimalId) {
            damageAnimal(targetAnimalId, SWORD_DAMAGE * getPetDamageMultiplier(player));
        } else if (targetHunterId) {
            damageHunter(player, targetHunterId, SWORD_DAMAGE, "sword");
        }
        return;
    }

    sendTo(player, { type: "weapon_result", ok: false, message: "Geçersiz silah.", ammo: player.ammo });
}

function handleRespawn(player) {
    if (!player || !player.inGame || player.alive) return;

    player.alive = true;
    player.cityDeathProcessed = false;
    player.cityWantedLevel = 0;
    player.cityPoliceActive = false;
    player.cityPoliceSearchStartedAt = 0;
    player.cityPoliceSearchUntil = 0;
    player.cityPoliceLastSeenAt = 0;
    player.cityLastCrimeAt = 0;
    player.cityNextWantedDecayAt = 0;
    player.cityPoliceArrivalAt = 0;
    player.cityNextPoliceAttackAt = 0;
    player.health = getMaxHealth(player);
    player.hunger = MAX_NEED;
    player.thirst = MAX_NEED;
    player.armor = 0;
    player.lastDamageAt = Date.now();
    if (player.progress) {
        player.progress.stamina = getMaxStamina(player);
    }

    const respawnSpawn = player.mapId === "city" ? CITY_DATA.hospitalSpawn : SPAWN;
    player.x = respawnSpawn.x;
    player.y = respawnSpawn.y;
    player.z = respawnSpawn.z;

    sendTo(player, {
        type: "respawned",
        spawn: { x: respawnSpawn.x, y: respawnSpawn.y, z: respawnSpawn.z },
        state: {
            health: player.health, maxHealth: getMaxHealth(player), armor: player.armor, hunger: player.hunger, thirst: player.thirst,
            stamina: player.progress ? player.progress.stamina : 100,
            maxStamina: getMaxStamina(player), petId: player.progress ? player.progress.petId : null
        }
    });

    sendCityState(player);
    broadcastPlayers();
}

// ============================================================
// WEBSOCKET BAĞLANTISI
// ============================================================

wss.on("connection", (ws, req) => {
    const player = createPlayer(ws);

    console.log(`[WS] Bağlandı: ${player.id} ${req.socket.remoteAddress || ""}`);

    sendTo(player, { type: "init", id: player.id, maps: ROOM_MAPS });
    sendRoomList(player);
    broadcastOnlineCount();

    ws.on("message", (raw) => {
        let data;

        try {
            data = JSON.parse(raw.toString());
        } catch (err) {
            return;
        }

        if (!data || typeof data !== "object") return;

        const type = String(data.type || "");

        switch (type) {
            case "rooms_request":
                handleRoomsRequest(player, data);
                break;

            case "create_room":
                handleCreateRoom(player, data);
                break;

            case "join_room":
                handleJoinRoom(player, data);
                break;

            case "leave_room":
                handleLeaveRoom(player);
                break;

            case "join_request":
                joinGame(player, data);
                break;

            case "presence":
                handlePresence(player, data);
                break;

            case "move":
                handleMove(player, data);
                break;
            case "esekcraft_attack":
                handleEsekCraftAttack(player, data);
                break;
            case "esekcraft_kick":
                handleEsekCraftKick(player, data);
                break;
            case "esekcraft_block_change":
                handleEsekCraftBlockChange(player, data);
                break;
            case "esekcraft_tile_state":
                handleEsekCraftTileState(player, data);
                break;

            case "esekcraft_item_drop":
                handleEsekCraftItemDrop(player, data);
                break;
            case "esekcraft_item_drop_position":
                handleEsekCraftItemDropPosition(player, data);
                break;
            case "esekcraft_item_drop_pickup":
                handleEsekCraftItemDropPickup(player, data);
                break;
            case "esekcraft_item_drop_pickup_result":
                handleEsekCraftItemDropPickupResult(player, data);
                break;
            case "esekcraft_item_drop_update":
                handleEsekCraftItemDropUpdate(player, data);
                break;
            case "esekcraft_item_drop_remove":
                handleEsekCraftItemDropRemove(player, data);
                break;
            case "esekcraft_chat":
                handleEsekCraftChat(player, data);
                break;

            case "building_door_state":
                handleBuildingDoorState(player, data);
                break;

            case "attack":
                handleAttack(player, data);
                break;
            case "city_hide":
                handleCityHide(player, data);
                break;
            case "city_police_vision":
                handleCityPoliceVision(player, data);
                break;
            case "city_police_bullet_hit":
                handleCityPoliceBulletHit(player);
                break;
            case "city_police_hit":
                handleCityPoliceHit(player);
                break;

            case "city_shop_request":
                handleCityShopRequest(player, data);
                break;
            case "city_buy":
                handleCityBuy(player, data);
                break;
            case "city_equip":
                handleCityEquip(player, data);
                break;
            case "city_use":
                handleCityUse(player, data);
                break;
            case "city_npc_interact":
                handleCityNpcInteract(player, data);
                break;
            case "city_local_cash_drop":
                handleCityLocalCashDrop(player, data);
                break;
            case "city_hospital_heal":
                handleCityHospitalHeal(player);
                break;

            case "chat":
                handleChat(player, data);
                break;

            case "ping":
                sendTo(player, { type: "pong", timestamp: data.timestamp });
                break;

            case "ping_result":
                if (Number.isFinite(Number(data.pingMs))) player.pingMs = Number(data.pingMs);
                break;

            case "apple_state_request":
                handleAppleStateRequest(player, data);
                break;

            case "apple_pick":
                handleApplePick(player, data);
                break;

            case "drink":
                handleDrink(player);
                break;

            case "carrot_state_request":
                handleCarrotStateRequest(player, data);
                break;

            case "carrot_pick":
                handleCarrotPick(player, data);
                break;

            case "berry_state_request":
                handleBerryStateRequest(player);
                break;

            case "berry_pick":
                handleBerryPick(player, data);
                break;

            case "animal_states_request":
                handleAnimalStatesRequest(player, data);
                break;

            case "hostile_donkeys_request":
                sendHostileDonkeyStates(player);
                break;

            case "rpg_state_request":
                handleRpgStateRequest(player);
                break;
            case "rpg_reset_progress":
                handleRpgResetProgress(player);
                break;

            case "rpg_shop_request":
                handleRpgShopRequest(player);
                break;

            case "rpg_buy":
                handleRpgBuy(player, data);
                break;

            case "rpg_equip":
                handleRpgEquip(player, data);
                break;

            case "rpg_use":
                handleRpgUse(player, data);
                break;

            case "animal_care":
                handleAnimalCare(player, data);
                break;

            case "attack_animal":
                handleAttackAnimal(player, data);
                break;

            case "animal_attack":
                handleAnimalAttack(player, data);
                break;

            case "bear_attack":
                handleBearAttack(player, data);
                break;

            case "hunter_state_request":
                handleHunterStateRequest(player);
                break;

            case "attack_hunter":
                handleAttackHunter(player, data);
                break;

            case "campfire_state_request":
                if (player.inGame) sendTo(player, { type: "campfire_state", lit: campfireLit });
                break;

            case "campfire_toggle":
                handleCampfireToggle(player);
                break;

            case "attack_player":
                handleAttackPlayer(player, data);
                break;

            case "weapon_equip":
                handleWeaponEquip(player, data);
                break;

            case "weapon_attack":
                handleWeaponAttack(player, data);
                break;
            case "ammo_pick":
                handleAmmoPick(player);
                break;
            case "armor_pick":
                handleArmorPick(player);
                break;

            case "pet_select":
                handlePetSelect(player, data);
                break;

            case "respawn":
                handleRespawn(player);
                break;

            default:
                break;
        }
    });

    ws.on("close", () => {
        console.log(`[WS] Ayrıldı: ${player.id}`);
        leaveGame(player);
        removePlayerFromRoom(player);
        players.delete(player.id);
        broadcastPlayers();
        broadcastOnlineCount();
    });

    ws.on("error", (err) => {
        console.error(`[WS] ${player.id} hata:`, err.message);
    });
});

// ============================================================
// SUNUCU DÖNGÜLERİ
// ============================================================

// Boş veya uzun süre dokunulmayan odaları temizle.
setInterval(() => {
    const now = Date.now();
    let changed = false;
    for (const [id, room] of rooms) {
        const count = roomPlayerCount(room);
        if (!count) {
            room.emptySince = room.emptySince || now;
            if (now - room.emptySince >= EMPTY_ROOM_TTL_MS) {
                rooms.delete(id);
                changed = true;
            }
        } else if (now - room.lastActivityAt > ROOM_TTL_MS) {
            rooms.delete(id);
            changed = true;
        }
    }
    if (changed) broadcastRoomLists();
}, 60 * 1000);

// Pozisyon yayını (~100ms); istemcilerdeki enterpolasyon hareketi yumuşatır.
setInterval(() => {
    if (activePlayerCount() > 0) broadcastPlayers();
}, 100);

// Avcıların mermi animasyonu/hasarı ve öldükten 5 dakika sonra yeniden doğması.
setInterval(() => {
    const now = Date.now();
    for (const [id, state] of hunters) {
        if (!state.alive && state.respawnAt && now >= state.respawnAt) {
            state.alive = true;
            state.health = HUNTER_MAX_HEALTH;
            state.respawnAt = 0;
            state.nextShotAt = now + 1500;
            broadcast({ type: "hunter_state", ...hunterPublicState(id, state) });
        }
        if (!state.alive || now < state.nextShotAt) continue;
        const spawn = HUNTER_SPAWNS.find(h => h.id === id);
        if (!spawn) continue;
        let target = null;
        let bestDistance = HUNTER_SHOT_RANGE;
        for (const p of players.values()) {
            if (!p.inGame || !p.alive) continue;
            const d = Math.hypot(p.x - spawn.x, p.z - spawn.z);
            if (d < bestDistance) { bestDistance = d; target = p; }
        }
        if (!target) continue;
        state.nextShotAt = now + HUNTER_SHOT_INTERVAL_MS;
        broadcast({ type: "hunter_shot", hunterId: id, targetId: target.id, x: target.x, y: target.y, z: target.z });
        damagePlayer(target, HUNTER_SHOT_DAMAGE, null, "Kamp avcısı", "Kamp avcısı tüfeğiyle sana ateş etti.");
    }
}, 400);

// Düşman eşekler sunucu tarafından hareket ettirilir; ölümden 10 saniye sonra aynı bölgede canlanırlar.
setInterval(() => {
    const now = Date.now();
    for (const enemy of hostileDonkeys.values()) {
        if (!enemy.alive) {
            if (enemy.respawnAt && now >= enemy.respawnAt) {
                enemy.alive = true; enemy.health = enemy.maxHealth; enemy.respawnAt = 0; enemy.nextAttackAt = now + 900;
                enemy.x = enemy.spawnX; enemy.z = enemy.spawnZ; broadcastHostileDonkey(enemy);
            }
            continue;
        }
        const elapsed = Math.max(0.05, Math.min(0.5, (now - (enemy.lastAiAt || now - 250)) / 1000));
        enemy.lastAiAt = now;
        let target = null, bestDistance = 12 + Math.min(100, enemy.level) * 0.13;
        for (const player of players.values()) {
            if (!player.inGame || !player.alive) continue;
            const distance = Math.hypot(player.x - enemy.x, player.z - enemy.z);
            const zone = RPG_DATA.enemyZones.find(value => value.id === enemy.zoneId);
            const insideZone = zone && Math.hypot(player.x - zone.x, player.z - zone.z) <= (Number(zone.radius) || 44);
            if (insideZone && distance < bestDistance) { bestDistance = distance; target = player; }
        }
        let moved = false;
        if (target && bestDistance > 3.2) {
            const pursuitSpeed = (5.8 + enemy.level * 0.022) * (enemy.boss ? 1.18 : 1);
            const scaledStep = Math.min(bestDistance - 2.8, pursuitSpeed * elapsed);
            const next = clampEnemyToZone(enemy, enemy.x + (target.x - enemy.x) / bestDistance * scaledStep, enemy.z + (target.z - enemy.z) / bestDistance * scaledStep);
            moved = Math.hypot(next.x - enemy.x, next.z - enemy.z) > 0.01;
            enemy.x = next.x; enemy.z = next.z;
        } else if (target && now >= enemy.nextAttackAt) {
            enemy.nextAttackAt = now + 1800;
            damagePlayer(target, (1.4 + enemy.level * 0.025) * (enemy.boss ? 1.65 : 1), null, enemy.name, `${enemy.name} saldırdı.`);
        } else if (!target) {
            const homeDistance = Math.hypot(enemy.spawnX - enemy.x, enemy.spawnZ - enemy.z);
            if (homeDistance > 1) {
                const step = Math.min(homeDistance, 1.35 * elapsed);
                const next = clampEnemyToZone(enemy, enemy.x + (enemy.spawnX - enemy.x) / homeDistance * step, enemy.z + (enemy.spawnZ - enemy.z) / homeDistance * step);
                moved = Math.hypot(next.x - enemy.x, next.z - enemy.z) > 0.01;
                enemy.x = next.x; enemy.z = next.z;
            }
        }
        if (moved) broadcastHostileDonkey(enemy);
    }
}, 250);

// İhtiyaç azalması ve hasar kesildikten sonra sağlık yenilenmesi (2 sn'de bir).
setInterval(() => {
    const now = Date.now();
    for (const p of players.values()) {
        if (!p.inGame || !p.alive) continue;
        const armor = getArmorItem(p.progress);
        const regenerating = p.health < getMaxHealth(p) && now - (p.lastDamageAt || 0) >= 5000 && p.hunger > 0 && p.thirst > 0;
        const needDrain = regenerating ? 0.06 : 0.03;
        p.hunger = clampNeed(p.hunger - needDrain * (armor ? Number(armor.hungerDrainMultiplier) || 1 : 1));
        p.thirst = clampNeed(p.thirst - (regenerating ? 0.08 : 0.04) * (armor ? Number(armor.thirstDrainMultiplier) || 1 : 1));
        if (regenerating) p.health = Math.min(getMaxHealth(p), p.health + 0.5);
        if (p.hunger <= 0 || p.thirst <= 0) {
            p.health = Math.max(0, p.health - 0.1);
            p.lastDamageAt = now;
            if (p.health <= 0) {
                p.alive = false;
                sendTo(p, {
                    type: "needs",
                    health: 0,
                    armor: p.armor,
                    hunger: p.hunger,
                    thirst: p.thirst,
                    alive: false
                });
                broadcast({ type: "player_death", id: p.id, reason: "Açlık/susuzluk canını tüketti.", killerName: null });
                broadcastPlayers();
                continue;
            }
        }
        sendNeeds(p);
    }
}, 2000);
// Elma yenilenmesi
setInterval(() => {
    for (const [treeId, count] of apples.entries()) {
        if (count < APPLE_MAX) {
            apples.set(treeId, count + 1);
            broadcast({ type: "apple_update", treeId, apples: count + 1 });
        }
    }
}, APPLE_RESPAWN_MS);

// Havuç yenilenmesi
setInterval(() => {
    const now = Date.now();
    for (const [carrotId, carrot] of carrots.entries()) {
        if (!carrot.available && carrot.respawnAt && now >= carrot.respawnAt) {
            carrot.available = true;
            carrot.respawnAt = 0;
            broadcast({ type: "carrot_update", carrotId, available: true });
        }
    }
}, 5000);

// Sohbet 10 dakikada bir temizlenir
setInterval(() => {
    chatHistory = [];
    roomChatHistories.clear();
    broadcast({ type: "chat_reset" });
}, CHAT_RESET_MS);

// Kopuk bağlantı temizliği
setInterval(() => {
    for (const p of players.values()) {
        if (p.ws.readyState !== WebSocket.OPEN && p.ws.readyState !== WebSocket.CONNECTING) {
            leaveGame(p);
            players.delete(p.id);
        }
    }
}, 30000);

// ============================================================
// ONLINE FUTBOL MODULU (games/futbol)
// ============================================================

// Futbol oyunu ESM modulu; kok sunucu CommonJS oldugu icin dinamik yuklenir.
(async () => {
    try {
        const mod = await import(pathToFileURL(FUTBOL_ENTRY).href);
        futbol = mod.createFootball({ mountPath: "/games/futbol" });
        console.log("Online Futbol modulu yuklendi: /games/futbol");
    } catch (err) {
        console.error("Online Futbol modulu yuklenemedi:", err && err.message ? err.message : err);
    }
})();

// ============================================================
// SERVER
// ============================================================

server.listen(PORT, () => {
    console.log("");
    console.log("==========================================");
    console.log("       ESEKGAMES SERVER BAŞLADI");
    console.log("==========================================");
    console.log(`Port: ${PORT}`);
    console.log(`Ana site: /`);
    console.log(`Simulator: /games/eseksimulator`);
    console.log(`Online Futbol: /games/futbol`);
    console.log(`WebSocket: aktif`);
    console.log("==========================================");
    console.log("");
});
