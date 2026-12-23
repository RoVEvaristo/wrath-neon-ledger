// Hand-written content: NPC dialogue, mission rules, zones and scenes. Edit freely.

// [greeting, about their work or district, after their city is freed]
const TALK = {
  "Teresita 'Tessie' Alcaraz": ["Sit. You're bleeding on my floor and pretending you aren't.", "Bandages, stims, one good kit if you can pay. Rowen calls a clinic a 'non-essential drain'.", "First week nobody's drowned on my steps. I don't know what to do with my hands."],
  "Mateo Balingit": ["Low tide's when the city coughs up what it swallowed. I buy the coughs.", "Bring me relics from the sunken blocks. Scrap for seals, fair weight, no ledger.", "People are asking for their things back. I'm giving them. Terrible for business."],
  "Lorna Dizon": ["Don't lean on that hull, it's still curing.", "I patch skiffs the Bailiffs hole. A diving light keeps you alive longer than a gun down there.", "Built a boat for pleasure yesterday. Just for going out. Imagine."],
  "Efren Mercado": ["Those gates used to open twice a day, on time, without anyone's permission.", "Before Rowen, a gatekeeper was a neighbour. Then it became a form to fill.", "I heard the old gates groan this morning. Sounded like waking up."],
  "Clarissa Ocampo": ["Broth first. Questions after. You look like a man who skips both meals.", "No charge. A full stomach runs farther, and you'll be running.", "I put up a second pot. The line's long, and nobody's counting bowls."],
  "Ramonito 'Mon' Pangilinan": ["Tide turns quicker than a Bailiff's mood. Watch the water, not the sign.", "When the causeways flood, wait. Or be quick on your feet. I've seen both work.", "I light the lamp for boats now, not for patrols."],
  "Nelia Quinto": ["These letters were never delivered. I dry them one by one.", "Every family here wrote to someone who got 'transferred'. Somebody should read them.", "Three letters found their people. Three. I'll keep going."],
  "Dante Soriano": ["Keep your voice low past the east gantry.", "Bailiffs work nights. If you hear a harpoon reel, you're already too close.", "Mending nets for fish again. Fish don't carry batons."],
  "Braulio 'Bong' Calma": ["If it cuts, I can make it cut better.", "Armour-piercing, heated edges. Rain's plates are thick but steel has opinions.", "Forging pot handles this week. Best work I've ever done."],
  "Mirasol De Guzman": ["Show me the burns. All of them.", "Stims and liners. The ward heat will cook you if you stay out past your limit.", "Fewer burns. Same number of beds. Some people just sleep in them now."],
  "Kiko Enriquez": ["You with the union or with the owners? There isn't a third door.", "Morale's thin. Show the smiths you can finish something and they'll stand up.", "We voted on shift hours. Took nine hours to agree on eight. Democracy, pare."],
  "Tandang Gloria": ["Sit by the coals. History's cold.", "The first quota protest was twelve women and a soup pot. They deleted it. I didn't.", "I told the children the whole story today. No one came to arrest me."],
  "Nestor Hernandez": ["Iron for parts, parts for trouble.", "Bring scrap and I'll fit your gun with something the foreman never approved.", "Selling hinges. Doors that open from the inside are very popular."],
  "Paz Ilagan": ["Rice, egg, and a complaint about shift tax. All one price.", "They tax the steam off my pot. I wish I was joking.", "Second helpings are free until someone stops me."],
  "Rolando 'Rolly' Juarez": ["Viaduct's humming wrong. Hear that?", "Duck into the coolant alcoves when the vents blow. I chalked them for you.", "Fixed a train that brings food in instead of ingots out."],
  "Zenaida Ledesma": ["I never met you. Close the door.", "I copy the casualty logs at lunch. Real names, not 'unaccounted'.", "I read the names aloud at the gate. It took the whole morning."],
  "Tristan 'Triz' Mendoza": ["Your legs are slow. No offence to your legs.", "Tuned capacitors, better dash. Then go see if you can hold the rail line.", "Racing for fun now. Loser buys noodles."],
  "Bianca Navarro": ["Lenses, splitters, cryo cells. No refunds on eyebrows.", "Prism bounces, splitter spreads, cryo slows. Pick your problem.", "Sold a lens to a kid for a telescope. She wants to see past the smog."],
  "Jeric Ong": ["Electric burns, again? This city plugs people in like appliances.", "Good kits, high price. Evare taxes my defibrillator.", "Power's free, so the clinic's lights stay on through a whole surgery."],
  "Hanna Pascual": ["Information has a meter, and it's running.", "Blackout schedules and toll codes. Move when the block goes dark.", "Free grid. I had to find honest work. It's dreadful."],
  "Cedric Que": ["Insert coin. Or insert gossip.", "Evare bets against his own blackouts. That's why the house always wins.", "The high score table has real names again."],
  "Vanessa Reyes": ["You're live. Kidding. Probably.", "Pirate synth all night. When the song stutters, the drones are close.", "Broadcasting from the roof with no jammers. Listen to that signal!"],
  "Lester Santos": ["Going up? Company says twelve floors. I know thirty.", "There's a service ladder behind the west shaft. Nobody guards what they forgot.", "Everyone rides now. Even the cleaners go to the top."],
  "Mylene Tan": ["Whatever it is, I've seen worse, and I'll pay less.", "Keycards and drone cores. Don't tell me where you got them.", "Pawning is down. People are keeping their wedding rings."],
  "Dr. Amara Bautista": ["Don't touch the blue one. It touches back.", "Herbal stims and detox. Curator breeds his spores to make people agreeable.", "The plants are growing crooked. They've never looked healthier."],
  "Felix Corpuz": ["A seed is a promise nobody can tax until it sprouts.", "Bring me news and I'll trade you bulbs that glow in the dark.", "I gave away the whole vault. Every family got a handful."],
  "Isabela 'Isa' David": ["The water tells the vines when to move.", "Some walls of vine open at dawn and close at dusk. Wait, don't hack.", "I turned the sprinklers on the lower terraces. They'd never had rain."],
  "Gideon Flores": ["Jocelyn gave me this map. Are you... you're him.", "She marked every unpruned niche. Forty-one people are alive because of her margins.", "They came out into the light. One of them asked me to thank her. So I'm thanking you."],
  "Soraia Garcia": ["Stand still, my kiln is temperamental.", "Scope glass and prisms. A clear lens shows you the glint before the shot.", "Making windows for houses. Ordinary, clear, lovely windows."],
  "Toby Hidalgo": ["I'm not a kid. I'm a courier. A small one.", "I carry notes between the greenhouses. Guards never look down.", "No more secret notes. I still run, though. I like it."],
  "Corazon Ignacio": ["Smell that? No? Good. That's the oil working.", "Dab it on and the hounds lose you. Cheaper than dying.", "Selling cooking herbs again. Basil, not camouflage."],
  "Vicente 'Vince' Lim": ["I planted that tree. It doesn't remember me either.", "The Monster's name was Justine. She hummed while she watered. Be gentle if you can.", "She came by. Sat under the tree. Didn't say much. Didn't need to."],
  "Priya Nair": ["Don't jack in with a shaky pulse.", "Deck upgrades and sync stabilisers. Press J to see what the feed hides.", "Fewer people need stabilising when nobody's editing them."],
  "Omar Farooq": ["Looking for a memory, or looking to lose one?", "I trade shards for parts. I never sell anyone their own childhood twice.", "Giving them back for free. Vesper would hate that. Lovely."],
  "Keiko Takahashi": ["Follow my finger. Good. What's your wife's name?", "Neural feedback takes names first. Keep a kit on you.", "People wake up knowing who they are. My favourite symptom."],
  "Suresh Patel": ["Broken is just unsorted.", "Relay parts and mimic cores. The mimics wear faces but they can't solder.", "I rebuilt a mast. Real messages only."],
  "Nadia Benali": ["Static, static, lie, static, truth. There.", "I filter decoy pings for Joshi. If the fog says your name, don't answer.", "The band's so quiet I can hear someone singing forty klicks out."],
  "Tariq Mansour": ["My map's wrong. The fog moved again.", "Follow the broken masts and keep them on your left.", "The fog holds still now. I can finally finish a map."],
  "Meera Krishnan": ["Whisper, please. The names are sleeping.", "Erased scouts leave gaps in the rolls. I fit the names back in.", "Every gap is filled. I've started a shelf for new births."],
  "Devon Brooks": ["Tick, tock, cracked plate. Hand it over.", "I mend armour and true your scope. Time is the only thing I can't patch.", "Someone brought me an actual watch. I nearly wept."],
  "Lady Evelyn Vance": ["Darling, you cannot walk the terrace dressed like a consequence.", "A gala coat and a forged bearing. Walk, never run, and they'll see one of their own.", "I'm cutting work clothes. Good ones. It's surprisingly difficult."],
  "Julian Mercer": ["My patients don't bleed. Officially.", "Clean-room stims, premium kits. Discretion is included in the price.", "The wing's open to the lower spire. The marble gets muddy. Good."],
  "Camille Laurent": ["A pinot with your treason, monsieur?", "They talk after the third glass. Kyler sleeps beside his Ledger.", "Pouring for anyone now. The porters have excellent taste."],
  "Arthur Sterling": ["You're late. Everyone below is taught to be.", "Old watches for new passes. Time and forgery are both about small gears.", "I set the tower clock to the real hour. It had been fast for years."],
  "Beatrice Chen": ["Admire the painting. Longer. Now look behind it.", "Service corridors run behind half the frames in Marble Hall.", "I hung the families' photographs in the main gallery."],
  "Dominic Hayes": ["Pass? Hm. Your pass is very... new.", "Sniper coverage has a blind side by the north planters. You didn't hear it.", "I open doors for people because I like to, now."],
  "Simone Moreau": ["One key is flat. One key in this whole city is allowed to be.", "I tune for the Choir and hide couriers under the lid. Play on.", "Someone played loudly, badly, joyfully. I didn't correct them."],
  "Victor Albright": ["I audited the Ledger once. Once.", "The flaw is the first line: it assumes people owe for being alive.", "New first line: nobody is a number. I wrote it in ink."]
};

// which shop each NPC runs, by keywords in their role
const SHOP = [
  [/medic|nurse|doc|physician|healer|soup|cook|herb/i, ["bandage", "stim", "medkit"]],
  [/smith|scrap dealer|salvage merchant|pawn|memory merchant|hardware/i, ["ammo", "silencer", "blast", "shock", "heat", "armor_light", "armor_medium", "armor_heavy", "repair"]],
  [/tech merchant|glassblower|deck/i, ["ammo", "scope", "split", "prism", "cryo"]],
  [/boatwright|tuner|broker|watchmaker|seed/i, ["ammo", "bounce", "hook", "scope", "repair"]],
  [/tailor/i, ["disguise", "armor_medium", "repair"]]
];
const PRICE = { bandage: 12, stim: 30, medkit: 90, ammo: 20, silencer: 120, blast: 180, shock: 140, heat: 170, scope: 130, split: 200, prism: 170, cryo: 180, bounce: 160, hook: 150, armor_light: 100, armor_medium: 220, armor_heavy: 380, repair: 45, disguise: 150 };

// zones: theme = art set, grid = place on the world map, open = acts that must be finished
const ZONES = {
  docks:     { name: "The Docks", theme: "docks", grid: [0, 2], city: "The Undertow", open: 0, music: "docks" },
  barnacle:  { name: "Barnacle Causeway", theme: "barnacle", grid: [1, 2], corridor: "Barnacle Causeway", open: 0, music: "causeway", assassin: "B-346" },
  undertow:  { name: "The Undertow", theme: "undertow", grid: [2, 2], city: "The Undertow", act: 1, open: 0, music: "undertow" },
  soot:      { name: "Soot Viaduct", theme: "soot", grid: [2, 3], corridor: "Soot Viaduct", open: 1, music: "causeway", assassin: "B-347" },
  cinder:    { name: "Cinder Ward", theme: "cinder", grid: [2, 4], city: "Cinder Ward", act: 2, open: 1, music: "cinder" },
  arc:       { name: "Arc-Pylon Ridge", theme: "arc", grid: [3, 4], corridor: "Arc-Pylon Ridge", open: 2, music: "causeway", assassin: "B-348" },
  voltspire: { name: "Voltspire", theme: "voltspire", grid: [4, 4], city: "Voltspire", act: 3, open: 2, music: "voltspire" },
  spore:     { name: "Spore Aqueduct", theme: "spore", grid: [4, 3], corridor: "Spore Aqueduct", open: 3, music: "causeway", assassin: "B-349" },
  verdance:  { name: "Verdance", theme: "verdance", grid: [4, 2], city: "Verdance", act: 4, open: 3, music: "verdance" },
  dead:      { name: "Dead-Signal Causeway", theme: "dead", grid: [5, 2], corridor: "Dead-Signal Causeway", open: 4, music: "causeway", assassin: "B-350" },
  null:      { name: "Null District", theme: "null", grid: [6, 2], city: "Null District", act: 5, open: 4, music: "null" },
  gilded:    { name: "Gilded Switchbacks", theme: "gilded", grid: [6, 1], corridor: "Gilded", open: 5, music: "causeway", assassin: "B-351" },
  gullet:    { name: "Smuggler's Gullet", theme: "gilded", grid: [7, 2], corridor: "Gilded", open: 5, spared: true, music: "causeway" },
  halcyon:   { name: "Halcyon Heights", theme: "halcyon", grid: [7, 1], city: "Halcyon Heights", act: 7, open: 6, music: "halcyon" }
};
// roads between zones: [from, side, to, side]
const ROADS = [
  ["docks", "E", "barnacle", "W"], ["barnacle", "E", "undertow", "W"], ["undertow", "S", "soot", "N"], ["soot", "S", "cinder", "N"],
  ["cinder", "E", "arc", "W"], ["arc", "E", "voltspire", "W"], ["voltspire", "N", "spore", "S"], ["spore", "N", "verdance", "S"],
  ["verdance", "E", "dead", "W"], ["dead", "E", "null", "W"], ["null", "N", "gilded", "S"], ["gilded", "E", "halcyon", "W"],
  ["null", "E", "gullet", "W"], ["gullet", "N", "halcyon", "S"]
];
const ACT_ZONE = [null, "undertow", "cinder", "voltspire", "verdance", "null", "gilded", "halcyon"];

/* Missions, one per row in the document's order.
   g=get items, u=use objects, k=clear enemies, e=escort, h=hold out, b=boss, r=race, m=timing activity,
   c=choice, t=reach the marker, x=Act 5 bisection, f=final verdict.
   n=count, i=item icon, boss=bestiary id, s=seconds */
const PLAY = [
  [],
  [{t:"g",n:1,i:"seal"},{t:"u",n:1,i:"relay"},{t:"u",n:2,i:"valve"},{t:"g",n:3,i:"crate"},{t:"m",n:3,i:"drive",what:"SALVAGE DIVE"},{t:"e",n:3},{t:"u",n:3,i:"drive",boss:"B-352"},{t:"u",n:3,i:"crate"},{t:"b",boss:"B-337"},{t:"c",i:"valve",q:"Vent the floodwater?",o:[["Keep the lower blocks dry","dry"],["Vent it to stall Stephen T.","vent"]]}],
  [{t:"u",n:2,i:"breaker"},{t:"m",n:4,i:"core",what:"UNION ANVIL FORGE"},{t:"g",n:1,i:"note"},{t:"u",n:3,i:"valve"},{t:"h",s:75},{t:"u",n:3,i:"crate",boss:"B-353"},{t:"e",n:1},{t:"u",n:2,i:"breaker"},{t:"b",boss:"B-338"},{t:"t"}],
  [{t:"u",n:3,i:"relay"},{t:"r",n:8,s:45},{t:"u",n:1,i:"medkit"},{t:"u",n:4,i:"relay"},{t:"u",n:2,i:"core",boss:"B-354"},{t:"g",n:3,i:"note"},{t:"u",n:3,i:"breaker"},{t:"m",n:3,i:"core",what:"DARK MARKET BARTER"},{t:"b",boss:"B-339"},{t:"u",n:1,i:"breaker"}],
  [{t:"g",n:5,i:"note",notes:true},{t:"m",n:4,i:"relic",what:"SPORE BREEDING"},{t:"e",n:4},{t:"u",n:4,i:"core",boss:"B-355"},{t:"g",n:4,i:"crate"},{t:"u",n:3,i:"breaker"},{t:"t",k:true},{t:"b",boss:"B-345"},{t:"b",boss:"B-340"},{t:"t"}],
  [{t:"u",n:3,i:"relay"},{t:"m",n:3,i:"drive",what:"DOCK FOOTAGE REPLAY"},{t:"k",boss:"B-356"},{t:"m",n:5,i:"note",what:"THE ARCHITECT'S DRAFT"},{t:"u",n:4,i:"core"},{t:"g",n:1,i:"drive"},{t:"c",i:"relay",q:"Where does the power go?",o:[["Muhammad's purge","purge"],["Wrath's limiter","limiter"],["Decoy shields","decoy"]]},{t:"c",i:"key",q:"Which way in?",o:[["Mirror Vault","vault"],["Server Spine","spine"],["Echo Conduit","echo"]]},{t:"c",i:"core",q:"The final stand.",o:[["Hold the core","hold"],["Overdrive Wrath","overdrive"],["Stall the broadcast","stall"]]},{t:"x",boss:"B-341"}],
  [{t:"u",n:3,i:"relay"},{t:"u",n:1,i:"breaker"},{t:"g",n:3,i:"crate"},{t:"g",n:1,i:"key",quiet:true},{t:"b",boss:"B-344"},{t:"c",i:"key",q:"Captain Jafouy kneels on the causeway.",o:[["Spare him","spare"],["Execute him","kill"]]},{t:"h",s:60},{t:"k"},{t:"u",n:1,i:"breaker"},{t:"t"}],
  [{t:"g",n:1,i:"key"},{t:"u",n:4,i:"relay"},{t:"e",n:3},{t:"u",n:3,i:"drive"},{t:"b",boss:"B-343"},{t:"u",n:2,i:"breaker"},{t:"g",n:3,i:"note"},{t:"m",n:4,i:"note",what:"RESIST THE OFFER"},{t:"b",boss:"B-342"},{t:"f"}]
];

// cutscene captions
const SCENES = {
  breakfast: ["NARRATOR", "Breakfast in the flat by the pier. Four plates. The harbor clock is already running."],
  quota: ["SYSTEM", "DAILY QUOTA: SHORT. STATUS: NEUTRALIZATION ORDERED."],
  home: ["NARRATOR", "The door is open. There is nothing left in the flat to hear."],
  inherit: ["NARRATOR", "A dying man in a suit. Lakay knows a higher-up when he sees one, and hits him. The fire goes into his fist."],
  act1: ["ACT 1: LOW TIDE", "The Undertow drowns on schedule. Warden Rowen calls it a maintenance delay."],
  act2: ["ACT 2: SLAG & SOLIDARITY", "Cinder Ward burns people as readily as ore. Tonight the hammers stop."],
  act3: ["ACT 3: STATIC & TOLL", "In Voltspire every bulb has a meter, and Archon Evare holds the key."],
  act4: ["ACT 4: THORNS & GLASS", "Verdance is beautiful. That is the first thing wrong with it."],
  notes: ["NARRATOR", "Jocelyn's handwriting in the margins. Names, meals, safe doors. All this time, while he worked."],
  monster: ["NARRATOR", "Something in the sub-vault was once a woman who hummed while she watered."],
  freed: ["THE MONSTER (JUSTINE)", "You... didn't finish it."],
  act5: ["ACT 5: ECHOES IN THE WIRE", "Null District sells you your own past, edited."],
  bisect: ["VESPER ROV", "Every door still leads to my blade."],
  christene: ["NARRATOR", "A bandit's hideout. Stitches. A stranger who would not let him die."],
  act6: ["ACT 6: COLLAR & CAUSEWAY", "Weeks later. Lakay walks again, and the road climbs toward Halcyon."],
  jafouy: ["NARRATOR", "The man from his doorway kneels on the stone. Behind him, a girl wearing a quota collar."],
  act7: ["ACT 7: THE CROWN LEDGER", "White and gold. No ash is permitted to be seen here."],
  offer: ["SOVEREIGN KYLER", "Sign. One stroke and your family breathes again in lossless gold."],
  end_home: ["ENDING: HOME", "He gives up the fire. Jafouy's daughter and the hidden families walk free. One last recording from Jocelyn plays, and he sets the table for four one more time."],
  end_dawn: ["ENDING: DAWN", "The Crown Ledger is gone. The cities are free and must rebuild. Lakay walks home."],
  end_ash: ["ENDING: ASH", "He takes the ledger instead of breaking it. The dictatorship wears a new mask."]
};

// Nightshroud is harder to earn and weaker than first built
Object.assign(GDD.achievements.find((a) => a.name === "Ghost"), { goal: "Clear 3 infiltration missions in a row unseen", reward: "Nightshroud armor: 3s of invisibility when you crouch, then 15s to recharge" });

const LEGEND_PERK = ["cloak", "locals", "pierce", "mirror", "calm", "revive", "still", "endless", "echo", "regen", "trinity", "silentdash", "lullaby", "copy", "skeleton", "reveal", "freeze", "rewind", "verdict", "onefree", "laststand", "fathers"];
if (typeof module !== "undefined") module.exports = { TALK, SHOP, PRICE, ZONES, ROADS, ACT_ZONE, PLAY, SCENES, LEGEND_PERK };
