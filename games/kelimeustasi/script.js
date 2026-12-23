var timerInterval = null;
var elapsedSeconds = 0;
var attemptHistory = new Array();

var RAW_WORDS = [
    "AÇIK AĞIR AKIL AKIM ALAN ALET ALTI ANNE ARPA ARTI ASIL AŞÇI ATKI ATOM AVLU AVUÇ AYAZ AYET AZIK",
    "BABA BACA BAKI BANT BAZI BİNA BOYA BÜRO CAMİ CİLT CİPS CIVA",
    "ÇABA ÇARE ÇARK ÇATI ÇENE ÇİLE ÇİVİ",
    "DANA DEHA DERE DERİ DERS DEPO DİZE DOKU DOLU DOST DÖRT",
    "EBAT EBRU EFOR EKİN EKİM EKOL EKŞİ ELÇİ ELMA EMİR ERİK EŞİK EŞİT EŞYA ETEK ETKİ ETÜT EVET",
    "FARE FARK FUAR GEMİ GENÇ GECE GERİ GEZİ GİBİ",
    "HAVA HECE HİBE HOBİ IŞIK İLÇE İLGİ İLKE İMGE İNCE İNEK İSİM İŞÇİ",
    "KAPI KARA KASA KAZI KEDİ KİVİ KONU KORO KURA KURU KUTU KÜRE KÜRK",
    "LALE LAPA LEKE LİRA LİSE MAVİ MASA MİDE MİNİ MISIR MODA",
    "NEŞE NİNE NOTA ODAK OĞUL OKUL OLAY OLTA ORAN ORTA OTEL OYUN OYUK ÖBEK ÖDEV ÖĞLE ÖĞÜN ÖRGÜ ÖYKÜ ÖZEN ÖZNE ÖZEL ÖZÜR",
    "PANO PARA PARK PİRE PUAN PUMA PUSU PÜRE RAZI RENK RİSK ROTA RÜYA",
    "SAAT SALI SARI SAYI SENE SERT SIRA SOYA SPOR SULU SÜRE SÜRÜ ŞAKA ŞEMA ŞİŞE ŞUBE",
    "TABU TANE TASA TAVA TAZE TEMA TERS TOKA TURA UFAK ULAK ULUS UMUT USTA UZAK UZUN ÜLKE ÜMİT ÜRÜN ÜZÜM",
    "VADİ VAZO VERİ YAPI YAZI YENİ YÜCE ZARF ZEVK ZİRA",
    "ABONE ACEMİ ADRES AHENK AKICI AKREP AKRAN AKTAR ALBÜM ALTIN ANLAM ANLIK ANONS ANTEN ARABA ARACI ARAZI AROMA ARTIK ASLAN ASKER ASTAR ATLET AVANS AYRAN AYRIM",
    "BADEM BAHAR BAKIR BALIK BALON BARIŞ BASIN BASKI BAŞAK BATIK BAYIR BEBEK BEDEL BELGE BENEK BİBER BİÇİM BİLGİ BİLGE BİLİM BİLET BİNEK BİRİM BİTKİ BOBİN BOĞAZ BÖLGE BÖREK BULUT BURUN",
    "CEKET CEPHE CESUR CEVAP CİHAZ CİVAR ÇAKIL ÇAMUR ÇARŞI ÇATAL ÇEVRE ÇİMEN ÇINAR ÇİÇEK ÇİZGİ ÇORAP ÇORBA",
    "DAVUL DEĞER DENGE DENİZ DERİN DİKEN DİLİM DİVAN DOĞAL DOLAP DOLGU DOLMA DÖNEM DÜĞME DUMAN DURUM DÜZEN DUVAR DÜNYA EKRAN EKLER EKMEK ELBET ELMAS ENLEM ESMER EŞARP ETKİN EVREN EZBER",
    "FASIL FENER FERAH FİDAN FİKİR FİLİZ FİNAL FİRMA FİZİK FOKUS FORMA FOSİL FOTON FULAR FIRIN GALİP GAYET GELEN GELİR GELİŞ GENEL GEREK GİZEM GİZLİ GÖBEK GÖLGE GÖLET GÖREV GÖREN GÖRÜŞ GÖVDE GÖZDE GÜBRE GÜLÜŞ GÜNEŞ GÜNCE GÜNDE",
    "HABER HAFİF HAKEM HALAT HALKA HAMUR HANIM HASAT HASTA HATİP HAYAL HAYAT HEDEF HEKİM HELVA HEMEN HENÜZ HESAP HİSAR HOKKA HOROZ HURMA HÜNER HÜZÜN",
    "İÇERİ İKLİM İKRAM İLAVE İLHAM İLMEK İPLİK İRADE İSRAF İŞLEM İŞLEV İŞLİK",
    "KABAK KABLO KAHVE KAKAO KALAN KALEM KALIN KALIP KANAL KANAT KANUN KAPAK KAPUT KARAR KARGA KASAP KAŞIK KATIR KAVUN KAYAK KAYIK KAYIN KAZAK KAZAN KEDER KEKİK KEMER KEMİK KENAR KEPÇE KETEN KİLİM KİLİT KİRAZ KİREÇ KİTAP KİTLE KIZAK KOBRA KOLAY KOLON KONAK KONUM KOPYA KORAL KORNA KORUK KOVAN KOVUK KOYUN KÖFTE KÖMÜR KÖPEK KÖPRÜ KÖPÜK KÖRÜK KREDİ KURAK KURAL KURAM KURGU KURUM KUSUR KUŞAK KUTUP KÜÇÜK KÜLÇE KÜMES KÜREK KÜRSÜ KÜTÜK",
    "LADES LAMBA LAVAŞ LAZER LEĞEN LEMUR LİMON LİMAN LİSTE LODOS LOKMA LOKAL LÜMEN LÜZUM MAKAS MAKET MALİK MANAV MANGO MANTO MASAL MASKE MATEM MEKAN MELEK MERAK MERAM METAL METİN METOT MEYVE MİDYE MİLLİ MİMAR MİSAL MODEL MODEM MOTOR MOTİF MUMLU MÜHÜR MÜZİK",
    "NAKİT NAMAZ NARİN NASIL NASİP NAZİK NEFES NEHİR NESİL NESNE NİNNİ NİSAN NOKTA NÖBET NÜFUS NÜKTE OBRUK OĞLAK OKSİT OLGUN ONLUK ORMAN ORTAM ORTAK OTLAK OTLUK OYMAK ÖRDEK ÖZGÜR",
    "PAKET PALET PANDA PANEL PARKE PASTA PATEN PAZAR PELUŞ PERDE PERON PETEK PİLAV PİLOT PİYAZ PİZZA PLAKA PLATO POLAR POLİS POŞET POSTA PRUVA PUSLU RADAR RADYO RAHAT RAKAM RAKET RAPOR RASAT REKOR RESİM REVİR REYON RİTİM ROBOT ROKET ROZET RÖGAR",
    "SABAH SABİT SABUN SAHİL SAKİN SAKIZ SALEP SALON SAMAN SANAT SANIK SAPAN SARAY SARIK SARMA SATIR SAYFA SEBEP SEÇİM SEFER SEHER SEKİZ SEPET SERGİ SERİN SERUM SEVAP SEVGİ SİHİR SİMİT SİNEK SINIF SİYAH SOĞAN SOFRA SOĞUK SOKAK SOLUK SONAT SONUÇ SORGU SÜPER SÜREÇ SÜTUN",
    "ŞAFAK ŞAHİN ŞAPKA ŞEKER ŞERİT ŞOFÖR ŞUBAT TABAK TABAN TABUR TAHTA TAKAS TAKIM TAKMA TALEP TAMİR TANIM TARAK TARIM TATLI TAVUK TEKER TEMEL TEMİZ TEMPO TENİS TERİM TERZİ TEPSİ TESİS TESTİ TİLKİ TİPİK TOHUM TOPAZ TOPLU TOPUK TORBA TÖREN TURŞU TUTUM TÜRBE",
    "UYGUN UNVAN VAKİT VAGON VAPUR VARİL VEKİL VERGİ VERİM VİDEO VİRAJ YABAN YAKIN YALAN YAPIM YAPIT YAYLA YAZIM YEDEK YEMEK YENGE YEREL YETER YOLCU YUMAK YÜZEY ZAMAN ZEBRA ZEMİN ZİHİN ZÜMRE"
].join(" ");
var WORDS_BY_LENGTH = {
    3: new Array(),
    4: new Array(),
    5: new Array(),
    6: new Array(),
    7: new Array(),
    8: new Array(),
    9: new Array(),
    10: new Array()
};
var ALL_VALID_WORDS = new Set();
var ALL_WORDS_SORTED = [];
var activeDictionaryLength = 0;
var dictionaryPage = 0;
var DICTIONARY_PAGE_SIZE = 250;

function initDictionary() {
    var tokens = RAW_WORDS.trim().split(/\s+/);
    var allowedLetters = "ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ";
    tokens.forEach(function (w) {
        var clean = w.trim().toLocaleUpperCase("tr-TR");
        var len = clean.length;
        var isValid = len >= 3 && len <= 10;
        if (isValid) {
            for (var i = 0; i < clean.length; i++) {
                if (allowedLetters.indexOf(clean[i]) === -1) {
                    isValid = false;
                    break;
                }
            }
        }
        if (isValid && !ALL_VALID_WORDS.has(clean)) {
            ALL_VALID_WORDS.add(clean);
            WORDS_BY_LENGTH[len].push(clean);
        }
    });
    Object.keys(WORDS_BY_LENGTH).forEach(function (length) {
        WORDS_BY_LENGTH[length].sort(function (a, b) {
            return a.localeCompare(b, "tr-TR");
        });
    });
    ALL_WORDS_SORTED = Array.from(ALL_VALID_WORDS).sort(function (a, b) {
        return a.localeCompare(b, "tr-TR");
    });
}
initDictionary();

var LEVEL_PROGRESSION = new Array(4, 5);
var MAX_ATTEMPTS = 6;
var currentLevelIndex = 0;
var score = 0;
var targetWord = "";
var wordLength = 4;
var dailyMode = false;
var currentRow = 0;
var currentTile = 0;
var guesses = new Array();
var isGameOver = false;
var isChecking = false;
var usedWords = new Set();

var TURKISH_KEYBOARD = new Array(
    new Array("E", "R", "T", "Y", "U", "I", "O", "P", "Ğ", "Ü"),
    new Array("A", "S", "D", "F", "G", "H", "J", "K", "L", "Ş", "İ"),
    new Array("ENTER", "Z", "C", "V", "B", "N", "M", "Ö", "Ç", "SİL")
);

function formatTime(sec) {
    var mins = Math.floor(sec / 60);
    var remSecs = sec % 60;
    var mStr = mins < 10 ? "0" + mins : "" + mins;
    var sStr = remSecs < 10 ? "0" + remSecs : "" + remSecs;
    return mStr + ":" + sStr;
}

function startTimer() {
    stopTimer();
    elapsedSeconds = 0;
    var timerEl = document.getElementById("timer-display");
    if (timerEl) timerEl.textContent = "⏱️ 00:00";
    timerInterval = setInterval(function () {
        elapsedSeconds++;
        if (timerEl) timerEl.textContent = "⏱️ " + formatTime(elapsedSeconds);
    }, 1000);
}

function stopTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

function showScreen(screenId) {
    document.querySelectorAll(".screen").forEach(function (s) {
        s.classList.remove("active");
    });
    document.getElementById(screenId).classList.add("active");
}

function exitToHub(event) {
    if (event) event.preventDefault();
    if (typeof SoundEngine !== "undefined") SoundEngine.playButton();
    window.setTimeout(function () {
        window.location.assign("/");
    }, 140);
}

function returnToMenu() {
    stopTimer();
    if (typeof SoundEngine !== "undefined") {
        SoundEngine.playButton();
    }
    showScreen("menu-screen");
    if (typeof SoundEngine !== "undefined") {
        SoundEngine.playMenuMusic();
    }
}

function startDailyGame() {
    if (!ALL_VALID_WORDS.size) {
        showToast("Kelime listesi yeniden hazırlanıyor.");
        return;
    }
    dailyMode = true;
    currentLevelIndex = 0;
    score = 0;
    usedWords.clear();
    if (typeof SoundEngine !== "undefined") {
        SoundEngine.playStartClick();
        SoundEngine.playGameMusic();
    }
    showScreen("game-screen");
    setupLevel();
}

function restartCurrentGame() {
    if (dailyMode) startDailyGame();
    else startGame();
}

function startGame() {
    if (!ALL_VALID_WORDS.size) {
        showToast("Kelime listesi yeniden hazırlanıyor.");
        return;
    }
    dailyMode = false;
    currentLevelIndex = 0;
    score = 0;
    usedWords.clear();
    if (typeof SoundEngine !== "undefined") {
        SoundEngine.playStartClick();
        SoundEngine.playGameMusic();
    }
    showScreen("game-screen");
    setupLevel();
}

function goToNextLevel() {
    currentLevelIndex = (currentLevelIndex + 1) % LEVEL_PROGRESSION.length;
    if (typeof SoundEngine !== "undefined") {
        SoundEngine.playButton();
        SoundEngine.playGameMusic();
    }
    showScreen("game-screen");
    setupLevel();
}

function setupLevel() {
    isGameOver = false;
    isChecking = false;
    currentRow = 0;
    currentTile = 0;
    attemptHistory = new Array();
    wordLength = LEVEL_PROGRESSION[currentLevelIndex];
    guesses = Array(MAX_ATTEMPTS).fill().map(function () {
        return Array(wordLength).fill("");
    });

    if (dailyMode) {
        var randomPool = WORDS_BY_LENGTH[wordLength];
        var unusedPool = randomPool.filter(function (word) { return !usedWords.has(word); });
        if (!unusedPool.length) unusedPool = randomPool;
        targetWord = unusedPool[Math.floor(Math.random() * unusedPool.length)];
        usedWords.add(targetWord);
        document.getElementById("level-display").textContent = (currentLevelIndex + 1) + ". Kelime / " + LEVEL_PROGRESSION.length + " · " + wordLength + " Harf";
        document.getElementById("score-display").textContent = "6 tahmin hakkı";
    } else {
        var pool = WORDS_BY_LENGTH[wordLength];
        var candidate = pool[Math.floor(Math.random() * pool.length)];
        var safety = 0;
        while (usedWords.has(candidate) && safety < 200) {
            candidate = pool[Math.floor(Math.random() * pool.length)];
            safety++;
        }
        usedWords.add(candidate);
        targetWord = candidate;
        document.getElementById("level-display").textContent = "Bölüm " + (currentLevelIndex + 1) + " / " + LEVEL_PROGRESSION.length + " (" + wordLength + " Harf)";
        document.getElementById("score-display").textContent = "Puan: " + score;
    }

    renderBoard();
    renderKeyboard();
    startTimer();
}

function renderBoard() {
    var board = document.getElementById("board-container");
    board.innerHTML = "";

    var boxSize = 48;
    var fontSize = "1.6rem";
    if (wordLength >= 9) {
        boxSize = 32;
        fontSize = "1.05rem";
    } else if (wordLength >= 7) {
        boxSize = 38;
        fontSize = "1.25rem";
    } else if (wordLength === 6) {
        boxSize = 42;
        fontSize = "1.4rem";
    }

    for (var r = 0; r < MAX_ATTEMPTS; r++) {
        var rowEl = document.createElement("div");
        rowEl.className = "row";
        rowEl.id = "row-" + r;

        for (var c = 0; c < wordLength; c++) {
            var tileEl = document.createElement("div");
            tileEl.className = "tile";
            tileEl.style.width = boxSize + "px";
            tileEl.style.height = boxSize + "px";
            tileEl.style.fontSize = fontSize;
            tileEl.id = "tile-" + r + "-" + c;
            rowEl.appendChild(tileEl);
        }
        board.appendChild(rowEl);
    }
}
function renderKeyboard() {
    var kb = document.getElementById("keyboard");
    kb.innerHTML = "";

    TURKISH_KEYBOARD.forEach(function (rowKeys) {
        var rowEl = document.createElement("div");
        rowEl.className = "kb-row";

        rowKeys.forEach(function (key) {
            var btn = document.createElement("button");
            btn.className = "key" + (key === "ENTER" || key === "SİL" ? " wide" : "");
            btn.textContent = key;
            btn.dataset.key = key;
            btn.onclick = function () {
                handleKeyInput(key);
            };
            rowEl.appendChild(btn);
        });

        kb.appendChild(rowEl);
    });
}

function showToast(msg, duration) {
    if (!duration) duration = 1800;
    var toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.classList.add("show");
    setTimeout(function () {
        toast.classList.remove("show");
    }, duration);
}

function handleKeyInput(key) {
    if (isGameOver || isChecking) return;
    var allowedLetters = "ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ";

    if (key === "SİL" || key === "BACKSPACE") {
        deleteLetter();
    } else if (key === "ENTER") {
        submitGuess();
    } else if (key.length === 1 && allowedLetters.indexOf(key) !== -1) {
        addLetter(key);
    }
}

function addLetter(letter) {
    if (currentTile < wordLength) {
        guesses[currentRow][currentTile] = letter;
        var tile = document.getElementById("tile-" + currentRow + "-" + currentTile);
        tile.textContent = letter;
        tile.classList.add("filled");
        currentTile++;
        if (typeof SoundEngine !== "undefined") {
            SoundEngine.playType();
        }

        if (currentTile === wordLength) {
            isChecking = true;
            setTimeout(function () {
                submitGuess();
            }, 220);
        }
    }
}

function deleteLetter() {
    if (currentTile > 0) {
        currentTile--;
        guesses[currentRow][currentTile] = "";
        var tile = document.getElementById("tile-" + currentRow + "-" + currentTile);
        tile.textContent = "";
        tile.classList.remove("filled");
        if (typeof SoundEngine !== "undefined") {
            SoundEngine.playDelete();
        }
    }
}

function shakeCurrentRow() {
    var rowEl = document.getElementById("row-" + currentRow);
    if (rowEl) {
        rowEl.classList.remove("shake");
        void rowEl.offsetWidth;
        rowEl.classList.add("shake");
    }
}

function submitGuess() {
    if (currentTile < wordLength) {
        isChecking = false;
        if (typeof SoundEngine !== "undefined") {
            SoundEngine.playError();
        }
        showToast("Lütfen " + wordLength + " harfli bir kelime girin!");
        shakeCurrentRow();
        return;
    }

    if (typeof SoundEngine !== "undefined") {
        SoundEngine.playEnter();
    }
    var guessWord = guesses[currentRow].join("");

    if (!ALL_VALID_WORDS.has(guessWord)) {
        isChecking = false;
        if (typeof SoundEngine !== "undefined") {
            SoundEngine.playError();
        }
        showToast("Böyle kelime yok!");
        shakeCurrentRow();
        return;
    }

    evaluateGuess(guessWord);
}

function evaluateGuess(guessWord) {
    var targetArr = targetWord.split("");
    var guessArr = guessWord.split("");
    var statuses = Array(wordLength).fill("absent");
    var targetLetterCounts = {};

    for (var k = 0; k < wordLength; k++) {
        var char = targetArr[k];
        targetLetterCounts[char] = (targetLetterCounts[char] || 0) + 1;
    }

    for (var i = 0; i < wordLength; i++) {
        if (guessArr[i] === targetArr[i]) {
            statuses[i] = "correct";
            targetLetterCounts[guessArr[i]]--;
        }
    }

    for (var i = 0; i < wordLength; i++) {
        if (statuses[i] !== "correct") {
            var letter = guessArr[i];
            if (targetLetterCounts[letter] && targetLetterCounts[letter] > 0) {
                statuses[i] = "present";
                targetLetterCounts[letter]--;
            }
        }
    }

    attemptHistory.push({
        word: guessArr,
        statuses: statuses
    });

    for (var i = 0; i < wordLength; i++) {
        if (typeof SoundEngine !== "undefined") {
            var soundDelay = i * 0.055;
            if (statuses[i] === "correct") SoundEngine.playGreen(soundDelay);
            else if (statuses[i] === "present") SoundEngine.playYellow(soundDelay);
            else SoundEngine.playAbsent(soundDelay);
        }
        var tile = document.getElementById("tile-" + currentRow + "-" + i);
        tile.classList.add(statuses[i]);
        updateKeyboardKey(guessArr[i], statuses[i]);
    }

    if (guessWord === targetWord) {
        isGameOver = true;
        isChecking = false;
        stopTimer();
        if (dailyMode) {
            setTimeout(function () {
                if (currentLevelIndex + 1 < LEVEL_PROGRESSION.length) {
                    currentLevelIndex++;
                    if (typeof SoundEngine !== "undefined") SoundEngine.playLevelUp();
                    showToast("4 harfli kelimeyi bildin! Şimdi 5 harfli kelime.", 2200);
                    setupLevel();
                } else {
                    endGame(true);
                }
            }, 800);
            return;
        }
        var earnedPoints = (MAX_ATTEMPTS - currentRow) * wordLength * 10;
        score += earnedPoints;
        document.getElementById("score-display").textContent = "Puan: " + score;

        setTimeout(function () {
            if (currentLevelIndex + 1 < LEVEL_PROGRESSION.length) {
                showLevelWinScreen(currentRow + 1);
            } else {
                endGame(true);
            }
        }, 800);
    } else {
        currentRow++;
        currentTile = 0;
        isChecking = false;

        if (currentRow >= MAX_ATTEMPTS) {
            isGameOver = true;
            stopTimer();
            setTimeout(function () {
                endGame(false);
            }, 800);
        }
    }
}

function renderHistoryBoard(containerId) {
    var container = document.getElementById(containerId);
    container.innerHTML = "";
    attemptHistory.forEach(function (item) {
        var rowDiv = document.createElement("div");
        rowDiv.className = "history-row";
        for (var i = 0; i < item.word.length; i++) {
            var box = document.createElement("div");
            box.className = "history-tile " + item.statuses[i];
            box.textContent = item.word[i];
            rowDiv.appendChild(box);
        }
        container.appendChild(rowDiv);
    });
}

function showLevelWinScreen(attemptCount) {
    showScreen("level-win-screen");
    if (typeof SoundEngine !== "undefined") {
        SoundEngine.stopAllMusic();
        SoundEngine.playLevelUp();
    }
    document.getElementById("win-subtitle").textContent = (currentLevelIndex + 1) + ". Bölümü tamamladınız!";
    document.getElementById("win-word-info").innerHTML = 'Bulunan Kelime: <strong style="color:#538d4e">"' + targetWord + '"</strong>';
    document.getElementById("win-attempt-info").textContent = "Kaçıncı Denemede Buldun: " + attemptCount + ". deneme";
    document.getElementById("win-time-info").textContent = "Geçen Süre: " + formatTime(elapsedSeconds);
    renderHistoryBoard("win-history-board");
}

function updateKeyboardKey(letter, status) {
    var keyBtn = document.querySelector(".key[data-key='" + letter + "']");
    if (!keyBtn) return;

    if (status === "correct") {
        keyBtn.classList.remove("present", "absent");
        keyBtn.classList.add("correct");
    } else if (status === "present" && !keyBtn.classList.contains("correct")) {
        keyBtn.classList.remove("absent");
        keyBtn.classList.add("present");
    } else if (status === "absent" && !keyBtn.classList.contains("correct") && !keyBtn.classList.contains("present")) {
        keyBtn.classList.add("absent");
    }
}

function endGame(isVictory) {
    showScreen("end-screen");
    if (typeof SoundEngine !== "undefined") {
        if (isVictory) SoundEngine.playWin();
        else SoundEngine.playLose();
    }
    var titleEl = document.getElementById("end-title");
    var subEl = document.getElementById("end-subtitle");
    var wordInfo = document.getElementById("end-word-info");
    var levelInfo = document.getElementById("end-level-info");
    var timeInfo = document.getElementById("end-time-info");
    var scoreInfo = document.getElementById("end-score-info");

    if (dailyMode) {
        titleEl.textContent = isVictory ? "OYUNU TAMAMLADIN!" : "OYUN BİTTİ";
        titleEl.style.background = isVictory
            ? "linear-gradient(45deg, #538d4e, #8bc34a)"
            : "linear-gradient(45deg, #e53935, #ff7043)";
        titleEl.style.backgroundClip = "text";
        titleEl.style.webkitBackgroundClip = "text";
        subEl.textContent = isVictory ? "4 ve 5 harfli kelimeleri buldun. Tebrikler!" : "Tahmin hakkın bitti. Yeni oyunda kelimeler rastgele seçilecek.";
        wordInfo.innerHTML = (isVictory ? "Son kelime: " : "Bu aşamanın kelimesi: ") + '<strong style="color:#538d4e">"' + targetWord + '"</strong>';
        levelInfo.textContent = (currentLevelIndex + 1) + ". kelime · " + wordLength + " harf · " + (currentRow + (isVictory ? 1 : 0)) + "/" + MAX_ATTEMPTS + " tahmin";
        scoreInfo.textContent = "Yeni oyun başlatınca kelimeler yeniden rastgele seçilecek.";
    } else if (isVictory) {
        titleEl.textContent = "AFERİN - OYUN BİTTİ!";
        titleEl.style.background = "linear-gradient(45deg, #538d4e, #8bc34a)";
        titleEl.style.backgroundClip = "text";
        titleEl.style.webkitBackgroundClip = "text";
        subEl.textContent = "3 harften 10 harfe kadar tüm bölümleri bitirdiniz!";
        wordInfo.innerHTML = 'Son Kelime: <strong style="color:#538d4e">"' + targetWord + '"</strong>';
        levelInfo.textContent = "Tamamlanan Bölüm: " + LEVEL_PROGRESSION.length + " / " + LEVEL_PROGRESSION.length;
    } else {
        titleEl.textContent = "BİLEMEDİN!";
        titleEl.style.background = "linear-gradient(45deg, #e53935, #ff7043)";
        titleEl.style.backgroundClip = "text";
        titleEl.style.webkitBackgroundClip = "text";
        subEl.textContent = "Tahmin hakkınız doldu.";
        wordInfo.innerHTML = 'Doğru Kelime: <strong style="color:#b59f3b">"' + targetWord + '"</strong>';
        levelInfo.textContent = "Ulaşılan Bölüm: " + (currentLevelIndex + 1) + " / " + LEVEL_PROGRESSION.length;
    }

    timeInfo.textContent = dailyMode ? "Bu kelimenin çözme süresi: " + formatTime(elapsedSeconds) : "Son Bölüm Süresi: " + formatTime(elapsedSeconds);
    if (!dailyMode) scoreInfo.textContent = "Toplam Puanınız: " + score;
    renderHistoryBoard("end-history-board");
}

document.addEventListener("keydown", function (e) {
    if (!document.getElementById("game-screen").classList.contains("active")) return;

    if (e.key === "Enter") {
        handleKeyInput("ENTER");
    } else if (e.key === "Backspace") {
        handleKeyInput("SİL");
    } else if (e.key.length === 1) {
        var upper = e.key.toLocaleUpperCase("tr-TR");
        handleKeyInput(upper);
    }
});
// --- SÖZLÜK EKRANI YÖNETİMİ ---
function openDictionary() {
    if (typeof SoundEngine !== "undefined") {
        SoundEngine.playButton();
    }
    var searchEl = document.getElementById("dict-search");
    if (searchEl) searchEl.value = "";
    showScreen("dict-screen");
    renderDictionaryTabs(0);
}

function closeDictionary() {
    if (typeof SoundEngine !== "undefined") {
        SoundEngine.playButton();
    }
    showScreen("menu-screen");
}

function renderDictionaryTabs(activeLength) {
    activeDictionaryLength = activeLength;
    dictionaryPage = 0;
    var tabsContainer = document.getElementById("dict-tabs");
    tabsContainer.innerHTML = "";
    var choices = [{ length: 0, label: "Tümü" }];
    for (var len = 3; len <= 10; len++) {
        if (WORDS_BY_LENGTH[len] && WORDS_BY_LENGTH[len].length) {
            choices.push({ length: len, label: len + " Harf" });
        }
    }

    choices.forEach(function (choice) {
        var btn = document.createElement("button");
        btn.className = "dict-tab" + (choice.length === activeLength ? " active" : "");
        btn.textContent = choice.label;
        btn.onclick = function () {
            if (typeof SoundEngine !== "undefined") {
                SoundEngine.playType();
            }
            renderDictionaryTabs(choice.length);
        };
        tabsContainer.appendChild(btn);
    });

    renderDictionaryWords(activeLength);
}

function changeDictionaryPage(delta) {
    dictionaryPage = Math.max(0, dictionaryPage + delta);
    renderDictionaryWords(activeDictionaryLength);
}

function renderDictionaryWords(length) {
    var grid = document.getElementById("dict-word-grid");
    var info = document.getElementById("dict-count-info");
    var pagination = document.getElementById("dict-pagination");
    var searchEl = document.getElementById("dict-search");
    var query = searchEl ? searchEl.value.trim().toLocaleUpperCase("tr-TR") : "";
    var list = length === 0 ? ALL_WORDS_SORTED : (WORDS_BY_LENGTH[length] || []);

    if (query) {
        list = list.filter(function (word) {
            return word.indexOf(query) !== -1;
        });
    }

    var totalPages = Math.max(1, Math.ceil(list.length / DICTIONARY_PAGE_SIZE));
    dictionaryPage = Math.min(dictionaryPage, totalPages - 1);
    var startIndex = dictionaryPage * DICTIONARY_PAGE_SIZE;
    var visibleWords = list.slice(startIndex, startIndex + DICTIONARY_PAGE_SIZE);
    var listLabel = length === 0 ? "Tüm kelimeler" : length + " harfli kelimeler";
    info.textContent = list.length === 0
        ? "Kelime arşivi boş · 0 kelime"
        : listLabel + (query ? ' — “' + query + '” araması' : "") + " · " + list.length.toLocaleString("tr-TR") + " kelime";

    grid.innerHTML = "";
    visibleWords.forEach(function (word) {
        var chip = document.createElement("span");
        chip.className = "dict-word-chip";
        chip.textContent = word;
        grid.appendChild(chip);
    });

    pagination.innerHTML = "";
    if (totalPages > 1) {
        var previous = document.createElement("button");
        previous.className = "dict-page-btn";
        previous.textContent = "← Önceki";
        previous.disabled = dictionaryPage === 0;
        previous.onclick = function () { changeDictionaryPage(-1); };

        var pageInfo = document.createElement("span");
        pageInfo.className = "dict-page-info";
        pageInfo.textContent = (dictionaryPage + 1).toLocaleString("tr-TR") + " / " + totalPages.toLocaleString("tr-TR");

        var next = document.createElement("button");
        next.className = "dict-page-btn";
        next.textContent = "Sonraki →";
        next.disabled = dictionaryPage >= totalPages - 1;
        next.onclick = function () { changeDictionaryPage(1); };

        pagination.appendChild(previous);
        pagination.appendChild(pageInfo);
        pagination.appendChild(next);
    }
}
