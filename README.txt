WRATH // NEON LEDGER

HOW TO PLAY (pick one)
  1. Easiest: unzip, then double-click index.html. Saves are kept in your browser.
  2. PHP:  put the folder in XAMPP's htdocs and open it, or run   php -S localhost:8000   inside the folder.
  3. Java (11 or newer): inside the folder run   java java/GameServer.java   then open http://localhost:8080
     Add the word  lan  to the end to reach it from a phone on the same Wi-Fi.
  The game needs a keyboard and mouse. It has no touch controls.

CONTROLS
  WASD move, mouse aim, left click attack, F or right click slash/takedown/deflect,
  Space dash, Shift sneak, C walk/run, E talk/enter/use (hold to hack), Q Wrath, R reload,
  1-4 weapons, T attachment, X ability, Z switch ability, H bandage, G stim, V medkit,
  I inventory, K skills, M map, B bestiary, L journal, J jack in (Null District), Esc pause.

FIRST STEPS
  Leave Lakay's Flat, carry 3 crates on the pier, survive what follows, then take the east road.
  The yellow arrow points to your objective.

FILES
  js/data.js     story, bestiary and NPCs, taken from your design document
  js/content.js  NPC dialogue (new), mission rules, zones, roads, shop prices - safe to edit
  js/game.js     combat, AI, missions      js/world.js  maps
  js/ui.js       menus and dialogue        js/audio.js  music and sound
  assets/        all sprites, effects and cutscenes
  api/, saves/   PHP save and load
