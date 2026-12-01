// Shared condition settings for the classroom practice pages and the teacher demo.
// Keep the group definitions here so the demo does not silently drift from A–D.
window.PITCH_STUDY_CONFIG = Object.freeze({
  groups: Object.freeze({
    A: Object.freeze({ feedback: true, sliderSound: true }),
    B: Object.freeze({ feedback: false, sliderSound: true }),
    C: Object.freeze({ feedback: true, sliderSound: false }),
    D: Object.freeze({ feedback: false, sliderSound: false }),
  }),
  adaptive: Object.freeze({
    minTotal: 20,
    minPerNote: 3,
    weakNoteChance: 0.7,
  }),
});
