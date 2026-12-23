// Menus, dialogue, shops, mini-games and the on-screen display.
const UI = (() => {
  const $ = (s, el = document) => el.querySelector(s);
  const root = $("#ui"), hudEl = $("#hud"), toasts = $("#toasts"), bannerEl = $("#banner"), scrambleEl = $("#scramble");
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // one dialog at a time; later ones wait their turn
  const queue = [];
  let cur = null, menuOpen = false;
  const modal = () => !!cur || menuOpen;
  function push(build) { queue.push(build); if (!cur) next(); }
  function next() {
    const build = queue.shift();
    if (!build) return;
    Game.clearKeys();
    cur = { keys: {}, el: null };
    build(cur);
    root.appendChild(cur.el);
  }
  function close(then) {
    if (!cur) return;
    cur.el.remove(); if (cur.dispose) cur.dispose(); cur = null;
    Game.clearKeys();
    if (then) then();
    if (!cur) next();
  }
  function reset() { queue.length = 0; if (cur) { cur.el.remove(); if (cur.dispose) cur.dispose(); cur = null; } }

  function button(text, fn, cls = "") { const b = h("button", cls, text); b.onclick = () => { Sound.init(); Sound.play("ui"); fn(); }; return b; }

  // ---------- art helpers ----------
  const icon = (name, size = 32) => `<i class="ic" style="width:${size}px;height:${size}px;background-position:-${ATLAS.items[name] * size}px 0;background-size:auto ${size}px"></i>`;
  function sprite(sheet, sx, sy, size, scale = 1, cls = "") {
    const c = h("canvas", cls); c.width = size; c.height = size; c.style.width = c.style.height = size * scale + "px";
    const paint = () => c.getContext("2d").drawImage(Game.IMG[sheet], sx, sy, size, size, 0, 0, size, size);
    Game.ready.then(paint);
    return c;
  }
  const beastSprite = (id, scale = 1) => { const [s, r] = ATLAS.beast[id]; return sprite("foes" + s, 0, r * 96, 96, scale); };
  function portrait(name) {
    if (/^Lakay/.test(name)) return sprite("hero", 0, 0, 64, 1.5);
    const people = Object.keys(ATLAS.people);
    const key = people.find((k) => k === name) || people.find((k) => k.startsWith(name));
    if (key) return sprite("people", 0, ATLAS.people[key] * 64, 64, 1.5);
    const bosses = { "Captain Jafouy": "B-344", "Major Stephen": "B-343", "Sovereign Kyler": "B-342", "Vesper": "B-341", "Justine": "B-345", "The Monster": "B-345" };
    let id = Object.entries(bosses).find(([k]) => name.includes(k));
    if (id) return beastSprite(id[1]);
    const boss = GDD.beasts.find((b) => b.id >= "B-337" && b.name.includes(name.split(" ").pop().replace(/[()]/g, "")));
    return boss ? beastSprite(boss.id) : null;
  }

  // ---------- dialogue ----------
  function say(lines, done) {
    lines = lines.filter((l) => l && l[1]);
    if (!lines.length) return done && done();
    push((d) => {
      let i = 0;
      d.el = h("div", "overlay clear");
      const box = h("div", "dialog");
      d.el.appendChild(box);
      const show = () => {
        const [who, text] = lines[i];
        box.innerHTML = "";
        const face = portrait(who);
        const pic = h("div", "face"); if (face) pic.appendChild(face); else pic.textContent = "▮";
        const body = h("div", "body", `<b>${esc(who)}</b><p>${esc(text)}</p><small>E / click ▸</small>`);
        box.append(pic, body);
      };
      const step = () => { Sound.play("click"); if (++i < lines.length) show(); else close(done); };
      d.el.onclick = step;
      d.keys = { e: step, enter: step, " ": step };
      show();
    });
  }

  function choice(title, options, cb) {
    push((d) => {
      d.el = h("div", "overlay");
      const p = h("div", "panel small", `<p class="lead">${esc(title)}</p>`);
      options.forEach((o, i) => p.appendChild(button(`<span class="num">${i + 1}</span> ${esc(o)}`, () => close(() => cb(i)), "wide")));
      d.el.appendChild(p);
      options.forEach((_, i) => (d.keys[String(i + 1)] = () => close(() => cb(i))));
    });
  }

  // ---------- cutscenes ----------
  function scene(names, done) {
    push((d) => {
      let i = 0;
      d.el = h("div", "overlay scene");
      const show = () => {
        const n = names[i], c = SCENES[n] || ["", ""];
        d.el.innerHTML = `<img src="assets/cut/${n}.png" alt=""><div class="caption"><b>${esc(c[0])}</b><p>${esc(c[1])}</p><small>E / click ▸ &nbsp; Esc: skip</small></div>`;
      };
      let ready = 0;
      const step = () => { if (performance.now() < ready) return; ready = performance.now() + 250; if (++i < names.length) show(); else close(done); };
      d.el.onclick = step;
      d.keys = { e: step, enter: step, " ": step, escape: () => close(done) };
      show();
    });
  }

  function blackout(text, seconds, done) {
    push((d) => {
      d.el = h("div", "overlay blackout", `<h1>${esc(text)}</h1><p></p>`);
      let left = seconds;
      const p = $("p", d.el);
      const t = setInterval(() => { if (--left <= 0) close(done); else p.textContent = left > 3 ? "" : "…a voice, far away"; }, 1000);
      d.dispose = () => clearInterval(t);
    });
  }

  // ---------- timing mini-game (diving, forging, barter, replay, breeding) ----------
  function minigame(title, rounds, done) {
    push((d) => {
      let hits = 0, pos = 0, dir = 1, zone = 0.4, raf = 0, last = performance.now();
      d.el = h("div", "overlay");
      const p = h("div", "panel small", `<h2>${esc(title)}</h2><p>Stop the marker inside the lit band. Press E, Space or click.</p><div class="track"><div class="zone"></div><div class="mark"></div></div><p class="count"></p>`);
      d.el.appendChild(p);
      const z = $(".zone", p), m = $(".mark", p), count = $(".count", p);
      const width = () => Math.max(0.11, 0.24 - hits * 0.03);
      const place = () => { zone = 0.05 + Math.random() * (0.9 - width()); z.style.left = zone * 100 + "%"; z.style.width = width() * 100 + "%"; count.textContent = `${hits} / ${rounds}`; };
      const tick = (now) => { pos += dir * ((now - last) / 1000) * (0.65 + hits * 0.1); last = now; if (pos > 1) { pos = 1; dir = -1; } if (pos < 0) { pos = 0; dir = 1; } m.style.left = pos * 100 + "%"; raf = requestAnimationFrame(tick); };
      const hit = () => {
        if (pos >= zone - 0.01 && pos <= zone + width() + 0.01) { hits++; Sound.play("done"); if (hits >= rounds) return close(done); place(); }
        else { Sound.play("hurt"); count.textContent = `Missed. ${hits} / ${rounds}`; }
      };
      p.appendChild(button("Stop", hit));
      p.appendChild(button("Walk away [Esc]", () => close(), "ghost"));
      d.keys = { e: hit, " ": hit, escape: () => close() };
      d.dispose = () => cancelAnimationFrame(raf);
      place(); raf = requestAnimationFrame(tick);
    });
  }

  // ---------- panels ----------
  function panel(title, fill, opt = {}) {
    push((d) => {
      d.el = h("div", "overlay");
      const p = h("div", "panel " + (opt.cls || ""));
      const head = h("header", "", `<h2>${esc(title)}</h2>`), body = h("div", "scroll");
      head.appendChild(button("✕ Close [Esc]", () => close(opt.onClose), "ghost"));
      p.append(head, body);
      d.el.appendChild(p);
      const draw = () => { const y = body.scrollTop; body.innerHTML = ""; fill(body, draw); body.scrollTop = y; };
      d.keys = { escape: () => close(opt.onClose) };
      if (opt.key) d.keys[opt.key] = d.keys.escape;
      draw();
    });
  }
  function card(iconName, title, text, btn) {
    const c = h("div", "card", `${iconName ? icon(iconName) : ""}<div><b>${esc(title)}</b><span>${esc(text)}</span></div>`);
    if (btn) c.appendChild(btn);
    return c;
  }

  const GOODS = {
    bandage: ["Bandage", "+15 HP, 2s standing still"], stim: ["Stim", "+30 HP, aim shakes"], medkit: ["Medkit", "Full heal, 6s"], ammo: ["Ammo", "30 rounds"],
    silencer: ["Silencer", "Quiet shots"], blast: ["Blast rounds", "Shots explode"], bounce: ["Ricochet rounds", "Bounce off walls"], scope: ["Scope", "See farther"],
    shock: ["Shock edge", "Blade stuns"], heat: ["Heated edge", "More blade damage"], hook: ["Chain hook", "Longer lunging slash"],
    split: ["Splitter lens", "Three beams"], prism: ["Prism lens", "Beam bounces"], cryo: ["Cryo cell", "Slows, freezes floodwater"],
    armor_light: ["Light armor", "Survives one lethal shot"], armor_medium: ["Medium armor", "Lethal shots deal 60"], armor_heavy: ["Heavy armor", "Lethal shots deal 35, slower"],
    repair: ["Repair armor", "Fix cracked plate"], disguise: ["Gala disguise", "Guards notice less in Halcyon"]
  };
  const goodIcon = (k) => k.startsWith("armor_") ? k.slice(6) : k === "repair" ? "light" : k === "disguise" ? "clothes" : k;

  function shop(name, items) {
    panel(name, (body, redraw) => {
      body.appendChild(h("p", "lead", `${icon("scrap", 24)} ${Game.S.scrap} scrap`));
      const grid = h("div", "grid"); body.appendChild(grid);
      for (const k of items) grid.appendChild(card(goodIcon(k), GOODS[k][0], GOODS[k][1], button(`${PRICE[k]}`, () => { Game.buy(k); redraw(); })));
    });
  }

  function inventory() {
    panel("Inventory", (body, redraw) => {
      const S = Game.S, grid = () => { const g = h("div", "grid"); body.appendChild(g); return g; };
      body.appendChild(h("h3", "", "Supplies"));
      let g = grid();
      g.appendChild(card("bandage", `Bandage × ${S.inv.bandage}`, "[H] +15 HP (max 5)"));
      g.appendChild(card("stim", `Stim × ${S.inv.stim}`, "[G] +30 HP (max 3)"));
      g.appendChild(card("medkit", `Medkit × ${S.inv.medkit}`, "[V] full heal (max 1)"));
      g.appendChild(card("ammo", `Rounds × ${S.inv.ammo}`, "Pistol and rifle"));
      g.appendChild(card("scrap", `Scrap × ${S.scrap}`, "Spend at shops"));
      body.appendChild(h("h3", "", "Weapons"));
      g = grid();
      ["blade", "pistol", "rifle", "laser"].forEach((w, i) => { if (S.owned[w]) g.appendChild(card(w, cap(w), `Key ${i + 1}`, button(S.weapon === w ? "Held" : "Hold", () => { S.weapon = w; redraw(); }, S.weapon === w ? "on" : ""))); });
      body.appendChild(h("h3", "", "Armor"));
      g = grid();
      for (const a of ["clothes", "light", "medium", "heavy"]) if (S.armors[a]) g.appendChild(card(a, cap(a) + (S.armor === a && S.cracked ? " (cracked)" : ""), { clothes: "Fast. Lethal shots kill.", light: "One lethal shot leaves 1 HP", medium: "Lethal shots deal 60", heavy: "Lethal shots deal 35" }[a], button(S.armor === a ? "Worn" : "Wear", () => { S.armor = a; redraw(); }, S.armor === a ? "on" : "")));
      if (S.disguise) g.appendChild(card("clothes", "Gala disguise", "Walk, never run, in Halcyon"));
      const mods = Object.keys(S.mods);
      body.appendChild(h("h3", "", "Attachments"));
      g = grid();
      if (!mods.length) g.appendChild(h("p", "", "None yet. Smiths and tech merchants sell them."));
      const slot = { scope: "gun", silencer: "gun", blast: "gun", bounce: "gun", shock: "blade", heat: "blade", hook: "blade", split: "laser", prism: "laser", cryo: "laser" };
      for (const m of mods) g.appendChild(card(m, GOODS[m][0], `${GOODS[m][1]} (${slot[m]})`, button(S.on[slot[m]] === m ? "Fitted" : "Fit", () => { S.on[slot[m]] = S.on[slot[m]] === m ? null : m; redraw(); }, S.on[slot[m]] === m ? "on" : "")));
      const leg = GDD.achievements.filter((a) => S.ach[a.name]);
      if (leg.length) {
        body.appendChild(h("h3", "", "Legendary gear"));
        g = grid();
        for (const a of leg) {
          const i = GDD.achievements.indexOf(a), key = LEGEND_PERK[i], on = !S.off[key];
          g.appendChild(card("leg" + i, a.reward.split(":")[0], a.reward.split(":").slice(1).join(":").trim(), button(on ? "Remove" : "Equip", () => { S.off[key] = on; redraw(); }, on ? "" : "on")));
        }
      }
    }, { key: "i", cls: "big" });
  }

  function skills() {
    panel("Skills", (body, redraw) => {
      const S = Game.S, info = { health: "+15 max HP", strength: "More damage, steadier aim", stamina: "More dash charges (every 2)", agility: "Faster, quieter", intelligence: "Faster hacking, cooler laser" };
      body.appendChild(h("p", "lead", `Level ${S.lvl} · XP ${S.xp}/${S.lvl * 100} · Points ${S.pts}`));
      for (const k in info) body.appendChild(card("", `${cap(k)}  ${"■".repeat(S.stats[k])}${"□".repeat(5 - S.stats[k])}`, info[k], button("+", () => { if (S.pts > 0 && S.stats[k] < 5) { S.pts--; S.stats[k]++; if (k === "health") S.hp += 15; redraw(); } })));
      body.appendChild(h("h3", "", "Sin abilities [X use, Z switch]"));
      const g = h("div", "grid"); body.appendChild(g);
      if (!S.abilities.length) g.appendChild(h("p", "", "Defeat a ruler to earn one."));
      const what = { stillness: "Time crawls for enemies", devour: "Heal, and feed on blade kills", overcharge: "Stun and burn everything near", charm: "Turn two enemies", mirror: "Throw shots back", mimic: "A ring of copied fire" };
      S.abilities.forEach((a, i) => g.appendChild(card(a, cap(a), what[a], button(S.ability % S.abilities.length === i ? "Ready" : "Pick", () => { S.ability = i; redraw(); }, S.ability % S.abilities.length === i ? "on" : ""))));
    }, { key: "k" });
  }

  function worldMap() {
    panel("World map", (body) => {
      const S = Game.S, at = Game.map.id, target = Game.missionZone();
      const box = h("div", "worldmap");
      const pos = (z) => [ZONES[z].grid[0] * 78 + 4, (ZONES[z].grid[1] - 1) * 68 + 8];
      let svg = `<svg width="624" height="290">`;
      for (const [a, , b] of ROADS) { const [x1, y1] = pos(a), [x2, y2] = pos(b); svg += `<line x1="${x1 + 33}" y1="${y1 + 22}" x2="${x2 + 33}" y2="${y2 + 22}" stroke="${Game.zoneActive(a) && Game.zoneActive(b) ? "#28f0ff" : "#4a3a66"}" stroke-width="3"/>`; }
      box.innerHTML = svg + "</svg>";
      for (const id in ZONES) {
        const z = ZONES[id];
        if (z.spared && !S.flags.spared) continue;
        const [x, y] = pos(id), known = S.visited[id], n = h("div", `node ${z.corridor ? "road" : "city"} ${Game.zoneActive(id) ? "open" : "shut"} ${id === at ? "here" : ""} ${id === target ? "goal" : ""}`, esc(known || Game.zoneActive(id) ? z.name : "???"));
        n.style.left = x + "px"; n.style.top = y + "px";
        box.appendChild(n);
      }
      body.appendChild(box);
      body.appendChild(h("p", "", `<span class="key here">You</span> <span class="key goal">Story</span> · Roads leave each district at its edges. Grey districts are still sealed.`));
    }, { key: "m", cls: "big" });
  }

  function bestiary() {
    const groups = [...new Set(GDD.beasts.map((b) => b.id >= "B-337" ? "Bosses" : b.zone.split("(")[0].trim()))];
    let tab = 0;
    panel("Bestiary · 356 entries", (body, redraw) => {
      const S = Game.S, seen = (S && S.seen) || {};
      const tabs = h("div", "tabs"); body.appendChild(tabs);
      groups.forEach((g, i) => tabs.appendChild(button(esc(g), () => { tab = i; body.scrollTop = 0; redraw(); }, i === tab ? "on" : "")));
      const list = GDD.beasts.filter((b) => (b.id >= "B-337" ? "Bosses" : b.zone.split("(")[0].trim()) === groups[tab]);
      const grid = h("div", "beasts"); body.appendChild(grid);
      const info = h("p", "info", "Select an entry. Entries you have met are marked ●."); body.insertBefore(info, grid);
      for (const b of list) {
        const c = h("button", "beast" + (seen[b.id] ? " seen" : ""));
        c.appendChild(beastSprite(b.id));
        c.appendChild(h("span", "", `${seen[b.id] ? "● " : ""}${b.id}<br>${esc(b.name)}`));
        c.onclick = () => { info.innerHTML = `<b>${b.id} ${esc(b.name)}</b> · ${esc(b.cat)} · ${esc(b.tier)} · HP ${b.hp[0]}${b.hp[1] !== b.hp[0] ? "-" + b.hp[1] : ""}<br>${esc(b.does)}`; };
        grid.appendChild(c);
      }
    }, { key: "b", cls: "big" });
  }

  function journal() {
    panel("Journal", (body) => {
      const S = Game.S, m = Game.mission();
      body.appendChild(h("h3", "", "Current objective"));
      body.appendChild(h("p", "", esc(objective())));
      if (m) body.appendChild(h("p", "", `<b>Act ${S.act}, mission ${m.info.n}: ${esc(m.info.name)}</b><br>${esc(m.info.obj)}`));
      if (S.act >= 1) {
        body.appendChild(h("h3", "", "Completed"));
        const done = [];
        for (let a = 1; a <= Math.min(S.act, 7); a++) GDD.acts[a - 1].forEach((x, i) => { if (a < S.act || i < S.mission) done.push(`Act ${a}.${x.n} ${esc(x.name)}`); });
        body.appendChild(h("p", "cols", done.join("<br>") || "Nothing yet."));
      }
      body.appendChild(h("h3", "", `Achievements ${Object.keys(S.ach).length} / ${GDD.achievements.length}`));
      const g = h("div", "grid"); body.appendChild(g);
      GDD.achievements.forEach((a, i) => { const c = card("leg" + i, a.name, `${a.goal}. ${a.reward}`); if (!S.ach[a.name]) c.classList.add("locked"); g.appendChild(c); });
    }, { key: "l", cls: "big" });
  }

  function settings() {
    panel("Settings", (body) => {
      for (const [k, label] of [["music", "Music"], ["sfx", "Sound effects"]]) {
        const row = h("label", "slider", `<span>${label}</span><input type="range" min="0" max="100" value="${Math.round(Sound.vol[k] * 100)}">`);
        $("input", row).oninput = (e) => { Sound.init(); Sound.vol[k] = e.target.value / 100; Sound.setVolume(); storeVolume(); };
        body.appendChild(row);
      }
      body.appendChild(button("Toggle fullscreen", () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); }));
    });
  }
  function storeVolume() { try { localStorage.setItem("wrath_vol", JSON.stringify(Sound.vol)); } catch (e) { /* storage blocked */ } }
  try { Object.assign(Sound.vol, JSON.parse(localStorage.getItem("wrath_vol") || "{}")); } catch (e) { /* storage blocked */ }

  function controls() {
    panel("Controls", (body) => {
      const rows = [["WASD / arrows", "Move"], ["Mouse", "Aim"], ["Left click", "Attack / shoot"], ["F or right click", "Slash, takedown, deflect"], ["Space", "Dash"], ["Shift", "Sneak"], ["C", "Switch between walking and running"], ["E", "Talk, enter, use (hold to hack)"], ["Q", "Wrath (full red bar)"], ["R", "Reload"], ["1 2 3 4", "Blade, pistol, rifle, laser"], ["T", "Swap attachment"], ["X / Z", "Use / switch sin ability"], ["H G V", "Bandage, stim, medkit"], ["I K M B L", "Inventory, skills, map, bestiary, journal"], ["J", "Jack in (Null District)"], ["Esc", "Pause and save"]];
      body.appendChild(h("table", "", rows.map((r) => `<tr><th>${r[0]}</th><td>${r[1]}</td></tr>`).join("")));
      body.appendChild(h("p", "", "Healing terminals in medical buildings set your checkpoint. The game also saves when you take a road and finish a mission."));
    });
  }

  function pause() {
    push((d) => {
      d.el = h("div", "overlay");
      const p = h("div", "panel small", "<h2>Paused</h2>");
      const then = (fn) => () => close(fn);
      p.append(button("Resume", then(), "wide"), button("Save game", then(() => Game.save()), "wide"), button("Inventory", then(inventory), "wide"), button("Skills", then(skills), "wide"), button("World map", then(worldMap), "wide"), button("Journal", then(journal), "wide"), button("Bestiary", then(bestiary), "wide"), button("Controls", then(controls), "wide"), button("Settings", then(settings), "wide"), button("Save and quit to title", then(toTitle), "wide ghost"));
      d.el.appendChild(p);
      d.keys = { escape: () => close() };
    });
  }

  function gameover() {
    reset();
    push((d) => {
      d.el = h("div", "overlay blackout", "<h1>NEUTRALIZED</h1>");
      d.el.append(button("Get up (last checkpoint)", () => close(() => Game.respawn())), button("Title screen", () => close(toTitle), "ghost"));
    });
  }

  function credits(ending) {
    push((d) => {
      d.el = h("div", "overlay blackout", `<h1>ENDING: ${ending.toUpperCase()}</h1><p>${esc(SCENES["end_" + ending][1])}</p><p>WRATH // NEON LEDGER</p>`);
      d.el.append(button("Keep roaming the city", () => close()), button("Title screen", () => close(toTitle), "ghost"));
    });
  }

  // ---------- title ----------
  let titleEl = null;
  function toTitle() { reset(); Game.quit(); showTitle(); }
  function showTitle() {
    menuOpen = true; hudEl.style.display = "none"; bannerEl.className = ""; toasts.innerHTML = "";
    titleEl = h("div", "overlay title", `<img src="assets/cut/act3.png" alt=""><div class="menu"><h1>WRATH</h1><h3>NEON LEDGER</h3></div>`);
    const m = $(".menu", titleEl);
    const leave = () => { titleEl.remove(); titleEl = null; menuOpen = false; hudEl.style.display = ""; };
    m.append(
      button("New game", () => choice("Choose a difficulty", ["Story: gentler hits", "Normal", "Hard: tougher enemies", "Back"], (i) => { if (i < 3) { leave(); Game.startNewGame(["story", "normal", "hard"][i]); } }), "wide"),
      button("Continue", async () => { leave(); if (!(await Game.loadSave())) { showTitle(); say([["System", "No saved game was found."]]); } }, "wide"),
      button("Controls", controls, "wide"), button("Settings", settings, "wide"), button("Bestiary", bestiary, "wide"));
    root.prepend(titleEl);
  }

  // ---------- messages ----------
  function toast(text, achievement) {
    const t = h("div", "toast" + (achievement !== undefined ? " gold" : ""), (achievement !== undefined ? icon("leg" + achievement, 24) : "") + `<span>${esc(text)}</span>`);
    toasts.appendChild(t);
    while (toasts.children.length > 4) toasts.firstChild.remove();
    setTimeout(() => t.remove(), 3600);
  }
  let bannerT = 0;
  function banner(text) { bannerEl.textContent = text; bannerEl.className = "show"; clearTimeout(bannerT); bannerT = setTimeout(() => (bannerEl.className = ""), 2400); }
  let scrambleT = 0;
  function scramble(seconds) { scrambleEl.className = "show"; clearTimeout(scrambleT); scrambleT = setTimeout(() => (scrambleEl.className = ""), seconds * 1000); }

  // ---------- on-screen display ----------
  function objective() {
    const S = Game.S;
    if (S.act === 0) return ["Breakfast at home.", "Leave the flat and move 3 crates on the pier [E].", "Survive. Kill what comes."][S.pro] || "Head east.";
    if (S.act >= 8) return "The story is told. Roam freely.";
    const m = Game.mission(), zone = Game.missionZone();
    if (!m) return "Head east.";
    if (Game.map.id !== zone || Game.map.indoor) return `Go to ${ZONES[zone].name}${Game.map.indoor && Game.map.id === zone ? " (outside)" : ""}: ${m.info.name}`;
    return `${m.info.name}: ${m.info.obj}`;
  }

  let lastHud = "";
  function hud() {
    const S = Game.S, p = Game.player;
    if (!S || !p || Game.mode === "menu") return;
    const max = Game.maxHp(), w = S.weapon;
    const ammo = w === "blade" ? "∞" : w === "laser" ? (p.overheat ? "HOT" : `heat ${Math.round(p.heat)}%`) : p.reload > 0 ? "reloading" : `${S.mag[w]} / ${S.inv.ammo}`;
    const ab = S.abilities[S.ability % (S.abilities.length || 1)];
    let pips = "";
    for (let i = 0; i < Game.maxDash(); i++) pips += `<b class="${i < p.dash || p.wrathT > 0 ? "full" : ""}"></b>`;
    const html = `<div class="vitals"><div class="bar hp"><i style="width:${Math.max(0, (S.hp / max) * 100)}%"></i><span>HP ${Math.ceil(Math.max(0, S.hp))}/${max}</span></div>
      <div class="bar wr ${S.wrath >= 100 ? "ready" : ""}"><i style="width:${p.wrathT > 0 ? (p.wrathT / 8) * 100 : S.wrath}%"></i><span>${p.wrathT > 0 ? "WRATH" : S.wrath >= 100 ? "WRATH READY [Q]" : "WRATH"}</span></div>
      <div class="pips">${pips}</div><div class="gait">${S.walk ? "WALK" : "RUN"} [C]${S.legend.cloak && !S.off.cloak ? (p.cloakT > 0 ? " · HIDDEN" : p.cloakCd > 0 ? ` · SHROUD ${Math.ceil(p.cloakCd)}s` : " · SHROUD READY") : ""}</div></div>
      <div class="weapon">${icon(w, 32)}<div><b>${cap(w)}${S.on[w === "blade" ? "blade" : w === "laser" ? "laser" : "gun"] ? " +" + S.on[w === "blade" ? "blade" : w === "laser" ? "laser" : "gun"] : ""}</b><span>${ammo}</span></div>
      <div class="items">${icon("bandage", 24)}${S.inv.bandage}${icon("stim", 24)}${S.inv.stim}${icon("medkit", 24)}${S.inv.medkit}${icon("scrap", 24)}${S.scrap}${ab ? icon(ab, 24) + (p.abilityCd > 0 ? Math.ceil(p.abilityCd) : "X") : ""}</div></div>
      <div class="objective">${esc(objective())}</div>`;
    if (html !== lastHud) { hudEl.innerHTML = html; lastHud = html; }
  }

  // ---------- keys and layout ----------
  addEventListener("keydown", (e) => {
    if (!modal()) return;
    const k = e.key.toLowerCase();
    if (k !== "tab" && k !== "f5" && k !== "f12") e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat && cur && cur.keys[k]) cur.keys[k]();
  }, true);

  function fit() { const s = Math.min(innerWidth / 640, innerHeight / 360); $("#wrap").style.transform = `translate(-50%,-50%) scale(${s})`; }
  addEventListener("resize", fit); fit();
  addEventListener("pointerdown", () => Sound.init(), { once: false });

  Game.ready.then(() => { $("#loading").remove(); Game.start(); showTitle(); Sound.music("menu"); });

  return { modal, say, choice, scene, blackout, minigame, shop, inventory, skills, worldMap, bestiary, journal, pause, gameover, credits, toast, banner, scramble, hud };
})();
