// ===================================================================================================================
// FARMS (one block, like a stacked spawner, but a FARM)  -  Shards Shop > Farms      Admin: the "Edit" button on that page
//
//   GOLD FARM (a gilded blackstone block): N nether portals (1 .. 8), every portal kills 30 Zombified Piglins a minute
//     (the Admin can change it).  Each kill gives like the real mob: rotten flesh, gold nuggets, sometimes a gold ingot and
//     a golden sword.  4 pages: Golden Swords / Gold Ingots / Rotten Flesh / Gold Nuggets (take, take all, sell all).
//     Bought for shards (300), +1 portal = money (100,000 each).
//   SUGAR CANE FARM (a composter block): sugar cane every few seconds; speed levels (money); BONE MEAL makes it faster
//     (put bone meal in: every bone meal = 60 s of double speed).
//   * nothing spawns, nothing grows in the world: the farm counts the time that passed (also offline), like the spawners.
//     A farm holds at most a few stacks of every item (the Admin chooses), then it waits.
//   * only its owner (and the Admin / Owner) can take, sell, upgrade or pick it up; everybody can look.
//     Breaking it = picking it up: the farm item comes back WITH its level, the stored items go to your inventory.
//   * the Admin changes every price / number / limit (farms per player, portals, speed ...).
// Data: one world property per farm "fm:<dim>:<x>,<y>,<z>", the settings "fm:cfg".
// ===================================================================================================================
import { world, system, ItemStack } from "@minecraft/server";
import { make, set, open, hdr, COLS, NAV, status, backBtn } from "../smp/ui.js";
import { roleOf, econMsg } from "./staffcore.js";
import { stats, takeMoney, takeShards, addMoney, addTx, touch } from "../data.js";
import { CATEGORIES } from "../shop_data.js";
import { money, num } from "../format.js";
import { menuMsg, MenuForm } from "./menulang.js";
import { showModal, textField } from "./forms.js";
import { pick } from "./arextra.js";

const say = (p, m) => { try { p.sendMessage(menuMsg(p, m)); } catch (e) { /* ignore */ } };
const snd = (p, s, pitch = 1) => { try { p.playSound(s, { pitch }); } catch (e) { /* ignore */ } };
const boss = (p) => { try { const r = roleOf(p); return r === "owner" || r === "admin"; } catch (e) { return false; } };
const SELL = new Map(); for (const c of CATEGORIES) for (const x of c.items) SELL.set(x[0], x[4]);
const MARK = "§8smp farm: ";

// ---------------------------------------------------------------- settings (the Admin can change all of them)
const DEF = {
  gold: { shards: 300, up: 100000, max: 8, kpm: 30, cap: 2304, per: 5 },
  cane: { shards: 200, up: 50000, max: 5, base: 8, step: 50, bmSec: 60, bmMult: 2, cap: 2304, per: 5 },
};
let cfg = null;
export function farmCfg() {
  if (cfg) return cfg;
  let o = {}; try { const v = world.getDynamicProperty("fm:cfg"); if (typeof v === "string") o = JSON.parse(v); } catch (e) { return JSON.parse(JSON.stringify(DEF)); }
  cfg = { gold: { ...DEF.gold, ...(o.gold ?? {}) }, cane: { ...DEF.cane, ...(o.cane ?? {}) } };
  return cfg;
}
const saveCfg = () => { try { world.setDynamicProperty("fm:cfg", JSON.stringify(cfg)); } catch (e) { /* ignore */ } };

export const KINDS = {
  gold: { name: "Gold Farm", ar: "فارم الذهب", block: "minecraft:gilded_blackstone", icon: "textures/blocks/gilded_blackstone", col: "§6",
    items: [["golden_sword", "Golden Swords", "سيوف ذهب", "textures/items/gold_sword", 0.085], ["gold_ingot", "Gold Ingots", "سبائك ذهب", "textures/items/gold_ingot", 0.025], ["rotten_flesh", "Rotten Flesh", "لحم زومبي", "textures/items/rotten_flesh", 0.5], ["gold_nugget", "Gold Nuggets", "كتل ذهب", "textures/items/gold_nugget", 0.5]] },
  cane: { name: "Sugar Cane Farm", ar: "فارم القصب", block: "minecraft:composter", icon: "textures/items/reeds", col: "§a",
    items: [["sugar_cane", "Sugar Cane", "قصب سكر", "textures/items/reeds", 1]] },
};
/** items per minute of a farm of this level (gold: kills per minute) */
const rateOf = (t, lv) => { const c = farmCfg()[t]; return t === "gold" ? c.kpm * lv : c.base * (1 + (c.step / 100) * (lv - 1)); };

// ---------------------------------------------------------------- the farm item (keeps its level)
export function farmItem(t, lv = 1) {
  const k = KINDS[t]; let it;
  try { it = new ItemStack(k.block, 1); } catch (e) { return null; }
  try { it.nameTag = k.col + "§l" + k.name + " §r§7(Lv " + lv + ")"; it.setLore([t === "gold" ? "§7Nether portals: §f" + lv : "§7Speed level: §f" + lv, "§7Place it, then right-click it", MARK + t + ":" + lv]); } catch (e) { /* ignore */ }
  return it;
}
const itemInfo = (it) => { try { const l = it?.getLore()?.find((x) => x.startsWith(MARK)); if (!l) return null; const [t, lv] = l.slice(MARK.length).split(":"); return KINDS[t] ? { t, lv: Math.max(1, Number(lv) || 1) } : null; } catch (e) { return null; } };

// ---------------------------------------------------------------- storage
const dimS = (d) => (d === "minecraft:overworld" ? "o" : d === "minecraft:nether" ? "n" : d === "minecraft:the_end" ? "e" : d);
const keyAt = (d, x, y, z) => "fm:" + dimS(d) + ":" + x + "," + y + "," + z;
const keyOf = (b) => keyAt(b.dimension.id, b.x, b.y, b.z);
const load = (k) => { try { const v = world.getDynamicProperty(k); return typeof v === "string" ? JSON.parse(v) : null; } catch (e) { return null; } };
const store = (k, r) => { try { world.setDynamicProperty(k, r ? JSON.stringify(r) : undefined); } catch (e) { /* ignore */ } };
let index = null;                                    // key -> { t, o }  (all farms; for the limits and the sparkles)
function idx() {
  if (index) return index;
  index = new Map();
  try { for (const k of world.getDynamicPropertyIds()) if (k.startsWith("fm:") && k !== "fm:cfg") { const r = load(k); if (r) index.set(k, { t: r.t, o: r.o }); } } catch (e) { /* ignore */ }
  return index;
}
const countOf = (pid, t) => { let n = 0; for (const v of idx().values()) if (v.o === pid && v.t === t) n++; return n; };

/** brings the stored items up to now (the time that passed) */
function grow(r) {
  const now = Date.now(), c = farmCfg()[r.t], min = Math.min(1440, Math.max(0, (now - (r.at ?? now)) / 60000));
  r.at = now; r.st ??= {}; r.fr ??= {};
  if (min <= 0) return r;
  let units;
  if (r.t === "cane") {
    const rate = rateOf("cane", r.lv), boost = Math.min(min * 60, r.bm ?? 0) / 60;      // minutes with bone meal
    r.bm = Math.max(0, (r.bm ?? 0) - boost * 60);
    units = rate * (min - boost) + rate * c.bmMult * boost;
  } else units = rateOf("gold", r.lv) * min;
  for (const [id, , , , per] of KINDS[r.t].items) {
    const v = (r.fr[id] ?? 0) + units * per, whole = Math.floor(v);
    r.fr[id] = v - whole;
    r.st[id] = Math.min(c.cap, (r.st[id] ?? 0) + whole);
  }
  return r;
}
const canUse = (p, r) => !!r && (r.o === p.id || boss(p));

// ---------------------------------------------------------------- placing, opening, picking up
const pending = new Map();                           // player id -> { t, lv, tick } (the farm item he is placing)
world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
  try {
    const p = ev.player, b = ev.block, k = keyOf(b);
    if (idx().has(k)) {                                                     // a farm: open it (sneak + a block in the hand = build next to it)
      if (p.isSneaking && ev.itemStack) return;
      ev.cancel = true;
      if (ev.isFirstEvent === false) return;
      const held = ev.itemStack;
      system.run(() => { if (held?.typeId === "minecraft:bone_meal") addBoneMeal(p, k); else farmPage(p, k); });
      return;
    }
    const info = itemInfo(ev.itemStack);
    if (info) pending.set(p.id, { ...info, tick: system.currentTick });
  } catch (e) { /* ignore */ }
});
world.afterEvents.playerPlaceBlock.subscribe(({ player: p, block: b }) => {
  try {
    const pd = pending.get(p.id); if (!pd || system.currentTick - pd.tick > 3 || b.typeId !== KINDS[pd.t].block) return;
    pending.delete(p.id);
    const c = farmCfg()[pd.t];
    if (countOf(p.id, pd.t) >= c.per && !boss(p)) {                        // too many farms of this kind: the item comes back
      try { b.setType("minecraft:air"); } catch (e) { /* ignore */ }
      const it = farmItem(pd.t, pd.lv); if (it) { try { p.getComponent("minecraft:inventory").container.addItem(it); } catch (e) { /* ignore */ } }
      return say(p, "§c[Farm] You already have " + c.per + " " + KINDS[pd.t].name + "s (the most).");
    }
    const k = keyOf(b), r = { t: pd.t, o: p.id, on: p.name, lv: pd.lv, at: Date.now(), st: {}, fr: {}, bm: 0 };
    store(k, r); idx().set(k, { t: r.t, o: r.o });
    say(p, KINDS[pd.t].col + "[Farm] " + KINDS[pd.t].name + " placed! §7Right-click it to open.");
    snd(p, "random.levelup", 1.4);
  } catch (e) { /* ignore */ }
});
world.beforeEvents.playerBreakBlock.subscribe((ev) => {
  try {
    const b = ev.block, k = keyOf(b); if (!idx().has(k)) return;
    ev.cancel = true;
    const p = ev.player; system.run(() => pickUp(p, k, b.dimension, { x: b.x, y: b.y, z: b.z }));
  } catch (e) { /* ignore */ }
});
world.beforeEvents.explosion.subscribe((ev) => {
  try { const d = ev.dimension.id, all = ev.getImpactedBlocks(), keep = all.filter((b) => !idx().has(keyAt(d, b.x, b.y, b.z))); if (keep.length !== all.length) ev.setImpactedBlocks(keep); } catch (e) { /* ignore */ }
});
function giveItems(p, id, n) {
  const inv = p.getComponent("minecraft:inventory")?.container; let left = n;
  while (left > 0) { const k = Math.min(64, left); let rest = null; try { rest = inv.addItem(new ItemStack("minecraft:" + id, k)); } catch (e) { rest = null; } if (rest) { try { p.dimension.spawnItem(rest, p.location); } catch (e) { /* ignore */ } } left -= k; }
}
function pickUp(p, k, dim, at) {
  const r = load(k); if (!r) { idx().delete(k); return; }
  if (!canUse(p, r)) return say(p, "§c[Farm] Only §f" + (r.on ?? "its owner") + " §ccan pick up this farm.");
  grow(r);
  for (const [id] of KINDS[r.t].items) { const n = r.st[id] ?? 0; if (n > 0) giveItems(p, id, n); }
  try { dim.getBlock(at)?.setType("minecraft:air"); } catch (e) { /* ignore */ }
  store(k, null); idx().delete(k);
  const it = farmItem(r.t, r.lv); if (it) { try { const rest = p.getComponent("minecraft:inventory").container.addItem(it); if (rest) p.dimension.spawnItem(rest, p.location); } catch (e) { /* ignore */ } }
  say(p, "§a[Farm] Picked up (Lv " + r.lv + ") - the stored items are in your inventory.");
}
function addBoneMeal(p, k) {
  const r = load(k); if (!r || r.t !== "cane") return farmPage(p, k);
  if (!canUse(p, r)) return say(p, "§c[Farm] Only §f" + (r.on ?? "its owner") + " §ccan do this.");
  const inv = p.getComponent("minecraft:inventory")?.container; let n = 0;
  for (let i = 0; i < inv.size; i++) { const it = inv.getItem(i); if (it?.typeId === "minecraft:bone_meal") { n += it.amount; inv.setItem(i, undefined); } }
  if (!n) return say(p, "§c[Farm] You have no bone meal.");
  grow(r); r.bm = (r.bm ?? 0) + n * farmCfg().cane.bmSec; store(k, r);
  say(p, "§a[Farm] +" + n + " bone meal: §fx" + farmCfg().cane.bmMult + " speed for " + Math.round(r.bm / 60) + " min.");
  snd(p, "item.bone_meal.use");
}

// ---------------------------------------------------------------- the farm page
export function farmPage(p, k) {
  const r0 = load(k); if (!r0) { idx().delete(k); return; }
  const r = grow(r0); store(k, r);
  const kind = KINDS[r.t], c = farmCfg()[r.t], own = canUse(p, r), self = () => farmPage(p, k);
  const f = make(kind.name); f.self = self; f.glass = true;
  const rate = rateOf(r.t, r.lv);
  set(f, 4, hdr(r.lv, "g") + kind.col + "§l" + kind.name + "\n§r§7Owner: §f" + (r.on ?? "?") + "\n§r" + (r.t === "gold" ? "§7Nether portals: §f" + r.lv + " / " + c.max + "\n§r§7Kills: §f" + num(Math.round(rate)) + " §7Zombified Piglins / min" : "§7Speed level: §f" + r.lv + " / " + c.max + "\n§r§7Sugar cane: §f" + rate.toFixed(1) + " §7/ min" + ((r.bm ?? 0) > 0 ? "\n§r§aBone meal: x" + c.bmMult + " for " + Math.ceil(r.bm / 60) + " min" : "")) + "\n§r§7Holds up to §f" + num(c.cap) + " §7of each item", kind.icon, null);
  // the item pages (gold: 4)
  const cols = kind.items.length === 4 ? [1, 3, 5, 7] : [4];
  kind.items.forEach(([id, en, ar, icon], i) => {
    const n = r.st[id] ?? 0, price = SELL.get(id) ?? 0;
    set(f, 2 * COLS + cols[i], hdr(Math.max(1, Math.min(99, n)), n ? "g" : "c") + "§f§l" + en + "\n§r§7Stored: §e" + num(n) + "\n§r§7Worth: §a" + money(n * price) + "\n§r§eClick to open", icon, { run: () => itemPage(p, k, id) });
  });
  if (own) {
    if (r.lv < c.max) set(f, 4 * COLS + 2, hdr(r.lv + 1, "g") + "§a§l" + (r.t === "gold" ? "+1 nether portal" : "Faster (level " + (r.lv + 1) + ")") + "\n§r§7" + (r.t === "gold" ? "Kills: §f" + num(rateOf("gold", r.lv + 1)) + " §7/ min" : "Sugar cane: §f" + rateOf("cane", r.lv + 1).toFixed(1) + " §7/ min") + "\n§r§7Price: §a" + money(c.up) + "\n§r§eClick to upgrade", "textures/ui/shop/ic_confirm", { run: () => upgrade(p, k) });
    else set(f, 4 * COLS + 2, hdr(r.lv, "g") + "§a§lMAX LEVEL", "textures/ui/shop/ic_confirm", null);
    let total = 0; for (const [id] of kind.items) total += (r.st[id] ?? 0) * (SELL.get(id) ?? 0);
    set(f, 4 * COLS + 4, hdr(1, total ? "g" : "c") + "§6§lSell everything\n§r§7For §a" + money(total), "textures/items/gold_ingot", { run: () => { sellAll(p, k, null); self(); } });
    if (r.t === "cane") set(f, 4 * COLS + 5, hdr(1, (r.bm ?? 0) > 0 ? "g" : "c") + "§f§lAdd bone meal\n§r§7Every bone meal = §f" + c.bmSec + " s §7of\n§r§7x" + c.bmMult + " speed. Takes all your bone meal\n§r§7(or right-click the farm with it)\n§r§eClick", "textures/items/dye_powder_white", { run: () => { addBoneMeal(p, k); self(); } });
    set(f, 4 * COLS + 6, hdr(1, "r") + "§c§lPick up the farm\n§r§7The farm item keeps its level;\n§r§7the stored items go to you\n§r§eClick", "textures/ui/shop/ic_cancel", { run: () => { const [d, pos] = k.slice(3).split(":"); const [x, y, z] = pos.split(",").map(Number); pickUp(p, k, world.getDimension(d === "o" ? "overworld" : d === "n" ? "nether" : "the_end"), { x, y, z }); } });
  }
  status(p, f);
  open(p, f);
}
function itemPage(p, k, id) {
  const r = grow(load(k) ?? {}); if (!r.t) return; store(k, r);
  const kind = KINDS[r.t], meta = kind.items.find((x) => x[0] === id), n = r.st[id] ?? 0, price = SELL.get(id) ?? 0, own = canUse(p, r), self = () => itemPage(p, k, id);
  const f = make(kind.name + ": " + meta[1]); f.self = self; f.glass = true;
  set(f, 4, hdr(Math.max(1, Math.min(99, n)), n ? "g" : "c") + "§f§l" + meta[1] + "\n§r§7Stored: §e" + num(n) + "\n§r§7Sell price: §a" + money(price) + " §7each\n§r§7Worth: §a" + money(n * price), meta[3], null);
  if (own) {
    set(f, 2 * COLS + 2, hdr(Math.min(64, Math.max(1, n)), n ? "g" : "c") + "§a§lTake 64", meta[3], { run: () => take(p, k, id, 64) });
    set(f, 2 * COLS + 4, hdr(1, n ? "g" : "c") + "§a§lTake all\n§r§7" + num(n), meta[3], { run: () => take(p, k, id, Infinity) });
    set(f, 2 * COLS + 6, hdr(1, n && price ? "g" : "c") + "§6§lSell all\n§r§7For §a" + money(n * price), "textures/items/gold_ingot", { run: () => { sellAll(p, k, id); self(); } });
  }
  backBtn(f, () => farmPage(p, k)); status(p, f);
  open(p, f);
}
function take(p, k, id, max) {
  const r = grow(load(k) ?? {}); if (!r.t || !canUse(p, r)) return;
  const n = Math.min(max, r.st[id] ?? 0); if (!n) return itemPage(p, k, id);
  r.st[id] -= n; store(k, r); giveItems(p, id, n); snd(p, "random.pop");
  itemPage(p, k, id);
}
function sellAll(p, k, only) {
  { const em = econMsg(p); if (em) return say(p, em); }
  const r = grow(load(k) ?? {}); if (!r.t || !canUse(p, r)) return;
  let total = 0, n = 0;
  for (const [id] of KINDS[r.t].items) { if (only && id !== only) continue; const c = r.st[id] ?? 0, pr = SELL.get(id) ?? 0; if (!c || !pr) continue; total += c * pr; n += c; r.st[id] = 0; }
  if (!total) return say(p, "§7[Farm] Nothing to sell.");
  store(k, r); addMoney(p, total);
  try { addTx(p, { type: "sell", id: "farm", name: KINDS[r.t].name + " items", qty: n, total }); } catch (e) { /* ignore */ }
  say(p, "§a[Farm] Sold " + num(n) + " items for " + money(total) + "."); snd(p, "random.orb", 1.2);
}
function upgrade(p, k) {
  { const em = econMsg(p); if (em) return say(p, em); }
  const r = grow(load(k) ?? {}); if (!r.t || !canUse(p, r)) return;
  const c = farmCfg()[r.t]; if (r.lv >= c.max) return farmPage(p, k);
  if (!takeMoney(p, c.up)) { say(p, "§c[Farm] Not enough money. Need §f" + money(c.up) + "§c."); return farmPage(p, k); }
  r.lv++; store(k, r);
  try { addTx(p, { type: "buy", id: "farm_up", name: KINDS[r.t].name + " level " + r.lv, qty: 1, total: c.up }); } catch (e) { /* ignore */ }
  say(p, "§a[Farm] " + KINDS[r.t].name + " → level " + r.lv + "!"); snd(p, "random.levelup", 1.2);
  farmPage(p, k);
}

// ---------------------------------------------------------------- sparkles over the farms near players (no lag: a few particles)
system.runInterval(() => {
  if (!idx().size) return;
  const pl = world.getAllPlayers().map((p) => { try { return { d: dimS(p.dimension.id), x: p.location.x, z: p.location.z, dim: p.dimension }; } catch (e) { return null; } }).filter(Boolean);
  for (const [k, v] of idx()) {
    const [d, pos] = k.slice(3).split(":"), [x, y, z] = pos.split(",").map(Number);
    const q = pl.find((p) => p.d === d && Math.abs(p.x - x) < 24 && Math.abs(p.z - z) < 24); if (!q) continue;
    try { q.dim.spawnParticle(v.t === "gold" ? "minecraft:basic_portal_particle" : "minecraft:crop_growth_emitter", { x: x + 0.5, y: y + 1.1, z: z + 0.5 }); } catch (e) { /* ignore */ }
  }
}, 40);

// ---------------------------------------------------------------- Shards Shop > Farms
export function farmsShop(player, back) {
  const c = farmCfg(), self = () => farmsShop(player, back), s = stats(player);
  const f = make("Farms"); f.self = self;
  set(f, 4, hdr(1, "g") + "§6§lFarms\n§r§7One block that works like a whole farm:\n§r§7it counts the time (also offline).\n§r§7Shards: §d" + num(s.shards), "textures/blocks/gilded_blackstone", null);
  const card = (slot, t, lines) => {
    const k = KINDS[t], cc = c[t], have = countOf(player.id, t);
    set(f, slot, hdr(1, "g") + k.col + "§l" + k.name + "\n§r" + lines.join("\n§r") + "\n§r§7Price: §d" + num(cc.shards) + " shards\n§r§7Upgrades: §a" + money(cc.up) + " §7each (max " + cc.max + ")\n§r§7You have: §f" + have + " / " + cc.per + "\n§r§eClick to buy", k.icon, { run: () => buy(player, t, self) });
  };
  card(2 * COLS + 2, "gold", ["§7" + c.gold.kpm + " Zombified Piglins / min per portal", "§7Swords, gold ingots, nuggets, flesh", "§71 portal, up to " + c.gold.max]);
  card(2 * COLS + 6, "cane", ["§7" + c.cane.base + " sugar cane / min (level 1)", "§7+" + c.cane.step + " % per level, bone meal x" + c.cane.bmMult]);
  if (boss(player)) set(f, 4 * COLS + 4, hdr(1) + "§6§lEdit the farms\n§r§7Prices, upgrades, limits, speed\n§r§eAdmin / Owner - click", "textures/items/book_writable", { run: () => editPage(player, self) });
  backBtn(f, back); status(player, f);
  open(player, f);
}
function buy(p, t, back) {
  { const em = econMsg(p); if (em) return say(p, em); }
  const c = farmCfg()[t];
  if (!takeShards(p, c.shards)) { say(p, "§c[Farm] Not enough shards. Need §d" + num(c.shards) + "§c."); return back(); }
  const it = farmItem(t, 1);
  try { const rest = p.getComponent("minecraft:inventory").container.addItem(it); if (rest) p.dimension.spawnItem(rest, p.location); } catch (e) { /* ignore */ }
  try { addTx(p, { type: "buy", id: "farm", name: KINDS[t].name, qty: 1, total: c.shards, cur: "shards" }); } catch (e) { /* ignore */ }
  say(p, KINDS[t].col + "[Farm] +1 " + KINDS[t].name + "! §7Place it anywhere and right-click it."); snd(p, "random.levelup", 1.3);
  back();
}
const FIELDS = {
  gold: [["shards", "Price (shards)"], ["up", "Price of +1 portal (money)"], ["max", "Most portals"], ["kpm", "Kills per portal per minute"], ["cap", "Most stored of each item"], ["per", "Most farms per player"]],
  cane: [["shards", "Price (shards)"], ["up", "Price of +1 level (money)"], ["max", "Most levels"], ["base", "Sugar cane per minute (level 1)"], ["step", "+ % per level"], ["bmSec", "Seconds of boost per bone meal"], ["bmMult", "Bone meal speed (x)"], ["cap", "Most stored"], ["per", "Most farms per player"]],
};
function editPage(player, back) {
  if (!boss(player)) return back();
  const f = make("Farms: edit"), self = () => editPage(player, back); f.self = self;
  for (const [slot, t] of [[2 * COLS + 2, "gold"], [2 * COLS + 6, "cane"]]) {
    const c = farmCfg()[t];
    set(f, slot, hdr(1, "g") + KINDS[t].col + "§l" + KINDS[t].name + "\n§r" + FIELDS[t].map(([k, l]) => "§7" + l + ": §f" + num(c[k])).join("\n§r") + "\n§r§eClick to change", KINDS[t].icon, { run: () => editForm(player, t, self) });
  }
  set(f, 4 * COLS + 4, hdr(1, "r") + "§c§lBack to the normal values\n§r§eClick", "textures/ui/shop/ic_cancel", { run: () => { cfg = JSON.parse(JSON.stringify(DEF)); saveCfg(); self(); } });
  backBtn(f, back);
  open(player, f);
}
function editForm(player, t, back) {
  const c = farmCfg()[t], form = new MenuForm().title(KINDS[t].name);
  for (const [k, l] of FIELDS[t]) textField(form, "§f" + l + " §7(now " + c[k] + ")", String(c[k]));
  showModal(player, form, (v) => {
    if (!v) return back();
    FIELDS[t].forEach(([k], i) => { const n = Number(String(v[i] ?? "").trim()); if (String(v[i] ?? "").trim() !== "" && Number.isFinite(n) && n >= 0) c[k] = k === "max" || k === "per" || k === "cap" ? Math.max(1, Math.floor(n)) : n; });
    c.max = Math.min(t === "gold" ? 8 : 20, c.max);
    saveCfg(); say(player, "§a[Farm] Saved."); back();
  });
}
