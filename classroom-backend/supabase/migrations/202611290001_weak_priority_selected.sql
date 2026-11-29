alter table public.study_trials
  add column if not exists weak_priority_selected boolean;

comment on column public.study_trials.weak_priority_selected is
  'True when weak-priority sampling selected this trial; false when ordinary sampling selected it; null when not recorded by an older client.';
