// WRATH // Neon Ledger - game rules, combat, AI, missions and drawing.
const Game = (() => {
  const VW = 640, VH = 360;
  const canvas = document.getElementById("game"), ctx = canvas.getContext("2d");
  const rand = (a, b) => a + Math.random() * (b - a);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const BEAST = Object.fromEntries(GDD.beasts.map((b) => [b.id, b]));
  const NPC = Object.fromEntries(GDD.npcs.map((n) => [n.name, n]));
  const DIR = { down: 0, up: 1, left: 2, right: 3 };
  const cardinal = (a) => { const d = ((a * 180) / Math.PI + 360) % 360; return d >= 45 && d < 135 ? "down" : d >= 135 && d < 225 ? "left" : d >= 225 && d < 315 ? "up" : "right"; };

  // ---------- images ----------
  const IMG = {};
  function load(name) { const i = new Image(); i.src = `assets/${name}.png?v=2`; IMG[name] = i; return new Promise((ok) => { i.onload = ok; i.onerror = () => { console.error("missing art " + name); ok(); }; }); }
  const ready = Promise.all(["hero", "people", "items", "env", "fx"].concat([...Array(ATLAS.foeSheets)].map((_, i) => "foes" + i)).map(load));

  // ---------- saved state ----------
  let S = null;
  function freshState(difficulty = "normal") {
    return {
      v: 2, difficulty, zone: "docks", x: 0, y: 0, act: 0, mission: 0, pro: 0, crates: 0,
      hp: 100, wrath: 0, scrap: 60, lvl: 1, xp: 0, pts: 0,
      stats: { health: 0, strength: 0, stamina: 0, agility: 0, intelligence: 0 },
      inv: { bandage: 3, stim: 1, medkit: 0, ammo: 60 }, mag: { pistol: 10, rifle: 30 },
      walk: false, weapon: "pistol", owned: { blade: true, pistol: true }, mods: {}, on: { gun: null, blade: null, laser: null },
      armor: "clothes", armors: { clothes: true }, cracked: false, disguise: false,
      abilities: [], ability: 0, legend: {}, off: {}, ach: {},
      flags: { spared: false, notes: false, finaleWrath: false, wrathUses: 0, bisected: false, ending: null, taxPaid: false },
      n: { deflect: 0, kills: {}, silent: 0, sharp: 0, coldStreak: 0, waves: 0 },
      entered: {}, talked: {}, seen: {}, looted: {}, relics: {}, dead: {}, visited: { docks: true }, scenes: {},
      actLog: {}, checkpoint: null
    };
  }

  // ---------- run-time world ----------
  let map = null, outside = null, player = null, enemies = [], shots = [], beams = [], fx = [], pickups = [], npcs = [], walkers = [], followers = [], M = null, cam = { x: 0, y: 0 };
  let mode = "menu", time = 0, shake = 0, portalCd = 0, saveCd = 0, fight = null;
  const keys = {}, mouse = { x: VW / 2, y: VH / 2, down: false };
  const stat = (k) => S.stats[k] || 0;
  const perk = (p) => !!S.legend[p] && !S.off[p];
  const maxHp = () => 100 + stat("health") * 15;
  const maxDash = () => (perk("silentdash") ? 1 : 0) + Math.min(4, 2 + Math.floor(stat("stamina") / 2));
  const DIFF = { story: 0.55, normal: 1, hard: 1.5 };

  function newPlayer() { return { x: 0, y: 0, face: 0, anim: "idle", animT: 0, dash: 2, dashCd: 0, dashing: 0, inv: 0, shootCd: 0, reload: 0, heat: 0, overheat: false, wrathT: 0, slowT: 0, channel: null, bleed: 0, legHurt: 0, armHurt: 0, shakeAim: 0, abilityCd: 0, jacked: false, outT: 0, revived: false, oneFree: false, rewound: false, history: [] }; }

  function addFx(name, x, y, opt = {}) { const f = ATLAS.fx[name]; if (f) fx.push(Object.assign({ name, x, y, t: 0, rot: 0, scale: 1, rate: 16 }, opt)); }
  function pop(text, x, y, color = "#fff") { fx.push({ text, x, y, t: 0, color }); }

  // ---------- collision ----------
  const boxAt = (x, y, r = 9) => ({ x: x - r, y: y - 8, w: r * 2, h: 10 });
  function tideHigh() { return map && !map.indoor && map.theme === "undertow" && time % 36 > 22; }
  function floodZones() { return map.theme === "undertow" && !map.indoor ? [{ x: 300, y: map.h / 2 + 90, w: 380, h: 110 }, { x: 1360, y: map.h / 2 - 200, w: 380, h: 110 }] : []; }
  function blocked(x, y, r = 9) {
    if (x < 8 || y < 16 || x > map.w - 8 || y > map.h - 4) return true;
    const b = boxAt(x, y, r);
    if (map.solids.some((s) => !s.gone && World.overlap(b, s))) return true;
    if (tideHigh() && !(S.on.laser === "cryo") && floodZones().some((s) => World.overlap(b, s))) return true;
    return false;
  }
  function move(e, dx, dy, r) {
    if (!blocked(e.x + dx, e.y, r)) e.x += dx;
    if (!blocked(e.x, e.y + dy, r)) e.y += dy;
  }
  function sight(a, b) {
    const d = dist(a, b), n = Math.ceil(d / 16);
    for (let i = 1; i < n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n, y = a.y + ((b.y - a.y) * i) / n;
      if (map.solids.some((s) => !s.gone && (!s.prop || s.h > 18) && x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h)) return false;
    }
    return true;
  }
  function openSpot(R, near, spread = 300, avoid = []) {
    for (let i = 0; i < 400; i++) {
      const x = near ? near.x + (R() - 0.5) * spread * 2 : 80 + R() * (map.w - 160);
      const y = near ? near.y + (R() - 0.5) * spread * 2 : 120 + R() * (map.h - 190);
      if (x < 60 || y < 90 || x > map.w - 60 || y > map.h - 40) continue;
      if (blocked(x, y, 18) || floodZones().some((s) => World.overlap(boxAt(x, y, 18), s))) continue;
      if (map.buildings.some((b) => x > b.x - 10 && x < b.x + b.w + 10 && y > b.y && y < b.y + b.h + 20)) continue;
      if (avoid.some((a) => Math.hypot(a.x - x, a.y - y) < 90)) continue;
      return { x, y };
    }
    return { x: map.w / 2 + (R() - 0.5) * 100, y: map.h / 2 + (R() - 0.5) * 60 };
  }

  // ---------- zones ----------
  const zoneActive = (id) => {
    const z = ZONES[id];
    if (S.act === 0) return id === "docks";
    if (z.spared && !S.flags.spared) return false;
    if (id === "gilded" && S.flags.spared && S.act >= 6 && S.mission >= 6) return true;
    return S.act > z.open || S.act >= 8;
  };
  const missionZone = () => (S.act === 6 && S.flags.spared && S.mission >= 6 ? "gullet" : ACT_ZONE[S.act] || null);
  const liberated = (id) => ZONES[id].act && S.act > ZONES[id].act;

  function beastPool(id) {
    const z = ZONES[id];
    const name = z.corridor || z.city;
    return GDD.beasts.filter((b) => b.id < "B-337" && b.zone.startsWith(name));
  }

  function makeEnemy(bid, x, y, extra) {
    const b = BEAST[bid], boss = bid >= "B-337";
    const low = b.name.toLowerCase();
    const marksman = /marksman|sniper|strider|stalker zero/.test(low) && !/volt-stalker/.test(low);
    const gun = !boss && (marksman || /trooper|drone|raider|bailiff|scavenger|guard|replicant|mimic|drifter/.test(low));
    const hp = Math.round(rand(b.hp[0], b.hp[1]) * (S.difficulty === "hard" ? 1.2 : 1));
    S.seen[bid] = 1;
    return Object.assign({
      b, id: bid, x, y, hp, max: hp, boss, gun, marksman, machine: b.cat === "Mechanical",
      helmet: b.cat === "Humanoid" && b.tier === "Standard",
      face: rand(0, 6.28), home: { x, y }, state: "idle", sus: 0, cd: rand(0.6, 1.6), t: rand(0, 9), anim: 0, stun: 0, slow: 0, charm: 0, aim: 0, abCd: 3, abI: 0, guard: 100, moving: false
    }, extra || {});
  }

  function enterZone(id, pos, silent) {
    map = World.get(id); outside = null; S.zone = id; S.visited[id] = true;
    player.x = pos.x; player.y = pos.y; portalCd = 0.8;
    clearActors();
    for (const s of map.solids) if (s.prop && s.gone) s.gone = false;
    spawnZone();
    Sound.music(ZONES[id].music);
    if (!silent) UI.banner(ZONES[id].name);
    cam.x = clamp(player.x - VW / 2, 0, map.w - VW); cam.y = clamp(player.y - VH / 2, 0, map.h - VH);
    const z = ZONES[id];
    if (z.act && S.act === z.act && !S.scenes["act" + z.act]) { S.scenes["act" + z.act] = 1; UI.scene(["act" + z.act]); }
    if (id === "gilded" && S.act === 6 && !S.scenes.act6) { S.scenes.act6 = 1; UI.scene(["act6"]); }
  }

  function clearActors() { enemies = []; shots = []; beams = []; fx = []; pickups = []; npcs = []; walkers = []; followers = []; M = null; fight = null; }

  function spawnZone() {
    const id = map.id, z = ZONES[id], R = World.rng(id + "spawn"), pool = beastPool(id), free = liberated(id);
    if (id === "docks") {
      if (S.act >= 1 && !free) for (let i = 0; i < 3; i++) { const p = openSpot(R, null); enemies.push(makeEnemy(pool[i * 5].id, p.x, p.y)); }
    } else if (z.corridor) {
      pool.forEach((b, i) => {
        const along = 0.1 + (0.82 * i) / pool.length;
        const p = openSpot(R, map.w > map.h ? { x: map.w * along, y: map.h / 2 } : { x: map.w / 2, y: map.h * along }, 130);
        if (Math.hypot(p.x - player.x, p.y - player.y) > 260) enemies.push(makeEnemy(b.id, p.x, p.y));
      });
      if (z.assassin && !S.dead[z.assassin] && S.act > z.open) { const p = openSpot(R, { x: map.w / 2, y: map.h / 2 }, 100); enemies.push(makeEnemy(z.assassin, p.x, p.y, { unique: true })); }
    } else if (!free && S.act >= z.act) {
      for (let i = 0; i < 7; i++) {
        let p = openSpot(R, null);
        if (Math.hypot(p.x - player.x, p.y - player.y) < 420) continue;
        enemies.push(makeEnemy(pool[(Math.min(9, S.mission) * 4 + i * 3) % pool.length].id, p.x, p.y));
      }
    }
    // named people stand outside their doors; a few passers-by walk the streets
    for (const b of map.buildings) if (b.npc) npcs.push(person(b.npc.name, b.door.x + 34, b.door.y + 16));
    if (z.city) for (let i = 0; i < 9; i++) {
      const p = openSpot(R, { x: 200 + R() * (map.w - 400), y: map.h / 2 }, 60);
      walkers.push({ x: p.x, y: p.y, key: `Citizen ${i % 6}`, dir: R() < 0.5 ? -1 : 1, speed: 18 + R() * 16 });
    }
    addStoryPeople();
    setupMission();
  }

  const person = (key, x, y, extra) => Object.assign({ key, x, y, name: key }, extra);
  function addStoryPeople() {
    const id = map.id;
    const allies = { docks: ["Boss G"], undertow: ["Boss G", "Jayzee 1068"], cinder: ["Jayzee 1068"], voltspire: ["Kuya Syr"], verdance: ["Jayzee 1068"], null: ["Muhammad Joshi", "Christene"], gilded: ["Christene"], halcyon: ["Christene", "Kuya Syr"] }[id] || [];
    if (S.act > 0) allies.forEach((a, i) => { if (a !== "Christene" || S.flags.bisected) npcs.push(person(a, map.w / 2 - 110 - i * 46, map.h / 2 - 84, { ally: true })); });
  }

  // ---------- missions ----------
  function mission() {
    if (S.act < 1 || S.act > 7 || S.mission > 9) return null;
    return { info: GDD.acts[S.act - 1][S.mission], play: PLAY[S.act][S.mission] };
  }

  function setupMission() {
    M = null;
    if (map.indoor) return;
    if (S.act === 0) return setupPrologue();
    const m = mission();
    if (!m || map.id !== missionZone()) return;
    const p = m.play, R = World.rng(`m${S.act}.${S.mission}`), used = [];
    M = { def: p, info: m.info, objects: [], left: 0, timer: 0, started: false, goal: null, waves: 0 };
    const near = { x: map.w / 2, y: map.h / 2 };
    const spot = (spread) => { let s; for (let i = 0; i < 30; i++) { s = openSpot(R, near, spread || Math.max(map.w, map.h) / 2.2, used); if (Math.hypot(s.x - player.x, s.y - player.y) > 220 && !npcs.some((n) => dist(n, s) < 60)) break; } used.push(s); return s; };
    const pool = beastPool(map.id);
    const guard = (at, i, spread = 110) => { const s = openSpot(R, at, spread); if (Math.hypot(s.x - player.x, s.y - player.y) > 200) enemies.push(makeEnemy(pool[i % pool.length].id, s.x, s.y, { mission: true })); };
    const group = pool.length >= 40 ? S.mission * 4 : S.mission * 2;
    if (p.t === "g" || p.t === "u") {
      for (let i = 0; i < p.n; i++) { const s = spot(); M.objects.push({ x: s.x, y: s.y, icon: p.i, hold: 0, done: false }); guard(s, group + i); guard(s, group + i + 1); }
    } else if (p.t === "c" || p.t === "m") {
      const s = spot(420);
      M.objects.push({ x: s.x, y: s.y, icon: p.i, done: false });
      if (p.t === "m") M.left = p.n;
      for (let i = 0; i < 3; i++) guard(s, group + i, 180);
    } else if (p.t === "k") {
      const s = spot(500);
      for (let i = 0; i < 8; i++) guard(s, group + i, 220);
      M.goal = s;
    } else if (p.t === "e") {
      const from = spot(), to = spot();
      M.goal = to;
      for (let i = 0; i < p.n; i++) followers.push({ x: from.x + i * 24, y: from.y, key: `Citizen ${i}`, hp: 90, joined: false });
      for (let i = 0; i < 5; i++) guard({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, group + i, 280);
    } else if (p.t === "h") {
      M.goal = spot(300); M.timer = p.s;
    } else if (p.t === "b" || p.t === "x" || (p.t === "t" && p.k)) {
      M.goal = spot(460);
      if (p.t === "t") for (let i = 0; i < 7; i++) guard(M.goal, group + i, 260);
    } else if (p.t === "r") {
      M.goal = spot(300); M.time = p.s; M.gates = [];
      for (let i = 0; i < p.n; i++) M.gates.push({ x: 160 + ((map.w - 320) * i) / (p.n - 1), y: map.h / 2 + (i % 2 ? 40 : -20) });
    } else if (p.t === "f") {
      M.goal = spot(200);
    } else M.goal = spot(700);
    if (p.quiet) M.quiet = true;
    if (p.boss && p.t !== "b" && p.t !== "x") { const s = openSpot(R, M.objects[0] || M.goal, 120); enemies.push(makeEnemy(p.boss, s.x, s.y, { mission: true })); }
  }

  function beginMission() {
    if (!M || M.started) return;
    M.started = true; M.alerted = enemies.some((e) => e.state === "alert"); M.reloaded = false; M.wrathUsed = false; M.hurt = false;
    const l = M.info.lines;
    UI.banner(`Act ${S.act}.${M.info.n}  ${M.info.name}`);
    if (l.length) UI.say([l[0]]);
  }

  function completeMission(extra) {
    if (!M || M.done) return;
    M.done = true;
    const info = M.info, def = M.def;
    Sound.play("done");
    const rest = info.lines.slice(1);
    if (def.notes) { S.flags.notes = true; UI.scene(["notes"]); }
    const finish = () => {
      gainXp(60 + S.act * 20); S.scrap += 40 + S.act * 10;
      pop("MISSION COMPLETE", player.x, player.y - 50, "#ffd54a");
      const log = (S.actLog[S.act] = S.actLog[S.act] || { alerts: 0, downs: 0 });
      if (M && ["g", "u", "e"].includes(def.t)) {
        S.n.ghost = M.alerted ? 0 : (S.n.ghost || 0) + 1;
        if (!S.ach.Ghost && S.n.ghost > 0) { if (S.n.ghost >= 3) grant("Ghost"); else UI.toast(`Unseen: ${S.n.ghost} of 3 in a row`); }
      }
      if (M && !M.reloaded && (def.t === "k" || def.t === "h")) grant("One Mag");
      if (M && (def.boss || def.t === "k" || def.t === "h")) { S.n.coldStreak = M.wrathUsed ? 0 : S.n.coldStreak + 1; if (S.n.coldStreak >= 10) grant("Cold Blood"); }
      S.mission++;
      if (S.mission > 9) {
        if (!log.alerts) grant("Never Here");
        if (!log.downs) grant("Iron Week");
        S.act++; S.mission = 0;
        if (S.act === 2) { S.owned.rifle = true; UI.toast("Rifle recovered [3]"); }
        if (S.act === 3) { S.owned.laser = true; UI.toast("Laser recovered [4]"); }
        const next = ACT_ZONE[S.act];
        if (next) UI.toast(`New road open: head for ${ZONES[next].name}`);
      }
      M = null; followers = [];
      if (missionZone() === map.id && !map.indoor) setupMission();
      save(true);
    };
    if (rest.length) UI.say(rest, finish); else finish();
  }

  function updateMission(dt) {
    if (!M || M.done || map.indoor) return;
    if (S.act === 0) return updatePrologue();
    const p = M.def;
    const nearest = M.objects.find((o) => !o.done && dist(o, player) < 220) || (M.goal && dist(M.goal, player) < 320 ? M.goal : null) || followers.find((f) => dist(f, player) < 120);
    if (!M.started && (nearest || (M.gates && dist(M.gates[0], player) < 120))) beginMission();
    if (!M.started) return;
    if (p.t === "g") {
      for (const o of M.objects) if (!o.done && dist(o, player) < 22) { o.done = true; Sound.play("pickup"); addFx("pickup", o.x, o.y - 12); if (p.notes) UI.toast("Jocelyn's note recovered"); }
    } else if (p.t === "u") {
      for (const o of M.objects) {
        if (o.done) continue;
        if (dist(o, player) < 34 && keys.e) { o.hold += dt * (1 + stat("intelligence") * 0.2); if (o.hold >= 1.1) { o.done = true; Sound.play("done"); addFx("emp", o.x, o.y - 14); } } else o.hold = 0;
      }
    } else if (p.t === "e") {
      let prev = player;
      for (const f of followers) {
        if (!f.joined && dist(f, player) < 60) { f.joined = true; pop("FOLLOWING", f.x, f.y - 50, "#7f7"); }
        if (f.joined && dist(f, prev) > 36) { const a = Math.atan2(prev.y - f.y, prev.x - f.x); move(f, Math.cos(a) * 130 * dt, Math.sin(a) * 130 * dt, 7); if (dist(f, prev) > 260) { f.x = prev.x; f.y = prev.y; } }
        prev = f;
      }
      if (followers.length && followers.every((f) => f.joined && dist(f, M.goal) < 90)) completeMission();
    } else if (p.t === "h") {
      M.timer -= dt; M.waves -= dt;
      if (M.waves <= 0) {
        M.waves = 9; S.n.waves++;
        const pool = beastPool(map.id);
        for (let i = 0; i < 4; i++) { const s = openSpot(Math.random, M.goal, 380, [player]); enemies.push(makeEnemy(pool[(S.mission * 4 + i) % pool.length].id, s.x, s.y, { state: "alert", sus: 100, mission: true })); }
        if (S.n.waves >= 20 && !M.healed) grant("Juggernaut");
      }
      if (M.timer <= 0) { enemies = enemies.filter((e) => !e.mission || e.boss); completeMission(); }
    } else if (p.t === "r") {
      M.time -= dt;
      const i = M.gates.findIndex((g) => !g.done);
      if (i >= 0 && dist(M.gates[i], player) < 42) { M.gates[i].done = true; Sound.play("pickup"); if (i === M.gates.length - 1) completeMission(); }
      if (M.time <= 0 && !M.done) { M.time = p.s; M.gates.forEach((g) => (g.done = false)); UI.toast("Out of time. The rail resets."); }
    } else if (p.t === "k") {
      if (!enemies.some((e) => e.mission && e.hp > 0)) completeMission();
    } else if (p.t === "b" || p.t === "x") {
      if (!M.boss && dist(player, M.goal) < 280) {
        M.boss = makeEnemy(p.boss, M.goal.x, M.goal.y, { state: "alert", sus: 100, mission: true }); enemies.push(M.boss); fight = M.boss; Sound.music("boss"); addFx("shockwave", M.goal.x, M.goal.y, { scale: 3 });
        if (p.boss === "B-345") UI.scene(["monster"]);
        if (p.boss === "B-344") UI.toast("Captain Jafouy's command rig powers up");
      }
      if (p.t === "x" && M.boss && (M.boss.hp < M.boss.max * 0.5 || player.hp < 30)) return bisection();
    } else if (p.t === "t") {
      if (dist(player, M.goal) < 40 && (!p.k || !enemies.some((e) => e.mission && e.hp > 0))) completeMission();
    } else if (p.t === "f") {
      if (dist(player, M.goal) < 40 && !M.asked) { M.asked = true; finalVerdict(); }
    }
    if ((p.t === "g" || p.t === "u") && M && M.objects.length && M.objects.every((o) => o.done)) completeMission();
  }

  function interactMission(o) {
    const p = M.def;
    if (p.t === "c") {
      const spare = p.o.some((x) => x[1] === "spare");
      if (spare) UI.scene(["jafouy"]);
      UI.choice(p.q, p.o.map((x) => x[0]), (i) => {
        const v = p.o[i][1];
        if (v === "spare" || v === "kill") {
          S.flags.spared = v === "spare";
          const line = GDD.acts[5][5].lines.find((l) => l[0].includes(v === "spare" ? "Spare" : "Kill"));
          M.info = Object.assign({}, M.info, { lines: [["", ""], ["Lakay", line[1]]] });
          if (v === "kill") { addFx("death", o.x, o.y - 16); S.flags.wrathUses++; }
        }
        if (v === "vent") UI.toast("Floodwater vented. Stephen T. is stalled."); if (v === "dry") UI.toast("The lower blocks stay dry.");
        o.done = true; completeMission();
      });
    } else if (p.t === "m") {
      UI.minigame(p.what, p.n, () => { o.done = true; completeMission(); });
    }
  }

  function bisection() {
    M.done = true; S.flags.bisected = true; mode = "frozen"; enemies = []; shots = []; fight = null; Sound.music("");
    UI.scene(["bisect"], () => UI.blackout("GAME OVER", 10, () => UI.scene(["christene"], () => {
      mode = "play"; player.hp = maxHp(); Sound.music("null");
      const lines = M.info.lines; M.done = false;
      const rov = enemies.find((e) => e.id === "B-341"); if (rov) rov.hp = 0;
      S.abilities.push("mimic");
      UI.toast("Time skip. Ability unlocked: MIMIC");
      M.info = Object.assign({}, M.info, { lines: [["", ""]].concat(lines) });
      completeMission();
    })));
  }

  function finalVerdict() {
    const v = GDD.acts[6][9].lines;
    UI.scene(["offer"]);
    UI.choice("The Crown Ledger hums under his hand.", ["Liberation: purge the Ledger", "Vengeance: overwrite the Ledger"], (i) => {
      const line = v[i][1], f = S.flags;
      let end = "dawn";
      if (i === 1 || (!f.spared && f.wrathUses >= 12)) end = "ash";
      else if (f.spared && f.notes && !f.finaleWrath) end = "home";
      f.ending = end;
      if (f.wrathUses === 0) grant("His Own Man");
      UI.say([["Lakay", line]], () => UI.scene(["end_" + end], () => { S.act = 8; S.mission = 0; M = null; save(true); UI.credits(end); }));
    });
  }

  // ---------- prologue ----------
  function startNewGame(difficulty) {
    S = freshState(difficulty); player = newPlayer(); map = World.get("docks"); clearActors(); mode = "play";
    const flat = map.buildings.find((b) => b.kind === "home");
    UI.scene(["breakfast"], () => { enterBuilding(flat); UI.say(GDD.prologue.slice(0, 4), () => { S.pro = 1; UI.toast("Work your shift: move 3 crates on the pier [E]"); }); });
  }

  function setupPrologue() {
    const quota = map.buildings.find((b) => b.kind === "quota");
    M = { def: { t: "pro" }, info: { n: 0, name: "Breakfast & Quota", lines: [] }, objects: [], started: true };
    if (S.pro === 1) for (let i = S.crates; i < 3; i++) M.objects.push({ x: quota.door.x - 90 + i * 70, y: quota.door.y + 40, icon: "crate", done: false });
    if (S.pro === 2) { const pool = beastPool("barnacle"); for (let i = 0; i < 4; i++) { const s = openSpot(World.rng("first" + i), { x: map.w / 2, y: map.h / 2 }, 240, [player]); enemies.push(makeEnemy(pool[i].id, s.x, s.y, { state: "alert", sus: 100, mission: true })); } }
  }
  function updatePrologue() {
    if (S.pro === 2 && !enemies.some((e) => e.mission && e.hp > 0)) {
      S.pro = 3; S.act = 1; S.mission = 0; M = null;
      Sound.play("done");
      UI.say([["Lakay", "The fire listens. The causeway is east. Jafouy went that way."]], () => { UI.toast("Barnacle Causeway is open (east)"); save(true); });
    }
  }
  function workCrate(o) {
    o.done = true; S.crates++; Sound.play("hit"); pop(`${S.crates}/3`, o.x, o.y - 30, "#ffd54a");
    if (S.crates < 3) return;
    mode = "frozen";
    UI.scene(["quota"], () => UI.say([GDD.prologue[4], GDD.prologue[5]], () => UI.scene(["home", "inherit"], () => UI.say([GDD.prologue[6], GDD.prologue[7]], () => {
      mode = "play"; S.pro = 2; S.wrath = 100; setupMission();
      UI.toast("Press Q to unleash Wrath. F to slash, Space to dash.");
    }))));
  }

  // ---------- interaction ----------
  function interactTarget() {
    if (M && !M.done) for (const o of M.objects) if (!o.done && dist(o, player) < 36 && (M.def.t === "c" || M.def.t === "m" || M.def.t === "pro")) return { kind: "obj", o, label: M.def.t === "pro" ? "Lift crate" : M.def.t === "m" ? M.def.what : "Decide" };
    for (const n of npcs) if (dist(n, player) < 40) return { kind: "npc", n, label: "Talk: " + n.name };
    if (map.indoor) {
      if (player.y > 318 && Math.abs(player.x - 320) < 40) return { kind: "exit", label: "Leave" };
      for (const p of map.props) if (dist(p, player) < 48) {
        if (p.heal) return { kind: "heal", label: "Treatment terminal" };
        if (p.activity) return { kind: "activity", label: "City activity" };
        if (p.lore) return { kind: "lore", label: "Read terminal" };
        if (p.type === "chest" && !S.looted[map.building.key]) return { kind: "chest", p, label: "Open cache" };
      }
    } else for (const b of map.buildings) if (Math.abs(b.door.x - player.x) < 24 && player.y - b.door.y > -14 && player.y - b.door.y < 24) return { kind: "door", b, label: "Enter " + b.name };
    return null;
  }

  function interact() {
    // holding E on a device must not also open a door or start a chat beside it
    if (M && !M.done && M.def.t === "u" && M.objects.some((o) => !o.done && dist(o, player) < 34)) return;
    const t = interactTarget();
    if (!t) return;
    if (t.kind === "obj") { if (S.act === 0) workCrate(t.o); else { beginMission(); interactMission(t.o); } }
    else if (t.kind === "npc") talk(t.n);
    else if (t.kind === "door") enterBuilding(t.b);
    else if (t.kind === "exit") leaveBuilding();
    else if (t.kind === "heal") { heal(); UI.toast("Vitals stabilised. Checkpoint saved."); }
    else if (t.kind === "activity") {
      const z = ZONES[map.id];
      UI.minigame(map.building.name, 4, () => { S.scrap += 30 + z.act * 10; gainXp(20); UI.toast(`Payout: +${30 + z.act * 10} scrap`); });
    } else if (t.kind === "lore") UI.say([["Terminal", loreFor(map.building)]]);
    else if (t.kind === "chest") loot();
  }

  function loreFor(b) {
    const lines = ["Quota notice: 'Missed units will be collected from the household.'", "Scrawled under the desk: 'Wednesday. The soup lady still feeds us.'", "Manifest: forty-one crates in, forty-one out. Nobody asks what was in them.", "A child's drawing of four people at a table. One chair is crossed out.", "'Drainage deferred to next fiscal year.' Stamped eleven times.", "Unsent: 'If they take me, the key is under the third tile.'", "Payroll: wages deducted for 'emotional absenteeism'.", "A pamphlet: THE LEDGER PROTECTS. Someone added: WHO FROM?"];
    return lines[Math.floor(World.rng(b.key)() * lines.length)];
  }

  function loot() {
    const b = map.building; S.looted[b.key] = 1; Sound.play("pickup"); addFx("pickup", player.x, player.y - 30);
    const R = World.rng(b.key + "loot"), z = map.id;
    const got = [`${15 + Math.floor(R() * 40)} scrap`]; S.scrap += parseInt(got[0], 10);
    if (R() < 0.6) { S.inv.ammo += 20; got.push("20 rounds"); }
    if (R() < 0.45 && S.inv.bandage < 5) { S.inv.bandage++; got.push("bandage"); }
    // the first three caches opened in a district hold its relics
    if (ZONES[z].city && (S.relics[z] || 0) < 3) {
      S.relics[z] = (S.relics[z] || 0) + 1; got.push(`relic ${S.relics[z]}/3`);
      if (S.relics[z] === 3) { grant("Good Neighbour"); if (z === "undertow") grant("Deep Dive"); if (z === "null") grant("Remember Me"); }
    }
    UI.toast("Found " + got.join(", "));
  }

  function enterBuilding(b) {
    if (fight) return UI.toast("Not while a boss is hunting you");
    Sound.play("door");
    outside = { zone: map.id, x: b.door.x, y: b.door.y + 8 };
    const zone = map.id;
    map = World.interior(zone, b); clearActors(); S.entered[b.key] = 1;
    player.x = 320; player.y = 316; player.face = -Math.PI / 2; player.outT = 0; portalCd = 0.5;
    if (b.npc) npcs.push(person(b.npc.name, 320, 160));
    if (b.kind === "home" && S.act === 0 && S.pro < 2) npcs.push(person("Jocelyn", 250, 190), person("Kent", 330, 180), person("Josh", 390, 200));
    if (b.kind === "arms") npcs.push(person("Citizen 1", 320, 160, { name: "Arms Vendor", shop: ["ammo", "silencer", "armor_light", "repair"] }));
    if (b.kind === "medical" && !b.npc) npcs.push(person("Citizen 4", 320, 160, { name: "Field Medic", shop: ["bandage", "stim", "medkit"] }));
    if (b.kind === "quota") npcs.push(person("Citizen 2", 320, 150, { name: "Tally Officer", quota: true }));
    if (b.kind === "house" && World.rng(b.key + "who")() < 0.4 && !liberated(zone)) npcs.push(person("Citizen 3", 420, 240, { name: "Resident" }));
    const total = Object.keys(ZONES).filter((z) => ZONES[z].city && z !== "docks").flatMap((z) => World.get(z).buildings);
    if (total.every((x) => S.entered[x.key])) grant("Every Door");
  }
  function leaveBuilding() {
    Sound.play("door");
    const o = outside;
    enterZone(o.zone, o, true);
  }

  function talk(n) {
    const info = NPC[n.name], free = liberated(map.id);
    if (info) {
      const t = TALK[n.name], first = !S.talked[n.name];
      const lines = free ? [[n.name, t[2]]] : first ? [[n.name, t[0]], [n.name, t[1]]] : [[n.name, t[1]]];
      S.talked[n.name] = 1;
      if (GDD.npcs.filter((x) => x.city === info.city).every((x) => S.talked[x.name])) grant("Every Voice");
      const entry = SHOP.find(([re]) => re.test(info.role));
      UI.say(lines, () => { if (entry) UI.shop(n.name, entry[1]); else if (first) { S.scrap += 10; gainXp(10); } });
      return;
    }
    if (n.quota) {
      if (S.flags.taxPaid) return UI.say([[n.name, "Your number is noted. Next."]]);
      return UI.choice("Tally Officer: 'The week's household tax. 20 scrap.'", ["Pay on time (20)", "Not yet"], (i) => { if (i === 0 && S.scrap >= 20) { S.scrap -= 20; S.flags.taxPaid = true; grant("Family Man"); } });
    }
    if (n.shop) return UI.shop(n.name, n.shop);
    const ally = {
      "Jocelyn": "Come home before the lamps go out. We'll keep your plate warm.", "Kent": "Pa, watch me! I can lift the big pan now.", "Josh": "You'll make the number. You always do.",
      "Boss G": "Keep to the dry posts. (faint chuckle)", "Jayzee 1068": "I've got your channel. Follow the marker, and don't die off-mic.",
      "Kuya Syr": "Uyyy, Pardo! Wala tayong time, lala, follow the light!", "Muhammad Joshi": "Press J near anything that looks wrong. The feed lies.",
      "Christene": "You walk like a man who was in two pieces. Keep walking."
    }[n.name] || "Keep your head down out there.";
    UI.say([[n.name, ally]]);
  }

  // ---------- progression ----------
  function gainXp(v) {
    S.xp += v;
    while (S.xp >= S.lvl * 100) { S.xp -= S.lvl * 100; S.lvl++; S.pts++; UI.toast(`Level ${S.lvl}. Skill point ready [K]`); Sound.play("done"); }
  }
  function grant(name) {
    if (S.ach[name]) return;
    const i = GDD.achievements.findIndex((a) => a.name === name);
    if (i < 0) return;
    S.ach[name] = 1; S.legend[LEGEND_PERK[i]] = 1; Sound.play("done");
    UI.toast(`ACHIEVEMENT: ${name} - ${GDD.achievements[i].reward.split(":")[0]} earned`, i);
  }
  function heal() {
    player.hp = 0; S.hp = maxHp(); player.bleed = player.legHurt = player.armHurt = 0; addFx("heal", player.x, player.y - 24);
    S.checkpoint = outside ? { zone: outside.zone, x: outside.x, y: outside.y } : { zone: map.id, x: player.x, y: player.y };
    save(true);
  }

  function buy(item) {
    const cost = PRICE[item];
    const bad = (why) => { UI.toast(why); return false; };
    if (S.scrap < cost) return bad("Not enough scrap");
    if (item === "bandage") { if (S.inv.bandage >= 5) return bad("Carry limit 5"); S.inv.bandage++; }
    else if (item === "stim") { if (S.inv.stim >= 3) return bad("Carry limit 3"); S.inv.stim++; }
    else if (item === "medkit") { if (S.inv.medkit >= 1) return bad("Carry limit 1"); S.inv.medkit++; }
    else if (item === "ammo") S.inv.ammo += 30;
    else if (item === "repair") { if (!S.cracked) return bad("Armor is not cracked"); S.cracked = false; }
    else if (item === "disguise") { if (S.disguise) return bad("Already owned"); S.disguise = true; }
    else if (item.startsWith("armor_")) { const a = item.slice(6); if (S.armors[a]) return bad("Already owned"); S.armors[a] = true; S.armor = a; S.cracked = false; }
    else { if (S.mods[item]) return bad("Already owned"); S.mods[item] = true; S.on[MOD_SLOT[item]] = item; }
    S.scrap -= cost; Sound.play("pickup");
    return true;
  }
  const MOD_SLOT = { scope: "gun", silencer: "gun", blast: "gun", bounce: "gun", shock: "blade", heat: "blade", hook: "blade", split: "laser", prism: "laser", cryo: "laser" };
  const slotOf = (w) => (w === "blade" ? "blade" : w === "laser" ? "laser" : "gun");

  // ---------- combat: hero ----------
  function damageEnemy(e, dmg, how) {
    if (e.hp <= 0) return;
    if (e.boss && player.wrathT > 0 && e.guard > 0 && !perk("verdict")) { e.guard -= dmg * 0.25; dmg *= 0.5; pop("GUARD", e.x, e.y - 60, "#9cf"); }
    if (e.boss && e.id === "B-353" && !e.venting && how !== "blade") dmg *= 0.6;
    e.hp -= dmg; e.flash = 0.1;
    addFx(e.machine ? "spark" : "blood", e.x, e.y - 24);
    if (!how.startsWith("silent")) alertEnemy(e);
    Sound.play("hit");
    if (e.hp <= 0) kill(e, how);
    else if (!e.boss && how !== "beam") pop(Math.round(dmg), e.x, e.y - 50, "#ffd");
  }

  function kill(e, how) {
    e.hp = 0;
    addFx(e.machine ? "death_machine" : "death", e.x, e.y - 24, { scale: e.boss ? 2.4 : 1.2, rate: 10 });
    if (e.machine || e.boss) addFx("explosion", e.x, e.y - 24, { scale: e.boss ? 3 : 1 });
    const slot = how === "deflect" ? "gun" : how.replace("silent-", "");
    S.n.kills[slot] = (S.n.kills[slot] || 0) + 1;
    if (["blade", "gun", "beam"].every((k) => (S.n.kills[k] || 0) >= 50)) grant("Arsenal");
    if (how === "deflect") { S.n.deflect++; if (S.n.deflect >= 100) grant("Return to Sender"); }
    if (how.startsWith("silent")) { S.n.silent++; if (S.n.silent >= 75) grant("Whisper"); }
    if (player.dash < maxDash()) player.dash++;
    S.wrath = Math.min(100, S.wrath + 4);
    if (S.abilities.includes("devour") && how.includes("blade")) player.hp = S.hp = Math.min(maxHp(), S.hp + 4);
    gainXp(e.boss ? 150 : 8 + S.act * 2);
    if (Math.random() < 0.55) pickups.push({ x: e.x, y: e.y, icon: "scrap", n: 4 + Math.floor(Math.random() * 8) });
    if (Math.random() < 0.28) pickups.push({ x: e.x + 14, y: e.y, icon: "ammo", n: 8 });
    if (Math.random() < 0.07) pickups.push({ x: e.x - 14, y: e.y, icon: "bandage", n: 1 });
    if (e.boss) bossDown(e);
  }

  function bossDown(e) {
    S.dead[e.id] = 1; fight = null; shake = 14; Sound.play("boom"); Sound.music(ZONES[map.id].music);
    const ruler = { "B-337": "stillness", "B-338": "devour", "B-339": "overcharge", "B-340": "charm", "B-342": "mirror" }[e.id];
    if (ruler) {
      if (!S.abilities.includes(ruler)) S.abilities.push(ruler);
      UI.toast(`Ability unlocked: ${ruler.toUpperCase()} [X to use, Z to switch]`);
      if (M) { if (!M.hurt) { grant("Untouched"); S.n.flawless = (S.n.flawless || 0) + 1; if (S.n.flawless >= 3) grant("Flawless Sin"); } if (!M.wrathUsed) grant("Restraint"); }
      if (S.difficulty === "hard") { S.n.hard = (S.n.hard || 0) + 1; if (S.n.hard >= 5) grant("Six Down"); }
    }
    if (e.id === "B-345") UI.scene(["freed"]);
    enemies.forEach((o) => { if (o.summoned) o.hp = 0; });
    if (M && !M.done && M.boss === e) completeMission();
  }

  function noise(x, y, radius) {
    for (const e of enemies) if (e.hp > 0 && e.state !== "alert" && Math.hypot(e.x - x, e.y - y) < radius * (1 - stat("agility") * 0.05)) { e.sus = Math.min(100, e.sus + 60); e.look = { x, y }; }
  }
  function alertEnemy(e) {
    if (e.state === "alert") return;
    e.state = "alert"; e.sus = 100; addFx("alert", e.x, e.y - 58, { rate: 3 }); Sound.play("alert");
    if (M && M.started) M.alerted = true;
    if (S.actLog[S.act]) S.actLog[S.act].alerts++; else S.actLog[S.act] = { alerts: 1, downs: 0 };
    if (M && M.quiet) UI.toast("Alarm! The collar arms. Stay alive and finish it quickly.");
  }

  function wrath() {
    if (S.wrath < 100 || player.wrathT > 0) return;
    S.wrath = 0; player.wrathT = 8; S.flags.wrathUses++; if (S.act === 7) S.flags.finaleWrath = true;
    if (M) M.wrathUsed = true;
    addFx("wrath_burst", player.x, player.y - 24, { scale: 4 }); Sound.play("wrath"); shake = 10;
    enemies.forEach((e) => { if (dist(e, player) < 600) alertEnemy(e); });
    if (S.flags.wrathUses === 6) UI.toast("For a moment he cannot picture Kent's face.");
    if (S.flags.wrathUses === 14) UI.toast("He reaches for Josh's voice. It takes a long time to come.");
  }

  function dash() {
    const p = player;
    if (p.dashing > 0 || p.channel) return;
    if (p.wrathT <= 0) { if (p.dash <= 0) return; p.dash--; }
    const [mx, my] = input();
    const a = mx || my ? Math.atan2(my, mx) : p.face;
    p.face = a; p.dashing = 0.16; p.dashAng = a; p.inv = Math.max(p.inv, 0.3);
    addFx(p.wrathT > 0 ? "dash_wrath" : "dash", p.x, p.y - 24, { rot: a });
    Sound.play("dash"); if (!perk("silentdash")) noise(p.x, p.y, p.wrathT > 0 ? 220 : 90);
    if (p.wrathT > 0 && S.weapon !== "blade") p.slowT = 0.8;
    p.ghosts = [];
  }

  function slash() {
    const p = player;
    if (p.shootCd > 0 || p.channel) return;
    const mod = S.on.blade, lunge = mod === "hook";
    p.shootCd = perk("trinity") ? 0.24 : 0.32; p.anim = "slash"; p.animT = 0.24;
    const a = aim(), reach = (mod === "hook" ? 74 : 52) + (p.wrathT > 0 ? 14 : 0);
    addFx(p.wrathT > 0 ? "slash_wrath" : mod === "shock" ? "slash_shock" : mod === "heat" ? "slash_heat" : "slash", p.x + Math.cos(a) * 20, p.y - 24 + Math.sin(a) * 20, { rot: a, scale: reach / 44, rate: 18 });
    Sound.play("slash");
    if (lunge) move(p, Math.cos(a) * 30, Math.sin(a) * 30);
    let dmg = 55 * (1 + stat("strength") * 0.15) * (perk("fathers") ? 2 : 1) * (mod === "heat" ? 1.3 : 1);
    const inArc = (o) => { const d = Math.hypot(o.x - p.x, o.y - p.y); if (p.wrathT > 0) return d < reach + 20; let diff = Math.abs(Math.atan2(o.y - p.y, o.x - p.x) - a); diff = Math.min(diff, 6.283 - diff); return d < reach + (o.boss ? 22 : 0) && (diff < 1.3 || d < 24); };
    for (const s of shots) if (s.foe && !s.dead && inArc({ x: s.x, y: s.y + 20 })) {
      s.foe = false; const sp = Math.hypot(s.vx, s.vy) * 1.3; s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp; s.dmg = 45; s.how = "deflect"; s.sprite = "bullet";
      addFx("deflect", s.x, s.y); Sound.play("deflect");
    }
    for (const e of enemies) if (e.hp > 0 && inArc(e)) {
      if (e.state !== "alert" && !e.boss) { pop("TAKEDOWN", e.x, e.y - 50, "#7ff"); kill(e, "silent-blade"); continue; }
      if (mod === "shock" && !e.boss) e.stun = 1.6;
      if (perk("still")) e.slow = 2;
      move(e, Math.cos(a) * 14, Math.sin(a) * 14, 9);
      damageEnemy(e, dmg, "blade");
    }
  }

  function aim() {
    let a = Math.atan2(mouse.y / zoom() + cam.y - (player.y - 24), mouse.x / zoom() + cam.x - player.x);
    if (player.shakeAim > 0 || player.armHurt > 0) a += Math.sin(time * 31) * (stat("strength") >= 3 ? 0.04 : 0.09);
    return a;
  }

  function reload() {
    const p = player, w = S.weapon;
    if (!(w in S.mag) || p.reload > 0) return;
    const size = w === "pistol" ? 10 : 30;
    if (S.mag[w] >= size) return;
    if (S.inv.ammo <= 0 && !(w === "pistol" && perk("endless"))) return UI.toast("No rounds. Ammo costs scrap.");
    p.reload = 1.1 - stat("agility") * 0.1; if (M) M.reloaded = true;
  }

  function fire() {
    const p = player, w = S.weapon;
    if (w === "blade") return slash();
    if (p.shootCd > 0 || p.reload > 0 || p.channel) return;
    const a = aim(), sx = p.x + Math.cos(a) * 18, sy = p.y - 24 + Math.sin(a) * 14;
    const power = (1 + stat("strength") * 0.08) * (p.wrathT > 0 ? 1.6 : 1);
    if (w === "laser") {
      if (p.overheat) return;
      p.shootCd = 0.28; p.heat += perk("freeze") ? 14 : 22;
      if (p.heat >= 100) { p.overheat = true; UI.toast("Laser overheated"); }
      const mod = S.on.laser, rays = mod === "split" ? [-0.2, 0, 0.2] : [0];
      const col = p.wrathT > 0 ? "beam_wrath" : mod === "cryo" || perk("freeze") ? "beam_cryo" : mod === "prism" ? "beam_prism" : "beam";
      for (const off of rays) laser(sx, sy, a + off, (mod === "split" ? 26 : 40) * power, col, mod, mod === "prism" ? 1 : 0);
      addFx("muzzle_laser", sx, sy, { rot: a }); Sound.play("laser"); noise(p.x, p.y, 260);
    } else {
      if (!(w === "pistol" && perk("endless"))) {
        if (S.mag[w] <= 0) return reload();
        S.mag[w]--;
      }
      const mod = S.on.gun, quiet = mod === "silencer" || (perk("lullaby") && w === "rifle");
      p.shootCd = w === "rifle" ? 0.12 : 0.26;
      const spread = w === "rifle" ? 0.07 - stat("strength") * 0.01 : 0.015;
      const ang = a + rand(-spread, spread);
      shots.push({ x: sx, y: sy, vx: Math.cos(ang) * 620, vy: Math.sin(ang) * 620, dmg: (w === "rifle" ? 20 : 28) * power * (quiet && mod === "silencer" ? 0.75 : 1), life: 0.9, how: quiet ? "silent-gun" : "gun", sprite: p.wrathT > 0 ? "bullet_wrath" : mod === "blast" ? "bullet_blast" : mod === "bounce" ? "bullet_bounce" : "bullet", blast: mod === "blast" || perk("verdict"), bounce: mod === "bounce" ? 2 : 0, homing: p.wrathT > 0, pierce: w === "rifle" && perk("pierce"), sx: p.x, sy: p.y });
      addFx("muzzle", sx, sy, { rot: a, rate: 22 }); Sound.play(quiet ? "silent" : w === "rifle" ? "rifle" : "pistol");
      noise(p.x, p.y, quiet ? 80 : 300);
    }
    p.anim = "shoot"; p.animT = 0.18;
  }

  function laser(x, y, a, dmg, col, mod, bounces) {
    let len = 0;
    const solid = (px, py) => map.solids.some((s) => !s.gone && (!s.prop || s.h > 18) && px > s.x && px < s.x + s.w && py > s.y - 20 && py < s.y + s.h - 20);
    while (len < 420 && !solid(x + Math.cos(a) * (len + 10), y + Math.sin(a) * (len + 10))) len += 10;
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    beams.push({ x, y, a, len, t: 0, col });
    addFx("spark", x2, y2);
    for (const e of enemies) if (e.hp > 0) {
      const t = clamp((e.x - x) * Math.cos(a) + (e.y - 24 - y) * Math.sin(a), 0, len);
      if (Math.hypot(e.x - (x + Math.cos(a) * t), e.y - 24 - (y + Math.sin(a) * t)) < (e.boss ? 30 : 17)) { if (mod === "cryo" || perk("freeze")) e.slow = 3; damageEnemy(e, dmg, "beam"); }
    }
    if (bounces > 0 && len < 420) laser(x2, y2, Math.PI - a, dmg * 0.7, col, mod, bounces - 1);
  }

  function explode(x, y, radius, dmg, foe) {
    addFx("explosion", x, y, { scale: radius / 26, rate: 16 }); Sound.play("boom"); shake = Math.max(shake, 6); noise(x, y, 340);
    if (foe) { if (Math.hypot(player.x - x, player.y - 20 - y) < radius) hurt(dmg); }
    else for (const e of enemies) if (e.hp > 0 && Math.hypot(e.x - x, e.y - 20 - y) < radius) damageEnemy(e, dmg, "gun");
  }

  const ITEM_USE = { bandage: { time: 2, still: true }, stim: { time: 0 }, medkit: { time: 6 } };
  function useItem(k) {
    const p = player;
    if (p.channel || S.inv[k] <= 0) return;
    if (S.hp >= maxHp() && !p.bleed && !p.legHurt && !p.armHurt) return UI.toast("Already healthy");
    p.channel = { item: k, t: ITEM_USE[k].time, total: ITEM_USE[k].time };
    if (M) M.healed = true;
  }
  function finishItem(k) {
    S.inv[k]--;
    if (k === "bandage") { S.hp = Math.min(maxHp(), S.hp + 15); player.bleed = 0; }
    else if (k === "stim") { S.hp = Math.min(maxHp(), S.hp + 30); player.shakeAim = 3; }
    else { S.hp = maxHp(); player.bleed = player.legHurt = player.armHurt = 0; }
    addFx("heal", player.x, player.y - 24); Sound.play("pickup");
  }

  function useAbility() {
    const p = player, a = S.abilities[S.ability % S.abilities.length];
    if (!a) return UI.toast("Defeat a ruler to earn a sin ability");
    if (p.abilityCd > 0) return;
    p.abilityCd = 14; addFx("fx_" + a, p.x, p.y - 24, { scale: 4 }); Sound.play("wrath");
    const near = enemies.filter((e) => e.hp > 0 && dist(e, p) < 300);
    if (a === "stillness") p.slowT = 5;
    if (a === "overcharge") near.forEach((e) => { e.stun = e.boss ? 1 : 3; e.guard = 0; damageEnemy(e, 40, "beam"); addFx("zap", e.x, e.y - 24); });
    if (a === "devour") { S.hp = Math.min(maxHp(), S.hp + 30); addFx("heal", p.x, p.y - 24); }
    if (a === "charm") near.filter((e) => !e.boss).slice(0, 2).forEach((e) => { e.charm = 8; pop("CHARMED", e.x, e.y - 50, "#f6c"); });
    if (a === "mirror") p.mirrorT = 6;
    if (a === "mimic") for (let i = 0; i < 12; i++) { const an = (i / 12) * 6.283; shots.push({ x: p.x, y: p.y - 24, vx: Math.cos(an) * 400, vy: Math.sin(an) * 400, dmg: 35, life: 0.8, how: "gun", sprite: "bullet_bounce", sx: p.x, sy: p.y }); }
  }

  // ---------- combat: taking damage ----------
  function hurt(dmg, opt = {}) {
    const p = player;
    if (p.inv > 0 || mode !== "play") return false;
    if (perk("onefree") && !p.oneFree && fight) { p.oneFree = true; p.inv = 1; pop("SINLESS", p.x, p.y - 50, "#fff"); return false; }
    if (opt.lethal) {
      if (S.armor === "clothes" || S.cracked) dmg = 999;
      else if (S.armor === "light") { dmg = S.hp - 1; S.cracked = true; UI.toast("Armor cracked. Get it repaired."); }
      else dmg = S.armor === "medium" ? 60 : 35;
      addFx("headshot", p.x, p.y - 40);
    } else dmg *= DIFF[S.difficulty];
    S.hp -= dmg; p.inv = 0.45; shake = Math.max(shake, 5); Sound.play("hurt");
    addFx("blood", p.x, p.y - 26);
    S.wrath = Math.min(100, S.wrath + dmg * 0.9);
    if (M) M.hurt = true;
    if (p.channel && ITEM_USE[p.channel.item].still) p.channel = null;
    if (opt.bleed) p.bleed = 8;
    if (dmg >= 24 && Math.random() < 0.18) { if (Math.random() < 0.5) p.legHurt = 12; else p.armHurt = 12; UI.toast(p.legHurt ? "Leg wound: slowed" : "Arm wound: aim shaking"); }
    if (S.hp <= 0) die();
    return true;
  }

  function die() {
    const p = player;
    if (perk("rewind") && !p.rewound && p.history.length) { p.rewound = true; const h = p.history[0]; S.hp = h.hp; p.x = h.x; p.y = h.y; p.inv = 2; return pop("RECALL", p.x, p.y - 50, "#c9f"); }
    if ((perk("revive") || perk("laststand")) && !p.revived) { p.revived = true; S.hp = 25; p.inv = 2; return pop("NOT YET", p.x, p.y - 50, "#ffd54a"); }
    S.hp = 0; mode = "dead"; Sound.music("");
    if (S.actLog[S.act]) S.actLog[S.act].downs++;
    UI.gameover();
  }

  function respawn() {
    const c = S.checkpoint;
    S.hp = maxHp(); S.wrath = 0; S.cracked = false;
    player = newPlayer(); player.dash = maxDash(); mode = "play";
    if (S.act === 0) { map = World.get("docks"); enterZone("docks", { x: map.w / 2, y: map.h / 2 }, true); return; }
    const zone = c ? c.zone : S.zone, m = World.get(zone);
    enterZone(zone, c || World.arrival(m, World.exitsOf(zone)[0].side));
  }

  // ---------- enemies ----------
  function enemyShot(e, a, dmg, sprite = "bullet_foe", opt = {}) {
    shots.push(Object.assign({ x: e.x + Math.cos(a) * 16, y: e.y - 24 + Math.sin(a) * 12, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, dmg, life: 1.6, foe: true, sprite }, opt));
  }

  const BOSS_KIT = {
    "B-337": ["volley", "summon", "slow"], "B-338": ["slam", "grates", "charge"], "B-339": ["teleport", "drain", "ring"], "B-340": ["bloom", "whip", "grates"], "B-341": ["clones", "charge", "ring"], "B-342": ["pylons", "mirror", "ring", "mortar"],
    "B-343": ["mortar", "volley", "summon"], "B-344": ["volley", "mortar", "charge"], "B-345": ["charge", "slam", "charge"], "B-346": ["pull", "grates"], "B-347": ["cloak", "pull", "charge"], "B-348": ["teleport", "charge"], "B-349": ["cloak", "slow"], "B-350": ["clones", "volley"], "B-351": ["cloak", "snipe"],
    "B-352": ["charge", "slam"], "B-353": ["slam", "vent"], "B-354": ["ring", "volley"], "B-355": ["bloom", "slam"], "B-356": ["scramble", "charge"]
  };

  function bossAbility(e) {
    const kit = BOSS_KIT[e.id], k = kit[e.abI++ % kit.length], p = player, a = Math.atan2(p.y - e.y, p.x - e.x);
    const ring = (n, dmg, off = 0) => { for (let i = 0; i < n; i++) enemyShot(e, off + (i / n) * 6.283, dmg); addFx("shockwave", e.x, e.y - 20, { scale: 2.5 }); };
    const summon = (n) => { const pool = beastPool(map.id); if (enemies.filter((o) => o.summoned && o.hp > 0).length > 3) return; for (let i = 0; i < n; i++) { const s = openSpot(Math.random, e, 120); enemies.push(makeEnemy(pool[(i * 3) % pool.length].id, s.x, s.y, { state: "alert", sus: 100, summoned: true })); addFx("emp", s.x, s.y - 20); } };
    if (k === "volley") for (let i = -3; i <= 3; i++) enemyShot(e, a + i * 0.14, 14);
    if (k === "ring") ring(16, 14, time);
    if (k === "summon") summon(2);
    if (k === "slow") { player.slowedT = 3; UI.toast("The floodgates drag at his legs"); addFx("fx_stillness", p.x, p.y - 20, { scale: 2 }); }
    if (k === "slam") { e.tell = { x: e.x, y: e.y, r: 95, t: 0.7, dmg: 30 }; }
    if (k === "grates" || k === "mortar") for (let i = 0; i < 4; i++) pickups.push({ hazard: true, x: p.x + (i ? rand(-110, 110) : 0), y: p.y + (i ? rand(-90, 90) : 0), t: 1 + i * 0.18, r: 46 });
    if (k === "charge") { e.charge = { t: 0.55, wind: 0.45, a }; addFx("alert", e.x, e.y - 90, { rate: 4 }); }
    if (k === "teleport") { addFx("emp", e.x, e.y - 20); const s = openSpot(Math.random, p, 190, [p]); e.x = s.x; e.y = s.y; addFx("emp", e.x, e.y - 20); ring(8, 12); }
    if (k === "drain") { p.dash = 0; p.heat = 100; p.overheat = true; addFx("fx_overcharge", p.x, p.y - 20, { scale: 2 }); UI.toast("Evare drains your charges"); }
    if (k === "bloom") { e.hp = Math.min(e.max, e.hp + e.max * 0.04); addFx("heal", e.x, e.y - 40, { scale: 2 }); pop("BLOOM", e.x, e.y - 90, "#8f8"); }
    if (k === "whip" || k === "pull") { if (dist(e, p) < 260 && sight(e, p)) { beams.push({ x: e.x, y: e.y - 24, a, len: dist(e, p), t: 0, col: "beam_prism" }); if (hurt(16) && k === "pull") move(p, -Math.cos(a) * 80, -Math.sin(a) * 80); } }
    if (k === "clones") { for (let i = 0; i < 2; i++) { const s = openSpot(Math.random, p, 160, [p]); const c = makeEnemy(e.id, s.x, s.y, { state: "alert", sus: 100, summoned: true, clone: true }); c.boss = false; c.hp = c.max = 40; c.gun = true; enemies.push(c); addFx("emp", s.x, s.y - 20); } }
    if (k === "cloak") e.cloak = 3.5;
    if (k === "vent") { e.venting = 3; addFx("steam", e.x, e.y - 40, { scale: 2.5, rate: 3 }); }
    if (k === "mirror") e.mirror = 2.5;
    if (k === "pylons") { summon(2); ring(12, 12); }
    if (k === "snipe") e.aim = 0.9;
    if (k === "scramble") { if (dist(e, p) < 220) UI.scramble(3); ring(10, 12); }
  }

  function updateEnemy(e, dt) {
    const p = player, bis = e.boss;
    e.t += dt; e.flash = Math.max(0, (e.flash || 0) - dt); e.atk = Math.max(0, (e.atk || 0) - dt);
    if (e.stun > 0) { e.stun -= dt; e.moving = false; return; }
    if (e.slow > 0) { e.slow -= dt; dt *= 0.45; }
    if (p.slowT > 0) dt *= 0.3;
    for (const k of ["cloak", "venting", "mirror"]) if (e[k] > 0) e[k] -= dt;
    let target = p;
    if (e.charm > 0) { e.charm -= dt; target = enemies.find((o) => o !== e && o.hp > 0 && !o.boss && o.charm <= 0 && dist(o, e) < 320) || null; if (!target) return; }
    const d = dist(e, target), ang = Math.atan2(target.y - e.y, target.x - e.x);

    if (e.state !== "alert") {
      // vision cone; crouching, coats and disguises shrink what guards notice
      let range = 180;
      if (p.sneak) range *= 0.55;
      if (p.cloakT > 0) range = 0;
      if (perk("locals") || (S.disguise && map.theme === "halcyon" && !p.running)) range *= 0.4;
      let diff = Math.abs(ang - e.face); diff = Math.min(diff, 6.283 - diff);
      const sees = d < range && diff < 0.75 && sight(e, p);
      const touching = d < 34 && !p.sneak;
      // (the shroud hides him from sight, not from a guard he bumps into while standing)
      if (sees || touching) e.sus = Math.min(100, e.sus + dt * (p.sneak ? 70 : 150) * (1.3 - d / 400));
      else e.sus = Math.max(0, e.sus - dt * 12);
      e.state = e.sus > 25 ? "sus" : "idle";
      if (e.sus >= 100) { e.state = "idle"; alertEnemy(e); }
      e.moving = false;
      if (e.state === "sus") {
        const look = sees ? p : e.look || p;
        e.face = Math.atan2(look.y - e.y, look.x - e.x);
        if (e.look && !sees) { move(e, Math.cos(e.face) * 34 * dt, Math.sin(e.face) * 34 * dt); e.moving = true; }
      } else {
        const c = (e.t + e.home.x) % 7;
        if (c < 3) { const back = dist(e, e.home) > 90; if (back) e.face = Math.atan2(e.home.y - e.y, e.home.x - e.x); const bx = e.x, by = e.y; move(e, Math.cos(e.face) * 30 * dt, Math.sin(e.face) * 30 * dt); e.moving = true; if (Math.hypot(e.x - bx, e.y - by) < 0.1) e.face += 2; }
        else if (c > 6.9) e.face += rand(-2.5, 2.5);
      }
      return;
    }

    if (d > 900 && !bis) { e.state = "idle"; e.sus = 0; return; }
    e.face = ang;
    if (bis) {
      e.abCd -= dt;
      if (e.abCd <= 0) { bossAbility(e); e.abCd = e.hp < e.max / 2 ? 2.4 : 3.4; }
      if (e.tell) { e.tell.t -= dt; if (e.tell.t <= 0) { addFx("shockwave", e.tell.x, e.tell.y, { scale: e.tell.r / 28 }); Sound.play("boom"); shake = 8; if (Math.hypot(p.x - e.tell.x, p.y - e.tell.y) < e.tell.r) hurt(e.tell.dmg); e.tell = null; } e.moving = false; return; }
      if (e.charge) {
        const c = e.charge;
        if (c.wind > 0) { c.wind -= dt; e.moving = false; return; }
        c.t -= dt; e.moving = true; move(e, Math.cos(c.a) * 420 * dt, Math.sin(c.a) * 420 * dt, 14); if (dist(e, p) < 30) hurt(28);
        if (c.t <= 0) e.charge = null;
        return;
      }
    }
    const speed = (e.boss ? 62 : e.machine ? 70 : e.gun ? 56 : 92);
    const want = e.marksman ? 240 : e.gun ? 150 : bis ? 60 : 24;
    const clear = sight(e, target);
    let mv = 0;
    if (d > want + 14 || !clear) mv = 1; else if (e.gun && d < want - 60) mv = -1;
    e.moving = mv !== 0 && e.aim <= 0;
    if (e.moving) {
      const bx = e.x, by = e.y;
      move(e, Math.cos(ang) * speed * mv * dt, Math.sin(ang) * speed * mv * dt);
      if (Math.hypot(e.x - bx, e.y - by) < speed * dt * 0.4) { const side = (e.t % 4 < 2 ? 1 : -1) * 1.57; move(e, Math.cos(ang + side) * speed * dt, Math.sin(ang + side) * speed * dt); }
    }
    // marksmen: a glint and a click before a lethal shot, never from off screen
    if (e.aim > 0) {
      e.aim -= dt;
      if (e.aim <= 0) { e.atk = 0.25; enemyShot(e, Math.atan2(target.y - e.y, target.x - e.x), 40, "bullet_foe", { lethal: true, vx: Math.cos(ang) * 620, vy: Math.sin(ang) * 620 }); Sound.play("rifle"); addFx("muzzle_foe", e.x + Math.cos(ang) * 20, e.y - 24, { rot: ang }); }
      return;
    }
    e.cd -= dt;
    if (e.cd > 0 || !clear) return;
    const onScreen = e.x > cam.x && e.x < cam.x + VW && e.y > cam.y && e.y < cam.y + VH + 30;
    if (e.charm > 0) { if (d < 180) { damageEnemy(target, 22, "silent-gun"); addFx("fx_charm", target.x, target.y - 20); e.cd = 0.7; } return; }
    if (e.marksman) { if (onScreen && d < 340) { e.aim = 0.85; e.cd = 3; addFx("glint", e.x + Math.cos(ang) * 22, e.y - 28, { rate: 6 }); Sound.play("click"); } }
    else if (e.gun) {
      if (onScreen && d < 260) { e.cd = rand(1.1, 1.9); e.atk = 0.2; enemyShot(e, ang + rand(-0.09, 0.09), /drone|scout/i.test(e.b.name) ? 12 : 25); addFx("muzzle_foe", e.x + Math.cos(ang) * 18, e.y - 24 + Math.sin(ang) * 10, { rot: ang }); Sound.play("silent"); }
    } else if (d < (bis ? 66 : 34)) {
      e.cd = 1.1; e.atk = 0.25;
      addFx("slash_heat", e.x + Math.cos(ang) * 18, e.y - 22 + Math.sin(ang) * 16, { rot: ang, scale: bis ? 1.8 : 0.9 });
      const hit = hurt(e.boss ? 26 : /enforcer|brute/i.test(e.b.name) ? 22 : 15, { bleed: /hound|viper|rat|leech/i.test(e.b.name) });
      if (hit && S.on.scramble) UI.scramble(2);
    }
  }

  // ---------- update ----------
  function input() {
    return [(keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0), (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0)];
  }
  const zoom = () => (S && S.on.gun === "scope" && S.weapon !== "blade" && S.weapon !== "laser" ? 0.8 : 1);

  function update(dt) {
    time += dt;
    if (mode !== "play" || UI.modal()) return;
    const p = player;
    portalCd -= dt; p.inv -= dt; p.shootCd -= dt; p.animT -= dt; p.abilityCd -= dt; p.slowT -= dt; p.shakeAim -= dt; p.slowedT = (p.slowedT || 0) - dt; p.mirrorT = (p.mirrorT || 0) - dt;
    p.legHurt = Math.max(0, p.legHurt - dt); p.armHurt = Math.max(0, p.armHurt - dt);
    if (p.bleed > 0) { p.bleed = Math.max(0, p.bleed - dt); S.hp -= 1.5 * dt; if (Math.random() < dt * 3) addFx("blood", p.x, p.y - 8, { scale: 0.5 }); if (S.hp <= 0) return die(); }
    if (p.wrathT > 0) { p.wrathT -= dt; if (p.wrathT <= 0 && !perk("calm")) p.slowedT = 2; }
    if (perk("regen") && S.hp < maxHp()) S.hp = Math.min(maxHp(), S.hp + 0.4 * dt);
    if ((p.recT = (p.recT || 0) - dt) <= 0) { p.recT = 0.5; p.history.push({ x: p.x, y: p.y, hp: S.hp }); if (p.history.length > 8) p.history.shift(); }
    if (p.reload > 0) { p.reload -= dt; if (p.reload <= 0) { const w = S.weapon; if (w in S.mag) { const size = w === "pistol" ? 10 : 30, take = w === "pistol" && perk("endless") ? size : Math.min(size - S.mag[w], S.inv.ammo); S.mag[w] += take; if (!(w === "pistol" && perk("endless"))) S.inv.ammo -= take; } } }
    p.heat = Math.max(0, p.heat - dt * (30 + stat("intelligence") * 7)); if (p.overheat && p.heat < 20) p.overheat = false;
    if (p.dash < maxDash() && (p.dashCd += dt) > 1.7) { p.dash++; p.dashCd = 0; }

    // movement
    const [mx, my] = input();
    const crouched = !!keys.shift;
    p.cloakT = Math.max(0, (p.cloakT || 0) - dt); p.cloakCd = Math.max(0, (p.cloakCd || 0) - dt);
    if (crouched && !p.sneak && perk("cloak") && p.cloakCd <= 0) { p.cloakT = 3; p.cloakCd = 15; addFx("emp", p.x, p.y - 24); }
    if (!crouched || !perk("cloak")) p.cloakT = 0;
    p.sneak = crouched;
    p.dash = Math.min(p.dash, maxDash());
    let speed = 128 * (1 + stat("agility") * 0.06) * { clothes: 1.06, light: 1, medium: 0.93, heavy: 0.82 }[S.armor] * (p.sneak ? 0.52 : S.walk ? 0.6 : 1) * (p.legHurt > 0 ? 0.65 : 1) * (p.slowedT > 0 ? 0.6 : 1);
    if (p.channel && ITEM_USE[p.channel.item].still) speed = 0;
    p.running = false;
    if (p.dashing > 0) {
      p.dashing -= dt;
      const v = (perk("silentdash") ? 620 : 540) * (S.armor === "heavy" ? 0.7 : 1) * (1 + stat("agility") * 0.05) * (S.on.blade === "hook" ? 1.2 : 1);
      move(p, Math.cos(p.dashAng) * v * dt, Math.sin(p.dashAng) * v * dt);
      p.ghosts.push({ x: p.x, y: p.y, t: 0.25 });
      if (p.wrathT > 0) enemies.forEach((e) => { if (e.hp > 0 && dist(e, p) < 32 && !e.dashHit) { e.dashHit = true; setTimeout(() => (e.dashHit = false), 250); damageEnemy(e, e.boss ? 25 : 90, "blade"); addFx("slash_wrath", e.x, e.y - 24, { rot: p.dashAng }); } });
    } else if ((mx || my) && speed > 0) {
      const l = Math.hypot(mx, my);
      move(p, (mx / l) * speed * dt, (my / l) * speed * dt);
      p.face = Math.atan2(my, mx); p.running = !p.sneak && !S.walk;
      if (p.running && (p.stepT = (p.stepT || 0) - dt) <= 0) { p.stepT = 0.4; if (!perk("silentdash")) noise(p.x, p.y, S.armor === "heavy" ? 110 : S.armor === "clothes" ? 45 : 65); }
    }
    p.moving = !!(mx || my) && speed > 0;
    if (p.ghosts) { p.ghosts.forEach((g) => (g.t -= dt)); p.ghosts = p.ghosts.filter((g) => g.t > 0); }
    if (p.channel) {
      p.channel.t -= dt;
      if (ITEM_USE[p.channel.item].still && (mx || my)) p.channel = null;
      else if (p.channel.t <= 0) { const k = p.channel.item; p.channel = null; finishItem(k); }
    }
    if (mouse.down && (S.weapon === "rifle" || S.weapon === "laser")) fire();

    enemies.forEach((e) => { if (e.hp > 0) updateEnemy(e, dt); });
    enemies = enemies.filter((e) => e.hp > 0);

    const sdt = p.slowT > 0 ? dt * 0.3 : dt;
    for (const s of shots) {
      const step = s.foe ? sdt : dt;
      if (s.homing) {
        const t = enemies.filter((e) => dist(e, { x: s.x, y: s.y + 24 }) < 220).sort((a, b) => dist(a, s) - dist(b, s))[0];
        if (t) { const a = Math.atan2(t.y - 24 - s.y, t.x - s.x), v = Math.hypot(s.vx, s.vy); s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v; }
      }
      s.x += s.vx * step; s.y += s.vy * step; s.life -= step;
      const wall = map.solids.find((w) => !w.gone && (!w.prop || w.h > 18) && s.x > w.x && s.x < w.x + w.w && s.y > w.y - 20 && s.y < w.y + w.h - 20);
      if (wall && !s.pierce) {
        if (s.bounce > 0) { s.bounce--; if (s.x - s.vx * step <= wall.x || s.x - s.vx * step >= wall.x + wall.w) s.vx *= -1; else s.vy *= -1; }
        else { s.dead = true; addFx("spark", s.x, s.y, { scale: 0.6 }); if (s.blast) explode(s.x, s.y, 48, 30); }
      }
      if (s.dead) continue;
      if (s.foe) {
        if (Math.hypot(s.x - p.x, s.y - (p.y - 24)) < 13 && p.inv <= 0) {
          if (p.mirrorT > 0 || (perk("echo") && Math.random() < 0.25) || (perk("mirror") && p.animT > 0)) { s.foe = false; s.vx *= -1.2; s.vy *= -1.2; s.how = "deflect"; s.sprite = "bullet"; addFx("deflect", s.x, s.y); }
          else { s.dead = true; hurt(s.dmg, { lethal: s.lethal }); }
        }
      } else for (const e of enemies) {
        if (e.hp <= 0 || e === s.last || Math.abs(s.x - e.x) > (e.boss ? 26 : 13) || Math.abs(s.y - (e.y - 24)) > (e.boss ? 42 : 24)) continue;
        if (e.mirror > 0) { s.foe = true; s.vx *= -0.8; s.vy *= -0.8; s.dmg = 14; s.sprite = "bullet_foe"; break; }
        s.last = e; if (!s.pierce) s.dead = true;
        // head shot: drop a regular enemy instantly; a helmet takes the first one
        const head = !e.boss && e.b.cat === "Humanoid" && s.y < e.y - 34 && s.how !== "deflect";
        if (S.on.gun === "scope" && Math.hypot(e.x - s.sx, e.y - s.sy) > 220) { S.n.sharp++; if (S.n.sharp >= 50) grant("Sharpshooter"); }
        if (head && e.helmet) { e.helmet = false; pop("HELMET", e.x, e.y - 50, "#9cf"); addFx("spark", e.x, e.y - 40); alertEnemy(e); }
        else if (head) { addFx("headshot", e.x, e.y - 44); kill(e, s.how); }
        else damageEnemy(e, s.dmg, s.how);
        if (s.blast) explode(s.x, s.y, 48, 30);
        break;
      }
      if (s.life <= 0) s.dead = true;
    }
    shots = shots.filter((s) => !s.dead);
    beams.forEach((b) => (b.t += dt)); beams = beams.filter((b) => b.t < 0.16);

    for (const k of pickups) {
      if (k.hazard) { k.t -= dt; if (k.t <= 0) { k.dead = true; explode(k.x, k.y - 12, k.r, 24, true); } }
      else if (Math.hypot(k.x - p.x, k.y - p.y) < 24) {
        if (k.icon === "bandage") { if (S.inv.bandage >= 5) continue; S.inv.bandage++; } else if (k.icon === "scrap") S.scrap += k.n; else S.inv.ammo += k.n;
        k.dead = true; Sound.play("pickup"); pop(`+${k.n} ${k.icon}`, k.x, k.y - 20, "#ffd54a");
      }
    }
    pickups = pickups.filter((k) => !k.dead);

    for (const w of walkers) { if (blocked(w.x + w.dir * 8, w.y, 8)) w.dir *= -1; else w.x += w.dir * w.speed * dt; }
    updateMission(dt);
    cityRules(dt);

    // roads out
    if (!map.indoor && portalCd <= 0) for (const ex of map.exits) if (World.overlap(boxAt(p.x, p.y, 12), ex.rect)) {
      const to = ex.to;
      if (!zoneActive(to) || (fight && fight.hp > 0)) {
        portalCd = 1.2; const a = { W: [30, 0], E: [-30, 0], N: [0, 30], S: [0, -30] }[ex.side]; move(p, a[0], a[1]);
        UI.toast(fight ? "The road is sealed during a boss fight" : S.act === 0 ? "Nothing out there for a dockworker. Not yet." : ZONES[to].spared ? "A back tunnel. Only Jafouy's people know the way in." : "Sealed. Finish this district's story first.");
      } else { const tm = World.get(to); enterZone(to, World.arrival(tm, ex.toSide)); save(true); }
      break;
    }
    if (map.indoor && portalCd <= 0 && p.y > 346) leaveBuilding();

    fx.forEach((f) => (f.t += dt));
    fx = fx.filter((f) => (f.text !== undefined ? f.t < 0.9 : f.t * f.rate < ATLAS.fx[f.name][1]));
    shake = Math.max(0, shake - dt * 30);
    if ((saveCd += dt) > 60) { saveCd = 0; if (!fight) save(true); }
  }

  function cityRules(dt) {
    const p = player, th = map.theme;
    // Cinder Ward: heat limits time outdoors
    if (th === "cinder" && !liberated("cinder")) {
      p.outT = map.indoor ? 0 : p.outT + dt;
      if (p.outT > 75) { S.hp -= 1.2 * dt; if (!p.warned) { p.warned = true; UI.toast("Heatstroke. Get indoors."); } if (S.hp <= 0) die(); } else p.warned = false;
    } else p.outT = 0;
  }

  // ---------- drawing ----------
  const env = (name, x, y) => { const a = ATLAS.env[name]; if (a) ctx.drawImage(IMG.env, a[0], a[1], a[2], a[3], Math.round(x), Math.round(y), a[2], a[3]); };
  const patterns = {};
  function pattern(name) {
    if (!patterns[name]) { const a = ATLAS.env[name], c = document.createElement("canvas"); c.width = a[2]; c.height = a[3]; c.getContext("2d").drawImage(IMG.env, a[0], a[1], a[2], a[3], 0, 0, a[2], a[3]); patterns[name] = ctx.createPattern(c, "repeat"); }
    return patterns[name];
  }
  const icon = (name, x, y, s = 1) => ctx.drawImage(IMG.items, ATLAS.items[name] * 32, 0, 32, 32, Math.round(x - 16 * s), Math.round(y - 16 * s), 32 * s, 32 * s);
  function drawFx(name, x, y, frame, rot = 0, scale = 1) {
    const [row, n] = ATLAS.fx[name];
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(rot);
    ctx.drawImage(IMG.fx, (Math.floor(frame) % n) * 64, row * 64, 64, 64, -32 * scale, -32 * scale, 64 * scale, 64 * scale);
    ctx.restore();
  }
  function shadow(x, y, w = 14) { ctx.fillStyle = "rgba(0,0,0,.4)"; ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.35, 0, 0, 7); ctx.fill(); }
  function label(text, x, y, color = "#ffd54a") { ctx.font = "bold 9px monospace"; ctx.textAlign = "center"; ctx.fillStyle = "#08040f"; ctx.fillText(text, x + 1, y + 1); ctx.fillStyle = color; ctx.fillText(text, x, y); ctx.textAlign = "left"; }
  function glow(x, y, r, rgb, a = 0.16) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }

  function drawPerson(key, x, y) {
    shadow(x, y);
    ctx.drawImage(IMG.people, (Math.floor(time * 2 + x) % 2) * 64, ATLAS.people[key] * 64, 64, 64, Math.round(x - 32), Math.round(y - 61), 64, 64);
  }
  function drawHero(x, y, ghost) {
    const p = player, wr = p.wrathT > 0;
    const aiming = p.animT > 0, dir = cardinal(aiming ? aim() : p.face), row = DIR[dir] + (wr ? 4 : 0);
    const run = 1 + (Math.floor(time * (S.walk ? 7 : 11)) % 6);
    let col = 0;
    if (p.anim === "shoot" && aiming) col = 12 + (Math.floor(time * 14) % 2);
    else if (p.anim === "slash" && aiming) col = p.animT > 0.14 ? 14 : 15;
    else if (p.dashing > 0) col = 3;
    else if (p.sneak) col = p.moving ? 8 + (Math.floor(time * 7) % 4) : 7;
    else if (p.moving) col = run;
    const part = (c, from, to) => ctx.drawImage(IMG.hero, c * 64, row * 64 + from, 64, to - from, Math.round(x - 32), Math.round(y - 61) + from, 64, to - from);
    if (ghost) return part(col, 0, 64);
    if (p.anim === "shoot" && aiming && p.moving) { part(run, 45, 64); part(col, 0, 45); } else part(col, 0, 64);
  }
  function drawEnemy(e) {
    const [sheet, row] = ATLAS.beast[e.id];
    let col = 0;
    if (e.atk > 0 || e.aim > 0) col = 5; else if (e.moving) col = 1 + (Math.floor(time * 8 + e.t) % 4);
    let dir = DIR[cardinal(e.face)];
    if (e.b.cat === "Creature" || e.b.cat === "Mechanical") dir = Math.cos(e.face) < 0 ? 2 : 3;
    ctx.save();
    if (e.cloak > 0) ctx.globalAlpha = 0.18;
    if (e.clone) ctx.globalAlpha = 0.6;
    if (e.charm > 0) glow(e.x, e.y - 20, 30, "255,80,190", 0.5);
    if (!e.machine) shadow(e.x, e.y, e.boss ? 24 : 14);
    if (e.flash > 0) ctx.filter = "brightness(2.4)";
    ctx.drawImage(IMG["foes" + sheet], (dir * 6 + col) * 96, row * 96, 96, 96, Math.round(e.x - 48), Math.round(e.y - 90), 96, 96);
    ctx.restore();
    if (e.stun > 0) drawFx("stun", e.x, e.y - 40, time * 10);
    if (e.aim > 0) drawFx("glint", e.x + Math.cos(e.face) * 22, e.y - 28, time * 14);
    const top = e.y - (e.boss ? 84 : 56);
    if (e.hp < e.max && !e.boss) { ctx.fillStyle = "#08040f"; ctx.fillRect(e.x - 15, top, 30, 4); ctx.fillStyle = "#ff3355"; ctx.fillRect(e.x - 14, top + 1, (28 * e.hp) / e.max, 2); }
    if (e.state === "sus") { ctx.fillStyle = "#08040f"; ctx.fillRect(e.x - 13, top - 8, 26, 5); ctx.fillStyle = "#ffd54a"; ctx.fillRect(e.x - 12, top - 7, (24 * e.sus) / 100, 3); label("?", e.x, top - 10); }
    if (e.state === "alert" && !e.boss) label("!", e.x, top - 2, "#ff3355");
  }

  function render() {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#08040f"; ctx.fillRect(0, 0, VW, VH);
    if (!S || !map) return;
    const p = player, z = zoom(), vw = VW / z, vh = VH / z;
    cam.x = clamp(p.x - vw / 2 + (mouse.x - VW / 2) * 0.1, 0, Math.max(0, map.w - vw));
    cam.y = clamp(p.y - vh / 2 - 16 + (mouse.y - VH / 2) * 0.1, 0, Math.max(0, map.h - vh));
    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-Math.round(cam.x + rand(-shake, shake) * 0.4), -Math.round(cam.y + rand(-shake, shake) * 0.4));
    const th = map.theme;

    // ground, roads, road signs
    ctx.fillStyle = pattern(th + "/ground"); ctx.fillRect(0, 0, map.w, map.h);
    if (map.indoor) {
      ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = "#150d26"; ctx.fillRect(0, 0, 640, 96); ctx.fillRect(0, 0, 40, 360); ctx.fillRect(600, 0, 40, 360); ctx.fillRect(0, 344, 288, 16); ctx.fillRect(352, 344, 288, 16);
      ctx.fillStyle = map.building.npc ? "#ff2da0" : "#28f0ff"; ctx.fillRect(40, 92, 560, 3); ctx.fillRect(288, 356, 64, 4);
      label(map.building.name.toUpperCase(), 320, 40, "#28f0ff"); label("EXIT", 320, 352);
    }
    ctx.fillStyle = map.indoor ? "#000" : pattern(th + "/road");
    for (const r of map.roads) ctx.fillRect(r.x, r.y, r.w, r.h);
    for (const r of map.roads) { ctx.fillStyle = "rgba(255,45,160,.55)"; if (r.w > r.h) { ctx.fillRect(r.x, r.y, r.w, 2); ctx.fillRect(r.x, r.y + r.h - 2, r.w, 2); } else { ctx.fillRect(r.x, r.y, 2, r.h); ctx.fillRect(r.x + r.w - 2, r.y, 2, r.h); } }
    for (const b of map.buildings) { ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(b.x + 8, b.y + 70, b.w, b.h - 62); }
    for (const s of floodZones()) { const hi = tideHigh(); ctx.fillStyle = hi ? "rgba(20,140,220,.75)" : "rgba(20,140,220,.22)"; ctx.fillRect(s.x, s.y, s.w, s.h); label(hi ? "HIGH TIDE" : `LOW TIDE ${Math.ceil(22 - (time % 36))}s`, s.x + s.w / 2, s.y + 14, "#9ff"); }
    for (const pr of map.props) if (pr.type === "garbage" || pr.type === "debris") env(`${th}/${pr.type}`, pr.x - 32, pr.y - 90);
    for (const ex of map.exits) {
      const r = ex.rect, open = zoneActive(ex.to), cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      ctx.fillStyle = open ? `rgba(40,240,255,${0.18 + Math.sin(time * 3) * 0.08})` : "rgba(255,40,70,.28)"; ctx.fillRect(r.x, r.y, r.w, r.h);
      label(`${ex.side} > ${ZONES[ex.to].name}${open ? "" : " (sealed)"}`, clamp(cx, 100, map.w - 100), ex.side === "N" ? r.y + 56 : ex.side === "S" ? r.y - 10 : r.y - 8, open ? "#7ff" : "#f67");
    }
    // vision cones
    for (const e of enemies) if (e.state !== "alert" && dist(e, p) < 500) {
      ctx.fillStyle = e.state === "sus" ? "rgba(255,210,70,.18)" : "rgba(120,200,255,.09)";
      ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.arc(e.x, e.y, (p.sneak ? 100 : 180), e.face - 0.75, e.face + 0.75); ctx.closePath(); ctx.fill();
    }
    for (const e of enemies) if (e.tell) drawFx("mortar", e.tell.x, e.tell.y, time * 12, 0, e.tell.r / 24);
    for (const k of pickups) if (k.hazard) drawFx("mortar", k.x, k.y, time * 10, 0, k.r / 24);

    // everything that overlaps, sorted by its feet
    const seeX = (x, y, m = 200) => x > cam.x - m && x < cam.x + vw + m && y > cam.y - m && y < cam.y + vh + m;
    const list = [];
    for (const b of map.buildings) if (seeX(b.x + b.w / 2, b.y + b.h / 2, 240)) list.push([b.y + b.h, () => {
      const behind = p.x > b.x - 10 && p.x < b.x + b.w + 10 && p.y < b.y + 72 && p.y > b.y - 10;
      ctx.globalAlpha = behind ? 0.5 : 1; env(`${th}/b${b.variant}`, b.x, b.y); ctx.globalAlpha = 1;
      if (b.kind !== "house") label(b.name, b.x + b.w / 2, b.y + b.h - 50, b.kind === "medical" ? "#7f9" : "#fff");
    }]);
    for (const pr of map.props) if (pr.type !== "garbage" && pr.type !== "debris" && seeX(pr.x, pr.y)) list.push([pr.y, () => env(`${th}/${pr.type}`, pr.x - 32, pr.y - 90)]);
    for (const n of npcs) list.push([n.y, () => { drawPerson(n.key, n.x, n.y); label(n.name, n.x, n.y - 60); }]);
    for (const w of walkers) if (seeX(w.x, w.y)) list.push([w.y, () => drawPerson(w.key, w.x, w.y)]);
    for (const f of followers) list.push([f.y, () => { drawPerson(f.key, f.x, f.y); if (!f.joined) label("HELP", f.x, f.y - 60, "#7f7"); }]);
    for (const e of enemies) if (seeX(e.x, e.y)) list.push([e.y, () => drawEnemy(e)]);
    for (const k of pickups) if (!k.hazard) list.push([k.y - 1, () => { glow(k.x, k.y - 8, 20, "255,214,80", 0.3); icon(k.icon, k.x, k.y - 10 + Math.sin(time * 5) * 2, 0.7); }]);
    if (M && !M.done) {
      for (const o of M.objects) if (!o.done) list.push([o.y, () => { glow(o.x, o.y - 14, 34, "40,240,255", 0.4); icon(o.icon, o.x, o.y - 16 + Math.sin(time * 4) * 3, 1.2); if (o.hold > 0) { ctx.fillStyle = "#28f0ff"; ctx.fillRect(o.x - 18, o.y - 44, (36 * o.hold) / 1.1, 4); } else if (M.def.t === "u" && dist(o, p) < 34) label("HOLD E", o.x, o.y - 40); }]);
      if (M.gates) M.gates.forEach((g, i) => { if (!g.done) drawFx("fx_overcharge", g.x, g.y - 10, i === M.gates.findIndex((q) => !q.done) ? time * 8 : 2, 0, 1.4); });
      if (M.goal && (M.def.t === "t" || M.def.t === "e" || M.def.t === "h" || M.def.t === "f" || ((M.def.t === "b" || M.def.t === "x") && !M.boss))) { glow(M.goal.x, M.goal.y, 60, "255,214,80", 0.35); drawFx("fx_overcharge", M.goal.x, M.goal.y, time * 7, 0, 1.6); }
    }
    list.push([p.y, () => {
      for (const g of p.ghosts || []) { ctx.globalAlpha = g.t * 2; drawHero(g.x, g.y, true); }
      ctx.globalAlpha = p.cloakT > 0 ? 0.3 : 1;
      shadow(p.x, p.y);
      if (p.wrathT > 0) { glow(p.x, p.y - 24, 56, "255,30,60", 0.4); drawFx("aura", p.x, p.y - 24, time * 12); }
      if (p.inv > 0 && p.dashing <= 0 && Math.floor(time * 20) % 2) ctx.globalAlpha = 0.5;
      drawHero(p.x, p.y);
      ctx.globalAlpha = 1;
      if (p.mirrorT > 0) drawFx("fx_mirror", p.x, p.y - 24, 2, 0, 1.4);
    }]);
    list.sort((a, b) => a[0] - b[0]).forEach((d) => d[1]());

    // sagging cables between the poles
    ctx.strokeStyle = "#0a0712"; ctx.lineWidth = 1.5;
    for (const c of map.cables) if (seeX((c.x1 + c.x2) / 2, c.y1, 320)) {
      const sway = Math.sin(time * 1.3 + c.x1) * (c.loose ? 5 : 1.5);
      ctx.beginPath(); ctx.moveTo(c.x1, c.y1); ctx.quadraticCurveTo((c.x1 + c.x2) / 2 + sway, Math.max(c.y1, c.y2) + c.sag, c.x2 + (c.loose ? sway : 0), c.y2); ctx.stroke();
      if (c.loose && Math.sin(time * 7 + c.x1) > 0.93) drawFx("spark", c.x2 + sway, c.y2, time * 20, 0, 0.5);
    }
    // neon light pools
    ctx.globalCompositeOperation = "lighter";
    for (const pr of map.props) if (seeX(pr.x, pr.y, 80)) { if (pr.type === "lamp") glow(pr.x + 10, pr.y - 40, 60, "40,200,255", 0.14); else if (pr.type === "vending" || pr.type === "holo") glow(pr.x, pr.y - 30, 44, "255,45,160", 0.13); }
    for (const b of map.buildings) if (seeX(b.x + b.w / 2, b.y + b.h, 100)) glow(b.x + b.w / 2, b.y + b.h - 4, 50, b.variant % 2 ? "40,240,255" : "255,45,160", 0.12);
    ctx.globalCompositeOperation = "source-over";

    for (const s of shots) drawFx(s.sprite, s.x, s.y, time * 14, Math.atan2(s.vy, s.vx), s.lethal ? 1 : 0.75);
    for (const b of beams) {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
      const [row, n] = ATLAS.fx[b.col], frame = Math.floor(time * 20) % n;
      for (let d = 0; d < b.len; d += 64) { const w = Math.min(64, b.len - d); ctx.drawImage(IMG.fx, frame * 64, row * 64, w, 64, d, -32, w, 64); }
      ctx.restore();
    }
    for (const f of fx) if (f.text !== undefined) label(String(f.text), f.x, f.y - f.t * 24, f.color);
      else drawFx(f.name, f.x, f.y, Math.min(ATLAS.fx[f.name][1] - 1, f.t * f.rate), f.rot, f.scale);
    ctx.restore();

    // weather and city rules drawn over the screen
    const weather = map.indoor ? null : { docks: "rain", undertow: "rain", barnacle: "rain", cinder: "embers", soot: "embers", spore: "spores", verdance: "spores", null: "fog", dead: "fog", halcyon: "petals" }[th];
    if (weather) for (let x = -((cam.x * 0.6) % 128); x < VW; x += 128) for (let y = -((cam.y * 0.6) % 128); y < VH; y += 128) drawFx(weather, x + 64, y + 64, time * (weather === "rain" ? 16 : 5) + x * 0.01, 0, 2);
    if (th === "voltspire" && !map.indoor && !liberated("voltspire") && time % 24 > 15) {
      const sx = (p.x - cam.x) * z, sy = (p.y - 24 - cam.y) * z, g = ctx.createRadialGradient(sx, sy, 40, sx, sy, 190);
      g.addColorStop(0, "rgba(0,0,12,0)"); g.addColorStop(1, "rgba(0,0,12,.93)"); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH); label("BLOCK BLACKOUT", VW / 2, 52, "#ffd54a");
    }
    if (th === "null" && !map.indoor && !liberated("null")) {
      if (p.jacked) { ctx.fillStyle = "rgba(160,60,255,.13)"; ctx.fillRect(0, 0, VW, VH); ctx.save(); ctx.scale(z, z); ctx.translate(-cam.x, -cam.y); for (const e of enemies) label("◈ " + e.b.name, e.x, e.y - 62, "#e9b3ff"); for (const b of map.buildings) if (!S.looted[b.key]) label("◈ memory cache", b.door.x, b.door.y - 70, "#7ff"); ctx.restore(); }
      else if (Math.random() < 0.08) { const y = Math.random() * VH; ctx.drawImage(canvas, 0, y, VW, 4, rand(-14, 14), y, VW, 4); }
    }
    if (th === "cinder" && p.outT > 50 && !map.indoor) { ctx.fillStyle = `rgba(255,90,20,${Math.min(0.28, (p.outT - 50) / 100)})`; ctx.fillRect(0, 0, VW, VH); }
    if (p.wrathT > 0) { ctx.fillStyle = "rgba(150,0,20,.16)"; ctx.fillRect(0, 0, VW, VH); }
    if (S.hp < maxHp() * 0.3) { const g = ctx.createRadialGradient(VW / 2, VH / 2, 100, VW / 2, VH / 2, 380); g.addColorStop(0, "rgba(160,0,20,0)"); g.addColorStop(1, `rgba(160,0,20,${0.45 + Math.sin(time * 5) * 0.15})`); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH); }

    // objective arrow, item progress, prompts, crosshair
    const goal = objectivePoint();
    if (goal && !map.indoor) {
      const gx = (goal.x - cam.x) * z, gy = (goal.y - cam.y) * z;
      if (gx < 20 || gy < 20 || gx > VW - 20 || gy > VH - 20) { const a = Math.atan2(gy - VH / 2, gx - VW / 2), x = VW / 2 + Math.cos(a) * 160, y = VH / 2 + Math.sin(a) * 130; ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = "#ffd54a"; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7); ctx.fill(); ctx.restore(); }
    }
    const t = mode === "play" && interactTarget();
    if (t) label("[E] " + t.label, VW / 2, VH - 44, "#fff");
    if (p.channel) { ctx.fillStyle = "#08040f"; ctx.fillRect(VW / 2 - 41, VH - 36, 82, 8); ctx.fillStyle = "#8f8"; ctx.fillRect(VW / 2 - 40, VH - 35, 80 * (1 - p.channel.t / Math.max(0.01, p.channel.total)), 6); }
    if (fight && fight.hp > 0) { ctx.fillStyle = "#08040f"; ctx.fillRect(VW / 2 - 151, 34, 302, 10); ctx.fillStyle = "#ff2244"; ctx.fillRect(VW / 2 - 150, 35, (300 * fight.hp) / fight.max, 8); label(fight.b.name.toUpperCase(), VW / 2, 30, "#ff8899"); }
    if (M && M.started && !M.done) { if (M.def.t === "h") label(`HOLD ${Math.ceil(M.timer)}s`, VW / 2, 56); if (M.def.t === "r") label(`RACE ${M.time.toFixed(1)}s`, VW / 2, 56); }
    if (mode === "play") { ctx.strokeStyle = p.wrathT > 0 ? "#ff2244" : "#28f0ff"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 6, 0, 7); ctx.moveTo(mouse.x - 10, mouse.y); ctx.lineTo(mouse.x - 3, mouse.y); ctx.moveTo(mouse.x + 3, mouse.y); ctx.lineTo(mouse.x + 10, mouse.y); ctx.moveTo(mouse.x, mouse.y - 10); ctx.lineTo(mouse.x, mouse.y - 3); ctx.moveTo(mouse.x, mouse.y + 3); ctx.lineTo(mouse.x, mouse.y + 10); ctx.stroke(); }
  }

  function objectivePoint() {
    if (!S || !map || map.indoor) return null;
    if (S.act === 0 && M) { if (S.pro === 0) return null; return M.objects.find((o) => !o.done) || enemies.find((e) => e.mission); }
    if (M && !M.done) {
      if (M.def.t === "r") return M.gates.find((g) => !g.done);
      if (M.def.t === "e") return followers.find((f) => !f.joined) || M.goal;
      if (M.def.t === "k") return enemies.find((e) => e.mission) || M.goal;
      return M.objects.find((o) => !o.done) || (M.boss || M.goal);
    }
    const target = missionZone();
    if (!target) return null;
    // first road on the shortest way there
    const seen = new Set([map.id]), queue = map.exits.map((e) => ({ z: e.to, first: e }));
    while (queue.length) {
      const q = queue.shift();
      if (q.z === target) return { x: q.first.rect.x + q.first.rect.w / 2, y: q.first.rect.y + q.first.rect.h / 2 };
      if (seen.has(q.z) || !zoneActive(q.z)) continue;
      seen.add(q.z);
      World.exitsOf(q.z).forEach((e) => queue.push({ z: e.to, first: q.first }));
    }
    return null;
  }

  // ---------- save / load ----------
  function snapshot() {
    const o = map && map.indoor ? outside : null;
    return Object.assign({}, S, { slot: "slot_v2", zone: o ? o.zone : S.zone, x: o ? o.x : player.x, y: o ? o.y : player.y, savedAt: new Date().toISOString() });
  }
  function save(quiet) {
    if (!S || mode === "menu" || S.hp <= 0) return;
    const data = snapshot();
    try { localStorage.setItem("wrath_save", JSON.stringify(data)); } catch (e) { /* storage blocked */ }
    fetch("api/save.php", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
      .then((r) => { if (!quiet) UI.toast(r.ok ? "Game saved" : "Saved in this browser only"); })
      .catch(() => { if (!quiet) UI.toast("Saved in this browser only"); });
  }
  async function loadSave() {
    let found = [];
    try { const r = await fetch("api/load.php?slot=slot_v2"); if (r.ok) found.push(await r.json()); } catch (e) { /* no server */ }
    try { const s = localStorage.getItem("wrath_save"); if (s) found.push(JSON.parse(s)); } catch (e) { /* storage blocked */ }
    found = found.filter((d) => d && d.v === 2 && ZONES[d.zone]).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
    if (!found.length) return false;
    const d = found[0];
    S = Object.assign(freshState(), d); player = newPlayer(); player.dash = maxDash(); mode = "play";
    map = World.get(S.zone);
    enterZone(S.zone, { x: d.x, y: d.y });
    return true;
  }

  // ---------- input ----------
  addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (mode === "menu" || UI.modal()) return;
    keys[k] = true;
    if (k === " " || k === "tab") e.preventDefault();
    if (e.repeat || mode !== "play") return;
    if (k === "escape") UI.pause();
    else if (k === " ") dash();
    else if (k === "e") interact();
    else if (k === "f") slash();
    else if (k === "q") wrath();
    else if (k === "r") reload();
    else if (k === "c") { S.walk = !S.walk; Sound.play("ui"); UI.toast(S.walk ? "Walking" : "Running"); }
    else if ("1234".includes(k)) { const w = ["blade", "pistol", "rifle", "laser"][k - 1]; if (S.owned[w]) { S.weapon = w; player.reload = 0; Sound.play("ui"); } }
    else if (k === "h") useItem("bandage");
    else if (k === "g") useItem("stim");
    else if (k === "v") useItem("medkit");
    else if (k === "x") useAbility();
    else if (k === "z" && S.abilities.length) { S.ability = (S.ability + 1) % S.abilities.length; UI.toast("Ability: " + S.abilities[S.ability].toUpperCase()); }
    else if (k === "t") { const slot = slotOf(S.weapon), have = Object.keys(MOD_SLOT).filter((m) => MOD_SLOT[m] === slot && S.mods[m]); if (!have.length) return UI.toast("No attachments for this weapon"); S.on[slot] = have[have.indexOf(S.on[slot]) + 1] || null; UI.toast("Attachment: " + (S.on[slot] || "none")); }
    else if (k === "j" && map.theme === "null") { player.jacked = !player.jacked; Sound.play("ui"); }
    else if (k === "i" || k === "tab") UI.inventory();
    else if (k === "k") UI.skills();
    else if (k === "m") UI.worldMap();
    else if (k === "b") UI.bestiary();
    else if (k === "l") UI.journal();
  });
  addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
  addEventListener("blur", () => { for (const k in keys) keys[k] = false; mouse.down = false; });
  const point = (e) => { const r = canvas.getBoundingClientRect(); mouse.x = ((e.clientX - r.left) * VW) / r.width; mouse.y = ((e.clientY - r.top) * VH) / r.height; };
  canvas.addEventListener("mousemove", point);
  canvas.addEventListener("mousedown", (e) => { point(e); if (mode !== "play" || UI.modal()) return; if (e.button === 0) { mouse.down = true; fire(); } else if (e.button === 2) slash(); });
  addEventListener("mouseup", () => (mouse.down = false));
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  let last = performance.now();
  function loop(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
    update(dt); render(); UI.hud();
    requestAnimationFrame(loop);
  }

  return {
    ready, IMG, start: () => requestAnimationFrame(loop), startNewGame, loadSave, save, respawn, buy, mission, missionZone, zoneActive, maxHp, maxDash, grant,
    quit() { save(true); mode = "menu"; S = null; map = null; Sound.music("menu"); },
    clearKeys() { for (const k in keys) keys[k] = false; mouse.down = false; },
    get S() { return S; }, get player() { return player; }, get map() { return map; }, get mode() { return mode; },
    // used by the automated test
    debug: { enterZone, get enemies() { return enemies; }, get M() { return M; }, get npcs() { return npcs; }, get followers() { return followers; }, damageEnemy, interact, enterBuilding, leaveBuilding, completeMission, World: () => World }
  };
})();
