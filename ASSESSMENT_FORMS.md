# Assessment problem bank: assessment16-v1

## Status

The source tree contains this implementation for both pilot and classroom pages. It is not live until the matching migrations, Edge Functions, and GitHub Pages changes are applied. Do not describe the published site as using these forms until deployment is confirmed.

## What the task measures

Each trial plays a reference pitch and then a target pitch. The learner reproduces the target with the pitch slider. The main recorded outcome is absolute pitch reproduction error in semitones. The task uses relative information from the reference, but it also depends on short-term pitch memory, slider/visual mapping, and motor control. It is not a stand-alone validated measure of relative-pitch ability.

The assessment form hides the interval label and the current note name, and disables slider sound and answer feedback. The reference and target sounds remain available, and the keyboard/score display remains visible. The assessment is therefore not an audio-only task.

## Construction

Each form has 16 items: one ascending and one descending item at each of 1, 2, 3, 4, 5, 7, 8, and 9 semitones. Both forms have five black-key targets. The same interval-size and direction counts are used in A and B; item order is shuffled for each session.

The bank omits the tritone (6 semitones), 10–11-semitone intervals, and octave (12 semitones). This is a deliberate bounded first version, not evidence that these intervals are unimportant. The octave was omitted because the current slider range ends at ±12 semitones, which would make octave targets coincide with the boundary.

Forms A and B use different reference/target note pairs and are not known to be psychometrically equivalent. A participant is assigned A→B or B→A once; the existing cohort is split as evenly as possible by a deterministic pseudorandom ordering of participant UUIDs. This counterbalances order but does not prove equal form difficulty. Analyses should retain form and order, report form-specific outcomes, and avoid treating the forms as interchangeable until pilot data support that assumption.

## Form A

| Code | Reference MIDI | Target MIDI | Interval |
|---|---:|---:|---:|
| A01 | 60 | 61 | +1 |
| A02 | 67 | 66 | −1 |
| A03 | 60 | 62 | +2 |
| A04 | 64 | 62 | −2 |
| A05 | 62 | 65 | +3 |
| A06 | 67 | 64 | −3 |
| A07 | 64 | 68 | +4 |
| A08 | 69 | 65 | −4 |
| A09 | 62 | 67 | +5 |
| A10 | 67 | 62 | −5 |
| A11 | 60 | 67 | +7 |
| A12 | 72 | 65 | −7 |
| A13 | 62 | 70 | +8 |
| A14 | 69 | 61 | −8 |
| A15 | 60 | 69 | +9 |
| A16 | 71 | 62 | −9 |

## Form B

| Code | Reference MIDI | Target MIDI | Interval |
|---|---:|---:|---:|
| B01 | 62 | 63 | +1 |
| B02 | 64 | 63 | −1 |
| B03 | 62 | 64 | +2 |
| B04 | 62 | 60 | −2 |
| B05 | 64 | 67 | +3 |
| B06 | 65 | 62 | −3 |
| B07 | 62 | 66 | +4 |
| B08 | 71 | 67 | −4 |
| B09 | 64 | 69 | +5 |
| B10 | 65 | 60 | −5 |
| B11 | 62 | 69 | +7 |
| B12 | 71 | 64 | −7 |
| B13 | 60 | 68 | +8 |
| B14 | 71 | 63 | −8 |
| B15 | 62 | 71 | +9 |
| B16 | 69 | 60 | −9 |

MIDI values are the canonical item representation. Note names, black/white status, and interval labels should be derived in analysis from MIDI using a documented labeling rule.

## Saved metadata

- Session: `assessment_form` (A/B), `assessment_preset_version` (`assessment16-v1`), mode, session number, app version and timing.
- Trial: stable `item_code` (A01–A16 or B01–B16), question order, reference/target/answer MIDI and derived errors.
- Participant: `assessment_sequence` (A_B or B_A), assigned before the pretest and retained for the posttest.
- Database uniqueness rules allow at most one completed assessment16-v1 pretest and one posttest per participant, including simultaneous tabs.

These fields make it possible to detect mismatched items and account for form/order. The Edge Function checks that the submitted item code and MIDI pair belong to the session's assigned form.

## Operational rule

One completed 16-item pretest and one completed 16-item posttest are allowed for this preset. Interrupted sessions remain incomplete; queued answers can be retried from the same browser. A session is marked complete only after all 16 trial rows arrive and none are skipped. If a test has a skipped item, it remains incomplete and the learner can start a replacement attempt; this prevents a skipped baseline from locking the participant out of group allocation. Existing historical 10-item sessions remain distinguishable by their null preset metadata.

Before using this as a study measure, review the forms with the research supervisor and inspect completion time, skipped items, error distributions by form and interval, and whether the assessment display cues answers. This pilot review describes the forms; it does not establish that the app trains general relative pitch.
