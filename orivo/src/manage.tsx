import { useState, useEffect } from 'react'
import {
  UserPlus,
  Plus,
  Trash2,
  FileText,
  Check,
  SquarePen,
  Sparkles,
  Headphones,
  CheckCircle2,
} from 'lucide-react'
import {
  type Org,
  type Interview,
  type Template,
  ago,
  fmt,
  mins,
  rubric,
  outcomes,
  guidance,
  state,
  titleCase,
} from './model'
import { type Save, enter, playback, request, url } from './data'
import { Avatar, Badge, AsyncForm, CopyLink, Modal, Select, ErrorBox, err } from './shared'
type Actions = { org: Org; save: Save; demo: boolean }
function AccessLinks({ org, i }: { org: Org; i: Interview }) {
  const [link, setLink] = useState(''),
    [expires, expiry] = useState(''),
    [error, setError] = useState(''),
    [pending, wait] = useState(false)
  const allowed = i.unclaimed && !i.consent && Date.parse(i.due) > Date.now()
  async function issue(revoke = false) {
    setError('')
    wait(true)
    try {
      const r = await request(revoke ? 'revoke_link' : 'issue_link', { org: org.id, id: i.id })
      setLink(revoke ? '' : url() + '?guest=' + i.id + '#invite=' + r.token)
      expiry(revoke ? 'revoked' : fmt(r.expires, true))
    } catch (e) {
      setError(err(e))
    } finally {
      wait(false)
    }
  }
  return (
    <div className="stack">
      {allowed && (
        <div className="stack note">
          <h3>One-time interview link</h3>
          <p>
            Anyone with the link can claim this interview. Send it privately to {i.email}. It
            expires after 72 hours or at the deadline, whichever comes first.
          </p>
          {link ? (
            <>
              <CopyLink text={link} label="Copy one-time link" />
              <small>Copy now. This link is only shown once and expires {expires}.</small>
            </>
          ) : (
            <>
              <button className="primary" disabled={pending} onClick={() => issue()}>
                Generate one-time link
              </button>
              <small>Generating a link invalidates the previous unused link.</small>
            </>
          )}
          {expires === 'revoked' ? (
            <p role="status">Unused link revoked.</p>
          ) : (
            <button className="link" disabled={pending} onClick={() => issue(true)}>
              Revoke unused link
            </button>
          )}
          <ErrorBox msg={error} />
        </div>
      )}
      <p>
        Interviewees who have a verified account can sign in with their invited email. One-time
        guests should reopen the original link in the same browser.
      </p>
      <CopyLink text={enter('interviewee')} label="Copy account sign-in link" />
    </div>
  )
}
export function Invitation({ org, save, close, demo }: Actions & { close: () => void }) {
  const [next, set] = useState(org.templates[0]?.id || ''),
    [done, finish] = useState(''),
    [createdId, created] = useState('')
  const t = org.templates.find((t) => t.id === next)!
  return (
    <Modal title={done ? 'Invitation ready' : 'New interview'} close={close}>
      {done ? (
        <div className="stack">
          <div className="success">
            <CheckCircle2 />
            Interview created for {done}.
          </div>
          <p>
            {demo
              ? 'This is a preview invitation. You can try the interviewee experience from the sidebar.'
              : 'Choose a link to share privately. No email has been sent.'}
          </p>
          {!demo && org.interviews.find((x) => x.id === createdId) && (
            <AccessLinks org={org} i={org.interviews.find((x) => x.id === createdId)!} />
          )}
          <button className="secondary" onClick={close}>
            Done
          </button>
        </div>
      ) : (
        <AsyncForm
          submit="Create interview"
          disabled={!t}
          action={async (f) => {
            const name = String(f.get('name')).trim(),
              email = String(f.get('email')).trim().toLowerCase(),
              programme = String(f.get('programme')).trim()
            if (!name || !programme) throw Error('Enter a name and programme.')
            const id = await save('invite', {
              name,
              email,
              programme,
              due: new Date(f.get('due') + 'T23:59:59').toISOString(),
              questions: t.questions,
            })
            created(id || '')
            finish(email)
          }}
        >
          <label>
            Interviewee name
            <input required name="name" placeholder="Full name" maxLength={100} />
          </label>
          <label>
            Email address
            <input
              required
              name="email"
              type="email"
              placeholder="student@example.edu"
              maxLength={254}
            />
          </label>
          <label>
            Programme
            <input
              required
              name="programme"
              list="programmes"
              maxLength={120}
              placeholder="e.g. MSc Data Science"
            />
          </label>
          <datalist id="programmes">
            {[...new Set(org.interviews.map((i) => i.programme))].map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <label>
            Question set
            <Select label="Question set" value={next} change={set}>
              {org.templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {t.questions.length} questions
                </option>
              ))}
            </Select>
          </label>
          <label>
            Due date
            <input
              required
              name="due"
              type="date"
              defaultValue={ago(-7).slice(0, 10)}
              min={ago(0).slice(0, 10)}
            />
          </label>
          <small>
            Deadline is 23:59 in your local time.{' '}
            {demo
              ? 'Preview records stay in this browser.'
              : 'You can copy the sign-in link after saving.'}
          </small>
        </AsyncForm>
      )}
    </Modal>
  )
}
export function Templates({ org, save }: Actions) {
  const [editing, edit] = useState<Template | null>(null)
  return (
    <>
      <div className="pageTitle">
        <div>
          <h1>Question sets</h1>
          <p>Set the questions for each programme.</p>
        </div>
        <button className="primary" onClick={() => edit({ id: '', name: '', questions: [''] })}>
          <Plus />
          New set
        </button>
      </div>
      <div className="grid2">
        {org.templates.map((t) => (
          <div className="card pad stack" key={t.id}>
            <div className="row">
              <span className="tile c0">
                <FileText />
              </span>
              <button onClick={() => edit(t)} className="link">
                <SquarePen />
                Edit
              </button>
            </div>
            <h2>{t.name}</h2>
            <p>{t.questions.length} questions</p>
            <details>
              <summary>View questions</summary>
              <ol>
                {t.questions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ol>
            </details>
          </div>
        ))}
      </div>
      {editing && (
        <Modal
          close={() => edit(null)}
          title={editing.id ? 'Edit question set' : 'New question set'}
        >
          <AsyncForm
            action={async (f) => {
              const name = String(f.get('name')).trim(),
                questions = editing.questions.map((q) => q.trim())
              if (!name || questions.some((q) => q.length < 2))
                throw Error('Complete each question.')
              await save('template', { id: editing.id || undefined, name, questions })
              edit(null)
            }}
            submit="Save set"
          >
            <label>
              Name
              <input required name="name" maxLength={100} defaultValue={editing.name} />
            </label>
            {editing.questions.map((s, k) => (
              <label key={k}>
                Question {k + 1}
                <div className="flex">
                  <textarea
                    rows={2}
                    required
                    value={s}
                    maxLength={500}
                    onChange={(e) =>
                      edit({
                        ...editing,
                        questions: editing.questions.map((q, j) => (j === k ? e.target.value : q)),
                      })
                    }
                  />
                  <button
                    type="button"
                    aria-label="Remove question"
                    className="icon"
                    disabled={editing.questions.length === 1}
                    onClick={() =>
                      edit({ ...editing, questions: editing.questions.filter((_, j) => k !== j) })
                    }
                  >
                    <Trash2 />
                  </button>
                </div>
              </label>
            ))}
            <button
              type="button"
              className="secondary"
              disabled={editing.questions.length >= 14}
              onClick={() => edit({ ...editing, questions: [...editing.questions, ''] })}
            >
              <Plus />
              Add question
            </button>
            <small>Updates apply to new invitations only.</small>
          </AsyncForm>
        </Modal>
      )}
    </>
  )
}
export function Team({ org, save, demo }: Actions) {
  const [modal, set] = useState(''),
    [done, finish] = useState('')
  return (
    <>
      <div className="pageTitle">
        <div>
          <h1>Team</h1>
          <p>Reviewers can access submitted interviews across {org.name}.</p>
        </div>
        <button
          className="primary"
          onClick={() => {
            set('add')
            finish('')
          }}
        >
          <UserPlus />
          Add reviewer
        </button>
      </div>
      <div className="card pad">
        {org.members.map((m) => (
          <div className="member" key={m.email}>
            <div className="flex">
              <Avatar name={m.email} />
              <strong>{m.email}</strong>
            </div>
            <span>{titleCase(m.role)}</span>
            <small>{m.active ? 'Active' : 'Awaiting sign-in'}</small>
            {m.role === 'reviewer' && (
              <button className="link" onClick={() => set(m.email)}>
                Remove
              </button>
            )}
          </div>
        ))}
        {!demo && (
          <div className="foot">
            <CopyLink text={enter('reviewer')} label="Copy reviewer link" />
          </div>
        )}
      </div>
      {modal === 'add' ? (
        <Modal title="Add reviewer" close={() => set('')}>
          {done ? (
            <div className="stack">
              <div className="success">
                <Check />
                Access granted to {done}
              </div>
              <p>
                {demo
                  ? 'Preview only. No access was granted to live data.'
                  : 'Share this sign-in link with the reviewer. No email has been sent.'}
              </p>
              {!demo && <CopyLink text={enter('reviewer')} />}
            </div>
          ) : (
            <AsyncForm
              submit="Add reviewer"
              action={async (f) => {
                const email = String(f.get('email')).trim().toLowerCase()
                await save('member', { email })
                finish(email)
              }}
            >
              <label>
                Reviewer email
                <input type="email" name="email" required />
              </label>
              <p>
                Use a verified institutional email. Reviewers can see all submitted recordings and
                manage invitations.
              </p>
            </AsyncForm>
          )}
        </Modal>
      ) : (
        modal && (
          <Modal title="Remove reviewer?" close={() => set('')}>
            <AsyncForm
              submit="Remove access"
              action={async () => {
                await save('remove', { email: modal })
                set('')
              }}
            >
              <p>
                {modal} will lose access to this workspace. Existing review records will be kept.
              </p>
            </AsyncForm>
          </Modal>
        )
      )}
    </>
  )
}
export function Player({ path, demo }: { path: string; demo: boolean }) {
  const [src, set] = useState(''),
    [error, fail] = useState(''),
    [retry, again] = useState(0)
  useEffect(() => {
    let active = true,
      href = ''
    set('')
    fail('')
    playback(path, demo)
      .then((s) => {
        href = s
        if (active) set(s)
        else if (demo) URL.revokeObjectURL(s)
      })
      .catch((e) => {
        if (active) fail(err(e))
      })
    return () => {
      active = false
      if (demo && href) URL.revokeObjectURL(href)
    }
  }, [path, demo, retry])
  return error ? (
    <div>
      <ErrorBox msg={error} />
      <button className="link" onClick={() => again(retry + 1)}>
        Try again
      </button>
    </div>
  ) : src ? (
    <video
      className="recording"
      src={src}
      controls
      playsInline
      onError={() => fail('This video could not be played.')}
    />
  ) : (
    <p>Loading recording…</p>
  )
}
export function Review({
  org,
  i,
  save,
  demo,
  close,
  own,
}: Actions & { i: Interview; own: boolean; close: () => void }) {
  const [pos, change] = useState(0),
    [scores, score] = useState(i.review?.scores || [0, 0, 0, 0]),
    [choice, choose] = useState(i.review?.outcome || ''),
    [done, finish] = useState(false)
  const a = i.answers[pos],
    read = !!i.review
  return (
    <Modal title={i.name} close={close} large={!!i.submitted}>
      <div className="row wrap">
        <div>
          <h3>{i.programme}</h3>
          <p>{i.email}</p>
        </div>
        <Badge status={state(i)} />
      </div>
      {!i.submitted ? (
        <div className="stack spaced">
          <p>
            Due {fmt(i.due, true)} · {i.questions.length} questions
          </p>
          <p>Responses become available after submission.</p>
          {!demo && <AccessLinks org={org} i={i} />}
        </div>
      ) : (
        <>
          <div className="reviewGrid">
            <div className="stack">
              <div className="flex wrap qtabs">
                {i.questions.map((_, n) => (
                  <button
                    key={n}
                    className={n === pos ? 'selected' : ''}
                    onClick={() => change(n)}
                    aria-label={'Question ' + (n + 1)}
                  >
                    {n + 1}
                  </button>
                ))}
              </div>
              <h3>{i.questions[pos]}</h3>
              {a.path ? (
                <Player key={a.path} path={a.path} demo={demo} />
              ) : (
                <div className="hint">
                  <Headphones />
                  {a.skipped ? 'Question skipped' : 'Sample transcript · no recording'}
                </div>
              )}
              {!a.skipped && (
                <>
                  <h4>Transcript · {mins(a.seconds)}</h4>
                  <p className="transcript">
                    {a.text || 'No automatic transcript is available. Listen to the recording.'}
                  </p>
                </>
              )}
              <div className="note">
                <h3>
                  <Sparkles />
                  Review suggestions
                </h3>
                {guidance(i).map((s) => (
                  <p key={s}>{s}</p>
                ))}
              </div>
              {i.rating || i.feedback ? (
                <div>
                  <h4>Optional feedback {i.rating ? i.rating + '/5' : ''}</h4>
                  <p>{i.feedback}</p>
                </div>
              ) : null}
            </div>
            <div className="stack">
              {done && (
                <div className="success">
                  <Check />
                  Review saved
                </div>
              )}
              {own && !demo ? (
                <p>A different reviewer must complete this assessment.</p>
              ) : read ? (
                <>
                  <h2>Review outcome</h2>
                  <h3>{i.review!.outcome}</h3>
                  {rubric.map((label, k) => (
                    <div key={k} className="row">
                      {label}
                      <b>{scores[k]}/5</b>
                    </div>
                  ))}
                  <p>{i.review!.notes}</p>
                  <small>
                    {i.review!.by} · {fmt(i.review!.at)}
                  </small>
                </>
              ) : (
                <AsyncForm
                  action={async (f) => {
                    if (!scores.every(Boolean) || !choice)
                      throw Error('Complete every criterion and select an outcome.')
                    const notes = String(f.get('notes')).trim()
                    if (notes.length < 2) throw Error('Add review notes.')
                    await save('review', {
                      id: i.id,
                      review: { notes, scores, outcome: choice, at: '', by: '' },
                    })
                    finish(true)
                  }}
                  submit="Complete review"
                >
                  <div>
                    <h2>Assessment</h2>
                    <small>1 = limited evidence · 5 = strong evidence</small>
                  </div>
                  {rubric.map((s, k) => (
                    <div className="criterion" key={s}>
                      <strong>{s}</strong>
                      <div className="flex">
                        {[1, 2, 3, 4, 5].map((v) => (
                          <button
                            type="button"
                            key={v}
                            aria-label={s + ' ' + v}
                            aria-pressed={scores[k] === v}
                            className={scores[k] === v ? 'selected' : ''}
                            onClick={() => score(scores.map((x, n) => (k === n ? v : x)))}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  <label>
                    Reviewer notes
                    <textarea
                      name="notes"
                      maxLength={4000}
                      required
                      rows={3}
                      placeholder="Cite evidence from the responses."
                    />
                  </label>
                  <label>
                    Recommendation
                    <Select label="Recommendation" value={choice} change={choose}>
                      <option value="">Choose an outcome</option>
                      {outcomes.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </Select>
                  </label>
                  <small>Only your review team can see this recommendation.</small>
                </AsyncForm>
              )}
            </div>
          </div>
        </>
      )}
    </Modal>
  )
}
