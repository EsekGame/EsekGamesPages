/* EsekGames - çevrimiçi sayaç istemcisi
   Kullanım:
     <script src="/presence.js" data-game="esekfps"></script>
     <span class="presence-line" data-presence="mine"></span>              -> "N kişi bu oyunda"
     <span class="presence-line" data-presence="total"></span>             -> "N kişi sitede çevrimiçi"
     <span class="presence-line" data-presence="card" data-game-id="x"></span> -> "N kişi oynuyor"
   Sadece sekme görünür ve odakta iken sayılır; sekme kapanınca/arkaya atılınca sayı düşer. */
(function () {
    "use strict";
    if (window.__ESEK_PRESENCE__) return;
    window.__ESEK_PRESENCE__ = true;
    // GitHub Pages'te sunucu yok; bosuna baglanti denemesi yapma.
    if (/(^|\.)(github\.io|pages\.dev|netlify\.app|vercel\.app)$/.test(location.hostname)) return;

    const script =
        document.currentScript ||
        document.querySelector('script[src*="presence.js"]');
    const pageGame = String((script && script.dataset && script.dataset.game) || "").toLowerCase();
    const subscribers = [];
    let counts = { total: 0, games: {} };
    let socket = null;
    let retry = 0;
    let closing = false;

    function isOnline() {
        return document.visibilityState === "visible" && document.hasFocus();
    }

    function paint() {
        const nodes = document.querySelectorAll("[data-presence]");
        for (const el of nodes) {
            const kind = el.dataset.presence;
            const id = String(el.dataset.gameId || (kind === "mine" ? pageGame : "")).toLowerCase();
            const n = kind === "total" ? counts.total : Number((counts.games && counts.games[id]) || 0);
            el.textContent =
                kind === "total"
                    ? n + " kişi sitede çevrimiçi"
                    : kind === "card"
                    ? n + " kişi oynuyor"
                    : n + " kişi bu oyunda";
        }
        for (const fn of subscribers) {
            try {
                fn(counts);
            } catch (e) {}
        }
    }

    function send(msg) {
        if (!socket || socket.readyState !== 1) return;
        try {
            socket.send(JSON.stringify(msg));
        } catch (e) {}
    }

    function pushVisibility() {
        send({ t: "vis", online: isOnline() });
    }

    function reconnect() {
        retry = Math.min(retry + 1, 6);
        setTimeout(connect, 1000 * retry);
    }

    function connect() {
        closing = false;
        const proto = location.protocol === "https:" ? "wss:" : "ws:";
        const url = proto + "//" + location.host + "/ws/presence?game=" + encodeURIComponent(pageGame);
        try {
            socket = new WebSocket(url);
        } catch (e) {
            reconnect();
            return;
        }
        socket.onopen = function () {
            retry = 0;
            send({ t: "game", game: pageGame });
            pushVisibility();
        };
        socket.onmessage = function (ev) {
            let msg;
            try {
                msg = JSON.parse(ev.data);
            } catch (e) {
                return;
            }
            if (!msg || msg.t !== "counts") return;
            counts = { total: Number(msg.total) || 0, games: msg.games && typeof msg.games === "object" ? msg.games : {} };
            paint();
        };
        socket.onclose = function () {
            socket = null;
            if (!closing) reconnect();
        };
        socket.onerror = function () {};
    }

    function addStyles() {
        if (document.getElementById("presence-style")) return;
        const style = document.createElement("style");
        style.id = "presence-style";
        style.textContent =
            ".presence-line{display:inline-flex;align-items:center;gap:7px;font:inherit;font-size:13px;" +
            "font-weight:800;letter-spacing:.04em;opacity:.82;margin:8px 0;line-height:1.35}" +
            ".presence-line::before{content:'';width:7px;height:7px;border-radius:50%;background:#43d964;" +
            "box-shadow:0 0 8px rgba(67,217,100,.9);flex:0 0 auto}";
        (document.head || document.documentElement).appendChild(style);
    }

    addStyles();
    paint();
    document.addEventListener("visibilitychange", pushVisibility);
    window.addEventListener("focus", pushVisibility);
    window.addEventListener("blur", pushVisibility);
    window.addEventListener("pagehide", function () {
        closing = true;
        send({ t: "vis", online: false });
    });
    setInterval(pushVisibility, 20000);
    connect();

    window.PRESENCE = {
        get counts() {
            return counts;
        },
        subscribe: function (fn) {
            if (typeof fn !== "function") return;
            subscribers.push(fn);
            fn(counts);
        }
    };
})();
