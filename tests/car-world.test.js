"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const WebSocket = require("ws");
const { createCarWorld } = require("../games/arabaoyunu/server");

function nextMessage(ws, predicate, timeoutMs = 2500) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            ws.off("message", onMessage);
            reject(new Error("Timed out waiting for multiplayer message"));
        }, timeoutMs);
        function onMessage(raw) {
            let message;
            try { message = JSON.parse(String(raw)); } catch (_) { return; }
            if (!predicate(message)) return;
            clearTimeout(timer);
            ws.off("message", onMessage);
            resolve(message);
        }
        ws.on("message", onMessage);
    });
}

function openClient(url) {
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(url);
        ws.once("open", () => resolve(ws));
        ws.once("error", reject);
    });
}

test("two drivers join the same world and receive each other's car poses", async (t) => {
    const world = createCarWorld();
    const server = http.createServer();
    server.on("upgrade", (req, socket, head) => world.handleUpgrade(req, socket, head));
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = `ws://127.0.0.1:${server.address().port}/games/arabaoyunu/ws`;
    const sockets = [];
    t.after(async () => {
        for (const ws of sockets) {
            try { ws.terminate(); } catch (_) {}
        }
        world.close();
        await new Promise((resolve) => server.close(resolve));
    });

    const a = await openClient(url); sockets.push(a);
    const welcomeAWait = nextMessage(a, (m) => m.t === "welcome");
    a.send(JSON.stringify({ t: "join", name: "Mustafa", color: 0x1f6fd8 }));
    const welcomeA = await welcomeAWait;
    assert.equal(welcomeA.players.length, 0);
    assert.equal(welcomeA.spawnSlot, 0);
    assert.deepEqual(welcomeA.spawn, { x: 142.5, y: 0, z: 142.5, yaw: 0 });

    const b = await openClient(url); sockets.push(b);
    const welcomeBWait = nextMessage(b, (m) => m.t === "welcome");
    const joinAWait = nextMessage(a, (m) => m.t === "join");
    b.send(JSON.stringify({ t: "join", name: "Sürücü 2", color: 0xd81f2a }));
    const [welcomeB, joinedOnA] = await Promise.all([welcomeBWait, joinAWait]);
    assert.equal(welcomeB.players.length, 1);
    assert.equal(welcomeB.players[0].id, welcomeA.id);
    assert.equal(welcomeB.spawnSlot, 1);
    assert.notDeepEqual(welcomeB.spawn, welcomeA.spawn);
    assert.equal(joinedOnA.player.id, welcomeB.id);

    const poseOnBWait = nextMessage(b, (m) => m.t === "pose" && m.p.id === welcomeA.id);
    a.send(JSON.stringify({ t: "pose", p: { x: 12.5, y: 0, z: -8, yaw: 1.2, speed: 22, steer: 0.3 } }));
    const poseOnB = await poseOnBWait;
    assert.equal(poseOnB.p.x, 12.5);
    assert.equal(poseOnB.p.z, -8);
    assert.equal(poseOnB.p.yaw, 1.2);
    assert.equal(world.playerCount(), 2);
});

test("server rejects distant hits and relays an in-range car impact once", async (t) => {
    const world = createCarWorld();
    const server = http.createServer();
    server.on("upgrade", (req, socket, head) => world.handleUpgrade(req, socket, head));
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = `ws://127.0.0.1:${server.address().port}/games/arabaoyunu/ws`;
    const sockets = [];
    t.after(async () => {
        for (const ws of sockets) {
            try { ws.terminate(); } catch (_) {}
        }
        world.close();
        await new Promise((resolve) => server.close(resolve));
    });

    const a = await openClient(url); sockets.push(a);
    const welcomeAWait = nextMessage(a, (m) => m.t === "welcome");
    a.send(JSON.stringify({ t: "join", name: "A" }));
    const welcomeA = await welcomeAWait;
    const b = await openClient(url); sockets.push(b);
    const welcomeBWait = nextMessage(b, (m) => m.t === "welcome");
    const joinedAWait = nextMessage(a, (m) => m.t === "join");
    b.send(JSON.stringify({ t: "join", name: "B" }));
    const [welcomeB] = await Promise.all([welcomeBWait, joinedAWait]);

    let impactReceived = false;
    const watchImpact = (raw) => {
        try { if (JSON.parse(String(raw)).t === "impact") impactReceived = true; } catch (_) {}
    };
    b.on("message", watchImpact);
    const aSeesFarPose = nextMessage(a, (m) => m.t === "pose" && m.p.id === welcomeB.id);
    a.send(JSON.stringify({ t: "pose", p: { x: 10, y: 0, z: 10, yaw: 0, speed: 8, steer: 0 } }));
    const bSeesFarPose = nextMessage(b, (m) => m.t === "pose" && m.p.id === welcomeA.id);
    b.send(JSON.stringify({ t: "pose", p: { x: 30, y: 0, z: 30, yaw: 0, speed: 0, steer: 0 } }));
    await Promise.all([aSeesFarPose, bSeesFarPose]);
    a.send(JSON.stringify({ t: "hit", target: welcomeB.id, dx: -0.5, dz: 0, dvx: -4, dvz: 0 }));
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.equal(impactReceived, false, "the server must reject hits outside the collision reach");

    const aSeesNearPose = nextMessage(a, (m) => m.t === "pose" && m.p.id === welcomeB.id && m.p.x === 12);
    b.send(JSON.stringify({ t: "pose", p: { x: 12, y: 0, z: 10, yaw: 0, speed: 0, steer: 0 } }));
    await aSeesNearPose;
    const impactWait = nextMessage(b, (m) => m.t === "impact");
    a.send(JSON.stringify({ t: "hit", target: welcomeB.id, dx: -0.4, dz: 0.1, dvx: -5, dvz: 2 }));
    const impact = await impactWait;
    b.off("message", watchImpact);
    assert.equal(impact.from, welcomeA.id);
    assert.deepEqual([impact.dx, impact.dz, impact.dvx, impact.dvz], [-0.4, 0.1, -5, 2]);
    let reverseImpactReceived = false;
    const watchReverse = (raw) => {
        try { if (JSON.parse(String(raw)).t === "impact") reverseImpactReceived = true; } catch (_) {}
    };
    a.on("message", watchReverse);
    b.send(JSON.stringify({ t: "hit", target: welcomeA.id, dx: 0.4, dz: -0.1, dvx: 5, dvz: -2 }));
    await new Promise((resolve) => setTimeout(resolve, 120));
    a.off("message", watchReverse);
    assert.equal(reverseImpactReceived, false, "reciprocal client detection must not duplicate the same contact");
});

test("oriented car boxes collide front-to-front and side-to-side, but not at a distance", async () => {
    const { orientedCarContact } = await import("../games/arabaoyunu/car-collision.mjs");
    const front = orientedCarContact({ x: 0, z: 0, yaw: 0 }, { x: 0, z: 4.5, yaw: Math.PI });
    assert.ok(front && front.depth > 0, "front bumpers should overlap at a head-on contact");
    const side = orientedCarContact({ x: 0, z: 0, yaw: 0 }, { x: 2, z: 0, yaw: 0 });
    assert.ok(side && side.depth > 0, "the full body width should collide from the side");
    assert.equal(orientedCarContact({ x: 0, z: 0, yaw: 0 }, { x: 5, z: 0, yaw: 0 }), null);
});
