import test from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { stats, sample } from '../src/model.ts'
test('activity chart series reconcile with interview and review counts', () => {
  const items = sample().orgs[0].interviews
  for (let days of [7, 30, 90]) {
    let t = stats(items, days)
    assert.equal(
      t.seriesOut.reduce((a, b) => a + b),
      t.reviews.length,
    )
    assert.equal(
      t.seriesNew.reduce((a, b) => a + b),
      t.cohort.length,
    )
  }
})
test('separate applicants, institutions, verified submissions and reviewer decisions', async () => {
  const db = new PGlite()
  const aid = crypto.randomUUID(),
    bid = crypto.randomUUID(),
    cid = crypto.randomUUID()
  await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;
 create table auth.users(id uuid,email text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean default false);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('app.id')::uuid$$;
 create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text,metadata jsonb,owner_id text);
 alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert on storage.objects to authenticated;
 insert into auth.users values ('${aid}','admin@example.org',now()),('${bid}','student@example.org',now()),('${cid}','other@example.org',now());`)
  await db.exec(readFileSync('db/install.sql', 'utf8'))
  const login = async (id) => {
    await db.exec("set role authenticated; set app.id='" + id + "'")
  }
  const call = async (op, p = {}) =>
    (await db.query('select public.orivo_action($1,$2::jsonb) as x', [op, JSON.stringify(p)]))
      .rows[0].x
  await login(aid)
  const org = await call('create', { name: 'Test' })
  const id = await call('invite', {
    org,
    email: 'student@example.org',
    name: 'Student',
    programme: 'Law',
    questions: ['Motivation?'],
    due: '2099-01-01',
  })
  await login(cid)
  assert.equal((await call('load')).orgs.length, 0)
  await assert.rejects(call('start', { org, id }))
  await login(bid)
  assert.equal((await call('load')).orgs[0].role, 'interviewee')
  await assert.rejects(call('member', { org, email: 'myself@example.org' }))
  await call('start', { org, id })
  const path = id + '/0-' + crypto.randomUUID() + '.webm'
  const ans = { org, id, index: 0, answer: { path, bytes: 44, text: 'My answer', seconds: 15 } }
  await assert.rejects(call('answer', ans))
  await assert.rejects(call('submit', { org, id }))
  await db.query("insert into storage.objects values('orivo-responses',$1,'{\"size\":44}',$2)", [
    path,
    bid,
  ])
  await call('answer', ans)
  await assert.rejects(call('answer', ans))
  const visible = async () =>
    (await db.query('select count(*)::int as n from storage.objects')).rows[0].n
  await login(aid)
  assert.equal(await visible(), 0)
  await login(bid)
  await call('submit', { org, id, rating: 5 })
  await assert.rejects(call('submit', { org, id }))
  const review = { notes: 'Test decision', outcome: 'Follow-up needed', scores: [1, 2, 3, 4] }
  await assert.rejects(call('review', { org, id, review }))
  await login(aid)
  assert.equal(await visible(), 1)
  await call('review', { org, id, review })
  await assert.rejects(call('review', { org, id, review }))
  assert.equal((await call('load')).orgs[0].interviews[0].review.by, 'admin@example.org')
  await login(bid)
  assert.equal((await call('load')).orgs[0].interviews[0].review, undefined)
  await login(cid)
  assert.equal(await visible(), 0)
  await login(aid)
  await call('member', { org, email: 'other@example.org' })
  await login(cid)
  assert.equal((await call('load')).orgs[0].role, 'reviewer')
  assert.equal(await visible(), 1)
  await login(aid)
  await call('remove', { org, email: 'other@example.org' })
  await login(cid)
  assert.equal(await visible(), 0)
  await login(aid)
  const guestId = crypto.randomUUID(),
    other = crypto.randomUUID()
  const invited = await call('invite', {
    org,
    name: 'Practice user',
    programme: 'Test',
    email: 'test@example.org',
    questions: ['Why?'],
    due: '2099-01-01',
  })
  await call('invite', {
    org,
    name: 'Other interview',
    programme: 'Test',
    email: 'test@example.org',
    questions: ['Why?'],
    due: '2099-01-01',
  })
  await call('member', { org, email: 'test@example.org' })
  const details = { org, id: invited }
  const expired = await call('issue_link', details)
  await db.exec("reset role;update orivo_private.guest_links set expires=now()-interval '1 day'")
  await db.query('insert into auth.users(id,is_anonymous) values($1,true),($2,true)', [
    guestId,
    other,
  ])
  await login(other)
  await assert.rejects(call('claim', { ...details, token: expired.token }))
  await login(aid)
  const old = await call('issue_link', details)
  await call('revoke_link', details)
  const first = await call('issue_link', details)
  const issued = await call('issue_link', details)
  assert(!JSON.stringify(await call('load')).includes(issued.token))
  await login(cid)
  await assert.rejects(call('issue_link', details))
  await login(guestId)
  await assert.rejects(call('load'))
  for (const { token } of [old, first]) await assert.rejects(call('claim', { ...details, token }))
  await call('claim', { ...details, token: issued.token })
  const member = await call('load')
  assert.equal(member.guest, true)
  assert.equal(member.orgs[0].role, 'interviewee')
  assert.deepEqual(
    member.orgs[0].interviews.map((i) => i.id),
    [invited],
  )
  await assert.rejects(call('create', { name: 'Forbidden' }))
  await assert.rejects(call('issue_link', details))
  await assert.rejects(call('review', { ...details, review }))
  await call('start', details)
  await login(other)
  await assert.rejects(call('claim', { ...details, token: issued.token }))
  await assert.rejects(call('start', details))
  await login(aid)
  await assert.rejects(call('issue_link', details))
  await db.close()
})
