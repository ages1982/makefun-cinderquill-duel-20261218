// Cinderquill Duel — a complete card duel against the Archivist.
// Play cards with ink (energy), attack with ready creatures, break through
// Guards, and reduce the Archivist from 20 life to 0 before he shelves you.
// Mouse: click a glowing card to play it, click a ready creature then a
// target. Keys: 1-6 play, arrows choose attacker, Enter attacks the hero,
// Space ends the turn, R restarts, M mutes.
import { SUITS, buildDeck, cardById } from "./cards.js";
import { sound } from "./audio.js";

const W = 1280, H = 720;
const canvas = document.getElementById("game");
const statusEl = document.getElementById("status");
const ctx = canvas.getContext("2d");
let scale = 1, ox = 0, oy = 0;

function resize() {
  canvas.width = innerWidth; canvas.height = innerHeight;
  scale = Math.min(innerWidth / W, innerHeight / H);
  ox = (innerWidth - W * scale) / 2; oy = (innerHeight - H * scale) / 2;
}
addEventListener("resize", resize); resize();

const params = new URLSearchParams(location.search);
let seed = Number(params.get("seed") || (Date.now() % 100000));
function rng() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

const MAX_LIFE = 20, BOARD_MAX = 5, HAND_MAX = 7;
let screen = "title"; // title | play | win | loss
let P, A, round, turn, log, selected, busy, embers, shake;

function hero(name) {
  return { name, life: MAX_LIFE, deck: buildDeck(rng), hand: [], board: [], ink: 0, inkMax: 0, fatigue: 0 };
}
function drawCard(h) {
  if (!h.deck.length) { h.fatigue++; h.life -= h.fatigue; log = `${h.name} is out of pages: ${h.fatigue} fatigue.`; return; }
  if (h.hand.length < HAND_MAX) h.hand.push(h.deck.pop());
}
function newGame() {
  P = hero("You"); A = hero("The Archivist");
  round = 1; turn = "player"; selected = -1; busy = false; shake = 0;
  for (let i = 0; i < 4; i++) { drawCard(P); drawCard(A); }
  startTurn(P, true);
  log = "Your move. Click a glowing card to play it.";
  screen = "play";
  announce("Duel started. You have 20 life, the Archivist has 20.");
}
function startTurn(h, first = false) {
  h.inkMax = Math.min(8, h.inkMax + 1); h.ink = h.inkMax;
  for (const c of h.board) c.ready = true;
  if (!first) drawCard(h);
}
function announce(msg) { if (statusEl) statusEl.textContent = msg; }

function playCard(h, rival, index) {
  const card = h.hand[index];
  if (!card || card.cost > h.ink || h.board.length >= BOARD_MAX) return false;
  h.hand.splice(index, 1); h.ink -= card.cost;
  card.hp = card.health; card.ready = card.ability === "swift";
  h.board.push(card);
  log = `${h.name} plays ${card.name} (${card.power}/${card.health}).`;
  if (card.ability === "spark") { rival.life -= 2; log += " Spark burns the rival for 2."; sound.spark(); }
  if (card.ability === "mend") { h.life = Math.min(MAX_LIFE, h.life + 3); log += " Mend restores 3 life."; sound.heal(); }
  if (card.ability === "draw") { drawCard(h); log += " A page turns: draw a card."; sound.draw(); }
  sound.play();
  checkEnd();
  return true;
}
function guardsOf(h) { return h.board.filter((c) => c.ability === "guard"); }
function attack(attackerHero, defenderHero, atkIndex, defIndex) {
  // defIndex -1 means the hero's face; Guards must be attacked first.
  const atk = attackerHero.board[atkIndex];
  if (!atk || !atk.ready || screen !== "play") return false;
  const guards = guardsOf(defenderHero);
  if (guards.length && (defIndex < 0 || defenderHero.board[defIndex]?.ability !== "guard")) {
    log = "A Guard blocks the way — attack the Guard first."; return false;
  }
  atk.ready = false; sound.attack();
  if (defIndex < 0) {
    defenderHero.life -= atk.power; shake = 8;
    log = `${atk.name} strikes ${defenderHero.name} for ${atk.power}.`;
    sound.hurt();
  } else {
    const def = defenderHero.board[defIndex];
    def.hp -= atk.power; atk.hp -= def.power;
    log = `${atk.name} clashes with ${def.name}: ${atk.power} dealt, ${def.power} taken.`;
    if (def.hp <= 0) { defenderHero.board.splice(defIndex, 1); log += ` ${def.name} burns away.`; }
    if (atk.hp <= 0) { attackerHero.board.splice(atkIndex, 1); log += ` ${atk.name} falls.`; }
  }
  selected = -1;
  checkEnd();
  return true;
}
function checkEnd() {
  if (screen !== "play") return;
  if (A.life <= 0) { screen = "win"; sound.win(); announce("Victory. The Archivist is shelved."); }
  else if (P.life <= 0) { screen = "loss"; sound.loss(); announce("Defeat. You have been shelved."); }
}

function endPlayerTurn() {
  if (screen !== "play" || turn !== "player" || busy) return;
  turn = "archivist"; selected = -1; busy = true;
  log = "The Archivist turns a page…"; sound.turn();
  setTimeout(archivistTurn, 650);
}
function archivistTurn() {
  if (screen !== "play") { busy = false; return; }
  startTurn(A);
  // Play the most expensive affordable cards first.
  let guard = 0;
  while (guard++ < 8) {
    const idx = A.hand.map((c, i) => [c.cost, i]).filter(([cost]) => cost <= A.ink)
      .sort((a, b) => b[0] - a[0])[0]?.[1];
    if (idx === undefined || A.board.length >= BOARD_MAX) break;
    if (!playCard(A, P, idx)) break;
    if (screen !== "play") { busy = false; return; }
  }
  // Attack: kill a Guard if possible, trade up, otherwise go face.
  for (let i = A.board.length - 1; i >= 0 && screen === "play"; i--) {
    const atk = A.board[i];
    if (!atk || !atk.ready) continue;
    const pGuards = P.board.map((c, j) => [c, j]).filter(([c]) => c.ability === "guard");
    let target = -1;
    if (pGuards.length) target = pGuards.sort((a, b) => a[0].hp - b[0].hp)[0][1];
    else {
      const kill = P.board.map((c, j) => [c, j]).find(([c]) => c.hp <= atk.power && c.power >= 3);
      target = kill ? kill[1] : -1;
    }
    attack(A, P, i, target);
  }
  if (screen !== "play") { busy = false; return; }
  round++; turn = "player"; busy = false;
  startTurn(P); sound.turn();
  log = `Round ${round}. Your ink refills to ${P.ink}.`;
  announce(`Round ${round}. Your life ${P.life}, Archivist life ${A.life}.`);
}

// ---------- deterministic screenshot presets (?shot=…) ----------
function preset(name) {
  P = hero("You"); A = hero("The Archivist");
  round = 6; turn = "player"; selected = 1; busy = false; shake = 0;
  P.life = 14; A.life = 11; P.ink = 4; P.inkMax = 6; A.ink = 2; A.inkMax = 6;
  const put = (h, id, hp, ready) => { const c = cardById(id); c.hp = hp; c.ready = ready; h.board.push(c); };
  put(A, "thorn-warden", 4, true); put(A, "ash-knight", 3, true); put(A, "glass-eel", 2, false);
  put(P, "cinder-fox", 2, true); put(P, "moss-golem", 5, true); put(P, "paper-comet", 2, true);
  P.hand = ["spark-imp", "tide-scribe", "gilded-owl", "pyre-drake", "ink-sprite"].map(cardById);
  A.hand = ["ash-knight", "bramble-pup", "star-cartographer", "cinder-fox"].map(cardById);
  log = "Cinder Fox is ready. The Thorn Warden guards the Archivist (11 life).";
  screen = name === "title" ? "title" : name === "win" ? "win" : name === "loss" ? "loss" : "play";
  if (screen === "win") A.life = 0;
  if (screen === "loss") P.life = 0;
}
embers = Array.from({ length: 70 }, () => ({ x: rng() * W, y: rng() * H, r: 1 + rng() * 2.4, s: 0.2 + rng() * 0.7 }));
if (params.get("shot")) preset(params.get("shot"));
else { P = hero("You"); A = hero("The Archivist"); round = 1; turn = "player"; selected = -1; busy = false; shake = 0; log = ""; }

// ---------- drawing ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(s, x, y, size, color = "#fff", align = "center", bold = true) {
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.font = `${bold ? "700" : "400"} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(s, x, y);
}
function wrap(s, x, y, maxW, size, color, lh = 15) {
  ctx.font = `400 ${size}px Georgia, serif`; ctx.fillStyle = color; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const words = s.split(" "); let line = "", yy = y;
  for (const w of words) {
    if (ctx.measureText(line + " " + w).width > maxW && line) { ctx.fillText(line, x, yy); yy += lh; line = w; }
    else line = line ? line + " " + w : w;
  }
  if (line) ctx.fillText(line, x, yy);
}
function suitGlyph(suit, x, y, r, color) {
  ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = color;
  if (suit === "ember") { // flame
    ctx.beginPath(); ctx.moveTo(x, y - r);
    ctx.bezierCurveTo(x + r, y - r * 0.2, x + r * 0.7, y + r * 0.6, x, y + r);
    ctx.bezierCurveTo(x - r * 0.7, y + r * 0.6, x - r, y - r * 0.2, x, y - r); ctx.fill();
  } else if (suit === "tide") { // drop
    ctx.beginPath(); ctx.moveTo(x, y - r);
    ctx.bezierCurveTo(x + r * 0.9, y + r * 0.3, x + r * 0.6, y + r, x, y + r);
    ctx.bezierCurveTo(x - r * 0.6, y + r, x - r * 0.9, y + r * 0.3, x, y - r); ctx.fill();
  } else if (suit === "thorn") { // leaf
    ctx.beginPath(); ctx.moveTo(x - r * 0.8, y + r * 0.8);
    ctx.quadraticCurveTo(x - r * 0.8, y - r * 0.8, x + r * 0.9, y - r * 0.9);
    ctx.quadraticCurveTo(x + r * 0.8, y + r * 0.8, x - r * 0.8, y + r * 0.8); ctx.fill();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - r * 0.7, y + r * 0.7); ctx.lineTo(x + r * 0.7, y - r * 0.7); ctx.stroke();
  } else { // star
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawBackground(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#1b1030"); g.addColorStop(0.5, "#2a1440"); g.addColorStop(1, "#120a24");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // library shelves at the edges
  for (const sx of [18, W - 118]) {
    ctx.fillStyle = "rgba(0,0,0,0.35)"; rr(sx, 70, 100, 560, 8); ctx.fill();
    for (let shelf = 0; shelf < 5; shelf++) {
      let bx = sx + 8;
      for (let b = 0; b < 6; b++) {
        const bw = 9 + ((shelf * 7 + b * 13) % 8), bh = 62 + ((shelf * 11 + b * 7) % 26);
        ctx.fillStyle = ["#6d2b3a", "#24506b", "#3f6034", "#7a5a12", "#4a2d6d", "#7a3b16"][(shelf + b) % 6];
        ctx.fillRect(bx, 150 + shelf * 108 - bh, bw, bh);
        bx += bw + 3;
      }
      ctx.fillStyle = "#3a2415"; ctx.fillRect(sx + 4, 150 + shelf * 108, 92, 7);
    }
  }
  // the great table
  const tg = ctx.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, 560);
  tg.addColorStop(0, "#14524a"); tg.addColorStop(0.75, "#0d3d38"); tg.addColorStop(1, "#082a28");
  ctx.fillStyle = tg;
  ctx.beginPath(); ctx.ellipse(W / 2, H / 2 + 6, 520, 292, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#c9a24d"; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = "rgba(201,162,77,0.4)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(W / 2, H / 2 + 6, 492, 266, 0, 0, Math.PI * 2); ctx.stroke();
  // rising embers
  for (const e of embers) {
    const y = (e.y - t * 0.02 * e.s) % H;
    ctx.fillStyle = "rgba(255,170,80,0.55)";
    ctx.beginPath(); ctx.arc(e.x + Math.sin(t * 0.001 + e.y) * 8, y < 0 ? y + H : y, e.r, 0, Math.PI * 2); ctx.fill();
  }
}
function renderCard(card, x, y, w, h, opts = {}) {
  const suit = SUITS[card.suit];
  ctx.save();
  if (opts.dim) ctx.globalAlpha = 0.62;
  ctx.shadowColor = opts.glow ? "#ffe27a" : "rgba(0,0,0,0.55)";
  ctx.shadowBlur = opts.glow ? 22 : 10; ctx.shadowOffsetY = 5;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, "#fdf6e3"); g.addColorStop(1, "#ecd9ae");
  ctx.fillStyle = g; rr(x, y, w, h, 12); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = opts.selected ? "#ffe27a" : suit.dark; ctx.lineWidth = opts.selected ? 5 : 3;
  rr(x, y, w, h, 12); ctx.stroke();
  // art window
  const ag = ctx.createLinearGradient(x, y + 30, x, y + h * 0.58);
  ag.addColorStop(0, suit.dark); ag.addColorStop(1, suit.color);
  ctx.fillStyle = ag; rr(x + 8, y + 32, w - 16, h * 0.42, 8); ctx.fill();
  suitGlyph(card.suit, x + w / 2, y + 32 + h * 0.21, Math.min(w, h) * 0.17, card.suit === "ember" ? "#ffb35c" : card.suit === "thorn" ? "#c8ffb8" : "rgba(255,255,255,0.92)");
  if (card.ability === "guard") text("🛡 GUARD", x + w / 2, y + 40, 13, "#fff");
  // name + cost
  text(card.name, x + 36, y + 17, card.name.length > 10 ? 10 : 13, "#2a1a0d", "left");
  ctx.fillStyle = "#2456a6"; ctx.beginPath(); ctx.arc(x + 17, y + 17, 14, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#bcd7ff"; ctx.lineWidth = 2; ctx.stroke();
  text(String(card.cost), x + 17, y + 18, 17, "#fff");
  wrap(card.text, x + w / 2, y + h * 0.70, w - 18, 13, "#4a3520", 15);
  // power / health
  ctx.fillStyle = "#8a5a12"; ctx.beginPath(); ctx.arc(x + 19, y + h - 19, 15, 0, Math.PI * 2); ctx.fill();
  text("⚔" + card.power, x + 19, y + h - 18, 14, "#fff");
  const hp = card.hp ?? card.health;
  ctx.fillStyle = hp < card.health ? "#c0392b" : "#a93226";
  ctx.beginPath(); ctx.arc(x + w - 19, y + h - 19, 15, 0, Math.PI * 2); ctx.fill();
  text("♥" + hp, x + w - 19, y + h - 18, 14, "#fff");
  text(SUITS[card.suit].name.toUpperCase(), x + w / 2, y + h - 18, 11, suit.dark);
  ctx.restore();
}
function drawCardBack(x, y, w, h) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, "#4a2d6d"); g.addColorStop(1, "#241040");
  ctx.fillStyle = g; rr(x, y, w, h, 12); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#c9a24d"; ctx.lineWidth = 3; rr(x, y, w, h, 12); ctx.stroke();
  ctx.strokeStyle = "rgba(201,162,77,0.6)"; ctx.lineWidth = 1.5; rr(x + 8, y + 8, w - 16, h - 16, 8); ctx.stroke();
  suitGlyph("ember", x + w / 2, y + h / 2 - 8, 22, "#ffb35c");
  text("CINDERQUILL", x + w / 2, y + h - 24, w < 80 ? 8 : 11, "#e8cf8f");
  ctx.restore();
}
function drawHero(h, x, y, isPlayer) {
  ctx.save();
  ctx.fillStyle = "rgba(10,6,24,0.78)"; rr(x, y, 200, 86, 14); ctx.fill();
  ctx.strokeStyle = "#c9a24d"; ctx.lineWidth = 2; rr(x, y, 200, 86, 14); ctx.stroke();
  // portrait
  ctx.fillStyle = isPlayer ? "#24506b" : "#5b2140";
  ctx.beginPath(); ctx.arc(x + 42, y + 43, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#e8cf8f"; ctx.lineWidth = 3; ctx.stroke();
  text(isPlayer ? "🧙" : "🦉", x + 42, y + 45, 34, "#fff");
  text(h.name.toUpperCase(), x + 84, y + 24, 14, "#ffe9b0", "left");
  text(`♥ ${h.life}`, x + 84, y + 48, 20, h.life <= 6 ? "#ff8a7a" : "#fff", "left");
  text(`deck ${h.deck.length}`, x + 192, y + 48, 13, "#cfd8ff", "right");
  // ink pips
  for (let i = 0; i < Math.max(h.inkMax, 1); i++) {
    ctx.fillStyle = i < h.ink ? "#4fc3e8" : "rgba(255,255,255,0.18)";
    ctx.beginPath(); ctx.arc(x + 90 + i * 12, y + 70, 5.5, 0, Math.PI * 2); ctx.fill();
  }
  text(`ink ${h.ink}/${h.inkMax}`, x + 192, y + 70, 13, "#bfe9ff", "right");
  ctx.restore();
}
const boardPos = (i, n, y) => [W / 2 + (i - (n - 1) / 2) * 132 - 59, y];
function drawBoard(h, y, isPlayer) {
  if (!h.board.length) text("— empty row —", W / 2, y + 78, 16, "rgba(255,255,255,0.45)");
  h.board.forEach((card, i) => {
    const [x, yy] = boardPos(i, h.board.length, y);
    renderCard(card, x, yy, 118, 152, {
      glow: isPlayer && turn === "player" && card.ready,
      selected: isPlayer && selected === i,
      dim: !card.ready,
    });
    if (isPlayer && turn === "player" && card.ready) text("READY", x + 59, yy + 166, 13, "#ffe27a");
  });
}
function drawHand() {
  const n = P.hand.length, w = 122, h = 158, gap = Math.min(128, 760 / Math.max(n, 1));
  P.hand.forEach((card, i) => {
    const x = W / 2 + (i - (n - 1) / 2) * gap - w / 2;
    const playable = turn === "player" && !busy && card.cost <= P.ink && P.board.length < BOARD_MAX;
    renderCard(card, x, H - h - 12 - (playable ? 10 : 0), w, h, { glow: playable, dim: !playable && turn === "player" });
  });
}
function button(x, y, w, h, label, enabled) {
  ctx.save();
  ctx.fillStyle = enabled ? "#b8860b" : "rgba(90,80,60,0.6)";
  rr(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = enabled ? "#ffe27a" : "#776"; ctx.lineWidth = 2; rr(x, y, w, h, 12); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, 19, enabled ? "#fff8e0" : "#bbb");
  ctx.restore();
}
function drawPlay(t) {
  // opponent hand (backs) + hero
  const n = A.hand.length;
  for (let i = 0; i < n; i++) drawCardBack(W / 2 + (i - (n - 1) / 2) * 74 - 34, 14, 68, 92);
  drawHero(A, 128, 18, false);
  drawHero(P, 128, H - 104, true);
  drawBoard(A, 128, false);
  drawBoard(P, 356, true);
  // centre banner + log
  ctx.fillStyle = "rgba(10,6,24,0.72)"; rr(W / 2 - 330, 300, 660, 44, 22); ctx.fill();
  ctx.strokeStyle = "rgba(201,162,77,0.7)"; ctx.lineWidth = 1.5; rr(W / 2 - 330, 300, 660, 44, 22); ctx.stroke();
  text(`ROUND ${round} · ${turn === "player" ? "YOUR TURN" : "ARCHIVIST'S TURN"}`, W / 2, 314, 15, "#ffe27a");
  text(log, W / 2, 334, 14, "#fff", "center", false);
  drawHand();
  button(1032, H - 96, 150, 56, "END TURN ⏎", turn === "player" && !busy);
  text("Space = end turn · R = restart · M = sound" + (sound.muted ? " (muted)" : ""), 1107, H - 22, 12, "rgba(255,255,255,0.65)", "center", false);
  if (selected >= 0) text("Choose a target: click an enemy creature, or the Archivist himself.", W / 2, 540, 16, "#ffe27a");
}
function drawTitle() {
  drawBoardPreview();
  ctx.fillStyle = "rgba(8,4,20,0.55)"; ctx.fillRect(0, 0, W, H);
  suitGlyph("ember", W / 2, 128, 46, "#ffb35c");
  text("CINDERQUILL", W / 2, 212, 84, "#ffe9b0");
  text("D U E L", W / 2, 272, 40, "#ffb35c");
  wrap("The library is burning and the Archivist is shelving souls. Play ember, tide, thorn and star cards, command your creatures, break his Guards — and bring his 20 life to ash before he files you away forever.",
    W / 2, 336, 760, 20, "#f3e9d2", 27);
  const tips = ["🖱 Click a glowing card to play it (cost = ink ◆)", "⚔ Click a READY creature, then click its target", "🛡 Guards must be attacked first · Space ends your turn"];
  tips.forEach((s, i) => text(s, W / 2, 424 + i * 34, 19, "#cfd8ff", "center", false));
  button(W / 2 - 140, 548, 280, 64, "▶  START THE DUEL", true);
  text("Keyboard + mouse · sound on · a complete duel in about five minutes", W / 2, 648, 15, "rgba(255,255,255,0.7)", "center", false);
}
function drawBoardPreview() {
  for (let i = 0; i < 5; i++) drawCardBack(300 + i * 150, 24, 96, 130);
  const demo = ["pyre-drake", "moss-golem", "gilded-owl"].map(cardById);
  demo.forEach((c, i) => { c.hp = c.health; renderCard(c, 150 + i * 160, 500, 138, 180, { glow: i === 1 }); });
  const demo2 = ["drowned-oracle", "cinder-fox", "paper-comet"].map(cardById);
  demo2.forEach((c, i) => { c.hp = c.health; renderCard(c, 760 + i * 160, 500, 138, 180, { glow: i === 1 }); });
}
function drawEnd(win) {
  drawPlay(0);
  ctx.fillStyle = win ? "rgba(30,20,4,0.72)" : "rgba(20,4,10,0.78)"; ctx.fillRect(0, 0, W, H);
  suitGlyph(win ? "star" : "ember", W / 2, 190, 52, win ? "#ffd166" : "#ff7a45");
  text(win ? "VICTORY!" : "DEFEAT", W / 2, 282, 92, win ? "#ffe27a" : "#ff9a8a");
  wrap(win
    ? `The Archivist's catalogue burns to a single warm page. You win with ${P.life} life to spare in round ${round} — the library, and everyone in it, is free.`
    : `The Archivist stamps your card SHELVED and closes the great book. He keeps ${A.life} life — shuffle up and duel him again.`,
    W / 2, 368, 720, 21, "#f3e9d2", 29);
  text(`Final life — You ♥ ${Math.max(P.life, 0)}   ·   The Archivist ♥ ${Math.max(A.life, 0)}   ·   Rounds ${round}`, W / 2, 452, 20, "#cfd8ff");
  button(W / 2 - 150, 508, 300, 64, "↻  DUEL AGAIN (R)", true);
}
function frame(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#0b0618"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const sx = shake ? (rng() - 0.5) * shake : 0;
  if (shake > 0) shake *= 0.85;
  ctx.setTransform(scale, 0, 0, scale, ox + sx * scale, oy);
  drawBackground(t);
  if (screen === "title") drawTitle();
  else if (screen === "play") drawPlay(t);
  else drawEnd(screen === "win");
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- input ----------
function toGame(e) { return [(e.clientX - ox) / scale, (e.clientY - oy) / scale]; }
const inRect = (x, y, rx, ry, w, h) => x >= rx && x <= rx + w && y >= ry && y <= ry + h;
canvas.addEventListener("click", (e) => {
  const [x, y] = toGame(e);
  if (screen === "title") { if (inRect(x, y, W / 2 - 140, 548, 280, 64)) newGame(); return; }
  if (screen === "win" || screen === "loss") { if (inRect(x, y, W / 2 - 150, 508, 300, 64)) newGame(); return; }
  if (turn !== "player" || busy) return;
  if (inRect(x, y, 1032, H - 96, 150, 56)) { endPlayerTurn(); return; }
  // attack target: enemy board or hero panel
  if (selected >= 0) {
    for (let i = 0; i < A.board.length; i++) {
      const [bx, by] = boardPos(i, A.board.length, 128);
      if (inRect(x, y, bx, by, 118, 152)) { attack(P, A, selected, i); return; }
    }
    if (inRect(x, y, 128, 18, 200, 86) || y < 120) { attack(P, A, selected, -1); return; }
  }
  // choose attacker
  for (let i = 0; i < P.board.length; i++) {
    const [bx, by] = boardPos(i, P.board.length, 356);
    if (inRect(x, y, bx, by, 118, 152) && P.board[i].ready) {
      selected = selected === i ? -1 : i; sound.draw(); return;
    }
  }
  // play a hand card
  const n = P.hand.length, gap = Math.min(128, 760 / Math.max(n, 1));
  for (let i = n - 1; i >= 0; i--) {
    const hx = W / 2 + (i - (n - 1) / 2) * gap - 61;
    if (inRect(x, y, hx, H - 180, 122, 168)) {
      if (!playCard(P, A, i)) log = P.board.length >= BOARD_MAX ? "Your row is full (5 creatures)." : "Not enough ink for that card yet.";
      return;
    }
  }
});
addEventListener("keydown", (e) => {
  if (e.key === "m" || e.key === "M") { sound.toggleMute(); return; }
  if (screen === "title" && (e.key === "Enter" || e.key === " ")) { newGame(); return; }
  if ((screen === "win" || screen === "loss") && (e.key === "r" || e.key === "R" || e.key === "Enter")) { newGame(); return; }
  if (screen !== "play" || turn !== "player" || busy) return;
  if (e.key === " ") { e.preventDefault(); endPlayerTurn(); }
  else if (e.key === "r" || e.key === "R") newGame();
  else if (/^[1-7]$/.test(e.key)) {
    const i = Number(e.key) - 1;
    if (P.hand[i] && !playCard(P, A, i)) log = "Not enough ink, or your row is full.";
  } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
    const ready = P.board.map((c, i) => c.ready ? i : -1).filter((i) => i >= 0);
    if (ready.length) {
      const cur = ready.indexOf(selected);
      selected = ready[(cur + (e.key === "ArrowRight" ? 1 : ready.length - 1)) % ready.length];
    }
  } else if (e.key === "Enter" && selected >= 0) {
    const g = A.board.findIndex((c) => c.ability === "guard");
    attack(P, A, selected, g);
  } else if (e.key === "Escape") selected = -1;
});
