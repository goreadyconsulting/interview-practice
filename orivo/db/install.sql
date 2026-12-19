-- Additive install for a Supabase Postgres project. Run once as a single transaction.
create schema orivo_private;
revoke all on schema orivo_private from public,anon,authenticated;
grant usage on schema orivo_private to authenticated;

create table orivo_private.institutions (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 2 and 100),
 created_by uuid not null unique, created timestamptz not null default now()
);
create table orivo_private.staff (
 org uuid not null references orivo_private.institutions, email text not null check (length(email)<=254 and position('@' in email)>1),
 member uuid, role text not null check(role in ('admin','reviewer')), primary key(org,email), unique(org,member)
);
create index orivo_staff_email on orivo_private.staff(email,member);
create index orivo_staff_uid on orivo_private.staff(member,org);
create table orivo_private.templates(
 id uuid primary key default gen_random_uuid(),org uuid not null references orivo_private.institutions,
 name text not null check(length(trim(name)) between 1 and 100), questions jsonb not null
);
create index orivo_templates_org on orivo_private.templates(org);
create table orivo_private.interviews(
 id uuid primary key default gen_random_uuid(), org uuid not null references orivo_private.institutions,
 name text not null check(length(trim(name)) between 1 and 100), email text not null check(length(email)<=254 and position('@' in email)>1),
 programme text not null check(length(trim(programme)) between 1 and 120), candidate uuid,
 questions jsonb not null, answers jsonb not null default '[]', created timestamptz not null default now(),
 due timestamptz not null, consent timestamptz, submitted timestamptz, rating integer check(rating between 1 and 5), feedback text check(length(feedback)<=1200), review jsonb
);
create index orivo_interview_org on orivo_private.interviews(org,created desc);
create index orivo_interview_email on orivo_private.interviews(email) where candidate is null;
create index orivo_interview_candidate on orivo_private.interviews(candidate);
alter table orivo_private.staff enable row level security;
alter table orivo_private.institutions enable row level security;
alter table orivo_private.templates enable row level security;
alter table orivo_private.interviews enable row level security;
revoke all on all tables in schema orivo_private from public,anon,authenticated;

-- This schema is not exposed to PostgREST. The API checks account identity, institution
-- and operation together. An email invite becomes bound to a verified user ID on first login.
-- Orivo guest links. Only a verified member of the institution can issue one.
-- No tokens are returned in interview listings or exposed to the database API.
create table orivo_private.guest_links(
 interview uuid primary key references orivo_private.interviews(id) on delete cascade,
 digest bytea not null unique, expires timestamptz not null, issuer uuid not null
);
alter table orivo_private.guest_links enable row level security;
revoke all on orivo_private.guest_links from public,anon,authenticated;
create or replace function orivo_private.dispatch(op text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 guest boolean; key_material text; until_ timestamptz;
 who uuid:=auth.uid(); mail text; oid_ uuid:=(p->>'org')::uuid; item uuid:=(p->>'id')::uuid;
 address text:=lower(trim(p->>'email')); privilege text; row_ orivo_private.interviews%rowtype;
 qs jsonb:=p->'questions'; ans jsonb:=p->'answer'; rev jsonb:=p->'review'; pos integer;
begin
 if who is null then raise exception 'Please sign in.'; end if;
 select lower(email), coalesce(is_anonymous,false) into mail, guest from auth.users
 where id=who and (email_confirmed_at is not null or is_anonymous is true)
 and deleted_at is null and (banned_until is null or banned_until < now());
 if not found or (not guest and mail is null) then raise exception 'Confirm your account email before continuing.'; end if;

 if guest then
  if op='claim' then
   if coalesce(p->>'token','') !~ '^[a-f0-9]{64}$' then raise exception 'This invitation is invalid.'; end if;
   -- Lock in the same order as link issue and serialise claims on the same session.
   perform pg_advisory_xact_lock(hashtextextended(who::text,0));
   if exists(select from orivo_private.interviews where candidate=who) then raise exception 'This session already has an interview.'; end if;
   perform 1 from orivo_private.interviews where id=item and candidate is null and due>now()
    and submitted is null and consent is null for update;
   if not found then raise exception 'This invitation has expired or was already used.'; end if;
   delete from orivo_private.guest_links where interview=item and expires>now()
    and digest=sha256(convert_to(p->>'token','UTF8'));
   if not found then raise exception 'This invitation is invalid or has expired.'; end if;
   update orivo_private.interviews set candidate=who where id=item;
   return jsonb_build_object('ok',true);
  end if;
  if op is null or op not in ('load','start','answer','submit') then raise exception 'Interview access only.'; end if;
  select email into mail from orivo_private.interviews where candidate=who limit 1;
  if not found then raise exception 'Use the invitation link to open your interview.'; end if;
 end if;

 if op='load' then
  if not guest then
  update orivo_private.staff s set member=who where s.email=mail and s.member is null
    and not exists(select 1 from orivo_private.staff s2 where s2.org=s.org and s2.member=who);
  with claimed as (
   update orivo_private.interviews set candidate=who where email=mail and candidate is null returning id
  ) delete from orivo_private.guest_links g using claimed where g.interview=claimed.id;
  end if;
  return jsonb_build_object('guest',guest,'email',mail,'orgs',coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',o.id,'name',o.name,'role',coalesce(s.role,'interviewee'),
      'members',case when s.role='admin' then (select jsonb_agg(jsonb_build_object('email',a.email,'role',a.role,'active',a.member is not null) order by a.email) from orivo_private.staff a where a.org=o.id) else '[]'::jsonb end,
      'templates',case when s.member is not null then coalesce((select jsonb_agg(to_jsonb(t)-'org' order by t.name) from orivo_private.templates t where t.org=o.id),'[]') else '[]'::jsonb end,
      'interviews',coalesce((select jsonb_agg(case
        when i.candidate=who then to_jsonb(i)-'candidate'-'org'-'review'
        when i.submitted is null then (to_jsonb(i)-'candidate'-'org'-'answers')||jsonb_build_object('answers','[]'::jsonb,'unclaimed',i.candidate is null)
        else to_jsonb(i)-'candidate'-'org' end order by i.created desc)
        from orivo_private.interviews i where i.org=o.id and (s.member is not null or i.candidate=who)),'[]')
    ) order by o.created) from orivo_private.institutions o
    left join orivo_private.staff s on s.org=o.id and s.member=who
    where s.member is not null or exists(select 1 from orivo_private.interviews i where i.org=o.id and i.candidate=who)
  ),'[]'));
 end if;
 if op='create' then
  if exists(select from orivo_private.institutions where created_by=who) then raise exception 'You already own a workspace.'; end if;
  insert into orivo_private.institutions(name,created_by) values(trim(p->>'name'),who) returning id into oid_;
  insert into orivo_private.staff values(oid_,mail,who,'admin');
  insert into orivo_private.templates(org,name,questions) values(oid_,'General admissions','["Please introduce yourself and tell us which programme you have chosen.","Why have you chosen this programme, and what do you hope to learn?","How has your experience prepared you for this subject? Give a specific example.","Which part of the course interests you most, and why?","How would you manage deadlines alongside your other commitments?","How does this programme fit your plans after graduation?"]');
  return to_jsonb(oid_);
 end if;
 select role into privilege from orivo_private.staff where org=oid_ and member=who;
 if op in ('issue_link','revoke_link') then
  if privilege is null then raise exception 'Reviewer access required.'; end if;
  select * into row_ from orivo_private.interviews where id=item and org=oid_ and candidate is null
   and consent is null and submitted is null and due>now() for update;
  if not found then raise exception 'This interview is already assigned or has expired. Refresh to check its status.'; end if;
  delete from orivo_private.guest_links where interview=item;
  if op='revoke_link' then return jsonb_build_object('ok',true); end if;
  key_material:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  until_:=least(row_.due,now()+interval '72 hours');
  insert into orivo_private.guest_links(interview,digest,expires,issuer)
   values(item,sha256(convert_to(key_material,'UTF8')),until_,who);
  return jsonb_build_object('token',key_material,'expires',until_);
 elsif op in ('member','remove') then
  if privilege is distinct from 'admin' then raise exception 'Administrator access required.';end if;
  if op='member' then
   if exists(select from orivo_private.staff where org=oid_ and email=address) then raise exception 'Already on this team.';end if;
   insert into orivo_private.staff(org,email,role) values(oid_,address,'reviewer');
  else delete from orivo_private.staff where org=oid_ and email=address and role='reviewer';end if;
 elsif op in ('template','invite') then
  if privilege is null then raise exception 'Reviewer access required.';end if;
  if jsonb_typeof(qs) is distinct from 'array' or jsonb_array_length(qs) not between 1 and 14
   or exists(select from jsonb_array_elements(qs) r where jsonb_typeof(r)<>'string' or length(trim(r#>>'{}')) not between 2 and 500)
   then raise exception 'Use 1–14 questions, each 2–500 characters.';end if;
  if op='template' then
   if item is null then insert into orivo_private.templates(org,name,questions) values(oid_,trim(p->>'name'),qs);
   else update orivo_private.templates set name=trim(p->>'name'),questions=qs where org=oid_ and id=item;
    if not found then raise exception 'Unknown template.';end if;
   end if;
  else
   if (p->>'due')::timestamptz<=now() then raise exception 'Choose a future deadline.';end if;
   insert into orivo_private.interviews(org,email,name,programme,questions,due)
   values(oid_,address,trim(p->>'name'),trim(p->>'programme'),qs,(p->>'due')::timestamptz) returning id into item;
   return to_jsonb(item);
  end if;
 else
  select * into row_ from orivo_private.interviews i where i.id=item and i.org=oid_
   and (i.candidate=who or privilege is not null) for update;
  if not found then raise exception 'Interview unavailable.';end if;
  if op='review' then
   if privilege is null or row_.candidate=who or row_.submitted is null then raise exception 'Another reviewer must review a submitted interview.';end if;
   if row_.review is not null then raise exception 'Already reviewed. Please refresh.';end if;
   if coalesce(rev->>'outcome','') not in ('Recommend progression','Follow-up needed','Refer to panel')
    or jsonb_typeof(rev->'scores') is distinct from 'array' or jsonb_array_length(rev->'scores')<>4
    or exists(select from jsonb_array_elements(rev->'scores') n where jsonb_typeof(n)<>'number' or (n#>>'{}')!~'^[1-5]$')
    or length(trim(coalesce(rev->>'notes',''))) not between 2 and 4000 then raise exception 'Complete the rubric, outcome and notes.';end if;
   update orivo_private.interviews set review=jsonb_build_object('scores',rev->'scores','notes',rev->>'notes','outcome',rev->>'outcome','by',mail,'at',now()) where id=item;
  else
   if row_.candidate is distinct from who or row_.submitted is not null then raise exception 'This interview cannot be changed.';end if;
   if row_.due<now() and row_.consent is null then raise exception 'The deadline has passed. Please contact admissions.';end if;
   if op='start' then update orivo_private.interviews set consent=coalesce(consent,now()) where id=item;
   elsif row_.consent is null then raise exception 'Consent is required.';
   elsif op='answer' then
    pos:=jsonb_array_length(row_.answers);
    if pos is distinct from (p->>'index')::integer or pos>=jsonb_array_length(row_.questions)
     then raise exception 'This interview has changed. Refresh to continue.';end if;
    if ans->'skipped'='true'::jsonb then
     if pos+1=jsonb_array_length(row_.questions) and not exists(select from jsonb_array_elements(row_.answers) a where a?'path') then raise exception 'Please record at least one answer.';end if;
     ans:='{"skipped":true,"seconds":0,"text":""}';
    else
     if length(coalesce(ans->>'text',''))>8000 or coalesce((ans->>'seconds')::int,0) not between 1 and 180 or
      not exists(select from storage.objects b where b.bucket_id='orivo-responses' and b.name=ans->>'path' and b.owner_id=who::text
       and b.name ~ ('^'||item::text||'/'||pos||'-[a-f0-9-]+[.](webm|mp4)$')
       and (b.metadata->>'size')::bigint=(ans->>'bytes')::bigint and (ans->>'bytes')::bigint>0)
      then raise exception 'Recording could not be verified. Please retry.';end if;
     ans:=jsonb_build_object('path',ans->>'path','text',coalesce(ans->>'text',''),'seconds',(ans->>'seconds')::int,'bytes',(ans->>'bytes')::bigint);
    end if;
    update orivo_private.interviews set answers=answers||jsonb_build_array(ans) where id=item;
   elsif op='submit' then
    if jsonb_array_length(row_.answers)<>jsonb_array_length(row_.questions) or not exists(select from jsonb_array_elements(row_.answers) a where a?'path')
     or exists(select from jsonb_array_elements(row_.answers) a where a?'path' and not exists(select from storage.objects b where b.bucket_id='orivo-responses' and b.name=a->>'path' and b.owner_id=who::text and (b.metadata->>'size')::bigint=(a->>'bytes')::bigint))
     then raise exception 'All responses must be saved before submitting.';end if;
    update orivo_private.interviews set submitted=now(),feedback=p->>'feedback',rating=(p->>'rating')::int where id=item;
   else raise exception 'Unknown action.';end if;
  end if;
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function orivo_private.dispatch(text,jsonb) from public,anon;
grant execute on function orivo_private.dispatch(text,jsonb) to authenticated;
create function public.orivo_action(op text,p jsonb) returns jsonb
language sql security invoker set search_path='' as $$select orivo_private.dispatch(op,p)$$;
revoke all on function public.orivo_action(text,jsonb) from public,anon;
grant execute on function public.orivo_action(text,jsonb) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('orivo-responses','orivo-responses',false,25000000,array['video/webm','video/mp4']);
create function orivo_private.media_allowed(object_name text,writing boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
  select 1 from orivo_private.interviews i where i.id::text=split_part(object_name,'/',1)
   and case when writing then i.candidate=auth.uid() and i.consent is not null and i.submitted is null
    and jsonb_array_length(i.answers)<jsonb_array_length(i.questions)
    and object_name ~ ('^'||i.id::text||'/'||jsonb_array_length(i.answers)||'-[a-f0-9-]{36}[.](webm|mp4)$')
   else (i.candidate=auth.uid() or (i.submitted is not null and exists(select from orivo_private.staff s where s.org=i.org and s.member=auth.uid())))
    and exists(select from jsonb_array_elements(i.answers) a where a->>'path'=object_name) end);
$$;
revoke all on function orivo_private.media_allowed(text,boolean) from public,anon;
grant execute on function orivo_private.media_allowed(text,boolean) to authenticated;
create policy orivo_insert on storage.objects for insert to authenticated with check(bucket_id='orivo-responses' and orivo_private.media_allowed(name,true));
create policy orivo_read on storage.objects for select to authenticated using(bucket_id='orivo-responses' and orivo_private.media_allowed(name,false));
notify pgrst,'reload schema';
