-- Run only against the disposable Supabase stack. All fixtures roll back.
begin;
insert into auth.users (id, email) values
  ('e9c53b89-32b9-44cd-815a-1087a57f69d1', 'flexflow-rls-a@example.invalid'),
  ('e9c53b89-32b9-44cd-815a-1087a57f69d2', 'flexflow-rls-b@example.invalid');

set local role authenticated;
set local request.jwt.claim.sub = 'e9c53b89-32b9-44cd-815a-1087a57f69d1';
insert into public.memos (user_id, title)
values (auth.uid(), 'Local isolation fixture');
do $$
begin
  if (select count(*) from public.memos where title = 'Local isolation fixture') <> 1 then
    raise exception 'Owner cannot see fixture';
  end if;
end $$;

set local request.jwt.claim.sub = 'e9c53b89-32b9-44cd-815a-1087a57f69d2';
do $$
begin
  if exists (select 1 from public.memos where title = 'Local isolation fixture') then
    raise exception 'Cross-account read was allowed';
  end if;
  delete from public.memos where title = 'Local isolation fixture';
  if found then
    raise exception 'Cross-account delete was allowed';
  end if;
  begin
    insert into public.memos (user_id, title)
    values ('e9c53b89-32b9-44cd-815a-1087a57f69d1', 'Unauthorized fixture');
    raise exception 'Cross-account insert was allowed';
  exception when insufficient_privilege then
    null;
  end;
end $$;
rollback;
