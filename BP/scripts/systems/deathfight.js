// ===================================================================================================================
// DEATH FIGHT (PvP event)  -  /opr > Events > Death Fight  (Owner)   and   /deathfight (every player)
//
// Nothing is built.  The Owner stands somewhere and sets the ARENA there: a square of 50 x 50 or 100 x 100 around him, the
// ground where he stands = the floor.
//   * a BORDER of red particles shows the square (only near the players: no lag); nobody can leave it (pushed back)
//   * nobody can dig / go lower than 7 blocks under the floor (blocks lower than that can't be broken, a player who gets
//     there is put back on top)
//   * inside: build, break, fight, everything
//   * the KIT: the Owner fills a shulker box with what he wants, places it, looks at it and saves it.  When the game starts
//     every player stands ON his own copy of that shulker box (same things for everybody), opens it and takes the things;
//     an empty kit box disappears (it can't be broken / picked up)
//   * every player starts at least 7 blocks away from every other player
//   * the own things of every player + his XP go into a hidden locker (deep under the arena, like Sky Wars) and into the
//     loot record; they come back EXACTLY when he is out.  Buying / selling is off for the players while they play.
//   * OUT = dying or leaving the game.  Every player who is out gets the PARTICIPATION prize (default $40,000); the last
//     one alive (the winner) gets the WINNER prize instead.  Time over: the most kills wins.
//   * after the game the land of the arena is put back as it was (optional, default ON) and the items on the ground go
// ===================================================================================================================
import { world, system, GameMode, BlockVolume, StructureSaveMode, CommandPermissionLevel, CustomCommandStatus } from "@minecraft/server";
import { makeOpr, set, open, hdr, COLS, SHORT_ROWS, backBtn, status } from "../smp/ui.js";
import { confirmOpr as confirm } from "./forms.js";
import { isOwner, slog, econLocks } from "./staffcore.js";
import { oprMsg } from "./oprlang.js";
import { pick } from "./arextra.js";
import { perm } from "./spawnbuild.js";
import { lockerAt, lockerBlocks } from "./skywarsdesign.js";
import { storeInv, giveBack, addRecord, markRecord, lootGivers } from "./skywars.js";
import { stats, addMoney, addMoneyById, touch } from "../data.js";
import { exOf } from "../smp/store.js";
import { tpGuards } from "./util.js";
import { dfState } from "./dfstate.js";

// solo game: clan mates who play can hurt each other (the clan friendly-fire protection is off between them)
import { soloFights } from "./clanstate.js";
soloFights.push((a, b) => !!(G && G.alive.includes(a) && G.alive.includes(b)));


const KEY = "df:arena", CFG = "df:cfg", MKEY = "df:m", PEND = "df:pend", KIT = "smp:df_kit", LOCK_BAK = "smp:df_lock", TILE = "smp:df_t";
const SIZES = [50, 100], MINUTES = [5, 10, 15, 20, 30], WIN_PRIZES = [0, 50000, 100000, 200000, 500000], PART_PRIZES = [0, 10000, 20000, 40000, 50000];
const COUNTS = [10, 30, 60], GAP = 7, DEPTH = 7, MAX_PLAYERS = 20;
const say = (p, m) => { try { p.sendMessage(oprMsg(p, m)); } catch (e) { /* ignore */ } };
const tell = (p, en, ar) => { try { p.sendMessage(pick(p, en, ar)); } catch (e) { /* ignore */ } };
const bar = (p, m) => { try { p.onScreenDisplay.setActionBar(m); } catch (e) { /* ignore */ } };
const title = (p, t, sub, stay = 40) => { try { p.onScreenDisplay.setTitle(t, { subtitle: sub ?? "", fadeInDuration: 2, stayDuration: stay, fadeOutDuration: 8 }); } catch (e) { /* ignore */ } };
const sound = (p, s, o) => { try { p.playSound(s, o); } catch (e) { /* ignore */ } };
const owner = (p) => { try { return isOwner(p); } catch (e) { return false; } };
const readJson = (k, d) => { try { const v = world.getDynamicProperty(k); return typeof v === "string" ? JSON.parse(v) : d; } catch (e) { return d; } };
const writeJson = (k, v) => { try { world.setDynamicProperty(k, v == null ? undefined : JSON.stringify(v)); } catch (e) { /* ignore */ } };
const online = (id) => world.getAllPlayers().find((p) => p.id === id);
const money = (n) => "$" + Number(n).toLocaleString("en-US");
const K = (x, y, z) => x + "," + y + "," + z;

// ---------------------------------------------------------------- the arena { d, cx, cz, y0, size }  +  settings
let A;
const arena = () => { if (A === undefined) A = readJson(KEY, null); return A; };
const half = (a) => Math.floor(a.size / 2);
const inside = (a, x, z, m = 0) => Math.abs(x - a.cx - 0.5) <= half(a) - m && Math.abs(z - a.cz - 0.5) <= half(a) - m;
let cfg = null;
const conf = () => (cfg ??= { size: 50, minutes: 15, win: 100000, part: 40000, repair: true, roster: [], kit: false, kitN: 0, border: true, count: 10, ...readJson(CFG, {}) });
const saveCfg = () => writeJson(CFG, conf());
const dimOf = (a) => { try { return world.getDimension(a.d); } catch (e) { return null; } };
/** the locker room: deep under the floor (nobody can dig there: the floor - 7 is the limit) */
const lockerBase = (a) => ({ d: a.d, cx: a.cx, cy: a.y0 - 20, cz: a.cz });

// ---------------------------------------------------------------- lockers + pending give-backs (the same lockers as Sky Wars)
const pend = () => readJson(PEND, {});
const keepPending = (id, rec) => { if (rec.done) return; const all = pend(); all[id] = rec; writeJson(PEND, all); };
const alivePl = (p) => { try { return (p.getComponent("minecraft:health")?.currentValue ?? 1) > 0; } catch (e) { return true; } };
function giveBackOrKeep(id, rec) {
  if (rec.done) return true;
  const p = online(id), a = G?.lk ?? readJson("df:lk", null);
  if (p && a && alivePl(p) && giveBack(a, p, rec)) { rec.done = 1; if (G?.pl[id]) saveG(); return true; }
  keepPending(id, rec); return false;
}
system.runInterval(() => {
  const all = pend(), ids = Object.keys(all);
  const lk = readJson("df:lk", null);
  if (!ids.length) { if (lk && !G && !busy) restoreLockers(lk); return; }
  if (!lk) return;
  let changed = false;
  for (const id of ids) {
    if (G?.pl[id] && G.alive.includes(id)) continue;
    const p = online(id); if (!p || !alivePl(p)) continue;
    if (all[id].done || giveBack(lk, p, all[id])) { all[id].done = 1; if (G?.pl[id]) { G.pl[id].done = 1; saveG(); } delete all[id]; changed = true; tell(p, "§a[Death Fight] Your own things and your XP are back.", "§a[قتال الموت] رجعت لك أغراضك والـ XP."); }
  }
  if (changed) writeJson(PEND, Object.keys(all).length ? all : null);
  try { const l = lockerAt(0); dimOf(lk).runCommand(`tickingarea add circle ${lk.cx + l.x} ${lk.cy + l.y} ${lk.cz + l.z} 2 smp_df_lock true`); } catch (e) { /* ignore */ }
}, 40);
lootGivers.death = (staff, r, now) => {
  if (G?.alive.includes(r.pid)) { say(staff, "§c[Death Fight] He is playing right now - it comes back when he is out."); return false; }
  const all = pend(), rec = all[r.pid] ?? G?.pl[r.pid], lk = readJson("df:lk", null);
  if (rec && lk && !rec.done && giveBack(lk, now, rec)) { rec.done = 1; delete all[r.pid]; writeJson(PEND, Object.keys(all).length ? all : null); markRecord(r.id, "returned", staff.name); return true; }
  say(staff, "§c[Death Fight] Not in a locker any more (already given back?)."); return false;
};
/** the locker room is put back as the ground was (after everybody got his things) */
function restoreLockers(lk) {
  const dim = dimOf(lk); if (!dim) return;
  try { world.structureManager.place(LOCK_BAK, dim, { x: lk.cx - 12, y: lk.cy - 3, z: lk.cz - 1 }); world.structureManager.delete(LOCK_BAK); } catch (e) { return; }
  writeJson("df:lk", null);
  try { dim.runCommand("tickingarea remove smp_df_lock"); } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------- the game
// G = { phase, until, pl: { id: rec }, alive, order, kills, hit, kits: Map(key -> true), end, lk, win, part, tiles }
let G = null, busy = false;
const saveG = () => writeJson(MKEY, G ? { pl: G.pl } : null);
export const dfView = () => (G ? { phase: G.phase, alive: [...G.alive] } : null);
system.runTimeout(() => { if (G) return; const old = readJson(MKEY, null); if (!old?.pl) return; writeJson(MKEY, null); for (const [id, rec] of Object.entries(old.pl)) if (!rec.done) keepPending(id, rec); }, 60);
const homeOf = (p) => { try { const h = (exOf(p.id).homes ?? [])[0]; return h ? { x: h.x, y: h.y, z: h.z, d: h.d } : null; } catch (e) { return null; } };
const inGame = (p) => !!(G && G.alive.includes(p.id));
const toAll = (fn) => { const a = arena(); for (const p of world.getAllPlayers()) { try { const l = p.location; if (G?.pl[p.id] || (a && p.dimension.id === a.d && inside(a, l.x, l.z, -20))) fn(p); } catch (e) { /* ignore */ } } };

/** the top of the ground at x z inside the arena (never deeper than the depth limit) */
function topAt(dim, a, x, z) {
  try { const b = dim.getTopmostBlock({ x, z }); if (b && b.y >= a.y0 - DEPTH) return b.y; } catch (e) { /* not loaded */ }
  return a.y0 - 1;
}
/** n spawn places, at least GAP blocks from each other and 3 from the border */
function spots(a, n) {
  const H = half(a) - 3, out = [];
  for (let tries = 0; out.length < n && tries < 4000; tries++) {
    const x = a.cx + Math.floor((Math.random() * 2 - 1) * H), z = a.cz + Math.floor((Math.random() * 2 - 1) * H);
    if (out.every((s) => Math.hypot(s.x - x, s.z - z) >= GAP)) out.push({ x, z });
  }
  for (let i = 0; out.length < n; i++) { const k = Math.ceil(Math.sqrt(n)), st = (2 * H) / k; out.push({ x: a.cx - H + Math.floor((i % k) * st), z: a.cz - H + Math.floor(Math.floor(i / k) * st) }); }
  return out;
}

export function startDf(player) {
  if (!owner(player)) return { err: "Only the Owner can start a game." };
  const a = arena(); if (!a) return { err: "Set the arena first." };
  if (busy || G) return { err: "A game is already running." };
  const c = conf(), waiting = pend(), ids = c.roster.filter((id) => online(id) && !waiting[id]).slice(0, MAX_PLAYERS);
  if (ids.length < 2) return { err: "Choose at least 2 online players." };
  const dim = dimOf(a); if (!dim) return { err: "The arena world is not loaded." };
  busy = true;
  G = { phase: "prep", until: 0, pl: {}, alive: [], order: [], kills: {}, hit: {}, kits: new Map(), end: 0, win: c.win, part: c.part, minutes: c.minutes, tiles: [] };
  system.runJob((function* () {
    try {
      const H = half(a);
      try { dim.runCommand(`tickingarea add ${a.cx - H - 2} ${a.y0} ${a.cz - H - 2} ${a.cx + H + 2} ${a.y0} ${a.cz + H + 2} smp_df_area true`); } catch (e) { /* ignore */ }
      for (let i = 0; i < 100; i++) { try { if (dim.getBlock({ x: a.cx - H, y: a.y0, z: a.cz - H }) && dim.getBlock({ x: a.cx + H, y: a.y0, z: a.cz + H })) break; } catch (e) { /* ignore */ } yield; }
      // the land is saved (to put it back after the game)
      if (conf().repair) {
        for (let x = a.cx - H; x <= a.cx + H; x += 51) for (let z = a.cz - H; z <= a.cz + H; z += 51) {
          const id = TILE + G.tiles.length;
          try { try { world.structureManager.delete(id); } catch (e) { /* none */ } world.structureManager.createFromWorld(id, dim, { x, y: a.y0 - DEPTH - 1, z }, { x: Math.min(x + 50, a.cx + H), y: a.y0 + 40, z: Math.min(z + 50, a.cz + H) }, { saveMode: StructureSaveMode.World, includeEntities: false, includeBlocks: true }); G.tiles.push({ id, x, y: a.y0 - DEPTH - 1, z }); } catch (e) { console.warn("[deathfight] backup: " + e); }
          yield;
        }
      }
      // the locker room deep under the floor (the ground there is saved first)
      const lk = readJson("df:lk", null) ?? lockerBase(a);
      if (!readJson("df:lk", null)) {
        try { try { world.structureManager.delete(LOCK_BAK); } catch (e) { /* none */ } world.structureManager.createFromWorld(LOCK_BAK, dim, { x: lk.cx - 12, y: lk.cy - 3, z: lk.cz - 1 }, { x: lk.cx + 11, y: lk.cy - 1, z: lk.cz + 3 }, { saveMode: StructureSaveMode.World, includeEntities: false, includeBlocks: true }); } catch (e) { console.warn("[deathfight] locker backup: " + e); }
        for (const b of lockerBlocks()) { try { dim.getBlock({ x: lk.cx + b.x, y: lk.cy + b.y, z: lk.cz + b.z })?.setPermutation(perm(b.id, b.st)); } catch (e) { /* ignore */ } }
        writeJson("df:lk", lk);
      }
      G.lk = lk;
      yield;
      const places = spots(a, ids.length);
      // lockers still holding the things of players from an earlier game (they were away) are not used again
      const busyLockers = new Set(Object.values(pend()).map((r) => r.locker)), free = [...Array(20).keys()].filter((k) => !busyLockers.has(k));
      let n = 0;
      for (const id of ids.slice().sort(() => Math.random() - 0.5)) {
        const p = online(id); if (!p) continue;
        const l = p.location; let gm; try { gm = p.getGameMode(); } catch (e) { gm = undefined; }
        let lv = 0, xp = 0; try { lv = p.level; xp = p.xpEarnedAtCurrentLevel; } catch (e) { /* ignore */ }
        if (n >= free.length) { say(player, "§c[Death Fight] No free locker for " + p.name + " (too many players are still away)."); continue; }
        const st = storeInv(lk, p, free[n]);
        if (!st) { say(player, "§c[Death Fight] A locker is missing or not empty: " + p.name + " can not play (his things were NOT touched)."); continue; }
        const hid = "h" + Date.now().toString(36) + "d" + n;
        addRecord({ id: hid, g: "death", pid: id, n: p.name, t: Date.now(), lv, xp, items: st.items, st: "locked", w: Math.floor(l.x) + " " + Math.floor(l.y) + " " + Math.floor(l.z) + " " + p.dimension.id });
        const s = places[n], top = topAt(dim, a, s.x, s.z);
        const sp = { x: s.x, y: top + (conf().kit ? 2 : 1), z: s.z };
        G.pl[id] = { n: p.name, gm, back: { x: l.x, y: l.y, z: l.z, d: p.dimension.id }, home: homeOf(p), map: st.map, lv, xp, locker: free[n], hid, sp };
        G.alive.push(id); n++; saveG();
        try { econLocks.add(id); } catch (e) { /* ignore */ }
        if (conf().kit) { try { world.structureManager.place(KIT, dim, { x: s.x, y: top + 1, z: s.z }); G.kits.set(K(s.x, top + 1, s.z), true); } catch (e) { console.warn("[deathfight] kit: " + e); } }
        try { p.teleport({ x: sp.x + 0.5, y: sp.y, z: sp.z + 0.5 }, { dimension: dim, facingLocation: { x: a.cx, y: a.y0 + 1, z: a.cz } }); } catch (e) { /* ignore */ }
        try { p.setGameMode(GameMode.Survival); p.getComponent("minecraft:health")?.resetToMaxValue(); p.addEffect("saturation", 60, { amplifier: 10, showParticles: false }); } catch (e) { /* ignore */ }
        tell(p, "§4§l[Death Fight] §r§fOpen the shulker box under your feet and take your kit! §7Stay inside the red border, don't dig deeper than 7 blocks. Last one alive wins §a" + money(G.win) + "§7, everybody else gets §a" + money(G.part) + "§7. §8(Your own things are safe in a locker - buying / selling is off.)",
          "§4§l[قتال الموت] §r§fافتح الشالكر اللي تحتك وخذ عدتك! §7ابقى داخل الحد الأحمر، لا تحفر أعمق من 7 بلوكات. آخر واحد يبقى ياخذ §a" + money(G.win) + "§7، والباقين ياخذون §a" + money(G.part) + "§7. §8(أغراضك محفوظة - البيع والشراء مطفي.)");
        yield;
      }
      if (G.alive.length < 2) { say(player, "§c[Death Fight] Not enough players."); for (const id of G.alive) giveBackOrKeep(id, G.pl[id]); G = null; saveG(); return; }
      // no monsters in the arena
      try { for (const e of dim.getEntities({ location: { x: a.cx, y: a.y0, z: a.cz }, maxDistance: half(a) * 1.5 + 20, families: ["monster"] })) { try { if (!e.nameTag) e.remove(); } catch (x) { /* ignore */ } } } catch (e) { /* ignore */ }
      G.phase = "count"; G.until = system.currentTick + (conf().count ?? 10) * 20;
      const names = G.alive.map((id) => G.pl[id].n).join(", ");
      for (const q of world.getAllPlayers()) tell(q, "§4§l[Death Fight] §r§fA fight starts! §7" + G.alive.length + " players: §f" + names, "§4§l[قتال الموت] §r§fبدا القتال! §7" + G.alive.length + " لاعب: §f" + names);
      try { slog(player, "deathfight", null, "game started: " + G.alive.length + " players"); } catch (e) { /* ignore */ }
    } catch (e) { console.warn("[deathfight] start: " + e); }
    finally { busy = false; }
  })());
  return { ok: true };
}
function payPart(id, rec) {
  if (rec.paid || !G?.part) return;
  rec.paid = 1;
  try { const p = online(id); if (p) addMoney(p, G.part); else addMoneyById(id, G.part); } catch (e) { /* ignore */ }
  const p = online(id); if (p) tell(p, "§a[Death Fight] +" + money(G.part) + " §7for taking part.", "§a[قتال الموت] +" + money(G.part) + " §7لمشاركتك.");
}
function eliminate(id, why) {
  if (!G || !G.alive.includes(id)) return;
  G.alive = G.alive.filter((x) => x !== id); G.order.push(id);
  const rec = G.pl[id], p = online(id), left = G.alive.length;
  const h = G.hit[id], killer = why === "died" && rec.killer ? rec.killer : h && system.currentTick - h[1] < 200 ? h[0] : null;
  if (killer && G.pl[killer] && killer !== id) { G.kills[killer] = (G.kills[killer] ?? 0) + 1; const kp = online(killer); if (kp) { try { const s = stats(kp); s.dfk = (s.dfk ?? 0) + 1; touch(kp); } catch (e) { /* ignore */ } } }
  payPart(id, rec);
  if (why === "died") keepPending(id, rec);
  else if (p) { title(p, "§c§l" + pick(p, "OUT", "طلعت"), "§7" + pick(p, "Place #" + (left + 1), "المركز #" + (left + 1)), 40); giveBackOrKeep(id, rec); }
  else keepPending(id, rec);
  if (p) { try { const s = stats(p); s.dfl = (s.dfl ?? 0) + 1; touch(p); } catch (e) { /* ignore */ } }
  const kn = killer && G.pl[killer] ? G.pl[killer].n : null;
  toAll((q) => q.sendMessage("§4☠ §f" + rec.n + " §7" + (why === "died" ? (kn ? pick(q, "was killed by " + kn, "انقتل على يد " + kn) : pick(q, "died", "مات")) : pick(q, "left the game", "طلع من اللعبة")) + "! §e" + pick(q, "Left: ", "الباقين: ") + left));
  if (G.alive.length <= 1 && G.phase !== "end") win(G.alive[0] ?? null);
}
function win(wid) {
  const rec = wid ? G.pl[wid] : null, wp = wid ? online(wid) : null;
  G.phase = "end"; G.until = system.currentTick + 140;
  if (rec) { rec.paid = 1; try { if (wp) { const s = stats(wp); s.dfw = (s.dfw ?? 0) + 1; if (G.win > 0) addMoney(wp, G.win); else touch(wp); } else if (G.win > 0) addMoneyById(wid, G.win); } catch (e) { /* ignore */ } rec.win = 1; }
  for (const q of world.getAllPlayers()) {
    tell(q, "§4§l[Death Fight] §r" + (rec ? "§6§l" + rec.n + " §r§asurvived and wins " + money(G.win) + "! §7(" + (G.kills[wid] ?? 0) + " kills)" : "§7Nobody wins."), "§4§l[قتال الموت] §r" + (rec ? "§6§l" + rec.n + " §r§aنجا وفاز بـ " + money(G.win) + "! §7(" + (G.kills[wid] ?? 0) + " قتلة)" : "§7محد فاز."));
    if (G.pl[q.id]) { title(q, "§6§l" + (rec ? rec.n : "-"), "§c" + pick(q, "THE SURVIVOR!", "الناجي!"), 80); sound(q, "random.totem", { volume: 0.6 }); }
  }
}
export function stopDf(reason = "stopped") {
  if (!G) return;
  const g = G; G = null;
  for (const [id, rec] of Object.entries(g.pl)) if (!rec.done) giveBackOrKeep(id, rec);
  saveG();
  if (reason === "stopped") for (const p of world.getAllPlayers()) tell(p, "§4[Death Fight] §7The fight was stopped - everybody got his things back.", "§4[قتال الموت] §7انوقف القتال - الكل رجعت له أغراضه.");
  const a = arena(), dim = a && dimOf(a); if (!dim) return;
  busy = true;
  system.runJob((function* () {
    try {
      // the items on the ground go, the land comes back
      try { for (const e of dim.getEntities({ location: { x: a.cx, y: a.y0, z: a.cz }, maxDistance: half(a) * 1.5 + 10 })) { if (["minecraft:item", "minecraft:xp_orb", "minecraft:arrow", "minecraft:tnt", "minecraft:ender_pearl", "minecraft:snowball", "minecraft:egg"].includes(e.typeId)) { try { e.remove(); } catch (x) { /* ignore */ } } } } catch (e) { /* ignore */ }
      for (const t of g.tiles) { try { world.structureManager.place(t.id, dim, { x: t.x, y: t.y, z: t.z }); world.structureManager.delete(t.id); } catch (e) { console.warn("[deathfight] repair: " + e); } yield; }
      if (!g.tiles.length) for (const k of g.kits.keys()) { const [x, y, z] = k.split(",").map(Number); try { const b = dim.getBlock({ x, y, z }); if (b?.typeId.includes("shulker_box")) { b.getComponent("minecraft:inventory")?.container?.clearAll(); b.setType("minecraft:air"); } } catch (e) { /* ignore */ } }
    } finally { busy = false; try { dim.runCommand("tickingarea remove smp_df_area"); } catch (e) { /* ignore */ } }
  })());
}

// ---------------------------------------------------------------- every tick: countdown, border, depth, kits, time
const PART = "minecraft:basic_flame_particle";
system.runInterval(() => {
  if (!G) return;
  const a = arena(); if (!a) { stopDf(); return; }
  try {
    const t = system.currentTick, dim = dimOf(a), H = half(a);
    if (G.phase === "count") {
      for (const id of G.alive) { const p = online(id), sp = G.pl[id]?.sp; if (!p || !sp) continue; if (Math.hypot(p.location.x - sp.x - 0.5, p.location.z - sp.z - 0.5) > 0.8) { try { p.teleport({ x: sp.x + 0.5, y: sp.y, z: sp.z + 0.5 }); } catch (e) { /* ignore */ } } }
      if (t >= G.until) { G.phase = "run"; G.end = t + G.minutes * 1200; toAll((p) => { title(p, "§4§l" + pick(p, "FIGHT!", "قاتل!"), "§7" + pick(p, "Last one alive wins", "آخر واحد يبقى يفوز"), 20); sound(p, "mob.wither.spawn", { volume: 0.4 }); }); }
      else if (Math.ceil((G.until - t) / 20) !== G.sec) { G.sec = Math.ceil((G.until - t) / 20); toAll((p) => { title(p, "§c§l" + G.sec, null, 18); sound(p, "note.hat"); }); }
      return;
    }
    if (G.phase === "end") { if (t >= G.until) stopDf("end"); return; }
    for (const id of [...G.alive]) {
      const p = online(id); if (!p) { eliminate(id, "left"); continue; }
      const l = p.location;
      if (p.dimension.id !== a.d) { try { const sp = G.pl[id].sp; p.teleport({ x: sp.x + 0.5, y: sp.y, z: sp.z + 0.5 }, { dimension: dim }); } catch (e) { /* ignore */ } continue; }
      // the border: pushed back inside
      const dx = l.x - a.cx - 0.5, dz = l.z - a.cz - 0.5;
      if (Math.abs(dx) > H - 0.3 || Math.abs(dz) > H - 0.3) {
        const nx = a.cx + 0.5 + Math.max(-H + 1.5, Math.min(H - 1.5, dx)), nz = a.cz + 0.5 + Math.max(-H + 1.5, Math.min(H - 1.5, dz));
        try { p.teleport({ x: nx, y: Math.max(l.y, topAt(dim, a, Math.floor(nx), Math.floor(nz)) + 1), z: nz }); } catch (e) { /* ignore */ }
        bar(p, "§c§l" + pick(p, "You can't leave the arena!", "ما تقدر تطلع من الساحة!"));
      }
      // the depth limit: back on top
      if (l.y < a.y0 - DEPTH) { try { p.teleport({ x: l.x, y: topAt(dim, a, Math.floor(l.x), Math.floor(l.z)) + 1, z: l.z }); } catch (e) { /* ignore */ } bar(p, "§c§l" + pick(p, "Not deeper than 7 blocks!", "ما تنزل أعمق من 7 بلوكات!")); }
    }
    if (!G || G.phase !== "run") return;
    // empty kit boxes disappear
    if (t % 10 === 0) for (const k of [...G.kits.keys()]) {
      const [x, y, z] = k.split(",").map(Number);
      try { const b = dim.getBlock({ x, y, z }); if (!b) continue; if (!b.typeId.includes("shulker_box")) { G.kits.delete(k); continue; } const box = b.getComponent("minecraft:inventory")?.container; if (box && box.emptySlotsCount === box.size) { b.setType("minecraft:air"); G.kits.delete(k); try { dim.spawnParticle("minecraft:knockback_roar_particle", { x: x + 0.5, y: y + 0.5, z: z + 0.5 }); } catch (e) { /* ignore */ } } } catch (e) { /* not loaded */ }
    }
    if (t >= G.end) {                                                                       // time over: the most kills wins
      let best = null, bk = -1, tie = false;
      for (const id of G.alive) { const k = G.kills[id] ?? 0; if (k > bk) { bk = k; best = id; tie = false; } else if (k === bk) tie = true; }
      for (const id of [...G.alive]) if (id !== best || tie) { G.alive = G.alive.filter((x) => x !== id); G.order.push(id); payPart(id, G.pl[id]); giveBackOrKeep(id, G.pl[id]); }
      toAll((q) => q.sendMessage(pick(q, "§4[Death Fight] Time is over!", "§4[قتال الموت] خلص الوقت!")));
      win(tie ? null : best);
    }
  } catch (e) { console.warn("[deathfight] tick: " + e); }
}, 2);
// the border particles (only the parts close to a player) + the bar
let showUntil = 0;
system.runInterval(() => {
  const a = arena(); if (!a || (!conf().border && system.currentTick > showUntil)) return;
  const dim = dimOf(a); if (!dim) return;
  const H = half(a), x1 = a.cx - H, x2 = a.cx + H + 1, z1 = a.cz - H, z2 = a.cz + H + 1;
  for (const p of world.getAllPlayers()) {
    try {
      if (p.dimension.id !== a.d) continue;
      const l = p.location; if (!inside(a, l.x, l.z, -24)) continue;
      const ys = [Math.floor(l.y), Math.floor(l.y) + 2];
      for (const y of ys) for (let s = -12; s <= 12; s += 2) {
        if (Math.abs(l.x - x1) < 14) dim.spawnParticle(PART, { x: x1, y, z: Math.max(z1, Math.min(z2, l.z + s)) });
        if (Math.abs(l.x - x2) < 14) dim.spawnParticle(PART, { x: x2, y, z: Math.max(z1, Math.min(z2, l.z + s)) });
        if (Math.abs(l.z - z1) < 14) dim.spawnParticle(PART, { x: Math.max(x1, Math.min(x2, l.x + s)), y, z: z1 });
        if (Math.abs(l.z - z2) < 14) dim.spawnParticle(PART, { x: Math.max(x1, Math.min(x2, l.x + s)), y, z: z2 });
      }
    } catch (e) { /* not loaded */ }
  }
  if (G && G.phase === "run") { const left = Math.max(0, Math.ceil((G.end - system.currentTick) / 20)); toAll((p) => bar(p, "§4§lDEATH FIGHT §r§7| §f" + pick(p, "Alive", "باقين") + ": §a" + G.alive.length + " §7| §c" + pick(p, "Kills", "قتلات") + ": §f" + (G.kills[p.id] ?? 0) + " §7| §e" + Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0"))); }
}, 10);

// deaths, hits, leaving
// ---- the loot of a dead player falls on the ground (also with Keep Inventory on) and disappears after 30 s
const deaths = [], expire = new Map();
function dropAll(p) {
  try {
    const inv = p.getComponent("minecraft:inventory")?.container, eq = p.getComponent("minecraft:equippable"), at = p.location, dim = p.dimension;
    if (inv) for (let i = 0; i < inv.size; i++) { const it = inv.getItem(i); if (!it) continue; inv.setItem(i, undefined); try { dim.spawnItem(it, at); } catch (e) { /* ignore */ } }
    for (const sl of ["Head", "Chest", "Legs", "Feet", "Offhand"]) { try { const it = eq?.getEquipment(sl); if (it) { eq.setEquipment(sl, undefined); dim.spawnItem(it, at); } } catch (e) { /* ignore */ } }
  } catch (e) { /* ignore */ }
}
world.afterEvents.entitySpawn.subscribe(({ entity: e }) => {
  try {
    if (!G || !deaths.length || (e?.typeId !== "minecraft:item" && e?.typeId !== "minecraft:xp_orb")) return;
    const t = system.currentTick, l = e.location;
    if (deaths.some((d) => t - d.t <= 3 && d.dim === e.dimension.id && Math.abs(d.x - l.x) < 3 && Math.abs(d.y - l.y) < 3 && Math.abs(d.z - l.z) < 3)) expire.set(e, t + 600);
  } catch (x) { /* ignore */ }
});
system.runInterval(() => {
  const t = system.currentTick;
  while (deaths.length && t - deaths[0].t > 3) deaths.shift();
  for (const [e, at] of expire) { let ok = false; try { ok = typeof e.isValid === "function" ? e.isValid() : !!e.isValid; } catch (x) { ok = false; } if (!ok) { expire.delete(e); continue; } if (t >= at) { try { e.remove(); } catch (x) { /* ignore */ } expire.delete(e); } }
}, 10);
// ---- no monsters in the arena during a fight
world.afterEvents.entitySpawn.subscribe(({ entity: e }) => {
  try {
    if (!G || !e || e.typeId === "minecraft:player" || e.typeId === "minecraft:item") return;
    const a = arena(); if (!a || e.dimension.id !== a.d || !inside(a, e.location.x, e.location.z, -16)) return;
    if (e.matches({ families: ["monster"] }) && !e.nameTag) system.run(() => { try { e.remove(); } catch (x) { /* ignore */ } });
  } catch (x) { /* ignore */ }
});
// ---- no /back to the fight, no teleports for the players of a fight
dfState.playing = (id) => !!(G && G.pl[id] && !G.pl[id].done);
tpGuards.push((p) => (G && G.alive.includes(p.id) ? pick(p, "§c[Death Fight] You can't teleport during the fight.", "§c[قتال الموت] ما تقدر تنتقل أثناء القتال.") : null));
world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => { try { if (!G || deadEntity?.typeId !== "minecraft:player" || !G.alive.includes(deadEntity.id)) return;
    let keep = false; try { keep = world.gameRules.keepInventory === true; } catch (e) { keep = false; }
    const dl = deadEntity.location; deaths.push({ t: system.currentTick, dim: deadEntity.dimension.id, x: dl.x, y: dl.y, z: dl.z });
    if (keep) dropAll(deadEntity); const k = damageSource?.damagingEntity; if (k?.typeId === "minecraft:player") G.pl[deadEntity.id].killer = k.id; eliminate(deadEntity.id, "died"); } catch (e) { /* ignore */ } });
world.afterEvents.entityHurt.subscribe(({ hurtEntity, damageSource }) => { try { if (!G || hurtEntity?.typeId !== "minecraft:player") return; const k = damageSource?.damagingEntity; if (k?.typeId === "minecraft:player" && G.pl[k.id] && k.id !== hurtEntity.id) G.hit[hurtEntity.id] = [k.id, system.currentTick]; } catch (e) { /* ignore */ } });
world.beforeEvents.playerLeave.subscribe(({ player }) => { if (!G?.pl[player.id] || G.pl[player.id].done) return; const all = pend(); all[player.id] = G.pl[player.id]; system.run(() => writeJson(PEND, all)); });
world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn) return;
  try {
    if (pend()[player.id]) econLocks.add(player.id);                            // came back with things of a fight: no selling until they are taken (in a moment)
    else if (!G?.alive.includes(player.id)) econLocks.delete(player.id);
  } catch (e) { /* ignore */ }
});

// the rules: no breaking under the depth limit / outside the border / the kit boxes
world.beforeEvents.playerBreakBlock.subscribe((ev) => {
  if (!G || !inGame(ev.player)) return;
  const a = arena(), b = ev.block; if (!a) return;
  if (G.kits.has(K(b.x, b.y, b.z))) { ev.cancel = true; system.run(() => tell(ev.player, "§e[Death Fight] Open it and take the things - it can't be broken.", "§e[قتال الموت] افتحه وخذ الأغراض - ما ينكسر.")); return; }
  if (b.y < a.y0 - DEPTH || !inside(a, b.x, b.z)) { ev.cancel = true; system.run(() => bar(ev.player, "§c" + pick(ev.player, "Not here!", "مو هنا!"))); }
});
world.afterEvents.playerPlaceBlock.subscribe(({ player, block }) => {
  try { if (!G || !inGame(player)) return; const a = arena(); if (a && !inside(a, block.x, block.z)) system.run(() => { try { block.setType("minecraft:air"); } catch (e) { /* ignore */ } }); } catch (e) { /* ignore */ }
});
world.beforeEvents.explosion.subscribe((ev) => {
  if (!G) return; const a = arena(); if (!a || ev.dimension.id !== a.d) return;
  const all = ev.getImpactedBlocks(), keep = all.filter((b) => !G.kits.has(K(b.x, b.y, b.z)) && b.y >= a.y0 - DEPTH);
  if (keep.length !== all.length) ev.setImpactedBlocks(keep);
});

// ---------------------------------------------------------------- Owner pages
export function dfPage(player, back) {
  if (!owner(player)) return say(player, "§c[Operator] Only the Owner can open this.");
  const self = () => dfPage(player, back), a = arena(), c = conf();
  const f = makeOpr("Event: Death Fight", SHORT_ROWS); f.self = self; f.glass = true;
  set(f, 0 * COLS + 4, hdr(1, G ? "g" : "c") + "§4§lDeath Fight\n§r§7PvP in an area you choose (no building):\n§r§7a red border, the kit in a shulker box\n§r§7under every player, last one alive wins\n§r§7Arena: " + (a ? "§f" + a.size + " x " + a.size + " §7at §f" + a.cx + " " + a.y0 + " " + a.cz : "§cnot set") + "\n§r§7Kit: " + (c.kit ? "§a" + c.kitN + " stacks" : "§cnot saved") + "\n§r§7Game: " + (G ? "§a" + G.phase + " §7(" + G.alive.length + " alive)" : "§fno game"), "textures/items/netherite_sword", null);
  if (!G) {
    set(f, 1 * COLS + 1, hdr(Math.min(99, c.size)) + "§f§lSize: §e" + c.size + " x " + c.size + "\n§r§eClick to change", "textures/items/map_empty", { run: () => { c.size = SIZES[(SIZES.indexOf(c.size) + 1) % SIZES.length]; saveCfg(); self(); } });
    set(f, 1 * COLS + 2, hdr(1, "g") + "§a§lSet the arena HERE\n§r§7You = the middle, the ground under\n§r§7you = the floor (" + c.size + " x " + c.size + ")\n§r§eClick", "textures/ui/shop/ic_confirm", { run: () => { const l = player.location; A = { d: player.dimension.id, cx: Math.floor(l.x), cz: Math.floor(l.z), y0: Math.floor(l.y), size: c.size }; writeJson(KEY, A); showUntil = system.currentTick + 600; say(player, "§a[Death Fight] The arena is set (" + c.size + " x " + c.size + "). The red border shows for 30 s."); try { slog(player, "deathfight", null, "arena set at " + A.cx + " " + A.y0 + " " + A.cz + " (" + c.size + ")"); } catch (e) { /* ignore */ } self(); } });
    set(f, 3 * COLS + 6, hdr(c.count ?? 10) + "§f§lCountdown: §e" + (c.count ?? 10) + " s\n§r§7Before the fight starts\n§r§eClick: " + COUNTS[(COUNTS.indexOf(c.count ?? 10) + 1) % COUNTS.length] + " s", "textures/items/clock_item", { run: () => { c.count = COUNTS[(COUNTS.indexOf(c.count ?? 10) + 1) % COUNTS.length]; saveCfg(); self(); } });
    set(f, 1 * COLS + 5, hdr(Math.max(1, Math.min(99, c.kitN || 1)), c.kit ? "g" : "r") + "§d§lSave the KIT\n§r§7Fill a shulker box, PLACE it, LOOK at\n§r§7it and click: every player gets the\n§r§7same box under his feet\n§r§7Now: " + (c.kit ? "§a" + c.kitN + " stacks" : "§cnone") + "\n§r§eClick", "textures/blocks/shulker_top_purple", { run: () => saveKit(player, self) });
    const n = c.roster.filter((id) => online(id)).length;
    set(f, 2 * COLS + 1, hdr(Math.max(1, Math.min(99, n)), n >= 2 ? "g" : "c") + "§f§lChoose the players\n§r§7Chosen (online): §e" + n + " §7/ " + MAX_PLAYERS + "\n§r§eClick to choose", "textures/ui/shop/ic_player", { run: () => rosterPage(player, self) });
    set(f, 2 * COLS + 2, hdr(c.minutes) + "§f§lTime: §e" + c.minutes + " min\n§r§7Then the most kills wins\n§r§eClick to change", "textures/items/clock_item", { run: () => { c.minutes = MINUTES[(MINUTES.indexOf(c.minutes) + 1) % MINUTES.length]; saveCfg(); self(); } });
    set(f, 2 * COLS + 3, hdr(1, "g") + "§6§lWinner prize: §a" + money(c.win) + "\n§r§eClick to change", "textures/items/gold_ingot", { run: () => { c.win = WIN_PRIZES[(WIN_PRIZES.indexOf(c.win) + 1) % WIN_PRIZES.length]; saveCfg(); self(); } });
    set(f, 2 * COLS + 5, hdr(1, "g") + "§e§lEverybody else: §a" + money(c.part) + "\n§r§7Every player who is out (even dead)\n§r§eClick to change", "textures/items/gold_nugget", { run: () => { c.part = PART_PRIZES[(PART_PRIZES.indexOf(c.part) + 1) % PART_PRIZES.length]; saveCfg(); self(); } });
    set(f, 2 * COLS + 6, hdr(1, c.repair ? "g" : "r") + "§b§lRepair the land: " + (c.repair ? "§aON" : "§cOFF") + "\n§r§7After the fight the arena comes back\n§r§7exactly as it was\n§r§eClick", "textures/items/diamond_shovel", { run: () => { c.repair = !c.repair; saveCfg(); self(); } });
    if (a) set(f, 3 * COLS + 2, hdr(1, "g") + "§b§lTeleport\n§r§7To the middle", "textures/items/ender_pearl", { run: () => { try { player.teleport({ x: a.cx + 0.5, y: a.y0 + 1, z: a.cz + 0.5 }, { dimension: dimOf(a) }); } catch (e) { /* ignore */ } } });
    set(f, 3 * COLS + 4, hdr(1, a && n >= 2 ? "g" : "r") + "§4§lSTART THE FIGHT\n§r§7" + n + " players, countdown " + (c.count ?? 10) + " s\n§r§eClick to start", "textures/ui/shop/ic_confirm", { run: () => { const r = startDf(player); if (r.err) say(player, "§c[Death Fight] " + r.err); else self(); } });
  } else {
    set(f, 1 * COLS + 4, hdr(Math.max(1, G.alive.length), "g") + "§f§lAlive: §a" + G.alive.length + "\n§r§f" + G.alive.map((id) => G.pl[id].n + " §7(" + (G.kills[id] ?? 0) + ")§f").join(", "), "textures/ui/shop/ic_player", null);
    set(f, 2 * COLS + 2, hdr(1, "g") + "§b§lWatch\n§r§7Teleport over the middle", "textures/items/ender_eye", { run: () => { try { player.teleport({ x: a.cx + 0.5, y: a.y0 + 25, z: a.cz + 0.5 }, { dimension: dimOf(a) }); } catch (e) { /* ignore */ } } });
    set(f, 2 * COLS + 6, hdr(1, "r") + "§c§lStop the fight\n§r§7No winner, everybody gets his\n§r§7things back (no prizes)", "textures/ui/shop/ic_cancel", { run: () => confirm(player, "Stop the fight?", ["§7Nobody wins; everybody gets his own things back."], () => stopDf(), self) });
  }
  if (a) set(f, 1 * COLS + 7, hdr(1, c.border ? "g" : "r") + "§c§lBorder: " + (c.border ? "§aSHOWN" : "§cHIDDEN") + "\n§r§7The red flames around the arena,\n§r§7for every player near it (also\n§r§7during a fight)\n§r§e" + (c.border ? "Click to hide" : "Click to show"), "textures/items/blaze_powder", { run: () => { c.border = !c.border; saveCfg(); self(); } });
  backBtn(f, back); status(player, f);
  open(player, f);
}
function saveKit(player, back) {
  let b = null; try { b = player.getBlockFromViewDirection({ maxDistance: 8 })?.block; } catch (e) { b = null; }
  if (!b || !b.typeId.includes("shulker_box")) { say(player, "§c[Death Fight] Look at a PLACED shulker box (8 blocks) and click again."); return back(); }
  const box = b.getComponent("minecraft:inventory")?.container, n = box ? box.size - box.emptySlotsCount : 0;
  if (!n) { say(player, "§c[Death Fight] This shulker box is empty."); return back(); }
  try { try { world.structureManager.delete(KIT); } catch (e) { /* none */ } world.structureManager.createFromWorld(KIT, b.dimension, b.location, b.location, { saveMode: StructureSaveMode.World, includeEntities: false, includeBlocks: true }); } catch (e) { say(player, "§c[Death Fight] Could not save: " + e); return back(); }
  const c = conf(); c.kit = true; c.kitN = n; saveCfg();
  say(player, "§a[Death Fight] Kit saved: " + n + " stacks. Every player gets the same shulker box under his feet.");
  try { slog(player, "deathfight", null, "kit saved (" + n + " stacks)"); } catch (e) { /* ignore */ }
  back();
}
function rosterPage(player, back, page = 0) {
  if (!owner(player)) return;
  const self = () => rosterPage(player, back, page), c = conf();
  const f = makeOpr("Death Fight: players", 6); f.self = self; f.glass = true;
  const all = world.getAllPlayers().sort((x, y) => x.name.localeCompare(y.name)), per = 36, list = all.slice(page * per, page * per + per);
  c.roster = c.roster.filter((id) => all.some((p) => p.id === id));
  set(f, 0 * COLS + 4, hdr(Math.max(1, c.roster.length), "g") + "§a§lChoose the players\n§r§7Chosen: §e" + c.roster.length + " §7/ " + MAX_PLAYERS + "\n§r§7Click a name to add / remove", "textures/ui/shop/ic_player", null);
  list.forEach((p, i) => {
    const on = c.roster.includes(p.id);
    set(f, 1 * COLS + i, hdr(1, on ? "g" : "c") + (on ? "§a✔ " : "§7") + p.name + "\n§r§7" + (on ? "chosen - click to remove" : "click to add"), on ? "textures/items/netherite_sword" : "textures/ui/shop/ic_player", { run: () => {
      if (on) c.roster = c.roster.filter((x) => x !== p.id); else if (c.roster.length < MAX_PLAYERS) c.roster.push(p.id); else say(player, "§c[Death Fight] The fight is full (" + MAX_PLAYERS + ").");
      saveCfg(); self();
    } });
  });
  set(f, 5 * COLS + 3, hdr(1, "g") + "§a§lEverybody online\n§r§7Adds every online player", "textures/items/netherite_sword", { run: () => { for (const p of world.getAllPlayers()) if (!c.roster.includes(p.id) && c.roster.length < MAX_PLAYERS) c.roster.push(p.id); saveCfg(); self(); } });
  set(f, 5 * COLS + 5, hdr(1, "r") + "§c§lClear\n§r§7Nobody chosen", "textures/ui/shop/ic_cancel", { run: () => { c.roster = []; saveCfg(); self(); } });
  if (all.length > (page + 1) * per) set(f, 5 * COLS + 8, hdr(1) + "Next page", "textures/ui/shop/nav_next", { run: () => rosterPage(player, back, page + 1) });
  if (page > 0) set(f, 5 * COLS + 7, hdr(1) + "Previous page", "textures/ui/shop/nav_prev", { run: () => rosterPage(player, back, page - 1) });
  backBtn(f, back);
  open(player, f);
}
// /deathfight (every player)
system.beforeEvents.startup.subscribe(({ customCommandRegistry: cr }) => {
  try {
    cr.registerCommand({ name: "smp:deathfight", description: "Death Fight: the fight now and your wins", permissionLevel: CommandPermissionLevel.Any, cheatsRequired: false }, (o) => {
      const p = o.sourceEntity?.typeId === "minecraft:player" ? o.sourceEntity : null;
      if (p) system.run(() => {
        const s = stats(p);
        tell(p, "§4§l[Death Fight] §r" + (G ? "§fFight now: §a" + G.alive.length + " §falive (" + G.alive.map((id) => G.pl[id].n).join(", ") + ")" : "§7No fight right now.") + "\n§7You: wins §a" + (s.dfw ?? 0) + " §7| out §c" + (s.dfl ?? 0) + " §7| kills §f" + (s.dfk ?? 0),
          "§4§l[قتال الموت] §r" + (G ? "§fقتال هسه: §a" + G.alive.length + " §fباقين (" + G.alive.map((id) => G.pl[id].n).join(", ") + ")" : "§7ماكو قتال هسه.") + "\n§7انت: فوز §a" + (s.dfw ?? 0) + " §7| طلعات §c" + (s.dfl ?? 0) + " §7| قتلات §f" + (s.dfk ?? 0));
      });
      return { status: CustomCommandStatus.Success };
    });
  } catch (e) { console.warn("[deathfight] command: " + e); }
});
