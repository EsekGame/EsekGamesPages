const landscapeSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
        <defs>
          <linearGradient id="sky" x2="0" y2="1">
            <stop stop-color="#8bc9d0"/><stop offset="1" stop-color="#e6e9b5"/>
          </linearGradient>
          <linearGradient id="hill" x2="0" y2="1">
            <stop stop-color="#80ad70"/><stop offset="1" stop-color="#3e805b"/>
          </linearGradient>
        </defs>
        <rect width="600" height="600" fill="url(#sky)"/>
        <circle cx="430" cy="145" r="67" fill="#ffd47d"/>
        <path d="M0 350 145 185l136 165z" fill="#829e90"/>
        <path d="m190 350 172-215 180 215z" fill="#668878"/>
        <path d="m104 235 41-50 42 51-38-17z" fill="#f3f0d7"/>
        <path d="m315 194 47-59 50 60-47-21z" fill="#f3f0d7"/>
        <path d="M0 378q128-98 264-3t336-7v232H0z" fill="url(#hill)"/>
        <path d="M0 468q148-83 298-4t302-14v150H0z" fill="#538b60"/>
        <path d="M92 365h132v105H92z" fill="#f1c98b"/>
        <path d="m76 370 81-68 83 68z" fill="#c87358"/>
        <path d="M143 408h31v62h-31z" fill="#805d48"/>
        <rect x="104" y="389" width="27" height="27" rx="3" fill="#9bc9c1"/>
        <rect x="187" y="389" width="27" height="27" rx="3" fill="#9bc9c1"/>
        <path d="M450 429v-93" stroke="#75553d" stroke-width="16" stroke-linecap="round"/>
        <circle cx="450" cy="319" r="55" fill="#477c54"/>
        <circle cx="416" cy="341" r="34" fill="#5d925d"/>
        <circle cx="482" cy="344" r="35" fill="#3f714c"/>
        <path d="M0 546q100-42 202 0t201 0 197 1v53H0z" fill="#3d7552" opacity=".8"/>
      </svg>`;
const coastalSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
        <defs>
          <linearGradient id="sea" x2="0" y2="1">
            <stop stop-color="#88cbd0"/><stop offset="1" stop-color="#3989a0"/>
          </linearGradient>
          <linearGradient id="sand" x2="0" y2="1">
            <stop stop-color="#f4d897"/><stop offset="1" stop-color="#d8a96d"/>
          </linearGradient>
        </defs>
        <rect width="600" height="600" fill="#b9e2dd"/>
        <circle cx="150" cy="145" r="66" fill="#ffe18b"/>
        <path d="M0 266q150-48 300 0t300 0v334H0z" fill="url(#sea)"/>
        <path d="M0 330q90-24 180 0t180 0 240 0" fill="none" stroke="#d4f0e5" stroke-width="14" opacity=".8"/>
        <path d="M0 455q160-35 300 0t300 0v145H0z" fill="url(#sand)"/>
        <path d="M365 330h119v157H365z" fill="#fff1d2"/>
        <path d="M347 339h154l-22-29H369z" fill="#d46f58"/>
        <path d="M394 256h60v74h-60z" fill="#f3d795"/>
        <path d="m384 259 40-48 41 48z" fill="#c85f4f"/>
        <path d="M408 279h30v36h-30z" fill="#81adb0"/>
        <path d="M409 392h32v95h-32z" fill="#765748"/>
        <path d="M65 469q14-82 31 0m-4-25 29-34m-27 56-34-29" fill="none" stroke="#477c54" stroke-width="10" stroke-linecap="round"/>
        <path d="M70 486q28-20 58 0" fill="none" stroke="#f4e3ba" stroke-width="7"/>
        <path d="M0 543q140-31 280 0t320-1v58H0z" fill="#c89861" opacity=".7"/>
      </svg>`;
const autumnSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
        <defs>
          <linearGradient id="autumn-sky" x2="0" y2="1">
            <stop stop-color="#f3b77f"/><stop offset="1" stop-color="#f3dfaa"/>
          </linearGradient>
          <linearGradient id="autumn-hill" x2="0" y2="1">
            <stop stop-color="#bd754e"/><stop offset="1" stop-color="#744d49"/>
          </linearGradient>
        </defs>
        <rect width="600" height="600" fill="url(#autumn-sky)"/>
        <circle cx="455" cy="143" r="58" fill="#ffe9ad"/>
        <path d="M0 375 160 194l157 181z" fill="#b27961"/>
        <path d="m245 374 148-198 207 198z" fill="#8d6156"/>
        <path d="m112 247 48-53 47 54-45-19z" fill="#f8e6bf"/>
        <path d="m343 243 50-67 65 68-62-23z" fill="#f8e6bf"/>
        <path d="M0 390q138-72 283 2t317-1v209H0z" fill="url(#autumn-hill)"/>
        <path d="M82 372h130v112H82z" fill="#f0c982"/>
        <path d="m65 381 82-69 84 69z" fill="#a84f42"/>
        <path d="M135 420h28v64h-28z" fill="#674c45"/>
        <rect x="94" y="397" width="27" height="25" rx="3" fill="#8db1aa"/>
        <rect x="174" y="397" width="27" height="25" rx="3" fill="#8db1aa"/>
        <path d="M442 440v-91" stroke="#634b3d" stroke-width="16" stroke-linecap="round"/>
        <circle cx="442" cy="326" r="58" fill="#d27a47"/>
        <circle cx="405" cy="347" r="37" fill="#db9950"/>
        <circle cx="480" cy="348" r="39" fill="#ad5943"/>
        <path d="M0 526q120-43 240 0t360 1v73H0z" fill="#a85d43"/>
        <path d="M290 482q32-32 64 0m-39-15 2 35m69 5q24-28 48 0" fill="none" stroke="#e8bd72" stroke-width="8" stroke-linecap="round"/>
      </svg>`;
const scenes = [
  { name: "Güneşli bir gün", svg: landscapeSvg },
  { name: "Deniz feneri", svg: coastalSvg },
  { name: "Sonbahar yolu", svg: autumnSvg }
];
function createScene(name, sky, land, artwork) {
  return {
    name,
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
        <defs>
          <linearGradient id="scene-sky" x2="0" y2="1">
            <stop stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/>
          </linearGradient>
          <linearGradient id="scene-land" x2="0" y2="1">
            <stop stop-color="${land[0]}"/><stop offset="1" stop-color="${land[1]}"/>
          </linearGradient>
        </defs>
        <rect width="600" height="600" fill="url(#scene-sky)"/>
        ${artwork}
        <path d="M0 410q130-95 270 0t330-8v198H0z" fill="url(#scene-land)"/>
        <path d="M0 505q150-72 300 0t300-8v103H0z" fill="${land[1]}" opacity=".78"/>
      </svg>`
  };
}
scenes.push(
  createScene("Mor çiçek bahçesi", ["#d5c7ee", "#f7e3bd"], ["#90ad69", "#52794f"], `
    <circle cx="465" cy="135" r="58" fill="#ffe18b"/>
    <path d="M0 354q150-95 300 0t300-5v70H0z" fill="#a8bd79"/>
    <g fill="none" stroke="#477c54" stroke-width="9" stroke-linecap="round">
      <path d="M110 430v-105m0 54-30-27m30 7 28-34M270 430v-88m0 44-27-25m27 6 25-29M470 430V310m0 65-32-30m32 4 29-34"/>
    </g>
    <g fill="#c77db8"><circle cx="110" cy="315" r="17"/><circle cx="270" cy="340" r="17"/><circle cx="470" cy="295" r="17"/></g>
    <g fill="#f3d87c"><circle cx="110" cy="315" r="7"/><circle cx="270" cy="340" r="7"/><circle cx="470" cy="295" r="7"/></g>`),
  createScene("Yıldızlar arası yolculuk", ["#18264f", "#594d83"], ["#33385f", "#202641"], `
    <circle cx="458" cy="142" r="57" fill="#e7d4a0"/>
    <g fill="#fff5c3"><circle cx="88" cy="100" r="5"/><circle cx="185" cy="182" r="4"/><circle cx="350" cy="75" r="6"/><circle cx="530" cy="263" r="4"/><path d="m268 95 5 13 13 5-13 5-5 13-5-13-13-5 13-5z"/></g>
    <path d="M205 345 390 260l-20 142-56-42-40 59-7-70z" fill="#f2f0e9"/>
    <path d="m322 360 28 17-28 41-15-10z" fill="#ee906c"/>
    <circle cx="328" cy="328" r="18" fill="#8bc9d0"/><path d="M224 355 160 390l40-61zm94 36 42 46-68-22z" fill="#e8896d"/>`),
  createScene("Kum tepeleri", ["#f3bd83", "#f9e3ad"], ["#d6a45e", "#b87645"], `
    <circle cx="460" cy="142" r="64" fill="#fff0b0"/>
    <path d="M0 385q130-140 285 0t315-40v80H0z" fill="#e8bd78"/>
    <path d="M0 425q180-130 360 0t240-28v55H0z" fill="#cf9959"/>
    <g fill="#47754f"><path d="M122 423v-95h13v95zm-37-56 43-34-4 17-29 22zm47 20 37-39-5 19-25 28z"/><path d="M430 423v-118h14v118zm-35-70 43-35-3 17-31 25zm48 24 36-39-5 19-24 28z"/></g>
    <path d="M290 370q25-85 50 0v30h-50z" fill="#9b594c"/>`),
  createScene("Karlı dağ kulübesi", ["#a9d6e8", "#e7f2ef"], ["#d8e6e2", "#98b6b5"], `
    <path d="M0 350 140 135l142 215z" fill="#9db8c0"/><path d="m230 350 160-250 190 250z" fill="#7896a0"/>
    <path d="m110 182 30-47 34 52-32-18zm242-75 38-59 46 61-42-23z" fill="#fff"/>
    <path d="M175 387h245v126H175z" fill="#b8795b"/><path d="m148 399 151-122 150 122z" fill="#6e5960"/>
    <path d="M278 443h42v70h-42z" fill="#5b4846"/><rect x="202" y="420" width="38" height="35" fill="#d4f0e5"/><rect x="355" y="420" width="38" height="35" fill="#d4f0e5"/>
    <g fill="#fff"><circle cx="70" cy="120" r="5"/><circle cx="510" cy="205" r="6"/><circle cx="90" cy="275" r="4"/><circle cx="470" cy="100" r="4"/></g>`),
  createScene("Renkli balonlar", ["#a8dcec", "#f5e5bb"], ["#8fb776", "#557e56"], `
    <circle cx="455" cy="130" r="53" fill="#ffe18b"/>
    <path d="M0 380q150-110 300 0t300-10v70H0z" fill="#b4ce83"/>
    <g stroke="#75553d" stroke-width="4" fill="none"><path d="M148 210v93m-20-86 20 86 20-86M330 135v105m-22-99 22 99 22-99M470 225v81m-18-74 18 74 18-74"/></g>
    <ellipse cx="148" cy="185" rx="35" ry="48" fill="#e8896d"/><ellipse cx="330" cy="108" rx="42" ry="54" fill="#8e79bd"/><ellipse cx="470" cy="205" rx="31" ry="43" fill="#e7bf61"/>
    <path d="m128 302 40 0-5 25h-30zM310 240h40l-5 27h-30zM452 306h36l-4 24h-28z" fill="#8a6549"/>`),
  createScene("Ormanda kamp", ["#acd9d0", "#f2dfb6"], ["#82a96b", "#456b4d"], `
    <circle cx="475" cy="120" r="49" fill="#ffdf91"/>
    <g fill="#39684f"><path d="m45 400 72-185 72 185zm55-82 60-155 62 155zm270 82 75-200 77 200z"/></g>
    <g fill="#5d875c"><path d="m112 400 65-170 66 170zm280 0 60-160 62 160z"/></g>
    <path d="m210 430 90-115 90 115z" fill="#d8845f"/><path d="m270 430 30-72 31 72z" fill="#f2d69a"/>
    <path d="M210 430h180" stroke="#735840" stroke-width="8" stroke-linecap="round"/>
    <path d="M110 437v-56m-17 26h34m258 24v-55m-17 25h34" stroke="#79593e" stroke-width="7"/>`),
  createScene("Renkli mercan resifi", ["#9be0dc", "#68b9c4"], ["#edce91", "#d9a86c"], `
    <circle cx="470" cy="120" r="52" fill="#fff0aa"/>
    <g fill="none" stroke-linecap="round" stroke-width="16"><path d="M105 440v-90m0 40-35-32m35 18 34-38" stroke="#e8896d"/><path d="M490 442V330m0 50-37-31m37 18 34-40" stroke="#8e79bd"/><path d="M300 440v-66m0 30-26-26m26 12 27-32" stroke="#e7bf61"/></g>
    <g fill="#f3da8a"><path d="M180 258q42-37 84 0-42 37-84 0zm-15 0 18-17v34z"/><circle cx="241" cy="255" r="4"/><path d="M350 315q34-30 68 0-34 30-68 0zm-13 0 16-14v28z"/><circle cx="403" cy="312" r="4"/></g>
    <g fill="#d9f3eb" opacity=".8"><circle cx="150" cy="170" r="7"/><circle cx="190" cy="125" r="5"/><circle cx="390" cy="205" r="8"/><circle cx="430" cy="170" r="5"/></g>`),
  createScene("Kiraz çiçekleri", ["#f4c9d2", "#f7e7c2"], ["#8cac69", "#55744d"], `
    <circle cx="465" cy="120" r="48" fill="#ffe29a"/>
    <path d="M0 376q155-90 310 0t290-8v70H0z" fill="#a7bf7e"/>
    <path d="M88 430q95-115 190 0m-145-58 104 0m-83-37 120 0" fill="none" stroke="#8a644c" stroke-width="12" stroke-linecap="round"/>
    <path d="M345 432V205m0 85-65-57m65 30 77-68" fill="none" stroke="#765843" stroke-width="19" stroke-linecap="round"/>
    <g fill="#ef9bb4"><circle cx="280" cy="220" r="32"/><circle cx="340" cy="188" r="36"/><circle cx="405" cy="207" r="37"/><circle cx="300" cy="275" r="29"/><circle cx="390" cy="270" r="30"/></g>
    <g fill="#fff1d2"><circle cx="280" cy="220" r="8"/><circle cx="340" cy="188" r="8"/><circle cx="405" cy="207" r="8"/><circle cx="300" cy="275" r="7"/><circle cx="390" cy="270" r="7"/></g>`),
  createScene("Ayçiçeği tarlası", ["#a9d7e2", "#f8e6b2"], ["#8faf58", "#517746"], `
    <circle cx="460" cy="125" r="57" fill="#ffe08b"/>
    <path d="M0 370q145-92 295 0t305-5v68H0z" fill="#b2c878"/>
    <g stroke="#4f8050" stroke-width="9" fill="#e9b945"><path d="M135 445V285m-38 160V340m180 105V260m72 185V325m117 120V280m50 165V350"/></g>
    <g fill="#f5d365"><circle cx="135" cy="275" r="31"/><circle cx="97" cy="330" r="25"/><circle cx="277" cy="250" r="32"/><circle cx="352" cy="315" r="25"/><circle cx="466" cy="270" r="31"/><circle cx="516" cy="340" r="24"/></g>
    <g fill="#6c513d"><circle cx="135" cy="275" r="11"/><circle cx="97" cy="330" r="9"/><circle cx="277" cy="250" r="12"/><circle cx="352" cy="315" r="9"/><circle cx="466" cy="270" r="11"/><circle cx="516" cy="340" r="8"/></g>`),
  createScene("Şelale vadisi", ["#b8dce2", "#e8e5c4"], ["#749a70", "#496e59"], `
    <path d="M0 355 145 155l130 200zm265 0L420 125l180 230z" fill="#879b8a"/>
    <path d="m112 200 33-45 33 49-33-18zm247-24 61-51 56 56-59-22z" fill="#f3f0d7"/>
    <path d="M248 285h105v180H248z" fill="#a9dce1"/><path d="M230 287h140l-28-39h-83z" fill="#e7f3e8"/>
    <path d="M0 423q142-76 285 0t315-5v58H0z" fill="#5e8a70"/>
    <g fill="#d2e8d2"><circle cx="207" cy="475" r="21"/><circle cx="380" cy="480" r="27"/><circle cx="430" cy="460" r="17"/></g>
    <path d="M250 442q50-22 100 0" fill="none" stroke="#d7f0e8" stroke-width="10" stroke-linecap="round"/>`),
  createScene("Gökkuşağı vadisi", ["#a9d8e9", "#f6e8c1"], ["#86ad70", "#4d7957"], `
    <path d="M98 344a202 202 0 0 1 404 0" fill="none" stroke="#e8896d" stroke-width="26"/>
    <path d="M125 344a175 175 0 0 1 350 0" fill="none" stroke="#e7bf61" stroke-width="25"/>
    <path d="M150 344a150 150 0 0 1 300 0" fill="none" stroke="#78a982" stroke-width="24"/>
    <path d="M0 390q150-110 295 0t305-10v76H0z" fill="#a9c783"/>
    <g fill="#fffdf8"><ellipse cx="125" cy="175" rx="51" ry="25"/><circle cx="101" cy="169" r="25"/><circle cx="141" cy="159" r="30"/><ellipse cx="470" cy="220" rx="54" ry="25"/><circle cx="448" cy="213" r="25"/><circle cx="490" cy="204" r="28"/></g>
    <g fill="#e8896d"><path d="M190 430v-50m-20 20h40m-30-34 25 27m0-27-25 27"/><path d="M420 440v-55m-22 22h44m-33-35 27 30m0-30-27 30"/></g>`),
  createScene("Şehir parkı", ["#a9d8e7", "#f2e4c2"], ["#88ad72", "#527752"], `
    <circle cx="465" cy="120" r="53" fill="#ffe18b"/>
    <path d="M35 380V225h105v155zm125 0V175h112v205zm132 0V245h92v135zm111 0V205h130v175z" fill="#d38d70"/>
    <path d="M35 225h105m20-50h112m20 70h92m19-40h130" stroke="#f4d79a" stroke-width="10"/>
    <g fill="#f5e4bd"><path d="M60 250h22v28H60zm44 0h22v28h-22zm41-30h24v30h-24zm50 0h24v30h-24zm-91 70h22v28H60zm44 0h22v28h-22zm180-20h20v25h-20zm40 0h20v25h-20zm100-28h23v28h-23zm50 0h23v28h-23z"/></g>
    <path d="M0 405q145-65 290 0t310-5v65H0z" fill="#98bc79"/>
    <path d="M280 440h82m-66-34a25 25 0 1 0 0 50 25 25 0 1 0 0-50zm49 0a25 25 0 1 0 0 50 25 25 0 1 0 0-50z" fill="none" stroke="#5b6658" stroke-width="7"/>`)
);
const extraSceneNames = [
  "Pamuk bulutlar", "Gizli şato", "Balıkçı kasabası", "Kaktüs çiçekleri", "Dağ gölü",
  "Renkli uçurtmalar", "Ay ışığında deniz", "Tropik ada", "Kirpi bahçesi", "Mor dağlar",
  "Yel değirmeni", "Kelebek çayırı", "Lavanta tepeleri", "Karlı çamlar", "Yıldızlı çöl",
  "Orman köprüsü", "Sahil kayıkları", "Minik gezegenler", "Gül bahçesi", "Güneşli çiftlik",
  "Sisli dağ yolu", "Şeker renkli evler", "Nilüfer göleti", "Rüzgar gülleri", "Sahil kayalıkları",
  "Kale bahçesi", "Kuzey ışıkları", "Mantar ormanı", "Kırmızı tren", "Çam ormanı",
  "Kumsal deniz kabukları", "Bulut şehri", "Yaban çiçekleri", "Göl kenarı", "Gün batımı tepeleri"
];
function createExtraScene(name, index) {
  const hue = (index * 47 + 28) % 360;
  const accent = `hsl(${(hue + 145) % 360}, 58%, 48%)`;
  const landmarkX = 120 + (index * 73) % 360;
  const landmarkY = 285 + (index * 29) % 90;
  const landmarks = [
    `<path d="M${landmarkX - 70} 405v-105h140v105z" fill="${accent}"/><path d="m${landmarkX - 86} 305 86-75 86 75z" fill="#f3d795"/><rect x="${landmarkX - 15}" y="350" width="30" height="55" fill="#765748"/>`,
    `<path d="M${landmarkX} ${landmarkY + 100}V${landmarkY - 115}" stroke="#75553d" stroke-width="18"/><circle cx="${landmarkX}" cy="${landmarkY - 140}" r="75" fill="${accent}"/><circle cx="${landmarkX - 48}" cy="${landmarkY - 110}" r="44" fill="#91b879"/><circle cx="${landmarkX + 48}" cy="${landmarkY - 105}" r="42" fill="#78a46d"/>`,
    `<path d="M${landmarkX - 95} 390q95-105 190 0" fill="none" stroke="${accent}" stroke-width="20"/><path d="M${landmarkX - 78} 390v-85m156 85v-85" stroke="#765843" stroke-width="12"/><path d="M${landmarkX - 110} 305h220" stroke="#f3d795" stroke-width="10"/>`,
    `<path d="m${landmarkX - 92} 400 92-170 92 170z" fill="${accent}"/><path d="m${landmarkX - 27} 400 27-85 28 85z" fill="#f3d795"/><path d="M${landmarkX - 8} 315h16v-45h-16z" fill="#765748"/>`,
    `<ellipse cx="${landmarkX}" cy="${landmarkY}" rx="72" ry="92" fill="${accent}"/><path d="M${landmarkX - 46} ${landmarkY + 88}h92l-12 30h-68z" fill="#765748"/><path d="M${landmarkX - 40} ${landmarkY + 10}h80" stroke="#fff1d2" stroke-width="8"/>`,
    `<g fill="${accent}"><circle cx="${landmarkX - 48}" cy="${landmarkY}" r="24"/><circle cx="${landmarkX}" cy="${landmarkY - 25}" r="24"/><circle cx="${landmarkX + 48}" cy="${landmarkY}" r="24"/><circle cx="${landmarkX}" cy="${landmarkY + 28}" r="24"/></g><circle cx="${landmarkX}" cy="${landmarkY}" r="17" fill="#f3d795"/><path d="M${landmarkX} ${landmarkY + 48}v100" stroke="#477c54" stroke-width="9"/>`,
    `<path d="M${landmarkX - 65} 395v-110h130v110z" fill="${accent}"/><path d="m${landmarkX - 80} 290 80-78 80 78z" fill="#f3d795"/><rect x="${landmarkX - 16}" y="335" width="32" height="60" fill="#765748"/><circle cx="${landmarkX + 48}" cy="248" r="15" fill="#fff1d2"/>`
  ];
  const artwork = `
    <circle cx="${80 + (index * 61) % 440}" cy="${90 + (index * 37) % 130}" r="${38 + (index % 4) * 7}" fill="#ffe18b"/>
    <g fill="#fffdf8" opacity=".8">
      <circle cx="${90 + (index * 31) % 430}" cy="${180 + (index * 17) % 100}" r="5"/>
      <circle cx="${220 + (index * 43) % 300}" cy="${115 + (index * 23) % 100}" r="7"/>
      <circle cx="${360 + (index * 19) % 190}" cy="${210 + (index * 13) % 80}" r="4"/>
    </g>
    ${landmarks[index % landmarks.length]}`;
  return createScene(
    name,
    [`hsl(${hue}, 68%, 82%)`, `hsl(${(hue + 32) % 360}, 72%, 92%)`],
    [`hsl(${(hue + 75) % 360}, 34%, 62%)`, `hsl(${(hue + 95) % 360}, 38%, 42%)`],
    artwork
  );
}
scenes.push(...extraSceneNames.map(createExtraScene));
const picture = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(landscapeSvg)}")`;
const MAX_LEVEL = 50;
const PIECE_SIZE = 60;
const menuScreen = document.getElementById("menuScreen");
const gameScreen = document.getElementById("gameScreen");
const completionScreen = document.getElementById("completionScreen");
const resetConfirmation = document.getElementById("resetConfirmation");
const board = document.getElementById("board");
const trayPieces = document.getElementById("trayPieces");
const moveCounter = document.getElementById("moveCounter");
const gameStatus = document.getElementById("gameStatus");
const gameTitle = document.getElementById("gameTitle");
const completionMessage = document.getElementById("completionMessage");
const menuMusicToggle = document.getElementById("menuMusicToggle");
const menuEffectsToggle = document.getElementById("menuEffectsToggle");
const gameMusicToggle = document.getElementById("gameMusicToggle");
const gameEffectsToggle = document.getElementById("gameEffectsToggle");
const savedLevel = Number(localStorage.getItem("minikParcalarLevel"));
let currentLevel = Number.isSafeInteger(savedLevel) && savedLevel > 0
  ? Math.min(savedLevel, MAX_LEVEL)
  : 1;
const legacyMenuSoundsEnabled = localStorage.getItem("minikParcalarMenuSounds") !== "false";
const legacyGameSoundsEnabled = localStorage.getItem("minikParcalarGameSounds") !== "false";
let menuMusicEnabled = localStorage.getItem("minikParcalarMenuMusic") === null
  ? legacyMenuSoundsEnabled
  : localStorage.getItem("minikParcalarMenuMusic") !== "false";
let menuEffectsEnabled = localStorage.getItem("minikParcalarMenuEffects") === null
  ? legacyMenuSoundsEnabled
  : localStorage.getItem("minikParcalarMenuEffects") !== "false";
let gameMusicEnabled = localStorage.getItem("minikParcalarGameMusic") === null
  ? legacyGameSoundsEnabled
  : localStorage.getItem("minikParcalarGameMusic") !== "false";
let gameEffectsEnabled = localStorage.getItem("minikParcalarGameEffects") === null
  ? legacyGameSoundsEnabled
  : localStorage.getItem("minikParcalarGameEffects") !== "false";
let audioContext = null;
let activeMusicTrack = null;
let musicInterval = null;
let musicGain = null;
let musicStep = 0;
let nextMusicNoteTime = 0;
let gridColumns = 0;
let gridRows = 0;
let landscapeDataUri = "";
let correctOrder = [];
let horizontalEdges = [];
let verticalEdges = [];
let pieces = [...correctOrder];
let placedPieces = new Set();
let selectedPiece = null;
let dragGhost = null;
let moves = 0;
let isSolved = false;

function getAudioContext() {
  if (!audioContext) {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) return null;
    audioContext = new AudioContextConstructor();
  }

  if (audioContext.state === "suspended") audioContext.resume();
  return audioContext;
}

function playTone(frequency, duration, waveform = "sine", delay = 0, volume = 0.055) {
  const context = getAudioContext();
  if (!context) return;

  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = waveform;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume * 9.75, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.01);
}

function playMenuSound(kind = "button") {
  if (!menuEffectsEnabled) return;
  if (kind === "button") {
    playTone(520, 0.09, "sine", 0, 0.035);
    playTone(680, 0.1, "sine", 0.045, 0.03);
  }
}

function playGameSound(kind) {
  if (!gameEffectsEnabled) return;

  if (kind === "button") {
    playTone(390, 0.075, "triangle", 0, 0.035);
  } else if (kind === "pickup") {
    playTone(440, 0.08, "triangle", 0, 0.035);
    playTone(590, 0.1, "sine", 0.035, 0.028);
  } else if (kind === "move") {
    playTone(300, 0.045, "sine", 0, 0.016);
  } else if (kind === "place") {
    playTone(520, 0.11, "sine", 0, 0.045);
    playTone(780, 0.16, "sine", 0.08, 0.045);
  } else if (kind === "wrong") {
    playTone(190, 0.16, "triangle", 0, 0.04);
  } else if (kind === "complete") {
    playTone(523, 0.18, "sine", 0, 0.045);
    playTone(659, 0.18, "sine", 0.12, 0.045);
    playTone(784, 0.28, "sine", 0.24, 0.05);
  }
}

const musicTracks = {
  menu: {
    tempo: 0.38,
    notes: [523.25, null, 659.25, null, 783.99, null, 659.25, null, 587.33, null, 698.46, null, 880, null, 698.46, null],
    bass: [261.63, null, null, null, 196, null, null, null, 220, null, null, null, 174.61, null, null, null]
  },
  game: {
    tempo: 0.29,
    notes: [392, 493.88, 587.33, null, 523.25, 587.33, 659.25, null, 392, 493.88, 587.33, 783.99, 698.46, 587.33, 493.88, null],
    bass: [196, null, 246.94, null, 174.61, null, 220, null, 196, null, 246.94, null, 174.61, null, 146.83, null]
  }
};

function scheduleMusicNote(frequency, startTime, duration, volume, waveform) {
  const context = getAudioContext();
  if (!context || !musicGain) return;

  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  const noteEnd = startTime + duration;
  oscillator.type = waveform;
  oscillator.frequency.setValueAtTime(frequency, startTime);
  envelope.gain.setValueAtTime(0.0001, startTime);
  envelope.gain.exponentialRampToValueAtTime(volume, startTime + 0.025);
  envelope.gain.setValueAtTime(volume, Math.max(startTime + 0.026, noteEnd - 0.08));
  envelope.gain.exponentialRampToValueAtTime(0.0001, noteEnd);
  oscillator.connect(envelope);
  envelope.connect(musicGain);
  oscillator.start(startTime);
  oscillator.stop(noteEnd + 0.015);
}

function scheduleMusicStep(trackName) {
  const context = getAudioContext();
  const track = musicTracks[trackName];
  if (!context || !track || !musicGain) return;

  while (nextMusicNoteTime < context.currentTime + 0.12) {
    const note = track.notes[musicStep];
    const bassNote = track.bass[musicStep];
    const noteDuration = track.tempo * 0.86;

    if (note) scheduleMusicNote(note, nextMusicNoteTime, noteDuration, 0.2, "sine");
    if (bassNote) scheduleMusicNote(bassNote, nextMusicNoteTime, track.tempo * 1.8, 0.09, "triangle");

    nextMusicNoteTime += track.tempo;
    musicStep = (musicStep + 1) % track.notes.length;
  }
}

function stopMusic() {
  if (musicInterval !== null) {
    window.clearInterval(musicInterval);
    musicInterval = null;
  }

  if (musicGain && audioContext) {
    const oldGain = musicGain;
    musicGain = null;
    oldGain.gain.cancelScheduledValues(audioContext.currentTime);
    oldGain.gain.setTargetAtTime(0.0001, audioContext.currentTime, 0.08);
    window.setTimeout(() => oldGain.disconnect(), 600);
  }

  activeMusicTrack = null;
}

function startMusic(trackName) {
  const enabled = trackName === "menu" ? menuMusicEnabled : gameMusicEnabled;
  if (!enabled) {
    stopMusic();
    return;
  }
  if (activeMusicTrack === trackName && musicGain) return;

  stopMusic();
  const context = getAudioContext();
  if (!context) return;

  activeMusicTrack = trackName;
  musicStep = 0;
  nextMusicNoteTime = context.currentTime + 0.05;
  musicGain = context.createGain();
  musicGain.gain.setValueAtTime(0.0001, context.currentTime);
  musicGain.gain.linearRampToValueAtTime(0.32 * 1.7, context.currentTime + 0.35);
  musicGain.connect(context.destination);
  scheduleMusicStep(trackName);
  musicInterval = window.setInterval(() => scheduleMusicStep(trackName), 40);
}

function syncMusicToScreen() {
  startMusic(menuScreen.classList.contains("hidden") ? "game" : "menu");
}

function updateSoundToggles() {
  menuMusicToggle.textContent = `♫ Menü müziği: ${menuMusicEnabled ? "Açık" : "Kapalı"}`;
  menuMusicToggle.setAttribute("aria-pressed", String(menuMusicEnabled));
  menuEffectsToggle.textContent = `♪ Menü efektleri: ${menuEffectsEnabled ? "Açık" : "Kapalı"}`;
  menuEffectsToggle.setAttribute("aria-pressed", String(menuEffectsEnabled));
  gameMusicToggle.textContent = `♫ Oyun müziği: ${gameMusicEnabled ? "Açık" : "Kapalı"}`;
  gameMusicToggle.setAttribute("aria-pressed", String(gameMusicEnabled));
  gameEffectsToggle.textContent = `♪ Oyun efektleri: ${gameEffectsEnabled ? "Açık" : "Kapalı"}`;
  gameEffectsToggle.setAttribute("aria-pressed", String(gameEffectsEnabled));
  menuMusicToggle.setAttribute("aria-label", `Menü müziğini ${menuMusicEnabled ? "kapat" : "aç"}`);
  menuEffectsToggle.setAttribute("aria-label", `Menü ses efektlerini ${menuEffectsEnabled ? "kapat" : "aç"}`);
  gameMusicToggle.setAttribute("aria-label", `Oyun müziğini ${gameMusicEnabled ? "kapat" : "aç"}`);
  gameEffectsToggle.setAttribute("aria-label", `Oyun ses efektlerini ${gameEffectsEnabled ? "kapat" : "aç"}`);
}

function renderMenuPreview() {
  const preview = document.getElementById("samplePuzzle");
  for (let piece = 0; piece < 9; piece += 1) {
    const tile = document.createElement("div");
    tile.className = "sample-piece";
    tile.style.backgroundImage = picture;
    preview.append(tile);
  }
}

function getPiecePosition(piece) {
  return {
    row: Math.floor(piece / gridColumns),
    column: piece % gridColumns
  };
}

function getPieceEdges(piece) {
  const { row, column } = getPiecePosition(piece);
  const piecesInRow = Math.min(gridColumns, correctOrder.length - row * gridColumns);
  const hasPieceAbove = row > 0 && piece - gridColumns >= 0;
  const hasPieceBelow = row < gridRows - 1 && piece + gridColumns < correctOrder.length;
  return {
    top: hasPieceAbove ? -verticalEdges[row - 1][column] : 0,
    right: column === piecesInRow - 1 ? 0 : horizontalEdges[row][column],
    bottom: hasPieceBelow ? verticalEdges[row][column] : 0,
    left: column === 0 ? 0 : -horizontalEdges[row][column - 1]
  };
}

function edgePath(startX, startY, endX, endY, normalX, normalY, sign) {
  if (sign === 0) return `L${endX},${endY}`;

  const offset = 17 * sign;
  const point = (position, depth) =>
    `${startX + (endX - startX) * position + normalX * offset * depth},${startY + (endY - startY) * position + normalY * offset * depth}`;

  return [
    `L${point(0.34, 0)}`,
    `C${point(0.39, 0)} ${point(0.39, 1)} ${point(0.44, 1)}`,
    `C${point(0.46, 1)} ${point(0.46, 2)} ${point(0.5, 2)}`,
    `C${point(0.54, 2)} ${point(0.54, 1)} ${point(0.56, 1)}`,
    `C${point(0.61, 1)} ${point(0.61, 0)} ${point(0.66, 0)}`,
    `L${endX},${endY}`
  ].join(" ");
}

function getPiecePath(piece) {
  const edges = getPieceEdges(piece);
  return [
    "M0,0",
    edgePath(0, 0, 100, 0, 0, -1, edges.top),
    edgePath(100, 0, 100, 100, 1, 0, edges.right),
    edgePath(100, 100, 0, 100, 0, 1, edges.bottom),
    edgePath(0, 100, 0, 0, -1, 0, edges.left),
    "Z"
  ].join(" ");
}

function createPieceSvg(piece, outlineOnly = false) {
  const namespace = "http://www.w3.org/2000/svg";
  const { row, column } = getPiecePosition(piece);
  const svg = document.createElementNS(namespace, "svg");
  const clipId = `piece-clip-${piece}-${Math.random().toString(36).slice(2)}`;
  const pathData = getPiecePath(piece);
  svg.setAttribute("viewBox", "-20 -20 140 140");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("preserveAspectRatio", "none");

  const definitions = document.createElementNS(namespace, "defs");
  const clipPath = document.createElementNS(namespace, "clipPath");
  const clipShape = document.createElementNS(namespace, "path");
  clipPath.setAttribute("id", clipId);
  clipPath.setAttribute("clipPathUnits", "userSpaceOnUse");
  clipShape.setAttribute("d", pathData);
  clipPath.append(clipShape);
  definitions.append(clipPath);
  svg.append(definitions);

  if (outlineOnly) {
    const outline = document.createElementNS(namespace, "path");
    outline.setAttribute("d", pathData);
    outline.setAttribute("fill", "#e7e1d5");
    outline.setAttribute("stroke", "#c5bdac");
    outline.setAttribute("stroke-width", "2");
    outline.setAttribute("stroke-dasharray", "5 4");
    outline.setAttribute("stroke-linejoin", "round");
    svg.append(outline);
    return svg;
  }

  const image = document.createElementNS(namespace, "image");
  image.setAttribute("x", String(-column * 100));
  image.setAttribute("y", String(-row * 100));
  image.setAttribute("width", String(gridColumns * 100));
  image.setAttribute("height", String(gridRows * 100));
  image.setAttribute("href", landscapeDataUri);
  image.setAttribute("preserveAspectRatio", "none");
  image.setAttribute("clip-path", `url(#${clipId})`);
  svg.append(image);

  const border = document.createElementNS(namespace, "path");
  border.setAttribute("d", pathData);
  border.setAttribute("fill", "none");
  border.setAttribute("stroke", "#fffdf8");
  border.setAttribute("stroke-width", "2");
  border.setAttribute("stroke-linejoin", "round");
  svg.append(border);
  return svg;
}

function renderBoard() {
  board.replaceChildren();
  board.style.width = `${gridColumns * PIECE_SIZE + 16}px`;
  board.style.height = `${gridRows * PIECE_SIZE + 16}px`;
  board.style.gridTemplateColumns = `repeat(${gridColumns}, minmax(0, 1fr))`;
  board.style.gridTemplateRows = `repeat(${gridRows}, minmax(0, 1fr))`;
  board.setAttribute("aria-label", `${correctOrder.length} parçalı yapboz tahtası`);
  correctOrder.forEach((target) => {
    const slot = document.createElement("button");
    slot.type = "button";
    slot.className = "board-slot";
    slot.setAttribute("aria-label", `Yapboz tahtası, sıra ${target + 1}`);
    if (placedPieces.has(target)) {
      slot.disabled = true;
      slot.append(createPieceSvg(target));
      slot.setAttribute("aria-label", `Yerleştirilmiş yapboz parçası ${target + 1}`);
    } else {
      slot.append(createPieceSvg(target, true));
      slot.addEventListener("click", () => placeSelectedPiece(target));
    }
    board.append(slot);
  });
}

function renderTray() {
  trayPieces.replaceChildren();
  pieces.forEach((piece) => {
    if (placedPieces.has(piece)) return;

    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = `tray-piece${selectedPiece === piece ? " is-selected" : ""}`;
    tile.setAttribute("aria-label", `Yapboz parçası ${piece + 1}`);
    tile.setAttribute("aria-pressed", selectedPiece === piece ? "true" : "false");
    tile.dataset.piece = String(piece);
    tile.append(createPieceSvg(piece));
    tile.addEventListener("pointerdown", (event) => startDragging(event, piece, tile));
    tile.addEventListener("click", (event) => {
      if (event.detail === 0) {
        selectedPiece = selectedPiece === piece ? null : piece;
        playGameSound("pickup");
        gameStatus.textContent = selectedPiece === null
          ? "Bir parça seçip tahtada yerini belirleyebilirsin."
          : `Parça ${piece + 1} seçildi. Şimdi tahtadaki yerine dokun.`;
        renderTray();
      }
    });
    trayPieces.append(tile);
  });
}

function updateMoveCounter() {
  moveCounter.textContent = `Hamle: ${moves}`;
}

function placePiece(piece, target) {
  if (placedPieces.has(piece) || isSolved) return;
  if (piece !== target) {
    playGameSound("wrong");
    gameStatus.textContent = "Bu parça buraya uymuyor; başka bir yere dene.";
    return;
  }

  placedPieces.add(piece);
  isSolved = placedPieces.size === correctOrder.length;
  playGameSound(isSolved ? "complete" : "place");
  selectedPiece = null;
  moves += 1;
  updateMoveCounter();
  renderBoard();
  renderTray();
  if (isSolved) {
    const continueButton = document.getElementById("continueButton");
    const isFinalLevel = currentLevel === MAX_LEVEL;
    document.getElementById("completionTitle").textContent = isFinalLevel
      ? "Tebrikler!"
      : "Seviye tamamlandı!";
    completionMessage.textContent = isFinalLevel
      ? `50 seviyenin tamamını bitirdin! Son yapbozu ${moves} hamlede tamamladın.`
      : `Seviye ${currentLevel} tamamlandı. Yapbozu ${moves} hamlede bitirdin!`;
    continueButton.classList.toggle("hidden", isFinalLevel);
    completionScreen.classList.remove("hidden");
    document.getElementById(isFinalLevel ? "replayButton" : "continueButton").focus();
  } else {
    gameStatus.textContent = "Parça yerine oturdu! Sıradaki parçayı bul.";
  }
}

function placeSelectedPiece(target) {
  if (selectedPiece === null) {
    gameStatus.textContent = "Önce tepsiden bir parça seç.";
    return;
  }
  placePiece(selectedPiece, target);
}

function startDragging(event, piece, tile) {
  if (event.button !== 0 || isSolved || dragGhost) return;
  event.preventDefault();

  dragGhost = tile.cloneNode(true);
  dragGhost.className = "tray-piece drag-ghost";
  dragGhost.setAttribute("aria-hidden", "true");
  dragGhost.style.left = `${event.clientX}px`;
  dragGhost.style.top = `${event.clientY}px`;
  document.body.append(dragGhost);
  tile.classList.add("dragging");
  playGameSound("pickup");

  let hasMoved = false;
  const moveGhost = (moveEvent) => {
    if (!dragGhost) return;
    if (!hasMoved && Math.hypot(moveEvent.clientX - event.clientX, moveEvent.clientY - event.clientY) > 8) {
      hasMoved = true;
      playGameSound("move");
    }
    dragGhost.style.left = `${moveEvent.clientX}px`;
    dragGhost.style.top = `${moveEvent.clientY}px`;
  };

  const finishDrag = (upEvent) => {
    if (!dragGhost) return;
    dragGhost.remove();
    dragGhost = null;
    tile.classList.remove("dragging");
    window.removeEventListener("pointermove", moveGhost);
    window.removeEventListener("pointerup", finishDrag);

    if (!hasMoved) {
      selectedPiece = piece;
      gameStatus.textContent = `Parça ${piece + 1} seçildi. Tahtada doğru yerine dokun.`;
      renderTray();
      return;
    }

    const bounds = board.getBoundingClientRect();
    const x = upEvent.clientX - bounds.left - board.clientLeft;
    const y = upEvent.clientY - bounds.top - board.clientTop;
    if (x >= 0 && y >= 0 && x < board.clientWidth && y < board.clientHeight) {
      const row = Math.min(gridRows - 1, Math.floor(y / (board.clientHeight / gridRows)));
      const column = Math.min(gridColumns - 1, Math.floor(x / (board.clientWidth / gridColumns)));
      const target = row * gridColumns + column;
      if (target < correctOrder.length) {
        placePiece(piece, target);
      } else {
        gameStatus.textContent = "Bu alanda parça yok; tahtadaki bir parçaya bırak.";
      }
    } else {
      gameStatus.textContent = "Parçayı tahtadaki uygun yerine bırak.";
    }
  };

  window.addEventListener("pointermove", moveGhost);
  window.addEventListener("pointerup", finishDrag);
}

function shufflePieces() {
  do {
    pieces = [...correctOrder];
    for (let index = pieces.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [pieces[index], pieces[randomIndex]] = [pieces[randomIndex], pieces[index]];
    }
  } while (pieces.every((piece, index) => piece === index));

  placedPieces = new Set();
  selectedPiece = null;
  moves = 0;
  isSolved = false;
  completionScreen.classList.add("hidden");
  updateMoveCounter();
  gameStatus.textContent = "Parçayı tahtadaki doğru yerine bırak.";
  renderBoard();
  renderTray();
}

function getGridSize(level) {
  let pieceCount = 3;
  let gridRows = 0;
  let gridColumns = 0;

  for (let currentLevel = 1; currentLevel <= level; currentLevel += 1) {
    pieceCount = Math.max(pieceCount + 1, currentLevel + 3);
    while (true) {
      gridRows = Math.floor(Math.sqrt(pieceCount));
      while (gridRows > 1 && pieceCount % gridRows !== 0) gridRows -= 1;
      gridColumns = pieceCount / gridRows;
      if (gridColumns / gridRows <= 2.5) break;
      pieceCount += 1;
    }
  }

  return { pieceCount, gridColumns, gridRows };
}

function startLevel(level) {
  currentLevel = Math.max(1, Math.min(level, MAX_LEVEL));
  const gridSize = getGridSize(currentLevel);
  const { pieceCount } = gridSize;
  gridColumns = gridSize.gridColumns;
  gridRows = gridSize.gridRows;
  correctOrder = Array.from({ length: pieceCount }, (_, index) => index);
  const scene = scenes[currentLevel - 1];
  landscapeDataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(scene.svg)}`;
  horizontalEdges = Array.from({ length: gridRows }, () =>
    Array.from({ length: gridColumns - 1 }, () => Math.random() < 0.5 ? -1 : 1));
  verticalEdges = Array.from({ length: gridRows - 1 }, () =>
    Array.from({ length: gridColumns }, () => Math.random() < 0.5 ? -1 : 1));
  gameTitle.textContent = `Seviye ${currentLevel} · ${scene.name}`;
  document.getElementById("continueButton").classList.remove("hidden");
  shufflePieces();
}

let resetConfirmationReturnTarget = null;

function showResetConfirmation(returnTarget) {
  resetConfirmationReturnTarget = returnTarget;
  resetConfirmation.classList.remove("hidden");
  document.getElementById("confirmResetButton").focus();
}

function cancelResetConfirmation() {
  resetConfirmation.classList.add("hidden");
  if (resetConfirmationReturnTarget) resetConfirmationReturnTarget.focus();
  resetConfirmationReturnTarget = null;
}

function resetProgressAndReturnToMenu() {
  currentLevel = 1;
  localStorage.setItem("minikParcalarLevel", String(currentLevel));
  resetConfirmation.classList.add("hidden");
  completionScreen.classList.add("hidden");
  gameScreen.classList.add("hidden");
  menuScreen.classList.remove("hidden");
  syncMusicToScreen();
  document.getElementById("playButton").focus();
  resetConfirmationReturnTarget = null;
}

document.getElementById("playButton").addEventListener("click", () => {
  playMenuSound();
  menuScreen.classList.add("hidden");
  gameScreen.classList.remove("hidden");
  startLevel(currentLevel);
  syncMusicToScreen();
});

document.getElementById("menuButton").addEventListener("click", () => {
  playGameSound("button");
  showResetConfirmation(document.getElementById("menuButton"));
});

document.getElementById("shuffleButton").addEventListener("click", () => {
  playGameSound("button");
  shufflePieces();
});
document.getElementById("replayButton").addEventListener("click", () => {
  playGameSound("button");
  startLevel(currentLevel);
  document.getElementById("shuffleButton").focus();
});
document.getElementById("completionMenuButton").addEventListener("click", () => {
  playGameSound("button");
  showResetConfirmation(document.getElementById("completionMenuButton"));
});
document.getElementById("continueButton").addEventListener("click", () => {
  playGameSound("button");
  startLevel(Math.min(currentLevel + 1, MAX_LEVEL));
  localStorage.setItem("minikParcalarLevel", String(currentLevel));
  document.getElementById("shuffleButton").focus();
});
document.getElementById("confirmResetButton").addEventListener("click", () => {
  playGameSound("button");
  resetProgressAndReturnToMenu();
});
document.getElementById("cancelResetButton").addEventListener("click", () => {
  playGameSound("button");
  cancelResetConfirmation();
});
resetConfirmation.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    playGameSound("button");
    cancelResetConfirmation();
  }
});
menuMusicToggle.addEventListener("click", () => {
  menuMusicEnabled = !menuMusicEnabled;
  localStorage.setItem("minikParcalarMenuMusic", String(menuMusicEnabled));
  updateSoundToggles();
  syncMusicToScreen();
});
menuEffectsToggle.addEventListener("click", () => {
  menuEffectsEnabled = !menuEffectsEnabled;
  localStorage.setItem("minikParcalarMenuEffects", String(menuEffectsEnabled));
  updateSoundToggles();
  playMenuSound();
});
gameMusicToggle.addEventListener("click", () => {
  gameMusicEnabled = !gameMusicEnabled;
  localStorage.setItem("minikParcalarGameMusic", String(gameMusicEnabled));
  updateSoundToggles();
  syncMusicToScreen();
});
gameEffectsToggle.addEventListener("click", () => {
  gameEffectsEnabled = !gameEffectsEnabled;
  localStorage.setItem("minikParcalarGameEffects", String(gameEffectsEnabled));
  updateSoundToggles();
  playGameSound("button");
});

document.addEventListener("pointerdown", syncMusicToScreen);
document.addEventListener("keydown", syncMusicToScreen);
updateSoundToggles();
renderMenuPreview();
