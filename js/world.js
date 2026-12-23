// Builds every city, corridor and building interior from fixed seeds, so maps never change between visits.
const World = (() => {
  const TILE = 32;
  const cache = {};
  function rng(seed) {
    let a = 2166136261;
    for (const ch of seed) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const SOLID = { dumpster: [44, 20], barrel: [20, 14], crates: [44, 24], vending: [32, 18], stall: [54, 20], holo: [20, 10], pole: [8, 6], lamp: [8, 6], tree: [18, 12], rock: [44, 22], special: [26, 16], counter: [60, 24], bed: [44, 34], shelf: [48, 18], table: [44, 16], terminal: [30, 14], chest: [32, 16], barrier: [60, 18] };
  const overlap = (a, b, pad = 0) => a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;

  function addProp(map, type, x, y, extra) {
    const p = Object.assign({ type, x, y }, extra);
    map.props.push(p);
    const s = SOLID[type];
    if (s) map.solids.push({ x: x - s[0] / 2, y: y - s[1], w: s[0], h: s[1], prop: p });
    return p;
  }
  const exitsOf = (id) => {
    const out = [];
    for (const [a, sa, b, sb] of ROADS) {
      if (a === id) out.push({ side: sa, to: b, toSide: sb });
      if (b === id) out.push({ side: sb, to: a, toSide: sa });
    }
    return out;
  };
  function exitRect(map, side) {
    const { w, h } = map, cx = w / 2, cy = h / 2;
    if (side === "W") return { x: 0, y: cy - 64, w: 40, h: 128 };
    if (side === "E") return { x: w - 40, y: cy - 64, w: 40, h: 128 };
    if (side === "N") return { x: cx - 64, y: 0, w: 128, h: 40 };
    return { x: cx - 64, y: h - 40, w: 128, h: 40 };
  }
  // where you appear after coming in from a side
  function arrival(map, side) {
    const r = exitRect(map, side);
    return { x: side === "W" ? 90 : side === "E" ? map.w - 90 : r.x + r.w / 2, y: side === "N" ? 100 : side === "S" ? map.h - 80 : r.y + r.h / 2 };
  }

  function city(id) {
    const z = ZONES[id], R = rng(id), map = { id, theme: z.theme, w: 2048, h: 1600, solids: [], props: [], buildings: [], roads: [], cables: [], exits: [], open: [], indoor: false };
    const cx = map.w / 2, cy = map.h / 2;
    map.roads.push({ x: 0, y: cy - 64, w: map.w, h: 128 }, { x: cx - 64, y: 0, w: 128, h: map.h });
    for (const e of exitsOf(id)) map.exits.push(Object.assign({ rect: exitRect(map, e.side) }, e));

    // lots: three rows above and below the main road, four lots either side of the cross street
    const lots = [];
    const xs = [40, 270, 500, 730, 1120, 1350, 1580, 1810], ys = [60, 320, 500 + 20, 940, 1200];
    for (const y of [70, 410, 950, 1290]) for (const x of xs) lots.push({ x, y });
    for (let i = lots.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [lots[i], lots[j]] = [lots[j], lots[i]]; }

    const npcs = id === "docks" ? [] : GDD.npcs.filter((n) => n.city === z.city);
    const houses = [];
    if (id === "docks") {
      houses.push({ name: "Lakay's Flat", kind: "home" }, { name: "Quota Office", kind: "quota" }, { name: "Dock Med-Bay", kind: "medical" }, { name: "Pier Arms Stall", kind: "arms" });
      while (houses.length < 14) houses.push({ name: ["Bunkhouse", "Net Loft", "Fish Hall", "Cold Store", "Union Room", "Noodle Bar", "Tenement", "Boat Shed", "Watch Post", "Pawn Counter"][houses.length - 4], kind: "house" });
    } else {
      npcs.forEach((n) => houses.push({ name: n.place, npc: n, kind: /medic|nurse|doc|physician|healer/i.test(n.role) ? "medical" : "shop" }));
      const extra = ["Tenement Block", "Back-Alley Flat", "Storage Unit", "Ration Office", "Boarding House", "Parts Locker", "Guard Post", "Old Workshop", "Corner Store", "Laundry", "Stairwell Homes", "Pump Room", "Night Canteen", "Records Room"];
      extra.forEach((n) => houses.push({ name: n, kind: "house" }));
    }
    // signature activity building
    if (z.act) houses.push({ name: ["", "Dive Dock", "Union Forge", "Rail Pit Gate", "Breeding House", "Replay Booth", "", "Gala Bluff Room"][z.act] || "Activity Hall", kind: "activity" });

    houses.slice(0, lots.length).forEach((h, i) => {
      const lot = lots[i], variant = Math.floor(R() * 6);
      const spr = ATLAS.env[`${z.theme}/b${variant}`];
      const bw = spr[2], bh = spr[3];
      const x = lot.x + Math.floor((210 - bw) / 2) , y = lot.y + 250 - bh - 20;
      const b = Object.assign({ x, y, w: bw, h: bh, variant, door: { x: x + bw / 2, y: y + bh + 6 }, key: `${id}:${i}` }, h);
      map.buildings.push(b);
      map.solids.push({ x: x + 2, y: y + 70, w: bw - 4, h: bh - 70 });
    });
    // poles and cables along both roads
    for (const side of [cy - 74, cy + 92]) {
      let prev = null;
      for (let x = 90; x < map.w; x += 230) {
        if (Math.abs(x - cx) < 100) { continue; }
        addProp(map, "pole", x, side);
        if (prev) map.cables.push({ x1: prev, y1: side - 76, x2: x, y2: side - 76, sag: 18 + R() * 16 });
        if (R() < 0.35) map.cables.push({ x1: x, y1: side - 74, x2: x + 14 + R() * 20, y2: side - 18, sag: 6, loose: true });
        prev = x;
      }
    }
    for (let y = 130; y < map.h - 60; y += 260) if (Math.abs(y - cy) > 140) {
      addProp(map, "pole", cx - 80, y); addProp(map, "pole", cx + 80, y + 40);
      map.cables.push({ x1: cx - 80, y1: y - 76, x2: cx + 80, y2: y - 36, sag: 26 });
    }
    decorate(map, R, id === "halcyon"
      ? { holo: 16, lamp: 30, tree: 34, special: 8, vending: 6, stall: 8, barrier: 4 }
      : { garbage: 70, debris: 60, dumpster: 16, barrel: 26, crates: 22, vending: 14, holo: 12, lamp: 26, stall: 10, special: 9, tree: id === "verdance" ? 45 : 6, rock: 4 });
    return map;
  }

  function corridor(id) {
    const z = ZONES[id], R = rng(id), ex = exitsOf(id);
    const vertical = ex.every((e) => e.side === "N" || e.side === "S");
    const map = { id, theme: z.theme, w: vertical ? 960 : 2880, h: vertical ? 2400 : 800, solids: [], props: [], buildings: [], roads: [], cables: [], exits: [], indoor: false };
    const cx = map.w / 2, cy = map.h / 2;
    for (const e of ex) {
      map.exits.push(Object.assign({ rect: exitRect(map, e.side) }, e));
      // road arm from the centre to each exit, so bends stay connected
      if (e.side === "N") map.roads.push({ x: cx - 80, y: 0, w: 160, h: cy + 80 });
      if (e.side === "S") map.roads.push({ x: cx - 80, y: cy - 80, w: 160, h: cy + 80 });
      if (e.side === "W") map.roads.push({ x: 0, y: cy - 80, w: cx + 80, h: 160 });
      if (e.side === "E") map.roads.push({ x: cx - 80, y: cy - 80, w: cx + 80, h: 160 });
    }
    // shelter, field clinic and lookout beside the road
    const spots = vertical ? [[90, 500], [690, 1000], [90, 1700]] : [[500, 40], [1500, 500], [2300, 40]];
    const names = [["Field Clinic", "medical"], ["Roadside Shelter", "house"], ["Watch Hut", "house"]];
    spots.forEach(([x, y], i) => {
      const spr = ATLAS.env[`${z.theme}/b${(i * 2) % 6}`];
      const b = { x, y, w: spr[2], h: spr[3], variant: (i * 2) % 6, name: names[i][0], kind: names[i][1], key: `${id}:${i}`, door: { x: x + spr[2] / 2, y: y + spr[3] + 6 } };
      if (map.roads.some((r) => overlap(r, { x, y: y + 70, w: b.w, h: b.h - 50 }))) return;
      map.buildings.push(b);
      map.solids.push({ x: x + 2, y: y + 70, w: b.w - 4, h: b.h - 70 });
    });
    for (let i = 130; i < (vertical ? map.h : map.w) - 100; i += 240) {
      const x = vertical ? cx - 96 : i, y = vertical ? i : cy - 90;
      addProp(map, "pole", x, y);
      if (i > 130) map.cables.push(vertical ? { x1: x, y1: y - 316, x2: x, y2: y - 76, sag: 8 } : { x1: x - 240, y1: y - 76, x2: x, y2: y - 76, sag: 22 });
    }
    decorate(map, R, { rock: 40, tree: id === "dead" || id === "spore" ? 45 : 26, debris: 45, garbage: 16, barrel: 14, crates: 12, barrier: 10, special: 8, lamp: 8 });
    return map;
  }

  function decorate(map, R, counts) {
    for (const [type, n] of Object.entries(counts)) {
      let placed = 0, tries = 0;
      while (placed < n && tries++ < n * 40) {
        const x = 60 + Math.floor(R() * (map.w - 120)), y = 80 + Math.floor(R() * (map.h - 140));
        const flat = type === "garbage" || type === "debris";
        const box = { x: x - 30, y: y - 30, w: 60, h: 36 };
        if (!flat && map.roads.some((r) => overlap(box, r, 8))) continue;
        if (map.buildings.some((b) => overlap(box, { x: b.x, y: b.y + 40, w: b.w, h: b.h - 10 }, 6))) continue;
        if (map.buildings.some((b) => Math.abs(b.door.x - x) < 50 && y - b.door.y > -20 && y - b.door.y < 60)) continue;
        if (!flat && map.solids.some((s) => overlap(box, s, 16))) continue;
        addProp(map, type, x, y);
        placed++;
      }
    }
  }

  function interior(zoneId, b) {
    const R = rng(b.key), map = { id: zoneId, theme: ZONES[zoneId].theme, w: 640, h: 360, solids: [], props: [], buildings: [], roads: [], cables: [], exits: [], indoor: true, building: b };
    map.solids.push({ x: 0, y: 0, w: 640, h: 96 }, { x: 0, y: 0, w: 40, h: 360 }, { x: 600, y: 0, w: 40, h: 360 }, { x: 0, y: 344, w: 288, h: 16 }, { x: 352, y: 344, w: 288, h: 16 });
    const add = (t, x, y, e) => addProp(map, t, x, y, e);
    add("shelf", 90, 116); add("shelf", 150, 116);
    if (b.kind === "medical") { add("bed", 500, 180); add("bed", 560, 180); add("terminal", 440, 122, { heal: true }); add("counter", 310, 180); }
    else if (b.kind === "shop" || b.kind === "arms") { add("counter", 290, 180); add("counter", 350, 180); add("crates", 520, 160); add("barrel", 560, 250); }
    else if (b.kind === "home") { add("table", 320, 220); add("bed", 90, 260); add("bed", 550, 140); add("chest", 560, 300); }
    else if (b.kind === "quota") { add("counter", 320, 170); add("terminal", 500, 130); add("crates", 100, 280); }
    else if (b.kind === "activity") { add("terminal", 320, 150, { activity: true }); add("holo", 200, 180); add("holo", 440, 180); }
    else { add(R() < 0.5 ? "table" : "bed", 180 + R() * 80, 220); add("terminal", 480, 124, { lore: true }); if (R() < 0.6) add("vending", 560, 160); add("chest", 90 + R() * 440, 290); }
    if (b.kind !== "home") add("shelf", 560, 116);
    for (let i = 0; i < 3; i++) add("debris", 80 + R() * 480, 140 + R() * 170);
    return map;
  }

  function get(id) {
    if (!cache[id]) cache[id] = ZONES[id].city ? city(id) : corridor(id);
    return cache[id];
  }
  return { TILE, get, interior, arrival, rng, overlap, exitsOf };
})();
