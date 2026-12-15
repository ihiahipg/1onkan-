-- Existing sessions used release-to-submit. New sessions explicitly record the method.
alter table public.study_sessions
  add column if not exists response_method text not null default 'release-v1'
  check (response_method in ('release-v1', 'confirm-v1'));
comment on column public.study_sessions.response_method is
  'Response interaction version. Posttests match the participant baseline method.';
