/* EsekGames: block right-click menu, saving images/pages, copying and source shortcuts on every page. */
(function () {
    "use strict";

    if (window.__esekProtectionInstalled) return;
    window.__esekProtectionInstalled = true;

    function block(event) {
        if (!event) return false;
        event.preventDefault();
        event.stopPropagation();
        if (event.stopImmediatePropagation) event.stopImmediatePropagation();
        return false;
    }

    function isEditable(target) {
        if (!target) return false;
        var tag = (target.tagName || "").toLowerCase();
        return tag === "input" || tag === "textarea" || target.isContentEditable;
    }

    /* Block right-click menu everywhere, except on the game canvas.
       GrabPack uses right mouse in game, so canvas clicks must pass. */
    function isGameCanvas(target) {
        if (!target || !target.closest) return false;
        return !!target.closest("#unity-canvas, #unity-container, canvas");
    }
    function blockContextMenu(event) {
        if (isGameCanvas(event.target)) return;
        block(event);
    }
    window.addEventListener("contextmenu", blockContextMenu, true);
    document.addEventListener("contextmenu", blockContextMenu, true);

    function blockRightButton(event) {
        if (isGameCanvas(event.target)) return;
        if (event.button === 2 || event.which === 3) block(event);
    }
    window.addEventListener("mousedown", blockRightButton, true);
    document.addEventListener("mousedown", blockRightButton, true);
    window.addEventListener("mouseup", blockRightButton, true);
    document.addEventListener("mouseup", blockRightButton, true);
    window.addEventListener("pointerdown", blockRightButton, true);
    document.addEventListener("pointerdown", blockRightButton, true);

    window.addEventListener("dragstart", block, true);
    document.addEventListener("dragstart", block, true);

    window.addEventListener("selectstart", function (event) {
        if (!isEditable(event.target)) block(event);
    }, true);
    document.addEventListener("selectstart", function (event) {
        if (!isEditable(event.target)) block(event);
    }, true);

    /* Block copying page content; text fields (chat, login) stay usable. */
    document.addEventListener("copy", function (event) {
        if (!isEditable(event.target)) block(event);
    }, true);
    document.addEventListener("cut", function (event) {
        if (!isEditable(event.target)) block(event);
    }, true);

    /* CSS: disable text selection, long-press callout and image dragging. */
    var css =
        "*, *::before, *::after { -webkit-user-select: none !important; -moz-user-select: none !important; " +
        "-ms-user-select: none !important; user-select: none !important; " +
        "-webkit-touch-callout: none !important; -webkit-user-drag: none !important; }" +
        "input, textarea, [contenteditable] { -webkit-user-select: text !important; user-select: text !important; }";
    function addStyle() {
        var style = document.createElement("style");
        style.textContent = css;
        (document.head || document.documentElement).appendChild(style);
    }
    if (document.head) addStyle();
    else document.addEventListener("DOMContentLoaded", addStyle);

    /* Block devtools, view-source, save and context-menu key shortcuts. */
    window.addEventListener("keydown", function (event) {
        var key = (event.key || "").toLowerCase();
        var ctrl = event.ctrlKey || event.metaKey;
        var shift = event.shiftKey;
        if (event.key === "F12" || event.key === "ContextMenu" || (shift && event.key === "F10")) {
            block(event);
            return false;
        }
        if (ctrl && shift && (key === "i" || key === "j" || key === "c" || key === "k" || key === "e")) {
            block(event);
            return false;
        }
        if (ctrl && (key === "u" || key === "s" || key === "p")) {
            block(event);
            return false;
        }
        if (ctrl && key === "w") {
            block(event);
            return false;
        }
    }, true);

    /* Ctrl+W / sekmeyi kapatma denemesinde onay sor. Ic site linklerinde ve
       EsekGames uygulamasinin ana sayfa baglantisinda (yerel adres) sormaz. */
    var allowLeave = false;
    function isHubUrl(url) {
        return url.hostname === "127.0.0.1" || url.hostname === "localhost";
    }
    window.addEventListener("beforeunload", function (event) {
        if (allowLeave) return;
        event.preventDefault();
        event.returnValue = "";
        return "";
    });
    document.addEventListener("click", function (event) {
        var link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
        if (!link) return;
        try {
            var url = new URL(link.href, location.href);
            if (url.origin === location.origin || isHubUrl(url)) {
                allowLeave = true;
                setTimeout(function () { allowLeave = false; }, 1500);
            }
        } catch (_) {}
    }, true);

    /* Old inline fallback. */
    window.oncontextmenu = function () { return false; };
})();
