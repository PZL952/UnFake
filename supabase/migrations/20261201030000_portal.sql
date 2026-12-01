-- Customer portal: customers see a case's status history, evidence, submissions and verifications,
-- but not operators' internal notes or complaint drafts.
drop policy if exists member_read on public.case_events;
create policy member_read on public.case_events for select to authenticated using (
  public.is_member(org_id) and kind in ('status_change', 'evidence_added', 'submission_recorded', 'response_received', 'verification')
);

-- Customers may read the complaint text for their cases once the case leaves internal investigation,
-- so they can see what will be submitted before they approve it.
create policy member_read on public.complaints for select to authenticated using (
  public.is_member(org_id) and exists (select 1 from public.cases c where c.id = case_id and c.status <> 'investigating')
);
