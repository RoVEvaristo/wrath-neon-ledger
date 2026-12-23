// Synth music and sound effects made in the browser (no audio files).
const Sound = (() => {
  let ac = null, master, musicGain, sfxGain, noiseBuf, timer = null, theme = "", step = 0, next = 0;
  const vol = { music: 0.45, sfx: 0.7 };
  const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
  // tempo, bass notes, melody (0 = rest), lead wave, drums
  const THEMES = {
    menu:     { bpm: 84,  bass: [33, 33, 29, 31], mel: [69,0,72,0,76,0,74,72, 69,0,0,0,67,0,0,0], wave: "triangle", drum: "" },
    docks:    { bpm: 90,  bass: [33, 33, 36, 31], mel: [64,0,67,69,0,0,67,0, 64,0,62,0,0,0,0,0], wave: "sawtooth", drum: "k...s...k.k.s..." },
    undertow: { bpm: 72,  bass: [38, 34, 31, 33], mel: [69,0,0,72,74,0,72,0, 69,67,0,0,65,0,0,0], wave: "sawtooth", drum: "h.h.h.h.h.h.h.h." },
    cinder:   { bpm: 100, bass: [28, 28, 31, 26], mel: [52,0,0,0,55,0,0,0, 52,0,50,0,0,0,0,0], wave: "square", drum: "k.kks.k.k.kks.ss" },
    voltspire:{ bpm: 140, bass: [33, 33, 36, 38], mel: [69,72,76,72,81,76,72,69, 67,71,74,71,79,74,71,67], wave: "square", drum: "k.h.k.h.k.h.k.hh" },
    verdance: { bpm: 76,  bass: [36, 41, 33, 43], mel: [84,0,88,0,91,0,0,86, 0,0,84,0,79,0,0,0], wave: "sine", drum: "" },
    null:     { bpm: 96,  bass: [30, 30, 27, 32], mel: [66,0,73,66,0,0,72,0, 66,0,0,78,0,61,0,0], wave: "square", drum: "k..h..s..k.h.s.h" },
    halcyon:  { bpm: 66,  bass: [36, 43, 45, 41], mel: [72,76,79,0,84,0,79,0, 74,77,81,0,77,0,0,0], wave: "triangle", drum: "" },
    causeway: { bpm: 112, bass: [31, 31, 34, 29], mel: [62,0,0,65,0,0,67,0, 62,0,0,0,60,0,0,0], wave: "sawtooth", drum: "k..k..s.k..k..s." },
    boss:     { bpm: 156, bass: [28, 29, 28, 34], mel: [64,64,0,65,64,0,71,70, 64,64,0,65,76,0,71,0], wave: "sawtooth", drum: "k.hsk.hsk.hsksss" }
  };
  function init() {
    if (ac) { ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.connect(ac.destination);
    musicGain = ac.createGain(); musicGain.connect(master);
    sfxGain = ac.createGain(); sfxGain.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    setVolume();
    timer = setInterval(schedule, 60);
  }
  function setVolume(m, s) {
    if (m !== undefined) vol.music = m;
    if (s !== undefined) vol.sfx = s;
    if (ac) { musicGain.gain.value = vol.music * 0.35; sfxGain.gain.value = vol.sfx * 0.5; }
  }
  function tone(out, t, freq, dur, wave, gain, slide) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = wave; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur);
  }
  function noise(out, t, dur, gain, freq) {
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    s.buffer = noiseBuf; f.type = "lowpass"; f.frequency.value = freq;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur);
  }
  function schedule() {
    const th = THEMES[theme];
    if (!th || !ac) return;
    const len = 60 / th.bpm / 4;
    if (next < ac.currentTime) next = ac.currentTime + 0.05;
    while (next < ac.currentTime + 0.25) {
      const s = step % 16, bar = Math.floor(step / 16) % 4;
      if (s % 4 === 0) tone(musicGain, next, hz(th.bass[bar]), len * 3.6, "triangle", 0.7);
      const m = th.mel[(step % th.mel.length)];
      if (m) tone(musicGain, next, hz(m + (bar === 2 ? 3 : 0)), len * 2.4, th.wave, 0.13);
      const d = th.drum[s];
      if (d === "k") tone(musicGain, next, 120, 0.12, "sine", 0.8, 40);
      if (d === "s") noise(musicGain, next, 0.11, 0.4, 3500);
      if (d === "h") noise(musicGain, next, 0.04, 0.15, 9000);
      next += len; step++;
    }
  }
  function music(name) { if (name !== theme) { theme = name; step = 0; } }
  const FX = {
    pistol: (t) => { noise(sfxGain, t, 0.12, 0.8, 2500); tone(sfxGain, t, 220, 0.1, "square", 0.4, 60); },
    silent: (t) => noise(sfxGain, t, 0.06, 0.3, 900),
    rifle: (t) => { noise(sfxGain, t, 0.08, 0.6, 3500); tone(sfxGain, t, 160, 0.07, "sawtooth", 0.3, 50); },
    laser: (t) => tone(sfxGain, t, 1400, 0.18, "sawtooth", 0.3, 180),
    slash: (t) => noise(sfxGain, t, 0.14, 0.5, 6000),
    deflect: (t) => tone(sfxGain, t, 2200, 0.2, "square", 0.25, 1600),
    dash: (t) => tone(sfxGain, t, 180, 0.18, "sine", 0.6, 900),
    hit: (t) => noise(sfxGain, t, 0.09, 0.7, 700),
    hurt: (t) => tone(sfxGain, t, 150, 0.22, "sawtooth", 0.5, 60),
    boom: (t) => { noise(sfxGain, t, 0.55, 1, 600); tone(sfxGain, t, 90, 0.4, "sine", 1, 30); },
    wrath: (t) => { tone(sfxGain, t, 60, 1.1, "sawtooth", 0.8, 300); noise(sfxGain, t, 0.8, 0.5, 900); },
    pickup: (t) => { tone(sfxGain, t, 880, 0.08, "square", 0.2); tone(sfxGain, t + 0.07, 1320, 0.12, "square", 0.2); },
    ui: (t) => tone(sfxGain, t, 660, 0.05, "square", 0.15),
    click: (t) => tone(sfxGain, t, 1900, 0.03, "square", 0.3),
    door: (t) => noise(sfxGain, t, 0.2, 0.4, 400),
    done: (t) => [523, 659, 784, 1047].forEach((f, i) => tone(sfxGain, t + i * 0.09, f, 0.25, "triangle", 0.35)),
    alert: (t) => { tone(sfxGain, t, 700, 0.1, "square", 0.3); tone(sfxGain, t + 0.12, 950, 0.16, "square", 0.3); }
  };
  function play(name) { if (ac && FX[name]) FX[name](ac.currentTime); }
  return { init, music, play, setVolume, vol };
})();
