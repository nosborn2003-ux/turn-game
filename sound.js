// Short sound effects, made by the browser so there are no files to load.
// Each is a list of notes played in turn: [pitch in Hz, seconds, wave].
const SOUNDS = {
  hit: [[220, 0.05, "square"], [130, 0.09, "square"]],
  hurt: [[160, 0.07, "sawtooth"], [90, 0.14, "sawtooth"]],
  miss: [[520, 0.05, "sine"], [380, 0.08, "sine"]],
  heal: [[520, 0.08, "sine"], [660, 0.08, "sine"], [780, 0.12, "sine"]],
  fire: [[110, 0.12, "sawtooth"], [80, 0.16, "sawtooth"], [60, 0.2, "sawtooth"]],
  cleared: [[523, 0.1, "triangle"], [659, 0.1, "triangle"], [784, 0.2, "triangle"]],
  won: [[523, 0.12, "triangle"], [659, 0.12, "triangle"], [784, 0.12, "triangle"], [1047, 0.4, "triangle"]],
  lost: [[330, 0.16, "triangle"], [262, 0.16, "triangle"], [196, 0.35, "triangle"]],
};
const VOLUME = 0.12;

let audio; // created on first use, as browsers only allow sound after a click

function playSound(name) {
  audio ??= new AudioContext();
  audio.resume();
  let time = audio.currentTime;
  for (const [pitch, length, wave] of SOUNDS[name]) {
    const note = audio.createOscillator();
    const volume = audio.createGain();
    note.type = wave;
    note.frequency.value = pitch;
    volume.gain.setValueAtTime(VOLUME, time);
    volume.gain.exponentialRampToValueAtTime(0.001, time + length);
    note.connect(volume).connect(audio.destination);
    note.start(time);
    note.stop(time + length);
    time += length;
  }
}
