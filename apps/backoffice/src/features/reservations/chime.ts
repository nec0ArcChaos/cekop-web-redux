/** Two soft notes, for a request that has just come in. */
export function playChime() {
  // Browsers keep a page silent until someone has used it.
  if (!navigator.userActivation?.hasBeenActive) return;

  const audio = new AudioContext();
  const notes = [660, 880].map((frequency, i) => {
    const start = audio.currentTime + i * 0.18;
    const volume = new GainNode(audio, { gain: 0.25 });
    volume.gain.setValueAtTime(0.25, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.8);

    const note = new OscillatorNode(audio, { frequency });
    note.connect(volume).connect(audio.destination);
    note.start(start);
    note.stop(start + 0.8);
    return note;
  });
  notes[1].onended = () => audio.close();
}
