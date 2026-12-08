-- Add a stable, counterbalanced order for the parallel assessment forms.
-- Existing participants are split as evenly as possible (difference <= 1);
-- the randomized UUID order makes the split independent of participant rows.
alter table public.pilot_participants
  add column if not exists assessment_sequence text;

with ranked as (
  select id,
         row_number() over (order by md5(id::text), id) as rn,
         count(*) over () as total
  from public.pilot_participants
)
update public.pilot_participants
set assessment_sequence = case when ranked.rn <= (ranked.total + 1) / 2 then 'A_B' else 'B_A' end
from ranked
where pilot_participants.id = ranked.id
  and pilot_participants.assessment_sequence is null;

alter table public.pilot_participants
  alter column assessment_sequence set default (case when random() < 0.5 then 'A_B' else 'B_A' end),
  alter column assessment_sequence set not null;

alter table public.pilot_participants
  drop constraint if exists pilot_participants_assessment_sequence_check;
alter table public.pilot_participants
  add constraint pilot_participants_assessment_sequence_check check (assessment_sequence in ('A_B', 'B_A'));

alter table public.study_sessions
  add column if not exists assessment_form text,
  add column if not exists assessment_preset_version text;

alter table public.study_sessions
  drop constraint if exists study_sessions_assessment_form_check;
alter table public.study_sessions
  add constraint study_sessions_assessment_form_check
    check (assessment_form is null or assessment_form in ('A', 'B'));

alter table public.study_trials
  add column if not exists item_code text;

alter table public.study_trials
  drop constraint if exists study_trials_question_number_check;
alter table public.study_trials
  add constraint study_trials_question_number_check check (question_number between 1 and 16);

create unique index if not exists study_sessions_one_assessment16_pretest_per_participant_uidx
  on public.study_sessions (participant_id)
  where mode = 'pretest'
    and assessment_preset_version = 'assessment16-v1'
    and completed_at is not null;

create unique index if not exists study_sessions_one_assessment16_posttest_per_participant_uidx
  on public.study_sessions (participant_id)
  where mode = 'posttest'
    and assessment_preset_version = 'assessment16-v1'
    and completed_at is not null;

create unique index if not exists study_trials_session_item_code_uidx
  on public.study_trials (session_id, item_code)
  where item_code is not null;

comment on column public.pilot_participants.assessment_sequence is
  'Persistent counterbalanced form order: pretest then posttest. Existing cohort split evenly by deterministic pseudorandom UUID ordering; future inserts receive random order.';
comment on column public.study_sessions.assessment_form is
  'Parallel assessment form A or B; null for training and legacy sessions.';
comment on column public.study_sessions.assessment_preset_version is
  'Version of the fixed assessment item bank, e.g. assessment16-v1.';
comment on column public.study_trials.item_code is
  'Stable preset item identifier (A01..A16 or B01..B16); null for training and legacy data.';
