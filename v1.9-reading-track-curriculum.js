// Reading tracks are enabled only after their reading-to-word associations and
// source provenance have been independently reviewed. Do not populate this file
// from raw On/Kun array order or inferred compound-kanji segmentation.
export const READING_TRACK_CURRICULUM_VERSION = 1;
export const READING_TRACK_CURRICULUM = Object.freeze([]);
export const READING_TRACK_CURRICULUM_STATUS = Object.freeze({
  status: "editorial-review-pending",
  reason: "No reading track is activated without reviewed vocabulary-to-kanji reading associations.",
  frequencySource: null,
  reviewedTrackCount: 0,
});
