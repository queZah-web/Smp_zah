# Smp_zah
Minecraft Bedrock SMP add-on (made by @Zahraiiq).

## Folders
| Folder | What |
|---|---|
| `BP/` | Behavior pack: scripts (`BP/scripts`), blocks, items, entities |
| `RP/` | Resource pack: textures, models, sounds, UI |
| `tools/` | Price tools (run on a computer, not in the game) |

## Performance (v1.29.169)
- `BP/scripts/perf.js` is loaded **first**. It keeps world data, the player list (once per tick) and the dimensions in memory,
  so the game engine is not asked the same thing again and again. It returns exactly the same values.
  If the game refuses a patch, the normal function is used.
- `BP/scripts/systems/invwatch.js`: inventories are read again only when they **changed** (game event), with a timed full
  check as a safety net. Used by the sell-price lore, special tools, Hearts and the bundle ban.
- Uses `@minecraft/server` 2.0.0 (Minecraft 1.21.90+, same as before). The inventory event (2.1.0+) is used only when the game has it; without it the inventories are scanned like before.

## Prices
- `python3 tools/reprice.py`: makes all shop prices from `tools/shop_data.original.js` (the old prices) and writes
  `BP/scripts/shop_data.js` + `tools/price_changes.csv` (old -> new for every item).
- `python3 tools/check_prices.py`: checks that buying and selling (also crafting / smelting) can never make money.
- Rules: sell = what the materials are worth (diamond 600, iron 25, gold 50 ...), buy = about 3x sell, never more expensive than before.
- Enchanted books: half price. Potions: $999 - $3,999 (were $4,999 - $11,999).
- Prices that the Owner changed in the game (Shop admin) stay as they were set. Reset an item there to get the new price.

## Building > Spawn (Owner only)
`/opr` > **Building** > **Spawn**, then pick one (you stand in the middle):
- **Grand Spawn - "The Ancient Sanctuary" (151 x 151, ~95k blocks)**: mossy walls with buttresses, hanging leaves and glow berries,
  4 corner towers and 4 gates with gate towers; a giant Tree of Life on an island with a moat and 4 bridges; 4 avenues with lamps and
  guardian statues; **Crate Temple** (NE, the 3 crates are placed and work), **Hall of Legends** (NW, the 10 TOP boards are placed);
  a terraced cliff with a waterfall (SE); ruins garden + pergola (SW); gardens and trees everywhere.
- **Small Spawn** (41 x 41): gazebo, fountain, trees, 4 paths.

No lag: the area is loaded with temporary ticking areas only while building; it is designed and built a little every tick;
only plain blocks, leaves never decay, vines never grow, invisible light blocks stop mobs. It becomes the `/spawn` point.
- **Protection:** only the Owner can break / place / use blocks inside (Admins can't); everybody can still open the crates;
  explosions don't touch it; no lava / water / fire / TNT / pistons close to it; no land protection on top of it.
- **Undo:** the land is saved before building (structures `smp:spawn_backup_*`); Undo puts it back, removes the crates / boards
  it placed and restores the old spawn point.
- Code: `systems/spawndesign.js` (the designs), `systems/spawnbuild.js` (builder, menu, protection), `systems/spawnzone.js` (area).

## Building > Arenas (Owner only) and /arena (players)
Two colosseums (89 x 91, ~35k blocks each), built around the Owner, one at a time:
- **Arena of Valor** (teal + white): Keep Inventory ON, building OFF, ender pearls OFF (defaults).
- **Blood Pit** (red + blackstone): Keep Inventory OFF, temporary building ON, ender pearls ON (defaults).

Inside: skull gate with a dark crown, 3 tiers of arches, domed turrets, a furnished concourse under the stands (grand lobby,
armory, rest hall, hall of champions, 8 staircases), 11 rows of seats, a royal box and the round fighting pit.
- The Owner changes the rules any time: Open / Closed, Keep Inventory, Building (OFF / ON / TEMPORARY 30 s - 10 min),
  ender pearls, clear placed blocks, teleport, Undo.
- The rules work in the **pit** only; everywhere else in the arena nobody takes damage. Only the Owner can change the building.
- Keep Inventory uses the normal API: the drops of a death in the pit are taken off the ground and given back at respawn.
- Code: `systems/arenadesign.js` (design), `systems/arena.js` (build, rules, menus, protection, `/arena`).

## Building > AFK Hall (Owner only)
"The Crimson Hall" (45 x 46, 39 high, ~18.5k blocks): white floor with a red pattern and a glowing crest, red carpet,
4 rows of stone seats, pillars with red / white medallions, red & white banners, red / purple crystals in the corners,
a tall glass dome on red ribs, chandeliers. Built around the Owner (no lag, land saved for Undo).
When it is ready the **AFK area** (afk.js) becomes the inside of the hall: `/afk` goes there and the AFK rewards work.
Only the Owner can change the hall. Undo puts the land and the old AFK area back.
Code: `systems/afkdesign.js` (design), `systems/afkhall.js` (builder, page, protection).

## Sign log (Owner only)
Who placed a sign and who wrote on it (front / back) is saved. The Owner: look at a sign (action bar),
sneak + right-click it (full details in chat, it does not open), `/signlog` (last 150 texts with name and place).
Code: `systems/signlog.js`.

## Spawner friends
Spawner page > **Friends**: add an online player and choose what he may do: take items + XP, sell, break / pick up,
add / remove friends. A friend can always open the spawner and stack more into it (also inside the owner's land).
Staff with the Admin or Owner role open, sell, take, break and switch the hologram of any spawner like its owner.

## Fast hoppers
Every hopper moves up to 20 items every 0.4 s (pull from above, push where it points; furnace input / output too),
locked hoppers do nothing, crates are never emptied. Code: `systems/fasthopper.js` (`FAST_HOPPER` settings).

## Fast healing (merged from "Java Saturation" by Raiyon)
Java-style healing: natural regeneration off, +1 health every 0.5 s while saturation >= 3 and hunger >= 18 (uses 1.5
saturation), or hunger > 18 (uses 1 hunger). Admin / Owner switch it in `/opr > World > Fast healing` (default ON;
OFF = vanilla healing again). The saturation HUD bar of that pack is not merged (it rewrites the action bar every tick).
Code: `systems/fastheal.js`.

## Swear filter (chat)
Reading / stopping chat needs **Beta APIs**, so the filter is a small extra pack: `chatguard/` (build it for your exact
game version: `python3 tools/build_chatguard.py 1.26.60`). The SMP pack itself stays on the stable API.
- Arabic (Iraqi, Gulf, Levant, Egyptian), Franco-Arabic and English swearing; tricks are caught (spaces, symbols,
  repeated letters, numbers for letters, گ / چ, harakat). Normal words that contain a short bad word are not blocked.
- A blocked message: nobody sees it, the player is muted for **1 hour**, online staff see the name, the word and the
  message, offline staff get an alert, the staff log + chat ban log keep it. The Owner is never filtered.
- Code: `chatguard/scripts/filter.js` (lists + matching), `chatguard/scripts/main.js`, `BP/scripts/systems/chatban.js`.

## Chat Shield (standalone anti-swear mod for any world / server)
`chatshield/` - the same filter without the SMP pack: blocks the message, mutes 1 hour (its own data), tells the
admins (operators or tag `chat_admin`), log. Admins / tag `chat_bypass` are not filtered.
Commands (admins): `/cs:log`, `/cs:unmute <name>`, `/cs:mute <name> <minutes>`. Needs Beta APIs.
Build: `PACK=chatshield python3 tools/build_chatguard.py <game version>`.

## Kits (/kit)
- Starter Kit: new players only (data created after the kit system first ran), once: iron sword, stone tools,
  leather armor, bread, torches, logs, crafting table, bed.
- Daily Kit: everybody, once a day (midnight of UTC_OFFSET_HOURS): one random kit of 8 (Iron Warrior, Chain Ranger,
  Miner, Lumberjack, Farmer, Builder, Explorer, Fisher) - normal gear only.
- Kit items have the lore "Kit item": the shop / sell box refuse them. Edit the kits at the top of `systems/kits.js`.

## Item timer switch
`/opr > World > Item timer` (Admin / Owner): turns the floating Clear lag countdown above dropped items ON / OFF.

## Shulker Box preview
Bedrock does not let scripts draw into the inventory tooltip, nor read a shulker box ITEM's contents (the item inventory
API only covers "Storage Item" items like bundles, from script API 2.5). So: when a player breaks a shulker box, its real
contents are read from the block and saved on the dropped item (a shulker item can not change, so it stays exact).
Hover = the game's tooltip lists the contents (lore); hold the box + right-click into the air = chest window with the real
items (icons, amounts, enchant glint, same slots). Boxes never broken since the update say "not scanned yet".
Code: `systems/shulkerpeek.js`.

## Football (event) - Building > Stadium, Events > Football (Owner), /football (players)
**The stadium** (85 x 109, ~36k blocks, built around the Owner, no lag, the land is saved for Undo): a striped 35 x 59 pitch
inside a white line (halfway line, centre circle, penalty / goal boxes, spots, corner flags), 2 goals with nets, LED boards,
10 rows of stands on all 4 sides, blue / red dugouts, a glass roof on dark-oak beams with lanterns, a concourse under the
stands (blue + red locker rooms, snack bar, trophy hall, entrance hall, 4 staircases), 2 player tunnels, 4 doors,
4 floodlight towers, 2 scoreboards (the script shows the score and the time) with FOOTBALL above them, roads + cherry trees.

**A match** (`/opr > Events > Football`): the Owner chooses the players (online, or "everybody on the pitch"), the team
size (1 - 10) and the time (5, 10, 15, 20, 32, 45, 60 min), then Start.
- Teams at random: BLUE (blue diamond + white iron kit, defends north) and RED (black netherite + red boots, defends south); sent to
  his half. His own armour waits in a hidden locker under the pitch and comes back at the end (also after leaving / a restart),
  with his game mode and his old place. Adventure mode, no damage, no hunger; the kit can't be dropped.
- The ball is `smp:football` (looks like the sulfur cube, no AI, can't be hurt / despawn). Hit = kick where you look
  (sprint = strong, sneak = soft, look up = high), right-click = pass, walking into it = dribble. Every player gets a spear.
  The ball can never leave the white line (it bounces back).
- 10 s countdown, kick-off. Goal: title with the scorer (or own goal) + effects, the ball goes to the middle, the players to
  their halves; 30 s later only the team that conceded may touch it first. The clock stops during that pause.
- Hitting a player = foul; 3 fouls = 30 s on the bench. Players can't leave the pitch; spectators who walk on it are sent
  to the stands. Time over: winner / draw, the goal list, stats (goals, matches, wins in `/football`).
- The Owner can pause / resume, put the ball back in the middle, end now (winner) or stop (no winner).
- Code: `systems/stadiumdesign.js` (design), `systems/football.js` (build, match, pages, `/football`),
  `BP/entities/smp_football.json` + `RP/entity/smp_football.entity.json` (the ball).

## TNT Run (event) - Building > TNT Run, Events > TNT Run (Owner), /tntrun (players)
**The arena** (63 x 63, ~46k blocks, built around the Owner, land saved for Undo): 4 floors of 43 x 43, 8 blocks apart, with a
TNT block under every floor block - layer 1 sand with gravel rings, layer 2 sand, layer 3 gravel, layer 4 sand with a red sand
star - the elimination floor below, walls of stone bricks / andesite / quartz pillars / chiseled bands / red tops / lights,
6 rows of seats on top all around (behind glass), a back wall, corner towers and a TNT RUN leaderboard hologram.

**A game** (`/opr > Events > TNT Run`): the Owner chooses 2 - 16 players (online, or everybody at the arena), the block delay
(0.25 / 0.5 / 0.75 / 1 / 1.5 s, default 0.5 s), the double jumps (0 - 5 feathers) and the prize ($0 - $10,000), then Start.
- The floors are put back as new, the players go onto layer 1, 10 s countdown, GO.
- Every block a player stands on (or jumps from) disappears after the delay: the sand / gravel and the TNT under it, with a
  sound - no explosion, standing still does not help. Falling = the next layer; below layer 4 = OUT (announced, title, the
  player goes to the seats and watches).
- No PvP (no damage, no knockback), Adventure mode (no breaking / placing), no items - only the Double Jump feather.
- The last one standing wins: announced (+ 2nd / 3rd), the prize, effects. Wins / losses are saved (`/tntrun`, the board).
  After the game everybody goes back to his place and game mode, and the floors are put back.
- Code: `systems/tntdesign.js` (design), `systems/tntrun.js` (build, game, pages, `/tntrun`).

## Red Light, Green Light (event) - Building > Red Light, Events > Red Light (Owner), /redlight (players)
**The arena** (69 x 145, ~25k blocks, land saved for Undo): a sandy 55 x 141 field between walls painted like a blue sky with
clouds, the start area behind the red START line (south), hay bales / barrels / rocks and pink guards in the middle, the white
FINISH line, a huge glowing gate with FINISH and 2 big signal lights (north), the GIANT DOLL (`smp:sg_doll`, ~14 blocks high,
animated: she turns to the players at red with red eyes and looks around, turns away at green) next to a bare tree, 2
spectator balconies behind glass, a leaderboard hologram.

**A game**: the Owner picks 2 - 30 players, the walking speed (normal / slow / slower / very slow = slowness), the time
limit (3 - 15 min), the winners (first 1 / 3 / 5 / everybody who finishes) and the prize.
- 10 s countdown behind the start line, then GREEN / RED at random times. The stage follows the best runner:
  0-25 %: green 8-12 s / red 3-5 s, 25-50 %: 5-9 / 4-7, 50-75 %: 4-7 / 5-8, 75-100 %: 3-6 / 6-10.
  A short warning sound comes at a random moment before red.
- Red light: the movement is watched the whole time: 0.35 s grace, then the place is saved (a jump may land); more than
  0.25 block (or jumping up) in 2 checks in a row, or 0.9 block at once = OUT. One wrong network position that is corrected
  at once does not count. OUT = "PLAYER ELIMINATED / name / reason / PLAYERS REMAINING", effects, the balcony.
- Over the finish line (alive, not flying) = winner: prize, stats. Time over = the rest is out. No PvP, Adventure, no items.
- Code: `systems/squiddesign.js`, `systems/squidgame.js`, the doll: `BP/entities/smp_sg_doll.json`, `RP/entity/smp_sg_doll.entity.json`,
  `RP/models/entity/smp_sg_doll.geo.json`, `RP/animations/smp_sg_doll.animation.json`, `RP/animation_controllers/smp_sg_doll.ac.json`.

## Dropper (event) - Building > Dropper, Events > Dropper (Owner), /dropper (players)
**The tower** (53 x 73 with the lobby, 136 high - build it on normal ground): a white / purple tower with DROPPER on it,
a 3 x 3 grid of shafts (15 x 15 inside), 7 of them are stages, each with its own style, height, start ledge, obstacles and a
water pool at the bottom: 1 THE BEGINNING (80, oak + leaves, big openings), 2 GLASS TUNNEL (95, a long glass tunnel),
3 THE LAVA (100, basalt / magma, sealed lava pools), 4 ROTATION (90, 3 rotating arms around a pillar), 5 THE NETHER (110,
openings left / right), 6 DEEP OCEAN (100, prismarine + coral, a small hole), 7 THE IMPOSSIBLE (120, a spiral, 3 x 3
openings, a rotating arm at the top). The openings are placed by the falling speed, so every stage can be done.
The lobby at the foot (south) with the 7 stage colours and a DROPPER leaderboard. The walls / shell are built with big fills (fast).

**A game**: 2 - 16 players, attempts per stage (3 / 5 / unlimited), no attempts left = back one stage (checkpoint) or wait
10 s, waiting time 15 / 30 / 60 s, time limit 10 - 30 min, prize (1st full, 2nd half, 3rd a quarter).
- Lobby countdown, then stage 1. Land in the water = stage clear (water particles, sound, time), 5 s later the next stage.
  Everyone plays at his own pace. Touching anything on the way down / the floor / lava = a failed attempt (back to the top).
- The first 3 who finish stage 7 are 1st / 2nd / 3rd (by time); time over = ranked by stage and time.
- No ender pearls (a message), no items, no water / building / breaking, no PvP, no fall damage.
- The arms (stage 4 + 7) only turn while somebody plays that stage.
- Code: `systems/dropperdesign.js` (design, `TallCanvas`, the openings), `systems/dropper.js` (build, game, pages, `/dropper`).

## Pillars of Fortune (event) - Building > Pillars, Events > Pillars (Owner), /pillars (players)
**The arena** (93 x 93, 118 high, land saved for Undo): 16 stone pillars (7 x 7, 81 high, each its own colour) in the sky -
11 outer (radius 27) + 5 inner (radius 13), 5 - 8 blocks apart - and a gold / quartz centre platform; a dark magma floor far
below; a glass viewers' ring (radius 42 - 45) out of reach; 32 hidden locker barrels under the floor. Pillars are big fills.

**A game**: 2 - 16 players, a random item every 5 / 8 / 12 s, a pillar falls every 25 / 40 / 60 s, random events on / off, prize.
- Start: the arena is put back as new. Every player's OWN inventory, armour and off hand go into his lockers (the real items,
  with all enchantments / names) and his XP is noted: he plays with nothing of his own. Own pillar each, rules, 10 s, GO.
- Random items: common 55 % / useful 25 % / rare 15 % / legendary 5 % (blocks, food, snowballs, ender pearl, slime, bow,
  shield, fishing rod, wind charge, iron gear, golden apples, knockback sticks, diamond sword, totem ...). All carry the
  lore "Pillars of Fortune item": can't be sold, and every game item disappears after the game (also from viewers).
- Random events every 60 s: block rain, sudden night (darkness), lucky drop, low gravity, speed rush.
- From 90 s the pillars fall one by one (outer ring first, 10 s red flashing warning), then the centre breaks ring by ring,
  then every built block vanishes - so the game always ends.
- OUT (15 blocks under the tops, too far away, killed, left): announced + players left; everything from the game is removed,
  his own things + XP come back exactly and he goes back to where he was. Killed: drops removed, given back after respawn.
  Offline / a restart: given back when he joins again (never twice). Only players' blocks / falling blocks can be broken.
- Code: `systems/pillarsdesign.js` (design), `systems/pillars.js` (build, lockers, items, events, game, pages, `/pillars`).

## Pillars of Fortune 1x1 (event) - Building > Pillars 1x1, Events > Pillars 1x1 (Owner), /pillars1 (players)
The same game as Pillars of Fortune, on a second arena of its own (the classic one stays): 16 pillars of ONE block, 81 high,
11 outer (radius 15) + 5 inner (radius 7), about 7 blocks apart, a 1 x 1 golden centre pillar, 77 x 77 (build it next to the
classic one: it keeps away from it by itself). The players start on top of a 1 x 1 pillar and must build with the random items.
Everything else works like the classic game (lockers for the own things, random items + events, pillars fall one by one,
the void at the end, prize, stats). It has its own settings, lockers, data and stats (`/pillars1`, `pq:*`, wins `qw`).
A player can only be in one of the two Pillars games at a time.
Code: `systems/pillarsdesign.js` (`makeDesign`: BIG + SMALL), `systems/pillars.js` (`makeGame`: CLASSIC + ONE).

## Color Rush (event) - Building > Color Rush, Events > Color Rush (Owner), /colors (players)
**The hall** (53 x 53, land saved for Undo): a 33 x 33 wool floor over a deep pit, a gap + a glass wall on a light blue rim
(nobody can stand beside the floor), a walkway with seats, stone-brick walls with 4 big COLOUR PANELS, a leaderboard.
**Two floors** (the Owner chooses): MIXED = every block its own colour, PATCHES = 3 x 3 patches of one colour; 12 colours,
every colour the same number of times, shuffled, no equal neighbours side by side; a NEW floor every round.
**A game**: 2 - 30 players; time to find the colour (first round 6 / 5 / 4 / 3 s), faster every round (0 / 0.2 / 0.4 s, never
under 1 s), how the other blocks vanish (at once / in waves 0.5 s / 1 s), prize.
- A colour is called (title in that colour, the wall panels turn that colour, a shrinking bar in the colour), then every
  other block vanishes; who falls is out (announced, goes to the walkway). The last one wins; if the last players fall in the
  same round they win together (the prize is shared). No PvP, Adventure, no items.
- Code: `systems/colordesign.js` (hall, floor patterns), `systems/colorrush.js` (build, game, pages, `/colors`).

## Villager spawn egg + villager restock
- `/shop` > Shards Shop > Spawn Eggs: **Villager Spawn Egg** for $10,000 (or 300 shards), its OWN limit: 10 every 12 hours
  (key `spawn_egg_villager`, the admin can change it like the others; the other eggs keep the shared `spawn_egg` limit).
- Villager trades come back 20 minutes after a player traded with the villager: the time is saved on the villager (it goes on
  while nobody is there, after a restart, after leaving the server); the next time a player is near and the time is over, the
  game's own resupply runs (every used-up trade / red X works again) and the villager goes on with his normal schedule.
  A timer "⟳ 14:52" shows above the villager only while a player is within 5 blocks; a real name stays (timer under it).
  The game does not tell scripts when a trade is used up, so the 20 minutes start at the first trade.
  Code: `systems/villagerrestock.js`.

## v35 changes
- Villager spawn egg: the villager that comes out has NO job (an adult unskilled villager): he takes the job of the first
  free job block the player puts near him (systems/villagerrestock.js, end of the file).
- Dropper: **Slow falling** (Events > Dropper > Slow falling): the Owner picks the stages (any of 1 - 7, all or none, also
  during a game); in those stages the players fall slowly (more time to steer), a fall may then take up to 3 minutes.
- Bundles: also deleted from every container a player opens (chest, barrel, shulker box, hopper ...) and hoppers never move
  a bundle (they delete it) - so they can't be used to duplicate items. (Inventory, ground, use, shop: as before.)
- Cheaper: Night Vision $799 / $1,499 / $7,999 (30 min / 1 h / 6 h, was $1,999 / $3,999 / $21,999).
  /mining (30 min / 1 h / 6 h): Timber 899 / 1,699 / 8,999, Timber x2 1,798 / 3,398 / 17,998, Area 3x3 1,999 / 3,799 / 19,999,
  Area 5x5 3,499 / 6,499 / 34,999, Chest Sell 1,499 / 2,799 / 14,999, Auto-Smelt 2,499 (30 min).
  Prices an admin had set in the game stay as they were (Set prices > reset = the new prices).

## Ender chest of a player (Admin / Owner) - /opr > Players > a player > Inventory > Ender chest
See his ender chest (icons, amounts, names, enchantments, durability), take an item (all / half / 1: the REAL item goes into
your inventory) or clear the whole ender chest (cheaters). Online players only; an operator's: Owner only; staff log.
The SMP pack uses script API 2.0.0, which can't read ender chests (that came in 2.8.0), so the small helper pack
**SMP Ender View** (`enderview/`, script API 2.8.0) does the reading / moving (script events `smp:ec` / `smp:ec_r`).
It is inside the .mcaddon: turn it on in the world's behavior packs (under the SMP pack). Without it the page says so and
"Clear" still works with the game's `replaceitem ... slot.enderchest` command.
Code: `systems/enderchest.js` (page), `enderview/scripts/main.js` (helper).

## Fast Craft & Fast Loot (merged into the resource pack)
From "Fast craft & Fast loot v3.1" (UT_MODS): a Fast Craft button next to the crafting arrow (crafting table, inventory,
stonecutter; pocket UI too), double-click to send an item / quick trade at villagers, and a Quick Loot switch on chests
(click = the whole stack moves). Its UI files were joined with the SMP UI files (chest_screen, inventory_screen, pocket_containers,
ui_common, _global_variables: both changes kept), new: ui/fc_quick_loot.json, trade_2_screen(_pocket), stonecutter_screen(_pocket),
inventory_screen_pocket, textures/ui/Fast_craft.png + arrow_large.png. Credits: RP/CREDITS_Fast_Craft_Quick_Loot.txt.

## Building > Spawn > Celestial Sanctuary (201 x 201) + Spawn rules
A third spawn (only one spawn can exist: Undo the old one first). ~98k blocks + 4 big fills, built in a few minutes, no lag.
- The RING: 7 tiers of white seats all around, a gothic colonnade of 64 pillars with pointed arches, a dark cornice with
  lanterns, a spire on every pillar, 3 grand gates (E, S, W) with crowns and stairs.
- The CATHEDRAL (north): mosaic windows, a rose window, twin towers (46 high + spires), a steep dark roof; inside: columns,
  pews, a red carpet, an altar with candles, an organ wall (bookshelves + pipes), lecterns, amethyst, chandeliers, side chapels.
- The PLAZA: a three-tier fountain, benches, lamp posts; 4 avenues with lamp posts and flower beds.
- NE Crate Pavilion (domed gazebo, the 3 crates placed), NW Hall of Legends (the 10 TOP boards on obelisks).
- SE Library & Café (furnished: bookshelves, reading tables, lecterns, armchairs, carpets, enchanting / cartography table,
  café counter with cakes, kitchen, tables + chairs, plants, chandeliers, a terrace with umbrellas).
- SW Wisteria Garden: a giant dark tree with pink hanging leaves, lanterns on chains, a swing, a pond, flowers, amethyst, a
  tree house (table, chairs, bed, barrel, candles, ladder).  S Moonlit Garden: water channels, white paths and bridges,
  arches with pale hanging moss, mushroom lamps, soul lanterns, glowing sea pickles.  E / W pergola gardens. 80 big trees.
- **Spawn rules** (Building > Spawn > Spawn rules, Owner only, for every spawn type): No building / breaking (Owner only),
  No PvP, No damage, No fire (players + mobs, fire aspect), No monsters, No explosions, No hunger - each ON / OFF.
Code: `systems/celestialdesign.js` (design, `BigCanvas`), `systems/spawnbuild.js` (builder, fills, rules).

## Celestial Sanctuary v2 (271 x 271): Nether Gate + Butterfly Lantern portals
- The spawn is bigger (radius 135): a BOULEVARD around the ring (r 104 - 108) with lamp posts, avenues out of the gates,
  diagonal paths, ~140 trees. (A Celestial spawn built before: Undo it and build it again to get the new parts.)
- The NETHER GATE (south, at the end of the south avenue): a purple mosaic plaza, a real nether portal (11 wide, pointed top)
  in an obsidian frame with a purple lattice, white pillars with purpur stripes, a pointed arch with a purple diamond, and two
  huge stone WINGS (8 curved feathers each side) with vines and glow lichen, rocks at the foot.
- 4 BUTTERFLY LANTERNS (the diagonals, r ~119): a cream lantern on legs with purple glass walls, steps up to a real portal on
  the side facing the spawn, a tiered roof, and a giant pixel BUTTERFLY (blue + purple + pink wings in a V) on top.
- Every portal INSIDE the built spawn sends a player to a RANDOM safe place in the Nether (300 - 3,000 blocks out, a new place
  every time, solid ground, no lava next to the feet): the game's own portal never takes him (he is put back one step at once,
  the portal swirl plays while the place is loaded). Code: `systems/netherportal.js`; design: `celestialdesign.js` part 10b.

## Celestial Sanctuary v3: flying butterflies, garden pieces, natural ground
- 8 GARDEN PIECES at the edge of the spawn (r 121, between the gates/lanterns), from the pictures: pond with a terracotta
  bridge + pergola (x2), mushroom pond (x2), rocky pond with trees + gazebo, stone grotto with hanging leaves + chain lanterns,
  picnic island with log lantern posts, bamboo and a blanket (x2). (`celestialdesign.js` part 10c)
- NATURAL GROUND: outside the plaza/ring/roads the land is no longer flat: gentle hills (0 - 3 blocks), moss / coarse dirt /
  podzol patches, ~70 mossy boulders; trees, bushes and flowers sit on the hills. (part 10d)
- A Celestial spawn built before: Undo it and build it again to get the new parts.

## Celestial Sanctuary v4: built butterflies, the server name, the black & white twin cathedral (`celestialextra.js`)
- The moving butterflies (entities) are gone. Now the butterflies are BUILT of blocks (like the picture): two pairs of pixel
  wings opened in a V (blue fore wings, pink / purple hind wings, black outline, white spots), a brown body, antennae, some
  with a little lantern. One sits on top of each of the 4 Butterfly Lanterns, and 12 big ones float in the sky around and
  above the spawn at different heights (56 - 102 blocks) and places, each looking a different way.
- The server name 『ZYTHER SMP』 in big green block letters (glowing top row, gold brackets, emerald stars) on a floating
  board with a white / gold frame above the south avenue (y 22 - 70): it reads right from the plaza AND from the Nether Gate
  side.
- THE TWIN CATHEDRAL (instead of the old one), like the picture - the LEFT half black, the RIGHT half white:
  * the black bell tower (15 x 15, 78 high + pinnacles to ~94): lancet window strips, a light checkered band, a rose with a
    red eye, a crown of spiky pinnacles with copper tops
  * the white tower: white walls with grey shadows, mossy feet, a great purple window, an octagon crown with a grey diamond
    lattice and purple gems, a forest of thin white spires (up to ~110)
  * the front between them: a great open portal with stepped arches, a gallery, a rose window (copper / white ring), side
    windows, the gable with a spire and a golden cross; the roof dark on the left, white on the right
  * inside: columns (black / white), pews, red carpet, altar with candles, organ wall, chandeliers, side chapels
- The spawn is now 112 blocks high (UP) for the towers and the sky. A Celestial spawn built before: Undo it and build again.
- The side panel (scoreboard) title and the SMP Menu title are now 『Zyther Smp』 in green bold letters (custom font: `RP/font/glyph_E1.png`,
  characters U+E100 - U+E10A).

## Server ranks (VIP) - /opr > Ranks (Owner only) - `systems/viprank.js`
- Silver -5 % / +5 %, Gold 10/10, Emerald 15/15, Diamond 20/20, Netherite 25/25, Master 30/30, Master II 40/40,
  Master III 50/50, Legend 70/70 (buy discount / sell bonus). Added to the Trading skill perks (max -75 % / +80 %).
- The discount works on everything bought with money: /shop items, spawn eggs, spawners, enchant books, potions, /mining
  tools, Night Vision, Hearts, cosmetics, table uses + passes, land protection + fast growth. Shard prices never change.
- No exploit: an item that can be sold is never cheaper than (its sell price with YOUR bonus) + 10 %, and items bought
  from the shop never get the sell bonus -> buy / sell (or buy / craft / sell) loops can never make money.
- The Owner gives / changes / takes a rank (online or offline players), sees who has each rank; the player gets a title.
- Above the name: a crown in the rank's colours (custom glyphs U+E110 - U+E118 in `RP/font/glyph_E1.png`) + the rank
  name; in chat the crown + rank before the name.

## Rank statues - /opr > Ranks > Rank statues (Owner) - `systems/rankstatue.js`
- A player-size statue of a ranked player on a dark pedestal with a gold rim: a rank outfit (shoulder pads, chest gem,
  bracers, boots), a cape with the rank gem and a crown, all in the rank's colours (entity `smp:rank_statue`, 9 textures).
  It breathes, looks around, the cape moves; sparkles while somebody is near.
- Above it: crown + RANK, the name, money, kills, online / offline - updated every 2 s. New rank = new colours at once;
  rank taken away = the statue disappears. It can't be hit, pushed or moved and comes back if removed by a command.
- Owner: place one statue where you stand (looking at you), place ALL ranked players in a row, go to / remove a statue,
  remove all. Bedrock can't give an add-on a player's real skin, so the statue wears the rank outfit.

## Spleef (event) - /opr > Building / Events > Spleef (Owner), /spleef (everybody) - `systems/spleef.js`, `spleefdesign.js`
- Arena 65 x 65: a round snow floor (41 across) over a deep pit with a lava lake, deepslate + ice walls 4 blocks above
  the snow, 6 rows of spruce seats, a walkway with soul lanterns, a back wall with ice windows, snowy pines.
- Owner: players (2 - 24), prize, "the floor melts" after 2 / 3 / 5 min (the snow shrinks ring by ring) or OFF.
- Game: the floor is made new, players in a circle, Adventure mode + the SPLEEF SHOVEL (diamond, Efficiency V, can
  break ONLY snow), 10 s countdown (no digging), DIG! Snow breaks instantly with no drops.
- Out at once: falling below the floor, leaving the arena (over the wall), leaving the game. Out players go to the
  seats and can't come back. No other items (pearls, food, blocks), no placing, no flying, no PvP damage / knockback,
  fire resistance (the lava never hurts). Last one on the floor wins: prize, fireworks, wins / losses saved,
  SPLEEF leaderboard in the arena.

## Football: 11 vs 11 + the Owner picks the teams
- Team size now 1 - 11. In "Choose the players" a click cycles: chosen (random team) -> BLUE -> RED -> not chosen.
  The players put in a team stay there (max the team size); the others are spread at random to keep the teams even.

## The swear filter is removed
- The extra packs "SMP Chat Guard" / chatshield and the SMP side (chatban.js) are gone. No pack needs Beta APIs now.

## Villager egg fix
- The egg villager is no longer removed and spawned again (that new one had no skin -> invisible / gone, or the spawn failed): the SAME villager now gets the game's "become unskilled" event and stays where it was placed.
- Clear lag (mobs) never removes villagers, wandering traders, golems, allays, tamed or leashed animals.

## Fixes
- Football: normal play - no fouls, no warnings, no bench.
- "Failed to get property name" in the menus (football players, TPA ...): a player who is still joining (downloading the resource pack) or leaving is no longer in the player lists until he is ready (perf.js).

## Spawners free for all + safer player data
- Spawners: everybody (teammate or enemy) can open, collect, sell, stack and break / pick up any spawner, in any land (not in the protected spawn). Old spawners with no data get new data the first time they are used.
- Player data: a record is never overwritten by an empty one when the first read fails (it is read again); a broken record is kept in pbad:<id>; very long records drop old transactions instead of failing to save.
- /opr > Players > a player > Old account (Owner): a saved record with the same name (he came back with a new id) can be moved onto him (money, shards, stats, rank; a copy is kept in pold:<id>).

## Logs v2
- Every money purchase is logged now (also mining tools, Night Vision, tables, land, cosmetics, random TP, clan, skill unlock). Each record keeps where the player stood (go there) and his money right after; times in Baghdad time + UTC.
- The logs keep far more records (e.g. 800 purchases / 800 sales), saved in several pieces.
- Hopper log (/opr > Logs): who placed, opened and broke every hopper, go to it even after it is gone; Admins / Owner looking at a hopper see its tag in the action bar.
- /opr > Players > a player > Last logout place: go to where he left the game.

## Sales log (the most important one)
- Every sale keeps how it was sold (shop item page, sell box, sell slot, chest sell + chest place, spawner + which spawner, potions), the normal price each, what he got each, the rank / skill bonus, where he stood, his money after, the exact time.
- /opr > Logs > Sales: one list of ALL sales incl. auction sales (seller) and order sales; filters: time, how it was sold, one seller; sort: newest / biggest / most items; Overview: totals, bonus paid, top 9 sellers, top 9 items, money per way of selling.
- Fixed: the time filter of every log list was hidden under the Back / balance buttons.

## Sky Wars (event) - /opr > Building / Events > Sky Wars (Owner), /skywars - `systems/skywars.js`, `skywarsdesign.js`
- Build for 10 or 20 players: a centre island (4 stone spires with ladders, a raised middle, 8 chests, enchanting table,
  anvil, crafting table, furnace) and a ring of player islands 32 blocks apart (grass, dirt, hanging rock with terracotta
  bands, a tree, a rock spire, 2 chests), 60 blocks over the ground. Lockers (2 barrels per player) buried in barriers.
- Start: the islands are rebuilt and every chest gets NEW random loot (island: swords, axes, armour, blocks, food, bows,
  pearls, buckets, TNT, splash potions...; centre: diamond / enchanted gear, golden apples, power bows, knockback stick,
  strong potions, rarely an enchanted golden apple / totem). Own things + XP go into the locker and into a LOOT RECORD.
- Everything allowed (fight, break, build); placed TNT lights itself; buying / selling / /pay are off for the players.
- Out = dying, the void, leaving the arena / the game: game things gone, own things + XP back exactly, teleported to his
  first /home (no home = where he was). Winner: prize + stats, game things gone, back to where he was. Time limit: the
  most kills wins.
- Loot records (Admin / Owner): /opr > Players > a player > Sky Wars loot, or the Sky Wars page: every item a player had
  before each game; "Give back from the locker" (the real items) or (Owner) "Make the items again" if they were lost.

## Everything he owns (/opr > Players > a player) - Admin / Owner
- One page: backpack + hotbar + armour + off hand + levels + the ENDER CHEST. Online = live, offline = the last saved copy (inventory saved every 30 s and when he leaves by the SMP pack; ender chest saved by the helper pack SMP Ender View 1.1.0). Click an ender item to take it, clear the ender chest, open "Take items".

## Land + Sky Wars + Football (v47 fixes)
- New land size Huge 150 x 150, 80 high: $100,000 a day. New prices per hour: Small $249, Medium $749, Large $1,749 (a day = 24 x). Fast growth per hour (Small / Medium / Large / Huge): I $1,499 / 2,249 / 3,299 / 5,249 ... V $8,499 / 12,749 / 18,699 / 29,749 (packs of 6 h).
- Sky Wars: during a game every placed block stays (no removal, any speed), everybody in the game can break anything; when the game ends the whole sky over the arena is cleared and the islands are rebuilt.
- Football: the match spear (and the kit) never break.

## Java combat (attack cooldown) - `systems/javacombat.js`
- Java 1.9+ attack speeds: swords 1.6/s, gold / diamond / netherite axe 1.0, iron axe 0.9, wood / stone axe 0.8, trident 1.1,
  mace 0.6, pickaxes 1.2, shovels 1.0, hoes 1 - 4, spears, hand 4/s. Damage: charged 100 % = full, 80 - 99 % = 10 %,
  50 - 79 % = 5 %, under 50 % = no damage and no knockback (players are put back where they stood, mobs are stopped).
  The missing damage is given back right after the hit (Bedrock has no before-hurt event without Beta APIs).
- Switching the item in the hand starts the charge again (like Java).
- The charge indicator under the crosshair (8 pieces) fills while charging (RP/ui/smp_hud.json "cooldown", textures
  smp_cd_bg / smp_cd_fill). Panel styles: marker "QQC" + bars at the end of the board text; bottom-line style: own title "cd:".
- The uploaded "Java Combat" pack was not merged: it replaces the player entity (like the SMP pack) and uses the same
  title channel as the SMP scoreboard, so the two would break each other.
- REACH (anti reach-hack): a melee hit from farther than the max reach (default 4 blocks, measured from the eyes to the nearest point of the body, best of this tick and the last one) counts for nothing: the damage is given back and the knockback is taken back. 3 far hits in a minute = a staff alert. Owner: /opr > Server & staff > Combat (max reach 3 - 8 blocks, cooldown on / off, alerts on / off).

## Combat switches + Sky Wars islands (v47n)
- /opr > Server & staff > Combat (Owner): Reach limit ON / OFF (`jc:reachOn`), Max hit reach (3 - 8), Reach alerts,
  Attack cooldown ON / OFF, Charge time 50 / 60 / 75 / 100 (Java) / 125 / 150 / 200 % of the Java time (`jc:speed`, every
  weapon; the hand stays instant).
- Sky Wars islands: 10 player islands ~32 blocks from the middle (radius 31 - 33, heights -4 .. +5, sizes 5 - 6, a little
  turned), 20 players: + 10 more at ~54 between them; 4 small middle islands at 19 (2 chests "mid" loot); centre radius 10.
  An arena built with the old (bigger) layout is still cleared completely (the built bounds are used), so a reset / the
  next game puts the new islands without building again.

## Egg Wars (event) - /opr > Building / Events > Egg Wars (Owner), /eggwars - `systems/eggwars.js`, `eggwarsdesign.js`
- Arena for 10 (ring r 40, 105 x 105) or 20 players (ring r 70, 165 x 165), floors at +60: every player island has its
  colour (20 colours), the egg shrine (custom block `smp:ew_egg`, dragon egg model, BP/blocks/ew_egg.json +
  RP/models/blocks/smp_ew_egg.geo.json), an iron + a gold generator (tap = upgrade, levels 1 - 4), the shop villager
  (`smp:ew_trader`, vanilla villager model, can't be hurt / moved), a tree; 4 middle islands with a diamond generator;
  the centre: beacon tower, 2 diamond + 2 gold generators.  Signs (shop:holo) over every egg: colour, name, egg / out, kills.
- Game: own things into the lockers + loot record (shared with Sky Wars, `g: "egg"`), everybody starts with nothing.
  Only blocks placed by the players can be broken (also by TNT); placed blocks stay until the game ends.  Death / void
  with the egg alive: 5 s spectator over the own island, then back (inventory cleared).  Egg broken = next death is OUT.
  Time over: sudden death (every egg breaks), 5 min later the most kills wins.  Stats: eww / ewl / ewk / ewe.
- Generator items carry the tag `egw_item` (ClearLag skips them); a generator stops when its stack is full.
- RP version 1.4.49 (new block model, villager entity, egg texture entry).

## Combat: cooldown per weapon + netherite wind fix (v48b)
- /opr > Server & staff > Combat, bottom row: the attack cooldown ON / OFF for each kind of weapon (swords, axes, mace,
  spears, trident, pickaxes, shovels, hoes, hand / other) - `jc:off` (a list of the kinds that are OFF).
- Combat > Wind charge (`systems/windfix.js`, idea of the "Netherite Armor Fix" pack): players with 3+ netherite pieces
  and no Blast Protection get the missing wind-charge push (they fly like diamond), height 50 - 300 % (`wf:mult`, 100 % =
  like diamond), ON / OFF (`wf:on`), mace Wind Burst part ON / OFF (`wf:mace`).  The separate pack is not needed.
- (v48c) Egg Wars needs NO resource pack any more: the egg is a real `minecraft:dragon_egg` (one hit / tap of an enemy
  breaks it; it never jumps away: every dragon egg it jumped to is removed and the living eggs are put back, also checked
  every second), the shop is a normal villager (`minecraft:villager_v2`, tag "egw", slowness / resistance, held in place,
  comes back if missing, trading is cancelled -> our shop).  A BEACON on each shrine roof (iron base + glass in the
  player's colour) shines while the egg lives and is removed when it breaks.  Generator iron / gold / diamonds carry the
  "Egg Wars item" lore: they can't be sold (shop sell, chest sell, sell slot, auction) and are removed from anybody who
  is not playing (every 10 s).

## Lucky Block Wars (event) - /opr > Building / Events > Lucky Wars (Owner), /luckywars - `systems/luckywars.js`, `luckydesign.js`, `luckyfx.js`
- The Sky Wars islands in gold (yellow paths, yellow / orange bands, gold blocks + end rods around the centre) with LUCKY
  BLOCKS (yellow glazed terracotta, vanilla): 5 per player island, 2-3 per middle island, 8 in the centre + the MEGA lucky
  block (3 x 3 x 3) on the raised middle.  10 players = 95 lucky blocks, 20 players = 145.  No resource pack needed.
- One hit opens a lucky block (entityHitBlock; also a finished break).  ~60 surprises in luckyfx.js (LUCKY / UNLUCKY / FUN,
  weights, minimum tier); luck by tier: island 60 %, mid 68 %, centre 75 %, mega 90 % (legendary things x4).  Items drop
  out of the block with the "Lucky Block item" lore (can't be sold, removed from non-players every 10 s); mobs / TNT carry
  the tag "lbw" (removed on reset).  "3 Lucky Blocks!" gives placeable lucky blocks.  Every 3 min: LUCKY REFILL (middle +
  centre).  Golden sparkles (18 particles / 0.5 s).  Explosions never break lucky blocks.
- Everything else like Sky Wars (lockers + loot records with g: "lucky", out = void / death / leaving, kills, prize).
  Stats: lbw / lbl / lbk / lbo.

## Light arena reset (v49b) - `systems/arenareset.js`
- Sky Wars, Egg Wars and Lucky Wars no longer clear the sky and build every island again after each game.  They repair only
  what changed: the blocks placed during the game (tracked; Egg Wars: + the eggs and beacons; Lucky Wars: + what the
  surprises put), water / lava / fire / cobwebs / anvils (native filtered fills), then every island block is READ and only
  the missing / changed ones are put back (lucky blocks come back this way).  Test: Lucky Wars 96 block writes instead of
  ~11 000.  The full rebuild runs only when the arena was never repaired yet (`clean` flag on the arena record, e.g. the
  first game after this update or a restart in the middle of a game).
- Lucky blocks are MINED now (not one hit): looking at a lucky block gives a hidden Haste 12 for a moment (hand ~2 s, a
  pickaxe much faster); the finished break is cancelled and opens the block.

## Anti X-Ray: XryGuard link (v49c) - `systems/xrylink.js`, the pack itself in `tools/xryguard/XryGuard_BP` (1.0.1)
- XryGuard (the Owner's own pack) stays a SEPARATE behavior pack: its thousands of chunk records live in its own saved
  data, so SMP code that lists the world properties is never slowed down.
- XryGuard 1.0.1 (changed here): says "I am here" + its settings every 10 s (`scriptevent smp:xry {p, r, b, busy}`), and
  has `xry:reveal x y z r dim` (uncover the hidden ores in a cube).
- /opr > Server & staff > Anti X-Ray (Owner): status, pause / resume, radius, work per tick, scan around me, RESTORE ALL
  ORES (`xry:restore confirm`).  The commands are sent as the Owner, so the answers come to his chat.
- mining.js: with XryGuard on, Area Mining and Vein Miner first ask XryGuard to uncover the ores around and break the extra
  blocks 2 ticks later (a hidden ore is never broken as stone).

## TPA block + Lunge (v49d)
- /menu > Teleport: "Block a player" (and a BLOCK button on every request popup / the requests page): that player can't
  send YOU a TPA / TP Here / land request; everybody else still can.  Only for the session: it ends when he (or you) leaves
  the game.  "Blocked" shows the list, click a name to unblock.  (systems/tpa.js, in memory only)
- Shop > Enchanted Books: Lunge I - III (3 000 / 6 000 / 12 000); enchanted spears can take Lunge too (enchantshop.js).
- (v49e) Shop > Tools & Weapons: the 7 spears (wooden 25, stone 18, copper 90, iron 220, golden 360, diamond 4 500,
  netherite 35 000; sell 6 / 4 / 25 / 60 / 110 / 1 300 / 8 800).  Bought enchanted: Sharpness, Smite, Bane of Arthropods,
  Knockback, Fire Aspect, Looting, Lunge, Unbreaking, Mending, Curse of Vanishing.  Icons: textures/items/spear/*.
- (v49f) Fast healing made sturdier: the game mode is compared without caring about upper / lower case, the food bar is
  read under both component names, a refused food write never stops the healing, and if the script can't read the food
  bar at all the normal (vanilla) healing switches back on by itself (console: "[fastheal] ..."), tried again every minute.
- (v49g) Red Light, Green Light: every sound (green melody, red curse, warning beats) is played to every player (not at
  the doll), a green / red flash over the whole screen (camera fade), bigger titles ("■ GREEN LIGHT ■" 2 s, RED stays the
  whole red time), and the warning "! ! !  RED LIGHT IS COMING!" now comes 1.5 - 2.5 s before red with a beat every 0.5 s.

## v49h
- Land protection OFF / ON for every member (Admin / Owner): /opr > World > Land protection, or /landprotection.  The lands
  stay bought; while OFF, claimAt() returns nothing except lands the Owner LOCKED (landcore.js: landsOff / claimAtRaw).
- Arenas: outside the pit (lobby, halls, stands, plaza) every damage is given back and the knockback is undone; a player
  standing outside the pit can't hurt anybody (not even in the pit).  Works on the arenas already built.  The horn when you
  enter a pit plays at most once a minute per player.
- Gold farm (systems/piglinlimit.js, /opr > World): at most 10 / 20 / 30 / 50 Zombified Piglins (or OFF) per 8 x 8 chunks
  (extra ones removed every 5 s, named ones never); their drops vanish after 10 / 20 / 30 s (or never).

## Watchers (v49i) - `systems/watcher.js`, /opr > Server & staff > Watchers (Admin / Owner), /watch
- A watcher may only watch one online player as a SPECTATOR within 40 blocks (pulled back every 5 ticks), every teleport
  of his is refused while he watches (util.js tpGuards), he has no staff role / power.  Stop = back to the same place and
  game mode (also after a restart / leaving).  Optional: hide the coordinates of everybody while somebody watches
  (world.gameRules.showCoordinates is world-wide; restored when nobody watches).

## v49j
- The Java attack cooldown is removed completely (no charge, no damage cut, no indicator; hud.js has no charge marker
  any more).  javacombat.js keeps only the reach limit (anti reach-hack) + the Combat / Wind charge pages.
- smp/loop.js: achievements (2 s), missions (10 s) and the daily reminder (1 min) are done ONE player per tick instead of
  all players in the same tick (the 1-minute spike is gone).

## Mob cleaner + breeding limit (v49k) - `systems/mobclean.js`, /opr > World > Mob cleaner (Admin / Owner)
- Cleaner (OFF by default): every 30 s / 1 / 2 / 5 / 10 min removes the chosen monsters (all on by default), the chosen
  animals only with "Animals too" ON, and the chosen junk (arrows, snowballs, eggs, small fireballs; XP orbs and rockets
  can be added).  Never: players, villagers, golems, bosses, NPCs, armor stands, name tags, tamed / leashed animals, the
  mobs of a running Lucky Wars / Egg Wars game.  Pages to choose every monster / animal / junk one by one.
- Breeding limit (ON, 50 of one kind per 8 x 8 chunks, or per chunk): a baby is born over the limit = the nearest
  grown-up of that kind dies (kill(): normal drops).  Every minute areas still over the limit lose up to 5 grown-ups.
- (v49l) /opr > World > Gold farm (one page): Nether portal mobs ALLOWED / BLOCKED (nether mobs spawned by or walking out
  of a nether portal in the overworld are removed; a pig struck by lightning still turns into a Zombified Piglin),
  Powder Snow in dispensers ALLOWED / BLOCKED (dispensers within 32 blocks of a player are checked every 5 s: the bucket is
  thrown out on top, dispensed powder snow in front is removed), the piglin limit and the drop timer.

## Death Fight (v49m) - `systems/deathfight.js`, /opr > Events > Death Fight (Owner), /deathfight
- No building: the Owner sets the arena where he stands (50 x 50 or 100 x 100, his feet = the floor).  A red flame border is
  drawn only near players; nobody leaves the square (pushed back), nobody breaks / goes lower than floor - 7 (put back on
  top), blocks outside the square can't be broken / placed by the players.  Everything else allowed.
- Kit: the Owner fills a shulker box, places it, looks at it, "Save the KIT" (structure smp:df_kit).  Every player gets a
  copy under his feet; kit boxes can't be broken / blown up and vanish when empty.  Spawns are >= 7 blocks apart.
- Own things + XP: lockers (Sky Wars code) in a room 20 blocks under the floor (the ground there is saved and put back when
  everybody got his things); loot records g: "death".  Prizes: everybody who is out gets the participation prize (default
  $40,000, also when offline: addMoneyById), the winner gets the winner prize (default $100,000) instead.  Time over: most
  kills wins.  Repair the land (default ON): the arena (floor - 8 .. floor + 40) is saved at the start and put back.
- Fix (all events): the "restart recovery" 3 s after loading never touches a game that is already running.
- (v49n) Death Fight: border SHOWN / HIDDEN switch (default shown, for every player near the arena, any time, also during
  a fight); the loot of a dead player falls (also with Keep Inventory on) and vanishes after 30 s; no /back to a death in
  the fight (dfstate.js: back.js + deathloot.js skip it) and no teleports for the players during the fight; countdown
  10 / 30 / 60 s; monsters never spawn in the arena during a fight (and the ones there are removed at the start); a new
  fight can start while players of an earlier one are still away (their lockers are kept; they get their things and lose
  the fight items when they join again, no selling until then).

## v49o
- Clans: the friendly-fire protection is OFF between two players of the same running solo game (Death Fight, Sky Wars,
  Egg Wars, Lucky Wars) - clanstate.js soloFights.
- Farms (`systems/farms.js`, Shards Shop > Farms): GOLD FARM (gilded blackstone) - portals 1..8, each portal = 30
  Zombified Piglin kills / min (drops like the real mob: flesh 0.5, nugget 0.5, ingot 2.5 %, golden sword 8.5 % per kill),
  4 pages (swords / ingots / flesh / nuggets: take 64, take all, sell all); 300 shards, +1 portal $100,000.  SUGAR CANE FARM
  (composter) - 8 cane / min at level 1, +50 % per level (max 5, $50,000 each), bone meal = 60 s of x2 each.  Virtual
  (time based, also offline), capped per item; owner / Admin only take, sell, upgrade, pick up (breaking = pick up, the
  item keeps its level).  The Admin edits every number (prices, max, speed, caps, farms per player) on the shop page.
