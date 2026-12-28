-- A saved revision can have only one successor. A competing edit must reopen
-- the current draft before applying a new change.
create unique index if not exists learner_report_history_one_successor_idx
  on public.learner_report_history (created_by, (report_data ->> 'previousRevisionId'))
  where (report_data ->> 'previousRevisionId') is not null;
