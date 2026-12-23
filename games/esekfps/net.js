/* Eşek Arena FPS - istemci ağ katmanı, lobi arayüzü, uzak oyuncular, kalite kontrolü */
(function () {
    "use strict";

    const $ = (id) => document.getElementById(id);
    const WS_URL = (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/games/esekfps/ws";
    // Sunucu olmayan statik kopyalarda (GitHub Pages, Netlify, Vercel) sadece tek kişilik bot modu açılır.
    const LOCAL_HOST = /(^|\.)(github\.io|pages\.dev|netlify\.app|vercel\.app)$/.test(location.hostname);
    const SOLO_BOTS = 5;
    const SHEETS = ["menu", "servers", "create", "loading", "pause", "settings", "result"];

    let ws = null;
    let wsReady = false;
    let stateTimer = 0;
    let banner = null;
    let resultUntil = 0;
    let chatting = false;
    let autoEnterTimer = 0;
    let hadLock = false;
    let outbox = [];
    let reconnectTimer = 0;
    let attempts = 0;
    let connecting = false;
    let connectStart = 0;
    let pingTimer = 0;
    let solo = { ended: false };

    const S = {
        local: false,
        me: null,
        lobby: null,
        list: [],
        remotes: new Map(),
        chat: [],
        joined: false,
        result: false,
        pending: null,
        ping: 0,
        inGame: false,
        ctrl: "pc",
        quality: "auto",
        cfg: { max: 2, mode: "time", limit: 5 }
    };

    const ARENA = () => window.ARENA;

    function escapeHtml(s) {
        return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    /* ---------- ekran yönetimi ---------- */

    function sheet(id) {
        for (const k of SHEETS) {
            const el = $(k);
            if (el) el.hidden = k !== id;
        }
    }

    function toast(txt) {
        const el = $("feed");
        if (!el) return;
        const d = document.createElement("div");
        d.textContent = txt;
        el.appendChild(d);
        setTimeout(() => d.remove(), 5000);
        while (el.children.length > 5) el.firstElementChild.remove();
    }

    function setBanner(title, ms, note) {
        banner = title ? { title, until: ms > 0 ? performance.now() + ms : 0, note: note || "" } : null;
        const el = $("banner");
        if (!el) return;
        el.hidden = !banner;
        if (banner) el.innerHTML = "<span>" + escapeHtml(title) + "</span><small></small>";
    }

    function updateBanner() {
        if (!banner) return;
        const el = $("banner");
        const sm = el.querySelector("small");
        if (!banner.until) {
            if (sm) sm.textContent = banner.note;
            return;
        }
        const left = Math.max(0, Math.ceil((banner.until - performance.now()) / 1000));
        if (sm) sm.textContent = (banner.note ? banner.note + " • " : "") + left + " saniye";
        if (left <= 0) setBanner(null);
    }

    /* ---------- bağlantı ---------- */

    function send(msg) {
        if (ws && ws.readyState === 1) {
            try {
                ws.send(JSON.stringify(msg));
            } catch (e) {}
            return;
        }
        // Bağlantı henüz kurulmadıysa isteği kaybetme: açılınca sırayla gönder.
        if (ws && ws.readyState === 0) {
            outbox.push(msg);
            if (outbox.length > 24) outbox.shift();
        }
    }

    function accountSession() {
        try {
            const account = JSON.parse(localStorage.getItem("esekAuth") || "null");
            return account && typeof account === "object" ? account : null;
        } catch (e) {
            return null;
        }
    }

    function updateIdentity() {
        const el = $("identityLine");
        if (!el) return;
        const account = accountSession();
        if (account && account.token && account.username) {
            el.textContent = String(account.username).slice(0, 20);
            el.hidden = false;
        } else {
            el.textContent = "";
            el.hidden = true;
        }
    }

    function accountToken() {
        const account = accountSession();
        return account && typeof account.token === "string" ? account.token : "";
    }

    function wantOnline() {
        return !!(($("servers") && !$("servers").hidden) || ($("loading") && !$("loading").hidden) || ($("create") && !$("create").hidden));
    }

    function scheduleReconnect() {
        clearTimeout(reconnectTimer);
        if (!wantOnline()) return;
        reconnectTimer = setTimeout(connect, Math.min(8000, 1200 * Math.max(1, attempts)));
    }

    function startPing() {
        clearInterval(pingTimer);
        pingTimer = setInterval(function () {
            send({ t: "ping", c: performance.now() });
        }, 4000);
        send({ t: "ping", c: performance.now() });
    }

    function connect() {
        if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
        clearTimeout(reconnectTimer);
        connecting = true;
        attempts++;
        connectStart = performance.now();
        try {
            ws = new WebSocket(WS_URL);
        } catch (e) {
            wsReady = false;
            connecting = false;
            renderList();
            scheduleReconnect();
            return;
        }
        ws.onopen = function () {
            wsReady = true;
            connecting = false;
            attempts = 0;
            send({ t: "browse" });
            const q = outbox;
            outbox = [];
            for (const m of q) send(m);
            // sunucu uyurken verilen "hizli mac / katil / kur" istegi baglanti gelince gonderilir
            if (S.pending && !S.joined) send(S.pending);
            startPing();
            renderList();
        };
        ws.onmessage = function (ev) {
            let m;
            try {
                m = JSON.parse(ev.data);
            } catch (e) {
                return;
            }
            handle(m);
        };
        ws.onclose = function () {
            wsReady = false;
            connecting = false;
            outbox = [];
            clearInterval(pingTimer);
            if (S.joined) {
                leaveLobby(false);
                toast("Sunucu bağlantısı koptu");
            } else if (S.pending && $("loading") && !$("loading").hidden) {
                $("loadTxt").textContent = "Sunucu uyanıyor, tekrar deneniyor… (ücretsiz sunucu ilk açılışta 30-60 sn sürebilir)";
            }
            renderList();
            scheduleReconnect();
        };
        ws.onerror = function () {
            wsReady = false;
            renderList();
        };
    }

    // Kullanici dokunusuyla (hizli mac / katil / kur): istegi sakla, baglan, gonder
    function requestJoin(msg, txt) {
        msg.token = accountToken();
        S.pending = msg;
        tryFullscreenMobile();
        showLoading(txt);
        $("loadTxt").textContent = txt;
        clearTimeout(autoEnterTimer);
        if (ws && ws.readyState === 1) send(msg);
        else connect();
    }

    function quickPlay() {
        requestJoin({ t: "quick" }, "Rakip aranıyor…");
    }

    function tryFullscreenMobile() {
        if (S.ctrl !== "mobile") return;
        try {
            const el = document.documentElement;
            if (!document.fullscreenElement && el.requestFullscreen) {
                const pr = el.requestFullscreen();
                if (pr && pr.catch) pr.catch(function () {});
            }
            if (screen.orientation && screen.orientation.lock) {
                const pr2 = screen.orientation.lock("landscape");
                if (pr2 && pr2.catch) pr2.catch(function () {});
            }
        } catch (e) {}
    }

    /* ---------- gelen mesajlar ---------- */

    function stamp(l) {
        // kalan sureyi bu cihazin saatine cevir (cihaz saati sunucudan farkli olabilir)
        if (l) l.endsAtLocal = l.left > 0 ? Date.now() + l.left : 0;
        return l;
    }

    function handle(m) {
        switch (m.t) {
            case "pong": {
                S.ping = Math.max(1, Math.round(performance.now() - (Number(m.c) || performance.now())));
                const pe = $("srvPing");
                if (pe) pe.textContent = "Bağlı • Ping: " + S.ping + " ms • Açık lobi: " + S.list.length;
                break;
            }
            case "lobbies":
                S.list = Array.isArray(m.list) ? m.list : [];
                if (!$("servers").hidden) renderList();
                break;
            case "joined":
                S.me = m.you;
                S.lobby = stamp(m.lobby);
                S.joined = true;
                S.pending = null;
                showLoading();
                break;
            case "lobby":
                S.lobby = stamp(m.lobby);
                renderScoreboard();
                renderMatchbar();
                renderPauseInfo();
                if (S.result) updateResultSub();
                if (S.lobby.state === "waiting" && S.joined) {
                    hideResult();
                    setBanner("RAKİP BEKLENİYOR", 0, "Lobi " + S.lobby.count + "/" + S.lobby.max + " • 2. oyuncu gelince başlar");
                }
                break;
            case "count":
                hideResult();
                setBanner("OYUN BAŞLIYOR", (m.secs || 10) * 1000, "Oyun 10 saniye sonra başlayacak");
                break;
            case "start":
                hideResult();
                if (S.lobby && m.left > 0) S.lobby.endsAtLocal = Date.now() + m.left;
                setBanner("MAÇ BAŞLADI", 2200, S.ctrl === "pc" && !document.pointerLockElement ? "Başlamak için ekrana tıkla" : "");
                ARENA().respawnPlayer(); // her tur başında can/cephane tam
                ARENA().P.shield = 0; // maç başında rakip isabeti hemen hasar versin
                renderMatchbar();
                break;
            case "snap":
                syncRemotes(m.d || []);
                S.scores = m.s || [];
                renderScoreboard();
                break;
            case "dmg":
                ARENA().damagePlayer(m.amount, { x: m.x, z: m.z }, m.name);
                break;
            case "kill":
                toast((m.hs ? "★ " : "") + escapeHtml(m.killer) + " → " + escapeHtml(m.victim));
                break;
            case "respawn":
                ARENA().respawnPlayer();
                break;
            case "end":
                showResult(m);
                setBanner(null);
                break;
            case "chat":
                if (m.history) {
                    S.chat = m.history.map((c) => ({ id: c.id, name: c.name, text: c.text }));
                    renderChat();
                } else {
                    S.chat.push({ id: m.id, name: m.name, text: m.text });
                    while (S.chat.length > 40) S.chat.shift();
                    renderChat();
                    if ($("pause").hidden) toast(m.name + ": " + m.text);
                }
                break;
            case "err":
                S.pending = null;
                toast(m.msg || "Hata");
                if (!S.joined) {
                    $("loadTxt").textContent = m.msg || "Bağlanılamadı";
                }
                break;
            default:
                break;
        }
    }

    /* ---------- uzak oyuncular ---------- */

    function syncRemotes(rows) {
        const A = ARENA();
        const seen = new Set();
        for (const row of rows) {
            const id = row[0], x = row[1], y = row[2], z = row[3], yaw = row[4], dead = !!row[6];
            const wp = row[7] || "r", anim = Number(row[8]) || 0;
            if (id === S.me) continue;
            seen.add(id);
            let r = S.remotes.get(id);
            if (!r) {
                r = A.donkey(S.remotes.size);
                r.g.traverse(function (o) {
                    delete o.userData.bot;
                    o.userData.remote = r;
                });
                r.id = id;
                r.dead = false;
                r.ph = 0;
                r.t = { x: x, y: y, z: z, yaw: yaw };
                r.g.position.set(x, y, z);
                S.remotes.set(id, r);
                A.remotes.push(r);
            }
            r.t.x = x;
            r.t.y = y;
            r.t.z = z;
            r.t.yaw = yaw;
            r.weapon = wp === "p" ? "pistol" : wp === "k" ? "knife" : "rifle";
            r.anim = {
                move: !!(anim & 1), sprint: !!(anim & 2), crouch: !!(anim & 4), slide: !!(anim & 8),
                air: !!(anim & 16), fire: !!(anim & 32), reload: !!(anim & 64), inspect: !!(anim & 128), flight: !!(anim & 256)
            };
            if (dead !== r.dead) {
                r.dead = dead;
                r.g.visible = !dead;
            }
        }
        for (const pair of [...S.remotes]) {
            const id = pair[0], r = pair[1];
            if (seen.has(id)) continue;
            A.S.remove(r.g);
            const i = A.remotes.indexOf(r);
            if (i >= 0) A.remotes.splice(i, 1);
            S.remotes.delete(id);
        }
    }

    /* ---------- HUD ---------- */

    let lastWsel = "";

    function renderWeapons() {
        const cur = ARENA().cur;
        const id = cur ? cur.id : "rifle";
        lastWsel = id;
        for (const b of document.querySelectorAll("#wsel [data-w]")) {
            b.classList.toggle("on", b.dataset.w === id);
        }
    }

    function meRow() {
        if (!S.lobby) return null;
        return (S.lobby.players || []).find((p) => p.id === S.me) || null;
    }

    function renderMatchbar() {
        const l = S.lobby;
        const bar = $("matchbar");
        if (!l || !S.inGame) {
            if (bar) bar.hidden = true;
            return;
        }
        bar.hidden = false;
        $("mbMode").textContent = l.mode === "time" ? "SÜRE " + l.limit + " dk" : "KİLL " + l.limit;
        const me = meRow();
        $("mbScore").innerHTML = "Kill: <b>" + (me ? me.kills : 0) + "</b>";
        updateTimer();
    }

    function updateTimer() {
        const l = S.lobby;
        if (!l || !S.inGame) return;
        const el = $("mbTimer");
        if (l.state === "playing" && l.mode === "time" && (l.endsAtLocal || l.endsAt)) {
            const left = Math.max(0, Math.ceil(((l.endsAtLocal || l.endsAt) - Date.now()) / 1000));
            const mm = String(Math.floor(left / 60)).padStart(2, "0");
            const ss = String(left % 60).padStart(2, "0");
            el.textContent = mm + ":" + ss;
        } else if (l.state === "playing" && l.mode === "kill") {
            el.textContent = "İLK " + l.limit + " KİLL";
        } else if (l.state === "countdown") {
            el.textContent = "BAŞLIYOR";
        } else {
            el.textContent = "BEKLİYOR";
        }
    }

    function renderScoreboard() {
        const l = S.lobby;
        const sb = $("sb");
        if (!l || !S.inGame) {
            if (sb) sb.hidden = true;
            return;
        }
        sb.hidden = false;
        const full = l.count >= l.max;
        const me = meRow();
        const rows = (l.players || [])
            .slice()
            .sort((a, b) => b.kills - a.kills)
            .map(
                (p) =>
                    '<div class="prow' +
                    (p.id === S.me ? " me" : "") +
                    '"><span>' +
                    escapeHtml(p.name) +
                    "</span><span>" +
                    p.kills +
                    "/" +
                    p.deaths +
                    "</span></div>"
            )
            .join("");
        sb.innerHTML =
            '<div class="sbh"><span>' +
            escapeHtml(l.name) +
            "</span><span>" +
            l.count +
            "/" +
            l.max +
            "</span></div>" +
            rows +
            '<div class="sbnote">' +
            (S.local ? "Solo mod • " + SOLO_BOTS + " bot" : full ? "Lobi DOLU" : "Yer var: " + (l.max - l.count)) +
            " • " +
            (l.state === "playing" ? "Oynanıyor" : l.state === "countdown" ? "Başlıyor" : l.state === "ended" ? "Bitti" : "Bekleniyor") +
            (me && me.dead ? " • Öldün" : "") +
            "</div>";
    }

    function renderPauseInfo() {
        const l = S.lobby;
        const el = $("pauseInfo");
        if (!el) return;
        if (!l) {
            el.textContent = "Lobide değilsin.";
            return;
        }
        const mode = l.mode === "time" ? "Süre " + l.limit + " dk" : "Kill " + l.limit;
        el.textContent = "Lobi: " + l.name + " • " + l.count + "/" + l.max + " kişi • " + mode + (l.count >= l.max ? " • DOLU" : "");
    }

    /* ---------- sohbet ---------- */

    function renderChat() {
        const log = $("chatLog");
        if (!log) return;
        if (!S.chat.length) {
            log.innerHTML = '<div class="chatempty">Henüz mesaj yok. İlk mesajı sen yaz.</div>';
            return;
        }
        log.innerHTML = S.chat
            .map(
                (c) =>
                    '<div class="cmsg' +
                    (c.id === S.me ? " me" : "") +
                    '"><b>' +
                    escapeHtml(c.name) +
                    ":</b> " +
                    escapeHtml(c.text) +
                    "</div>"
            )
            .join("");
        log.scrollTop = log.scrollHeight;
    }

    function openChat() {
        if (!S.joined || !S.inGame || chatting) return;
        chatting = true;
        $("chat").classList.add("active");
        if (S.ctrl !== "mobile") {
            // kilit açılınca oyun döngüsü durmasın; fare kilidi olmadan da güncellensin
            ARENA().touchActive = true;
            if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
            setTimeout(function () {
                $("chatInput").focus();
            }, 30);
        } else {
            $("chatInput").focus();
        }
    }

    function closeChat(relock) {
        if (!chatting) return;
        chatting = false;
        $("chat").classList.remove("active");
        try {
            $("chatInput").blur();
        } catch (e) {}
        if (S.ctrl === "mobile") {
            ARENA().touchActive = true;
            return;
        }
        ARENA().touchActive = false;
        if (relock) {
            ARENA().startLock();
            // kilit alınamazsa oyun donmasın: kontrolsüz güncelleme açık kalsın
            setTimeout(function () {
                if (!document.pointerLockElement && S.inGame) ARENA().touchActive = true;
            }, 350);
        }
    }

    function sendChat() {
        const inp = $("chatInput");
        if (!inp) return;
        const text = (inp.value || "").trim();
        if (!text) return;
        // Gizli admin komutu: sadece yerel, kimseye gönderilmez
        if (text === "/adminmodpro31ucmamod") {
            if (window.ARENA && typeof window.ARENA.enableFlight === "function") window.ARENA.enableFlight();
            toast("uçma modu açıldı");
            inp.value = "";
            closeChat(S.ctrl !== "mobile");
            return;
        }
        if (!S.joined) {
            toast("Sohbet için bir lobide olmalısın");
            return;
        }
        send({ t: "chat", text: text });
        inp.value = "";
        closeChat(S.ctrl !== "mobile");
    }

    function readyInfo() {
        const l = S.lobby;
        if (!l || !l.players) return "";
        const n = l.players.filter((p) => p.ready).length;
        return n + "/" + l.players.length + " hazır";
    }

    function updateResultSub() {
        const left = Math.max(0, Math.ceil((resultUntil - performance.now()) / 1000));
        $("resultSub").textContent = "Yeni maç " + left + " sn sonra • " + readyInfo() + " (herkes hazırsa hemen başlar)";
    }

    function showResult(m) {
        const el = $("result");
        if (!el) return;
        S.result = true;
        const rk = m.ranking || [];
        const mine = rk.find((p) => p.id === S.me);
        const winner = rk.find((p) => p.id === m.winnerId);
        const won = !!(m.winnerId && m.winnerId === S.me);
        el.classList.toggle("win", won);
        el.classList.toggle("tie", !!m.tie);
        $("resultKicker").textContent =
            m.reason === "time" ? "SÜRE DOLDU" : m.reason === "kill" ? "KİLL SINIRINA ULAŞILDI" : "RAKİPLER AYRILDI";
        $("resultTitle").textContent = m.tie ? "BERABERE" : won ? "KAZANDIN!" : winner ? winner.name + " KAZANDI" : "MAÇ BİTTİ";

        // kursu: 2. - 1. - 3.
        const medals = ["🥇", "🥈", "🥉"];
        const order = [1, 0, 2];
        $("resultPodium").innerHTML = order
            .filter((i) => rk[i])
            .map(function (i) {
                const p = rk[i];
                return (
                    '<div class="pod p' + (i + 1) + '"><i>' + medals[i] + "</i><b>" + escapeHtml(p.name) + "</b><span>" + p.kills + " kill</span></div>"
                );
            })
            .join("");

        $("resultList").innerHTML =
            rk
                .slice(0, 10)
                .map(function (p, i) {
                    return (
                        '<div class="rank' + (p.id === S.me ? " me" : "") + '"><span class="no">' + (i + 1) + '.</span><span class="nm2">' +
                        escapeHtml(p.name) + '</span><span class="st">' + p.kills + " K / " + p.deaths + " Ö" +
                        (p.hs ? " • " + p.hs + " ★" : "") + "</span></div>"
                    );
                })
                .join("") || '<p class="hint">Bu maçta oyuncu yoktu.</p>';

        if (mine) {
            const kd = mine.deaths ? (mine.kills / mine.deaths).toFixed(2) : String(mine.kills);
            $("resultMine").textContent =
                "Senin maçın: " + mine.kills + " kill • " + mine.deaths + " ölüm • K/D " + kd + " • en iyi seri " + mine.streak + " • headshot " + mine.hs;
        } else {
            $("resultMine").textContent = "";
        }

        const rb = $("resultReady");
        rb.disabled = false;
        rb.textContent = "HAZIRIM";
        resultUntil = performance.now() + (m.restartIn || 15) * 1000;
        updateResultSub();
        el.hidden = false;

        // oyun girdisini kapat: PC'de fare kilidi serbest (butonlara tiklanabilsin), mobilde dokunmatik kontroller gizli
        ARENA().setFire(false);
        if (S.ctrl === "mobile") {
            ARENA().touchActive = false;
            $("touch").hidden = true;
        } else if (document.pointerLockElement && document.exitPointerLock) {
            document.exitPointerLock();
        }
    }

    function hideResult() {
        const el = $("result");
        const was = S.result;
        S.result = false;
        if (el) el.hidden = true;
        resultUntil = 0;
        if (!was || !S.inGame) return;
        if (S.ctrl === "mobile") {
            if (!chatting && $("pause").hidden && $("settings").hidden) {
                ARENA().touchActive = true;
                $("touch").hidden = false;
            }
        } else if (!document.pointerLockElement) {
            setBanner("BAŞLAMAK İÇİN TIKLA", 0, "Fareyi kilitlemek için ekrana tıkla");
        }
    }

    /* ---------- TEK KİŞİLİK BOT MODU (sunucusuz) ---------- */

    function openSoloSetup() {
        S.cfg.max = 1;
        S.cfg.mode = "time";
        $("limInput").value = 5;
        $("pVal").textContent = "1";
        $("soloModeBadge").hidden = false;
        $("pMinus").disabled = true;
        $("pPlus").disabled = true;
        const hint = $("createHint");
        if (hint) hint.textContent = "Tek başına oynayacaksın. Arenaya " + SOLO_BOTS + " kızgın eşek bot çıkar. Bitiş koşulunu seç.";
        const nameField = $("lbName") && $("lbName").closest(".field");
        if (nameField) nameField.hidden = true;
        const title = document.querySelector("#create h2");
        if (title) title.textContent = "Tek Kişilik Mod";
        const go = $("createGo");
        if (go) go.textContent = "BAŞLA";
        sheet("create");
        renderMode();
    }

    function startLocalSolo(name, mode, limit) {
        const A = ARENA();
        const acc = accountSession();
        const meName = (acc && acc.username ? String(acc.username) : "Esek Komando").slice(0, 16);
        S.local = true;
        S.pending = null;
        S.me = "me";
        S.joined = true;
        S.result = false;
        S.chat = [];
        solo.ended = false;
        const now = Date.now();
        S.lobby = {
            id: "solo",
            name: name || "Tek Başına",
            max: 1,
            count: 1,
            mode: mode,
            limit: limit,
            state: "playing",
            endsAtLocal: mode === "time" ? now + limit * 60000 : 0,
            players: [{ id: "me", name: meName, kills: 0, deaths: 0, ready: true, dead: false }]
        };
        tryFullscreenMobile();
        S.inGame = true;
        enterArena();
        A.netMode = false;
        A.resetSoloStats();
        A.spawnBots(SOLO_BOTS);
        A.respawnPlayer();
        S.lobby.players[0].kills = 0;
        S.lobby.players[0].deaths = 0;
        $("chat").hidden = true;
        renderMatchbar();
        renderScoreboard();
        setBanner("MAÇ BAŞLADI", 2200, "Kızgın eşekleri avla");
    }

    function endLocalSolo(reason) {
        const me = S.lobby.players[0];
        solo.ended = true;
        ARENA().setFire(false);
        showResult({
            reason: reason,
            winnerId: "me",
            tie: false,
            restartIn: 15,
            ranking: [{ id: "me", name: me.name, kills: me.kills, deaths: me.deaths, streak: 0, hs: 0 }]
        });
        setBanner(null);
    }

    function restartLocalSolo() {
        const A = ARENA();
        const l = S.lobby;
        if (!l) return;
        solo.ended = false;
        hideResult();
        A.resetSoloStats();
        l.players[0].kills = 0;
        l.players[0].deaths = 0;
        l.state = "playing";
        l.endsAtLocal = l.mode === "time" ? Date.now() + l.limit * 60000 : 0;
        A.spawnBots(SOLO_BOTS);
        A.respawnPlayer();
        A.netMode = false;
        renderMatchbar();
        renderScoreboard();
        setBanner("MAÇ BAŞLADI", 2200, "Kızgın eşekleri avla");
        A.startLock();
    }

    function localSoloTick() {
        if (!S.local || !S.joined || !S.inGame || !S.lobby) return;
        const A = ARENA();
        const me = S.lobby.players[0];
        me.kills = A.soloKills();
        me.deaths = A.soloDeaths();
        if (!S.result && solo.ended) {
            restartLocalSolo();
            return;
        }
        if (S.result) return;
        if (S.lobby.mode === "time" && S.lobby.endsAtLocal && Date.now() >= S.lobby.endsAtLocal) endLocalSolo("time");
        else if (S.lobby.mode === "kill" && me.kills >= S.lobby.limit) endLocalSolo("kill");
    }

    /* ---------- lobi listesi ---------- */

    function renderList() {
        const wrap = $("serverList");
        if (!wrap) return;
        const pe = $("srvPing");
        if (LOCAL_HOST) {
            if (pe) pe.textContent = "Çevrimiçi lobiler şu an kapalı";
            wrap.innerHTML = '<div class="lrow"><div><div class="nm">Çevrimiçi lobiler bakımda</div><div class="meta">Şimdilik tek kişilik bot modu açık. Menüden OYNA de.</div></div></div>';
            return;
        }
        if (!wsReady) {
            const waited = connecting ? Math.round((performance.now() - connectStart) / 1000) : 0;
            const msg = connecting
                ? "Sunucuya bağlanılıyor… " + waited + " sn"
                : "Bağlantı kurulamadı, yeniden deneniyor… (" + attempts + ")";
            const hint =
                attempts > 1 || waited > 4
                    ? "Ücretsiz sunucu uykudaysa ilk açılış 30-60 sn sürebilir."
                    : 'Ağ yoksa "tek başına" ile oynayabilirsin.';
            if (pe) pe.textContent = msg;
            wrap.innerHTML = '<div class="lrow"><div><div class="nm">' + msg + '</div><div class="meta">' + hint + "</div></div></div>";
            return;
        }
        if (pe && S.ping) pe.textContent = "Bağlı • Ping: " + S.ping + " ms • Açık lobi: " + S.list.length;
        else if (pe) pe.textContent = "Bağlı • Açık lobi: " + S.list.length;
        if (!S.list.length) {
            wrap.innerHTML = '<div class="lrow"><div><div class="nm">Açık lobi yok</div><div class="meta">İlk lobiyi sen kur.</div></div></div>';
            return;
        }
        wrap.innerHTML = S.list
            .map(function (l) {
                const full = l.count >= l.max;
                const st =
                    l.state === "playing"
                        ? '<span class="pill play">OYUNDA</span>'
                        : l.state === "ended" || l.state === "countdown"
                        ? '<span class="pill wait">BAŞLIYOR</span>'
                        : '<span class="pill wait">BEKLİYOR</span>';
                const mode = l.mode === "time" ? l.limit + " dk" : l.limit + " kill";
                return (
                    '<div class="lrow" data-join="' +
                    l.id +
                    '"' +
                    (full ? ' style="opacity:.55;cursor:not-allowed"' : "") +
                    '><div><div class="nm">' +
                    escapeHtml(l.name) +
                    '</div><div class="meta">' +
                    mode +
                    " • " +
                    l.count +
                    "/" +
                    l.max +
                    ' kişi</div></div><div class="sp">' +
                    (full ? '<span class="pill full">DOLU</span>' : st) +
                    "</div></div>"
                );
            })
            .join("");
        for (const row of wrap.querySelectorAll("[data-join]")) {
            row.onclick = function () {
                const lobby = S.list.find((x) => x.id === row.dataset.join);
                if (!lobby || lobby.count >= lobby.max) return;
                requestJoin({ t: "join", id: lobby.id }, "Lobiye bağlanılıyor…");
            };
        }
    }

    /* ---------- oyun akışı ---------- */

    function showLoading(txt) {
        sheet("loading");
        $("loadTxt").textContent = txt || "Oyun hazırlanıyor… Arenaya otomatik girilecek";
        clearTimeout(autoEnterTimer);
        autoEnterTimer = setTimeout(function () {
            if (S.joined && $("loading").hidden === false) enterArena();
        }, 900);
    }

    function enterArena() {
        const A = ARENA();
        if (!S.joined) return;
        clearTimeout(autoEnterTimer);
        hadLock = false;
        A.netMode = true;
        S.inGame = true;
        sheet(null);
        $("menu").hidden = true;
        $("hud").hidden = false;
        $("matchbar").hidden = false;
        $("sb").hidden = false;
        hideResult();
        A.Quality.apply(S.quality === "auto" ? "medium" : S.quality);
        $("chat").hidden = false;
        renderChat();
        if (typeof A.ensureAudio === "function") A.ensureAudio();
        if (typeof A.startGameMusic === "function") A.startGameMusic();
        if (S.ctrl === "mobile") {
            A.touchActive = true;
            $("touch").hidden = false;
        } else {
            A.touchActive = false;
            $("touch").hidden = true;
            A.startLock();
            setBanner("BAŞLAMAK İÇİN TIKLA", 0, "Fareyi kilitlemek için ekrana tıkla");
        }
        renderMatchbar();
        renderScoreboard();
        renderWeapons();
        if (!stateTimer) stateTimer = setInterval(pushState, 66);
    }

    function pushState() {
        if (!S.joined) return;
        const P = ARENA().P;
        const st = ARENA().netState ? ARENA().netState() : { w: "r", a: 0 };
        send({ t: "state", x: P.x, y: P.y, z: P.z, yaw: P.yaw, pitch: P.pitch, hp: P.hp, w: st.w, a: st.a });
    }

    function clearRemotes() {
        const A = ARENA();
        for (const r of S.remotes.values()) A.S.remove(r.g);
        S.remotes.clear();
        A.remotes.length = 0;
    }

    function leaveLobby(goServers) {
        const wasLocal = S.local;
        S.local = false;
        solo.ended = false;
        if (wasLocal) {
            const A = ARENA();
            if (A.clearBots) A.clearBots();
        }
        clearTimeout(autoEnterTimer);
        hadLock = false;
        S.pending = null;
        S.result = false;
        send({ t: "leave" });
        if (stateTimer) {
            clearInterval(stateTimer);
            stateTimer = 0;
        }
        clearRemotes();
        S.joined = false;
        S.inGame = false;
        S.lobby = null;
        S.me = null;
        S.chat = [];
        chatting = false;
        $("chat").classList.remove("active");
        $("chat").hidden = true;
        renderChat();
        if (typeof ARENA().startMenuMusic === "function") ARENA().startMenuMusic();
        ARENA().netMode = false;
        ARENA().touchActive = false;
        $("touch").hidden = true;
        setBanner(null);
        hideResult();
        $("hud").hidden = true;
        $("matchbar").hidden = true;
        $("sb").hidden = true;
        $("feed").innerHTML = "";
        if (wasLocal) {
            sheet("menu");
        } else if (goServers !== false) {
            sheet("servers");
            connect();
        } else {
            sheet("menu");
        }
    }

    function showPause() {
        renderPauseInfo();
        renderChat();
        sheet("pause");
    }

    function resumeGame() {
        if (S.ctrl === "mobile") {
            sheet(null);
            $("menu").hidden = true;
            $("hud").hidden = false;
            if (typeof ARENA().ensureAudio === "function") ARENA().ensureAudio();
            ARENA().touchActive = true;
            $("touch").hidden = false;
        } else {
            ARENA().startLock();
        }
    }

    function mobilePause() {
        if (!S.inGame) return;
        ARENA().touchActive = false;
        $("touch").hidden = true;
        showPause();
    }

    /* ---------- PC TUŞ ATAMA ARAYÜZÜ ---------- */
    const BIND_ACTIONS = [
        ["forward", "İleri"], ["back", "Geri"], ["left", "Sol"], ["right", "Sağ"],
        ["sprint", "Koş"], ["jump", "Zıpla"], ["crouch", "Eğil / Kay"], ["reload", "Şarjör"],
        ["inspect", "İncele"], ["weapon1", "M4A4"], ["weapon2", "Tabanca"], ["weapon3", "Bıçak"], ["chat", "Sohbet"]
    ];

    function keyLabel(code) {
        if (!code) return "—";
        const m = {
            Space: "BOŞLUK", ShiftLeft: "SOL SHIFT", ShiftRight: "SAĞ SHIFT", ControlLeft: "SOL CTRL",
            ControlRight: "SAĞ CTRL", AltLeft: "SOL ALT", AltRight: "SAĞ ALT", CapsLock: "CAPS",
            Tab: "TAB", Enter: "ENTER", Backspace: "BACKSPACE", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→"
        };
        if (m[code]) return m[code];
        return code.replace(/^Key/, "").replace(/^Digit/, "").replace(/^Numpad/, "NUM ").toUpperCase();
    }

    function renderBinds() {
        const list = $("bindList");
        if (!list || !ARENA().getBinds) return;
        const b = ARENA().getBinds();
        list.innerHTML = BIND_ACTIONS.map(function (a) {
            return '<div class="bindRow"><span>' + a[1] + '</span><button class="bindKey" type="button" data-action="' + a[0] + '">' + keyLabel(b[a[0]]) + '</button></div>';
        }).join("");
        for (const btn of list.querySelectorAll(".bindKey")) {
            btn.onclick = function () {
                if (!ARENA().beginBind) return;
                ARENA().beginBind(btn.dataset.action);
                btn.classList.add("waiting");
                btn.textContent = "TUŞA BAS…";
            };
        }
    }

    function openSettings() {
        renderBinds();
        $("pcBinds").hidden = S.ctrl !== "pc";
        $("mobileLayout").hidden = S.ctrl !== "mobile";
        sheet("settings");
    }

    /* ---------- MOBİL BUTON DÜZENLEYİCİ ---------- */
    const LAYOUT_KEY = "esekfps.mobileLayout";
    let layout = {};
    try {
        layout = JSON.parse(localStorage.getItem(LAYOUT_KEY) || "{}") || {};
    } catch (e) {}
    let leSelected = null,
        leDrag = null;

    function layoutItems() {
        const list = [...document.querySelectorAll("#touch .tbtn")];
        const wsel = $("wsel");
        if (wsel) list.push(wsel);
        return list;
    }

    function applyLayout() {
        for (const id in layout) {
            const el = $(id), cfg = layout[id];
            if (!el || !cfg) continue;
            if (cfg.x != null && cfg.y != null) {
                el.style.left = cfg.x + "%";
                el.style.top = cfg.y + "%";
                el.style.right = "auto";
                el.style.bottom = "auto";
            }
            if (cfg.o != null) el.style.opacity = cfg.o;
            if (id === "wsel") {
                const s = Number(cfg.s) || 1;
                el.dataset.s = s;
                el.style.transform = s !== 1 ? "scale(" + s + ")" : "";
                el.style.transformOrigin = "top left";
            } else {
                if (cfg.w) el.style.width = cfg.w + "px";
                if (cfg.h) el.style.height = cfg.h + "px";
            }
        }
    }

    function persistLayout() {
        const next = {};
        for (const el of layoutItems()) {
            const r = el.getBoundingClientRect();
            const cfg = {
                x: +(r.left / innerWidth * 100).toFixed(2),
                y: +(r.top / innerHeight * 100).toFixed(2),
                o: +(el.style.opacity || 1)
            };
            if (el.id === "wsel") cfg.s = +(el.dataset.s || 1);
            else {
                cfg.w = Math.round(r.width);
                cfg.h = Math.round(r.height);
            }
            next[el.id] = cfg;
        }
        layout = next;
        try {
            localStorage.setItem(LAYOUT_KEY, JSON.stringify(next));
        } catch (e) {}
    }

    function resetMobileLayout() {
        layout = {};
        try {
            localStorage.removeItem(LAYOUT_KEY);
        } catch (e) {}
        for (const el of layoutItems()) {
            el.style.left = el.style.top = el.style.right = el.style.bottom = "";
            el.style.width = el.style.height = "";
            el.style.opacity = el.style.transform = el.style.transformOrigin = "";
            delete el.dataset.s;
            el.classList.remove("le-selected");
        }
        leSelected = null;
        const sel = $("leSel");
        if (sel) sel.textContent = "Bir butona dokun, sürükle.";
        $("leSize").value = 100;
        $("leOpacity").value = 85;
        toast("Mobil düzen sıfırlandı");
    }

    function selectLayoutItem(el) {
        for (const item of layoutItems()) item.classList.remove("le-selected");
        leSelected = el;
        el.classList.add("le-selected");
        const label = el.id === "wsel" ? "Silah seçici" : (el.textContent || "Buton").trim();
        $("leSel").textContent = "Seçili: " + label;
        const baseW = Number(el.dataset.baseW) || el.offsetWidth || 1;
        const curW = el.getBoundingClientRect().width || baseW;
        const scale = el.id === "wsel" ? (Number(el.dataset.s) || 1) : curW / baseW;
        $("leSize").value = Math.max(60, Math.min(160, Math.round(scale * 100)));
        $("leOpacity").value = Math.max(20, Math.min(100, Math.round((parseFloat(getComputedStyle(el).opacity) || 1) * 100)));
    }

    function openLayoutEditor() {
        if (S.ctrl !== "mobile") return toast("Önce mobil kontrolü seç");
        if (!S.inGame) return toast("Önce oyuna gir");
        clearTimeout(autoEnterTimer);
        sheet(null);
        $("menu").hidden = true;
        $("hud").hidden = false;
        $("touch").hidden = false;
        ARENA().touchActive = false;
        document.body.classList.add("layout-edit");
        $("layoutEditor").hidden = false;
        for (const el of layoutItems()) {
            if (!el.dataset.baseW) {
                const r = el.getBoundingClientRect();
                if (r.width) {
                    el.dataset.baseW = r.width;
                    el.dataset.baseH = r.height;
                }
            }
        }
        applyLayout();
        leSelected = null;
        $("leSel").textContent = "Bir butona dokun, sürükle.";
    }

    function closeLayoutEditor(save) {
        if (save) persistLayout();
        document.body.classList.remove("layout-edit");
        $("layoutEditor").hidden = true;
        for (const el of layoutItems()) el.classList.remove("le-selected");
        leSelected = null;
        $("touch").hidden = true;
        sheet("settings");
    }

    function bindLayoutEditor() {
        const touch = $("touch");
        if (!touch || touch.dataset.leBound) return;
        touch.dataset.leBound = "1";
        touch.addEventListener("pointerdown", function (e) {
            if (!document.body.classList.contains("layout-edit")) return;
            const item = e.target.closest ? e.target.closest(".tbtn, #wsel") : null;
            if (!item || !touch.contains(item) || item === touch) return;
            e.preventDefault();
            e.stopPropagation();
            selectLayoutItem(item);
            const r = item.getBoundingClientRect();
            leDrag = {el: item, dx: e.clientX - r.left, dy: e.clientY - r.top};
        }, true);
        document.addEventListener("pointermove", function (e) {
            if (!leDrag) return;
            e.preventDefault();
            const el = leDrag.el, r = el.getBoundingClientRect();
            let x = e.clientX - leDrag.dx, y = e.clientY - leDrag.dy;
            x = Math.max(0, Math.min(innerWidth - r.width, x));
            y = Math.max(0, Math.min(innerHeight - r.height, y));
            el.style.left = (x / innerWidth * 100).toFixed(2) + "%";
            el.style.top = (y / innerHeight * 100).toFixed(2) + "%";
            el.style.right = "auto";
            el.style.bottom = "auto";
        }, true);
        document.addEventListener("pointerup", function () {
            leDrag = null;
        }, true);
        $("leSize").addEventListener("input", function (e) {
            if (!leSelected) return;
            const s = Number(e.target.value) / 100;
            if (leSelected.id === "wsel") {
                leSelected.dataset.s = s;
                leSelected.style.transform = "scale(" + s + ")";
                leSelected.style.transformOrigin = "top left";
            } else {
                const bw = Number(leSelected.dataset.baseW) || leSelected.offsetWidth || 60;
                const bh = Number(leSelected.dataset.baseH) || leSelected.offsetHeight || 60;
                leSelected.style.width = (bw * s) + "px";
                leSelected.style.height = (bh * s) + "px";
            }
        });
        $("leOpacity").addEventListener("input", function (e) {
            if (leSelected) leSelected.style.opacity = (Number(e.target.value) / 100).toFixed(2);
        });
    }

    /* ---------- ESC / pointer lock ---------- */

    function onLockChange(lockedNow) {
        if (lockedNow) {
            hadLock = true;
            sheet(null);
            setBanner(null);
            $("menu").hidden = true;
            $("hud").hidden = false;
            return;
        }
        if (S.inGame) {
            $("hud").hidden = false;
            if (!hadLock) return; // otomatik girişte kilit henüz alınmadıysa duraklatma
            if (chatting) return; // sohbete yazarken duraklatma ekranı açılmasın
            if (S.result) return; // maç sonu ekranında duraklatma menüsü açılmasın
            showPause();
            return;
        }
        if (S.joined) return; // yükleme ekranı açık kalsın
        sheet("menu");
    }

    /* ---------- kalite ---------- */

    let qFrames = 0,
        qTime = 0,
        qGood = 0;

    function tickQuality(dt) {
        if (S.quality !== "auto" || !S.inGame) return;
        qFrames++;
        qTime += dt;
        if (qTime < 2) return;
        const fps = qFrames / qTime;
        qFrames = 0;
        qTime = 0;
        const A = ARENA();
        if (fps < 42 && A.Quality.level !== "low") {
            A.Quality.apply(A.Quality.level === "high" ? "medium" : "low");
            qGood = 0;
            toast("Performans modu: " + A.Quality.level);
        } else if (fps > 58) {
            qGood++;
            if (qGood >= 2 && A.Quality.level !== "high") {
                A.Quality.apply(A.Quality.level === "low" ? "medium" : "high");
                qGood = 0;
            }
        } else {
            qGood = 0;
        }
    }

    /* ---------- lobi kurma formu ---------- */

    function clampInt(v, min, max, fallback) {
        const n = parseInt(String(v).replace(/[^\d]/g, ""), 10);
        if (!isFinite(n)) return fallback;
        return Math.max(min, Math.min(max, n));
    }

    function cfgMax() {
        return clampInt($("pVal").textContent, 1, 10, 2);
    }

    function setMax(v) {
        S.cfg.max = Math.max(1, Math.min(10, v));
        $("pVal").textContent = S.cfg.max;
        $("soloModeBadge").hidden = S.cfg.max !== 1;
    }

    function cfgLimitMax() {
        return S.cfg.mode === "time" ? 20 : 50;
    }

    function setLimit(v) {
        const max = cfgLimitMax();
        S.cfg.limit = Math.max(1, Math.min(max, v));
        $("limInput").value = S.cfg.limit;
    }

    function renderMode() {
        const time = S.cfg.mode === "time";
        $("modeTime").classList.toggle("on", time);
        $("modeKill").classList.toggle("on", !time);
        $("limLabel").textContent = time ? "Süre" : "Kill";
        $("limUnit").textContent = time ? "dk" : "kill";
        $("limHint").textContent = time
            ? "En az 1, en fazla 20 dakika. 20'den büyük yazarsan otomatik 20 olur."
            : "En az 1, en fazla 50 kill. 50'den büyük yazarsan otomatik 50 olur.";
        $("limInput").max = time ? 20 : 50;
        setLimit(clampInt($("limInput").value, 1, cfgLimitMax(), time ? 5 : 10));
    }

    function bindUI() {
        $("play").onclick = function () {
            if (LOCAL_HOST) {
                openSoloSetup();
                return;
            }
            connect();
            sheet("servers");
            renderList();
        };
        $("srvBack").onclick = function () {
            sheet("menu");
        };
        $("srvRefresh").onclick = function () {
            connect();
            send({ t: "browse" });
            renderList();
        };
        $("srvQuick").onclick = quickPlay;
        $("resultReady").onclick = function () {
            if (S.local) {
                restartLocalSolo();
                return;
            }
            send({ t: "ready" });
            this.disabled = true;
            this.textContent = "HAZIR ✓";
        };
        const sr = $("sensRange");
        if (sr) {
            sr.oninput = function () {
                const v = Number(sr.value) / 100;
                ARENA().sens = v;
                $("sensVal").textContent = Math.round(v * 100) + "%";
                try {
                    localStorage.setItem("esekfps.sens", String(v));
                } catch (e) {}
            };
        }
        $("srvCreate").onclick = function () {
            sheet("create");
            renderMode();
        };
        $("createBack").onclick = function () {
            sheet(LOCAL_HOST ? "menu" : "servers");
        };
        $("loadCancel").onclick = function () {
            S.pending = null;
            clearTimeout(autoEnterTimer);
            leaveLobby(true);
        };
        $("pMinus").onclick = function () {
            if (LOCAL_HOST) return;
            setMax(cfgMax() - 1);
        };
        $("pPlus").onclick = function () {
            if (LOCAL_HOST) return;
            setMax(cfgMax() + 1);
        };
        $("limMinus").onclick = function () {
            setLimit(clampInt($("limInput").value, 1, cfgLimitMax(), 1) - 1);
        };
        $("limPlus").onclick = function () {
            setLimit(clampInt($("limInput").value, 1, cfgLimitMax(), 1) + 1);
        };
        $("limInput").oninput = function () {
            const raw = $("limInput").value.replace(/[^\d]/g, "");
            if (raw === "") return;
            const n = parseInt(raw, 10);
            const max = cfgLimitMax();
            if (n > max) {
                $("limInput").value = max;
                S.cfg.limit = max;
            } else {
                S.cfg.limit = Math.max(1, n);
            }
        };
        $("limInput").onblur = function () {
            setLimit(clampInt($("limInput").value, 1, cfgLimitMax(), 1));
        };
        $("modeTime").onclick = function () {
            S.cfg.mode = "time";
            $("limInput").value = 5;
            renderMode();
        };
        $("modeKill").onclick = function () {
            S.cfg.mode = "kill";
            $("limInput").value = 10;
            renderMode();
        };
        $("createGo").onclick = function () {
            const name = ($("lbName").value || "").trim() || "Eşek Lobisi";
            const max = LOCAL_HOST ? 1 : cfgMax();
            const limit = clampInt($("limInput").value, 1, cfgLimitMax(), S.cfg.mode === "time" ? 5 : 10);
            if (max === 1) {
                startLocalSolo(name, S.cfg.mode, limit);
                return;
            }
            requestJoin({ t: "create", name: name, max: max, mode: S.cfg.mode, limit: limit }, "Lobi kuruluyor…");
        };
        $("resume").onclick = resumeGame;
        $("settingsBtn").onclick = openSettings;
        $("settingsResume").onclick = resumeGame;
        $("settingsBack").onclick = function () {
            sheet("pause");
        };
        $("bindsReset").onclick = function () {
            ARENA().resetBinds();
            renderBinds();
            toast("PC tuşları sıfırlandı");
        };
        $("openLayout").onclick = openLayoutEditor;
        $("layoutReset").onclick = function () {
            resetMobileLayout();
        };
        $("leSave").onclick = function () {
            closeLayoutEditor(true);
        };
        $("leReset").onclick = function () {
            resetMobileLayout();
        };
        $("chatSend").onclick = sendChat;
        $("chatInput").addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
                e.preventDefault();
                sendChat();
            } else if (e.key === "Escape") {
                e.preventDefault();
                closeChat(false);
                showPause();
            }
            e.stopPropagation();
        });
        $("chatInput").addEventListener("blur", function () {
            if (chatting && document.pointerLockElement) closeChat(false);
        });
        $("resultLeave").onclick = function () {
            leaveLobby(true);
        };
        $("qAuto").onclick = function () {
            setQuality("auto");
        };
        $("qHigh").onclick = function () {
            setQuality("high");
        };
        $("qLow").onclick = function () {
            setQuality("low");
        };
        $("pauseExit").onclick = function () {
            leaveLobby(false);
        };
        $("ctrlPC").onclick = function () {
            setCtrl("pc");
        };
        $("ctrlMobile").onclick = function () {
            setCtrl("mobile");
        };
        bindTouch();
        bindLayoutEditor();
        applyLayout();
        window.addEventListener("keydown", function (e) {
            if (e.code === "Tab" && S.inGame) e.preventDefault();
            if (!S.inGame || !S.joined || chatting) return;
            const chatKey = ARENA().getBinds ? ARENA().getBinds().chat : "KeyT";
            if (e.code === chatKey || e.code === "Enter") {
                e.preventDefault();
                openChat();
            }
        });
    }

    /* ---------- kontrol modu (PC / mobil) ---------- */

    function setCtrl(mode) {
        S.ctrl = mode === "mobile" ? "mobile" : "pc";
        try {
            localStorage.setItem("esekfps.ctrl", S.ctrl);
        } catch (e) {}
        applyCtrl();
    }

    function applyCtrl() {
        const mobile = S.ctrl === "mobile";
        document.body.classList.toggle("mobile", mobile);
        $("ctrlPC").classList.toggle("on", !mobile);
        $("ctrlMobile").classList.toggle("on", mobile);
        $("keysPC").hidden = mobile;
        $("keysMobile").hidden = !mobile;
        const active = mobile && S.inGame;
        $("touch").hidden = !active;
        if ($("pcBinds")) $("pcBinds").hidden = mobile;
        if ($("mobileLayout")) $("mobileLayout").hidden = !mobile;
        ARENA().touchActive = active;
    }

    function hold(el, fn) {
        if (!el) return;
        el.addEventListener("pointerdown", function (e) {
            if (document.body.classList.contains("layout-edit")) return;
            e.preventDefault();
            try {
                el.setPointerCapture(e.pointerId);
            } catch (err) {}
            fn(true);
        });
        const off = function () {
            fn(false);
        };
        el.addEventListener("pointerup", off);
        el.addEventListener("pointercancel", off);
        el.addEventListener("pointerleave", off);
        el.addEventListener("contextmenu", function (e) {
            e.preventDefault();
        });
    }

    function bindTouch() {
        const movePad = $("movePad"),
            lookPad = $("lookPad"),
            base = $("stickBase"),
            knob = $("stickKnob");
        const R = 58; // joystick yaricapi (px)
        const DEAD = 0.14; // olu bolge
        let stickId = null,
            cx = 0,
            cy = 0;
        const editing = () => document.body.classList.contains("layout-edit");

        function placeStick(px, py, kx, ky) {
            base.style.left = px + "px";
            base.style.top = py + "px";
            base.style.bottom = "auto";
            knob.style.left = kx + "px";
            knob.style.top = ky + "px";
            knob.style.bottom = "auto";
        }

        function homeStick() {
            for (const el of [base, knob]) {
                el.style.left = "";
                el.style.top = "";
                el.style.bottom = "";
            }
            base.style.opacity = "0.5";
            knob.style.opacity = "0.5";
        }

        function setAxis(ax, ay) {
            const kk = ARENA().k;
            kk.__joyAx = ax; // analog: -1 sol .. +1 sag
            kk.__joyAy = ay; // analog: -1 ileri .. +1 geri
            kk.__joySprint = ay < -0.9;
        }

        function moveStick(px, py) {
            let dx = px - cx,
                dy = py - cy;
            const len = Math.hypot(dx, dy);
            if (len > R) {
                // yuzen joystick: parmak disari kayarsa taban parmagi takip eder
                const over = len - R;
                cx += (dx / len) * over;
                cy += (dy / len) * over;
                dx = px - cx;
                dy = py - cy;
            }
            const l = Math.hypot(dx, dy);
            const m = Math.min(1, l / R);
            const nx = l ? dx / l : 0;
            const ny = l ? dy / l : 0;
            placeStick(cx, cy, cx + nx * m * R, cy + ny * m * R);
            const mag = m < DEAD ? 0 : (m - DEAD) / (1 - DEAD);
            setAxis(nx * mag, ny * mag);
        }

        movePad.addEventListener("pointerdown", function (e) {
            if (!S.inGame || editing()) return;
            stickId = e.pointerId;
            cx = e.clientX;
            cy = e.clientY;
            base.style.opacity = "0.85";
            knob.style.opacity = "1";
            placeStick(cx, cy, cx, cy);
            setAxis(0, 0);
            try {
                movePad.setPointerCapture(e.pointerId);
            } catch (err) {}
            e.preventDefault();
        });
        movePad.addEventListener("pointermove", function (e) {
            if (e.pointerId !== stickId) return;
            moveStick(e.clientX, e.clientY);
            e.preventDefault();
        });
        function endStick(e) {
            if (e.pointerId !== stickId) return;
            stickId = null;
            setAxis(0, 0);
            homeStick();
        }
        movePad.addEventListener("pointerup", endStick);
        movePad.addEventListener("pointercancel", endStick);
        movePad.addEventListener("lostpointercapture", endStick);

        // bakis: yavas kaydirmada hassas, hizli kaydirmada hizlanir
        function look(dx, dy) {
            const A = ARENA();
            if (A.P.dead) return;
            const sp = Math.hypot(dx, dy);
            const gain = 0.0042 * (A.sens || 1) * (1 + Math.min(sp, 50) / 130);
            A.P.yaw -= dx * gain;
            A.P.pitch = Math.max(-1.5, Math.min(1.5, A.P.pitch - dy * gain));
        }

        let lookId = null,
            lx = 0,
            ly = 0;
        lookPad.addEventListener("pointerdown", function (e) {
            if (!S.inGame || editing()) return;
            lookId = e.pointerId;
            lx = e.clientX;
            ly = e.clientY;
            try {
                lookPad.setPointerCapture(e.pointerId);
            } catch (err) {}
            e.preventDefault();
        });
        lookPad.addEventListener("pointermove", function (e) {
            if (e.pointerId !== lookId) return;
            look(e.clientX - lx, e.clientY - ly);
            lx = e.clientX;
            ly = e.clientY;
            e.preventDefault();
        });
        function endLook(e) {
            if (e.pointerId === lookId) lookId = null;
        }
        lookPad.addEventListener("pointerup", endLook);
        lookPad.addEventListener("pointercancel", endLook);
        lookPad.addEventListener("lostpointercapture", endLook);

        // ATES butonu: basili tutarken parmagi surukleyerek nisan alinabilir (ates + bakis bir arada)
        const fire = $("tFire");
        let fireId = null,
            fx = 0,
            fy = 0;
        fire.addEventListener("pointerdown", function (e) {
            if (!S.inGame || editing()) return;
            e.preventDefault();
            fireId = e.pointerId;
            fx = e.clientX;
            fy = e.clientY;
            try {
                fire.setPointerCapture(e.pointerId);
            } catch (err) {}
            ARENA().setFire(true);
        });
        fire.addEventListener("pointermove", function (e) {
            if (e.pointerId !== fireId) return;
            look(e.clientX - fx, e.clientY - fy);
            fx = e.clientX;
            fy = e.clientY;
            e.preventDefault();
        });
        function fireOff(e) {
            if (e.pointerId !== fireId) return;
            fireId = null;
            ARENA().setFire(false);
        }
        fire.addEventListener("pointerup", fireOff);
        fire.addEventListener("pointercancel", fireOff);
        fire.addEventListener("lostpointercapture", fireOff);
        fire.addEventListener("contextmenu", function (e) {
            e.preventDefault();
        });

        hold($("tJump"), function (on) {
            ARENA().k.__mJump = on;
        });
        hold($("tCrouch"), function (on) {
            ARENA().k.__mCrouch = on;
        });
        hold($("tSlide"), function (on) {
            if (on) ARENA().startSlide();
        });
        hold($("tReload"), function (on) {
            if (on) ARENA().reload();
        });
        hold($("tSwap"), function (on) {
            if (on) ARENA().cycleWeapon(1);
        });
        for (const b of document.querySelectorAll("#wsel [data-w]")) {
            b.onclick = function () {
                if (!S.inGame || editing()) return;
                ARENA().switchTo(b.dataset.w);
                renderWeapons();
            };
        }
        hold($("tMenu"), function (on) {
            if (on) mobilePause();
        });

        // sayfa kaymasi / yakinlastirma / uzun basma menusu oyunu bozmasin
        document.addEventListener(
            "touchmove",
            function (e) {
                if (S.inGame && S.ctrl === "mobile" && !(e.target.closest && e.target.closest(".panel, #chat, #layoutEditor"))) e.preventDefault();
            },
            { passive: false }
        );
        document.addEventListener("gesturestart", function (e) {
            e.preventDefault();
        });
        document.addEventListener("contextmenu", function (e) {
            if (S.ctrl === "mobile") e.preventDefault();
        });
        // uygulama arka plana gidince tuslar takili kalmasin, oyun duraklasin
        document.addEventListener("visibilitychange", function () {
            if (!document.hidden) return;
            setAxis(0, 0);
            homeStick();
            ARENA().setFire(false);
            ARENA().k.__mJump = ARENA().k.__mCrouch = false;
            if (S.inGame && S.ctrl === "mobile" && !S.result && $("pause").hidden && $("settings").hidden) mobilePause();
        });
    }

    function setQuality(q) {
        S.quality = q;
        $("qAuto").classList.toggle("on", q === "auto");
        $("qHigh").classList.toggle("on", q === "high");
        $("qLow").classList.toggle("on", q === "low");
        ARENA().Quality.apply(q === "auto" ? "medium" : q);
    }

    /* ---------- kare döngüsü ---------- */

    let lastT = performance.now();
    let hudT = 0;

    function frame() {
        requestAnimationFrame(frame);
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastT) / 1000);
        lastT = now;

        for (const r of S.remotes.values()) {
            if (r.dead || !r.t) continue;
            const k = 1 - Math.exp(-dt * 14);
            const px = r.g.position.x,
                pz = r.g.position.z;
            r.g.position.x += (r.t.x - px) * k;
            r.g.position.y += (r.t.y - r.g.position.y) * k;
            r.g.position.z += (r.t.z - pz) * k;
            let d = r.t.yaw - r.g.rotation.y;
            while (d > Math.PI) d -= Math.PI * 2;
            while (d < -Math.PI) d += Math.PI * 2;
            r.g.rotation.y += d * k;
            ARENA().animRemote(r, dt);
        }

        const wid = ARENA().cur ? ARENA().cur.id : "";
        if (wid !== lastWsel) renderWeapons();
        updateBanner();
        localSoloTick();
        hudT += dt;
        if (hudT > 0.25) {
            hudT = 0;
            updateTimer();
            if (S.local && S.lobby && S.inGame) {
                renderMatchbar();
                renderScoreboard();
            }
            if (resultUntil) {
                const left = Math.max(0, Math.ceil((resultUntil - now) / 1000));
                updateResultSub();
                if (!left) hideResult();
            }
        }
        tickQuality(dt);
    }

    window.ARENA_UI = {
        onBindChanged: renderBinds,
        openServers: function () {
            if (window.ARENA && typeof window.ARENA.ensureAudio === "function") window.ARENA.ensureAudio();
            if (window.ARENA && typeof window.ARENA.startMenuMusic === "function") window.ARENA.startMenuMusic();
            if (LOCAL_HOST) {
                openSoloSetup();
                return;
            }
            connect();
            sheet("servers");
            renderList();
        },
        onLockChange: onLockChange,
        leaveLobby: leaveLobby
    };

    function boot() {
        if (!window.ARENA) {
            setTimeout(boot, 120);
            return;
        }
        window.ARENA.onRemoteHit = function (r, dmg, part) {
            if (!S.joined || !r || !r.id) return;
            // hasari sunucu kendisi hesaplar (dmg yalnizca bilgi amaclidir)
            const st = window.ARENA.netState ? window.ARENA.netState() : { w: "r" };
            send({ t: "hit", target: r.id, dmg: dmg, part: part || "body", w: st.w });
        };
        bindUI();
        addEventListener("storage", function (e) {
            if (e.key === "esekAuth") updateIdentity();
        });
        addEventListener("pageshow", updateIdentity);
        try {
            const sv = parseFloat(localStorage.getItem("esekfps.sens") || "1") || 1;
            window.ARENA.sens = sv;
            $("sensRange").value = Math.round(sv * 100);
            $("sensVal").textContent = Math.round(sv * 100) + "%";
            updateIdentity();
        } catch (e) {}
        let saved = "";
        try {
            saved = localStorage.getItem("esekfps.ctrl") || "";
        } catch (e) {}
        const coarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
        S.ctrl = saved === "mobile" || saved === "pc" ? saved : coarse ? "mobile" : "pc";
        applyCtrl();
        setQuality("auto");
        document.addEventListener("click", function () {
            if (!window.ARENA) return;
            if (typeof window.ARENA.ensureAudio === "function") window.ARENA.ensureAudio();
            if (S.inGame && S.ctrl === "pc" && !document.pointerLockElement && !chatting &&
                $("pause").hidden && $("settings").hidden && $("layoutEditor").hidden && $("result").hidden) {
                window.ARENA.startLock();
            }
            const menu = $("menu");
            if (menu && !menu.hidden && typeof window.ARENA.startMenuMusic === "function") window.ARENA.startMenuMusic();
        });
        document.addEventListener("keydown", function () {
            if (window.ARENA && typeof window.ARENA.ensureAudio === "function") window.ARENA.ensureAudio();
        }, true);
        requestAnimationFrame(frame);
        if (location.hash === "#online") window.ARENA_UI.openServers();
    }
    boot();
})();
