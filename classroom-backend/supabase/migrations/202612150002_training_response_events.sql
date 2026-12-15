-- Optional observations introduced for confirm-to-submit practice.
-- NULL means the client did not collect the observation.
alter table public.study_trials
  add column if not exists first_release_midi double precision,
  add column if not exists first_release_ms integer,
  add column if not exists replay_events jsonb;
comment on column public.study_trials.first_release_midi is 'Slider MIDI at first pointer release, including snap if applied.';
comment on column public.study_trials.first_release_ms is 'Milliseconds since adjustment became available at first pointer release.';
comment on column public.study_trials.replay_events is 'First 100 successful reference+target replay requests: t_ms since adjustment, midi at request, after_first_release. NULL for older clients.';
