// ===================================================================================================================
// GOLD FARM LIMIT (less lag)  -  Admin / Owner: /opr > World > Gold farm
//   * at most N Zombified Piglins in every area of 8 x 8 chunks (128 x 128 blocks), N = 10 / 20 / 30 / 50 (or OFF).
//     Every 5 s the extra ones are removed (no drops).  Named piglins (name tag) are never removed.
//   * what a Zombified Piglin drops when it dies (gold nuggets, gold ingots, rotten flesh, swords) disappears after
//     10 / 20 / 30 s (or never) if nobody picked it up.  The XP orbs are not touched.
//   * NETHER PORTAL MOBS OFF: no nether mob comes out of a nether portal in the overworld (the gold farm stops: the
//     Zombified Piglins that a portal spawns are removed at once, nether mobs that walk through a portal too)
//   * POWDER SNOW IN DISPENSERS OFF: a Powder Snow Bucket put into a dispenser (near players) is thrown out of it, and the
//     powder snow a dispenser placed is removed
// Saved in the world ("pig:max", "pig:drop", "pig:portal", "pig:snow").  No lag: one entity query per dimension every 5 s.
// ===================================================================================================================
import { world, system, BlockVolume, ItemStack } from "@minecraft/server";
import { make, set, open, hdr, COLS, SHORT_ROWS, backBtn, status } from "../smp/ui.js";
import { roleOf, slog } from "./staffcore.js";

const PIG = "minecraft:zombie_pigman", AREA = 128, DIMS = ["minecraft:overworld", "minecraft:nether"];
export const PIG_MAXES = [10, 20, 30, 50, 0], PIG_DROPS = [10, 20, 30, 0];
const getW = (k, d) => { try { const v = world.getDynamicProperty(k); return typeof v === "number" ? v : d; } catch (e) { return d; } };
export const pigMax = () => getW("pig:max", 10);
export const pigDrop = () => getW("pig:drop", 10);
export function setPig(key, v) { try { world.setDynamicProperty(key === "max" ? "pig:max" : "pig:drop", v); return true; } catch (e) { return false; } }

// ---- the limit
system.runInterval(() => {
  const max = pigMax(); if (!max) return;
  for (const d of DIMS) {
    let list; try { list = world.getDimension(d).getEntities({ type: PIG }); } catch (e) { continue; }
    if (list.length <= max) continue;
    const areas = new Map();
    for (const e of list) {
      try { if (e.nameTag) continue; const l = e.location, k = Math.floor(l.x / AREA) + "," + Math.floor(l.z / AREA); let a = areas.get(k); if (!a) areas.set(k, (a = [])); a.push(e); } catch (x) { /* gone */ }
    }
    for (const a of areas.values()) {
      if (a.length <= max) continue;
      for (const e of a.slice(max)) { try { e.remove(); } catch (x) { /* ignore */ } }
    }
  }
}, 100);

// ---- the drops vanish
const deaths = [];                   // { d, x, y, z, t } of the last ticks
const expire = new Map();            // item entity -> tick when it is removed
world.afterEvents.entityDie.subscribe(({ deadEntity: e }) => {
  try {
    if (e?.typeId !== PIG || !pigDrop()) return;
    const l = e.location; deaths.push({ d: e.dimension.id, x: l.x, y: l.y, z: l.z, t: system.currentTick });
    if (deaths.length > 64) deaths.splice(0, deaths.length - 64);
  } catch (x) { /* ignore */ }
});
world.afterEvents.entitySpawn.subscribe(({ entity: e }) => {
  try {
    if (!deaths.length || e?.typeId !== "minecraft:item") return;
    const t = system.currentTick, l = e.location, d = e.dimension.id;
    if (deaths.some((k) => t - k.t <= 2 && k.d === d && Math.abs(k.x - l.x) < 2.5 && Math.abs(k.y - l.y) < 2.5 && Math.abs(k.z - l.z) < 2.5)) expire.set(e, t + pigDrop() * 20);
  } catch (x) { /* ignore */ }
});
system.runInterval(() => {
  const t = system.currentTick;
  while (deaths.length && t - deaths[0].t > 2) deaths.shift();
  for (const [e, at] of expire) {
    let ok = false; try { ok = typeof e.isValid === "function" ? e.isValid() : !!e.isValid; } catch (x) { ok = false; }
    if (!ok) { expire.delete(e); continue; }
    if (t >= at) { try { e.remove(); } catch (x) { /* ignore */ } expire.delete(e); }
  }
}, 10);

// ---------------------------------------------------------------- nether portal mobs (the gold farm switch)
export const portalMobsOff = () => { try { return world.getDynamicProperty("pig:portal") === true; } catch (e) { return false; } };
export const snowOff = () => { try { return world.getDynamicProperty("pig:snow") === true; } catch (e) { return false; } };
const nearPortal = (dim, l) => {
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 2; dy++) for (let dz = -1; dz <= 1; dz++) {
    try { if (dim.getBlock({ x: Math.floor(l.x) + dx, y: Math.floor(l.y) + dy, z: Math.floor(l.z) + dz })?.typeId === "minecraft:portal") return true; } catch (e) { /* not loaded */ }
  }
  return false;
};
const NETHER_MOBS = new Set(["minecraft:zombie_pigman", "minecraft:piglin", "minecraft:piglin_brute", "minecraft:hoglin", "minecraft:ghast", "minecraft:blaze", "minecraft:magma_cube", "minecraft:strider", "minecraft:wither_skeleton"]);
world.afterEvents.entitySpawn.subscribe(({ entity: e, cause }) => {
  try {
    if (!portalMobsOff() || !e || !NETHER_MOBS.has(e.typeId) || e.dimension.id !== "minecraft:overworld") return;
    // a Zombified Piglin that the game spawns in the overworld = a portal spawn; any nether mob next to a portal = came through it
    if ((e.typeId === PIG && String(cause) === "Spawned") || nearPortal(e.dimension, e.location)) system.run(() => { try { if (!e.nameTag) e.remove(); } catch (x) { /* gone */ } });
  } catch (x) { /* ignore */ }
});
// a mob that walks through a portal from the nether: it arrives next to the portal
system.runInterval(() => {
  if (!portalMobsOff()) return;
  let list = []; try { list = world.getDimension("overworld").getEntities(); } catch (e) { return; }
  for (const e of list) { try { if (NETHER_MOBS.has(e.typeId) && !e.nameTag && nearPortal(e.dimension, e.location)) e.remove(); } catch (x) { /* ignore */ } }
}, 40);

// ---------------------------------------------------------------- powder snow buckets in dispensers
const SNOW = "minecraft:powder_snow_bucket";
const DIRS = [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]];          // facing_direction 0..5
function* scanSnow() {
  for (const p of world.getAllPlayers()) {
    let dim, l; try { dim = p.dimension; l = p.location; } catch (e) { continue; }
    const bx = Math.floor(l.x), by = Math.floor(l.y), bz = Math.floor(l.z);
    for (const [ox, oz] of [[-32, -32], [0, -32], [-32, 0], [0, 0]]) {
      let found = [];
      try { found = [...dim.getBlocks(new BlockVolume({ x: bx + ox, y: by - 15, z: bz + oz }, { x: bx + ox + 31, y: by + 15, z: bz + oz + 31 }), { includeTypes: ["minecraft:dispenser"] }, true).getBlockLocationIterator()]; } catch (e) { found = []; }
      for (const loc of found) {
        try {
          const b = dim.getBlock(loc), box = b?.getComponent("minecraft:inventory")?.container; if (!box) continue;
          for (let i = 0; i < box.size; i++) {
            const it = box.getItem(i); if (it?.typeId !== SNOW) continue;
            box.setItem(i, undefined);
            try { dim.spawnItem(new ItemStack(SNOW, it.amount), { x: loc.x + 0.5, y: loc.y + 1.2, z: loc.z + 0.5 }); } catch (e) { /* ignore */ }
          }
          let f = 0; try { f = b.permutation.getState("facing_direction") ?? 0; } catch (e) { f = 0; }
          const d = DIRS[f] ?? DIRS[0], front = dim.getBlock({ x: loc.x + d[0], y: loc.y + d[1], z: loc.z + d[2] });
          if (front?.typeId === "minecraft:powder_snow") front.setType("minecraft:air");
        } catch (e) { /* not loaded */ }
      }
      yield;
    }
  }
}
let snowBusy = false;
system.runInterval(() => {
  if (!snowOff() || snowBusy) return;
  snowBusy = true;
  system.runJob((function* () { try { yield* scanSnow(); } finally { snowBusy = false; } })());
}, 100);

// ---------------------------------------------------------------- /opr > World > Gold farm (Admin / Owner)
const boss = (p) => { try { const r = roleOf(p); return r === "owner" || r === "admin"; } catch (e) { return false; } };
export function goldFarmPage(player, back) {
  if (!boss(player)) return back();
  const self = () => goldFarmPage(player, back), m = pigMax(), d = pigDrop(), po = portalMobsOff(), so = snowOff();
  const f = make("Gold farm", SHORT_ROWS); f.self = self; f.glass = true;
  const log = (t) => { try { slog(player, "lag", null, t); } catch (e) { /* ignore */ } };
  set(f, 0 * COLS + 4, hdr(1, "g") + "§6§lGold farm (lag)\n§r§7Fewer Zombified Piglins, drops that\n§r§7vanish, or no gold farm at all", "textures/items/gold_ingot", null);
  set(f, 2 * COLS + 1, hdr(1, po ? "r" : "g") + "§c§lNether portal mobs: " + (po ? "§cBLOCKED" : "§aALLOWED") + "\n§r§7BLOCKED = no mob comes out of a\n§r§7nether portal in the overworld\n§r§7(the gold farms stop working)\n§r§eClick to switch", "textures/blocks/portal", { run: () => { try { world.setDynamicProperty("pig:portal", !po); } catch (e) { /* ignore */ } log("portal mobs " + (po ? "allowed" : "blocked")); self(); } });
  set(f, 2 * COLS + 3, hdr(1, so ? "r" : "g") + "§b§lPowder Snow in dispensers: " + (so ? "§cBLOCKED" : "§aALLOWED") + "\n§r§7BLOCKED = a Powder Snow Bucket put\n§r§7into a dispenser is thrown out of it,\n§r§7and dispensed powder snow is removed\n§r§eClick to switch", "textures/items/bucket_powder_snow", { run: () => { try { world.setDynamicProperty("pig:snow", !so); } catch (e) { /* ignore */ } log("powder snow dispensers " + (so ? "allowed" : "blocked")); self(); } });
  const nm = PIG_MAXES[(PIG_MAXES.indexOf(m) + 1) % PIG_MAXES.length], nd = PIG_DROPS[(PIG_DROPS.indexOf(d) + 1) % PIG_DROPS.length];
  set(f, 2 * COLS + 5, hdr(Math.max(1, Math.min(99, m || 1)), m ? "g" : "r") + "§6§lPiglin limit: " + (m ? "§f" + m : "§cOFF") + "\n§r§7Zombified Piglins in every 8 x 8\n§r§7chunks; the extra ones vanish\n§r§eClick: " + (nm || "OFF"), "textures/items/gold_nugget", { run: () => { setPig("max", nm); log("gold farm limit " + (nm || "OFF")); self(); } });
  set(f, 2 * COLS + 7, hdr(Math.max(1, Math.min(99, d || 1)), d ? "g" : "r") + "§6§lPiglin drops vanish: " + (d ? "§f" + d + " s" : "§cOFF") + "\n§r§7What a Zombified Piglin drops is\n§r§7removed after this time\n§r§eClick: " + (nd ? nd + " s" : "OFF"), "textures/items/gold_ingot", { run: () => { setPig("drop", nd); self(); } });
  backBtn(f, back); status(player, f);
  open(player, f);
}
