import { useState } from 'react'
import {
  CalendarDays,
  ChevronDown,
  Video,
  CheckCheck,
  Clock3,
  ClipboardCheck,
  Sparkles,
  AlarmClock,
  MessagesSquare,
  Hourglass,
  ChevronRight,
  Search,
  Download,
  Plus,
  GraduationCap,
  Star,
  ChevronLeft,
  FileCheck2,
} from 'lucide-react'
import { type Org, type Interview, stats, fmt, state, day } from './model'
import { Avatar, Badge, Empty, Select } from './shared'
const colours = ['#7759ea', '#119f88', '#ed9822', '#4981e8']
function curve(a: number[], max: number, w: number, h: number) {
  const step = w / (a.length - 1)
  return a
    .map((v, i) => {
      const x = i * step,
        y = h - (h * v) / max
      return i
        ? 'C' +
            (x - step * 0.55) +
            ' ' +
            (h - (h * a[i - 1]) / max) +
            ' ' +
            (x - step * 0.45) +
            ' ' +
            y +
            ' ' +
            x +
            ' ' +
            y
        : 'M0 ' + y
    })
    .join(' ')
}
function Spark({ a, index }: { a: number[]; index: number }) {
  const id = 'spark' + index,
    d = curve(a, Math.max(1, ...a), 100, 34)
  return (
    <svg className="spark" viewBox="0 -2 100 39" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={colours[index]} stopOpacity=".21" />
          <stop offset="1" stopColor={colours[index]} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path fill={'url(#' + id + ')'} d={d + ' L100 36 L0 36 Z'} />
      <path d={d} fill="none" stroke={colours[index]} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}
function Trend({ a, b, days }: { a: number[]; b: number[]; days: number }) {
  const [hover, set] = useState(-1),
    [hidden, hide] = useState(-1)
  const top = Math.max(4, Math.ceil(Math.max(...a, ...b) / 4) * 4)
  const lines = [a, b],
    period = days / a.length
  const date = (n: number) =>
    new Date(Date.now() - (days - n * period) * day).toLocaleDateString('en-GB', {
      month: 'short',
      day: 'numeric',
    })
  return (
    <div className="card trend">
      <div className="row wrap">
        <h2>Interview activity</h2>
        <div className="legend">
          {['Submitted', 'Reviewed'].map((name, i) => (
            <button key={i} aria-pressed={hidden !== i} onClick={() => hide(hidden === i ? -1 : i)}>
              <b style={{ background: colours[i] }} />
              {name}
            </button>
          ))}
        </div>
      </div>
      <div
        className="plot"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          set(
            Math.max(
              0,
              Math.min(a.length - 1, Math.round(((e.clientX - r.left) / r.width) * (a.length - 1))),
            ),
          )
        }}
        onPointerLeave={() => set(-1)}
      >
        {[0, 1, 2, 3, 4].map((n) => (
          <div key={n} className="gridline" style={{ top: n * 25 + '%' }}>
            <span>{top - (n * top) / 4}</span>
          </div>
        ))}
        <svg
          viewBox="0 0 600 200"
          preserveAspectRatio="none"
          role="img"
          aria-label={'Submitted: ' + a.join(', ') + '. Reviewed: ' + b.join(', ')}
        >
          {lines.map((s, k) => {
            let d = curve(s, top, 600, 200)
            return (
              hidden !== k && (
                <g key={k}>
                  <defs>
                    <linearGradient id={'area' + k} x1="0" y1="0" x2="0" y2="1">
                      <stop stopColor={colours[k]} stopOpacity={k ? '.16' : '.23'} />
                      <stop offset="1" stopColor={colours[k]} stopOpacity=".01" />
                    </linearGradient>
                  </defs>
                  <path d={d + ' L600 200 H0 Z'} fill={'url(#area' + k + ')'} />
                  <path
                    d={d}
                    fill="none"
                    stroke={colours[k]}
                    strokeWidth="2.8"
                    vectorEffect="non-scaling-stroke"
                    strokeLinecap="round"
                  />
                </g>
              )
            )
          })}
        </svg>
        {hover >= 0 && (
          <div className="marker" style={{ left: (hover / (a.length - 1)) * 100 + '%' }}>
            {lines.map(
              (v, k) =>
                hidden !== k && (
                  <i
                    key={k}
                    style={{ bottom: (v[hover] / top) * 100 + '%', background: colours[k] }}
                  />
                ),
            )}
            <div className={'tip ' + (hover >= a.length / 2 ? 'flip' : '')}>
              <strong>
                {period > 1 ? date(hover) + ' – ' : ''}
                {date(hover + 1)}
              </strong>
              <div>{a[hover]} submitted</div>
              <div>{b[hover]} reviewed</div>
            </div>
          </div>
        )}
      </div>
      <div className="ticks">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i}>{date(Math.round(1 + ((a.length - 1) * i) / 5))}</span>
        ))}
      </div>
    </div>
  )
}
const filterNames = [
  'All statuses',
  'Awaiting review',
  'Reviewed',
  'In progress',
  'Invited',
  'Waiting 48h+',
  'Due soon',
  'Overdue',
  'Follow-up',
]
export const waiting = (i: Interview) =>
  state(i) === 'Awaiting review' && Date.now() - Date.parse(i.submitted!) > 2 * day
function near(i: Interview) {
  return (
    !i.submitted && Date.parse(i.due) >= Date.now() && Date.parse(i.due) - Date.now() <= 2 * day
  )
}
function late(i: Interview) {
  return !i.submitted && Date.parse(i.due) < Date.now()
}
function follow(i: Interview) {
  return i.review?.outcome === 'Follow-up needed'
}
function matches(i: Interview, f: string) {
  return (
    f === 'All statuses' ||
    state(i) === f ||
    (f === 'Waiting 48h+' && waiting(i)) ||
    (f === 'Due soon' && near(i)) ||
    (f === 'Overdue' && late(i)) ||
    (f === 'Follow-up' && follow(i))
  )
}
function Suggestions({ items, go }: { items: Interview[]; go: (f: string) => void }) {
  const groups = [
    {
      n: items.filter(waiting).length,
      what: 'Waiting 48h+',
      title: 'Prioritise older reviews',
      hint: 'waiting over 48 hours',
      icon: AlarmClock,
    },
    {
      n: items.filter(near).length,
      what: 'Due soon',
      title: 'Check upcoming deadlines',
      hint: 'due in the next 48 hours',
      icon: Hourglass,
    },
    {
      n: items.filter(follow).length,
      what: 'Follow-up',
      title: 'Plan follow-ups',
      hint: 'flagged by reviewers',
      icon: MessagesSquare,
    },
    {
      n: items.filter(late).length,
      what: 'Overdue',
      title: 'Check overdue interviews',
      hint: 'past the deadline',
      icon: CalendarDays,
    },
    {
      n: items.filter((i) => state(i) === 'Awaiting review').length,
      what: 'Awaiting review',
      title: 'Review new submissions',
      hint: 'ready to review',
      icon: ClipboardCheck,
    },
  ]
    .filter((g) => g.n)
    .slice(0, 3)
  return (
    <div className="card suggestions">
      <h2>
        <Sparkles size={20} />
        Suggestions
      </h2>
      {groups.length ? (
        groups.map(({ n, what, title, hint, icon: Icon }, k) => (
          <button key={what} onClick={() => go(what)}>
            <span className={'tile c' + [2, 0, 1][k]}>
              <Icon />
            </span>
            <div>
              <strong>{title}</strong>
              <small>
                {n} interview{n === 1 ? '' : 's'} {hint}
              </small>
            </div>
            <ChevronRight />
          </button>
        ))
      ) : (
        <Empty>No time-sensitive actions right now.</Empty>
      )}
    </div>
  )
}
type Props = {
  org: Org
  go: (f: string) => void
  select: (i: Interview) => void
  invite: () => void
}
function Rows({
  items,
  select,
  queue = false,
}: {
  items: Interview[]
  select: Props['select']
  queue?: boolean
}) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>Interviewee</th>
            <th>Programme</th>
            <th>{queue ? 'Submitted' : 'Submitted / due'}</th>
            <th>Status</th>
            <th aria-label="Action" />
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id} onClick={() => select(i)}>
              <td>
                <div className="flex">
                  <Avatar name={i.name} />
                  <b>{i.name}</b>
                </div>
              </td>
              <td>{i.programme}</td>
              <td>{i.submitted ? fmt(i.submitted, true) : 'Due ' + fmt(i.due)}</td>
              <td>
                <Badge status={state(i)} />
              </td>
              <td>
                <button
                  className="link"
                  onClick={(e) => {
                    e.stopPropagation()
                    select(i)
                  }}
                >
                  {state(i) === 'Awaiting review' ? 'Review' : 'View'}
                  <ChevronRight />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!items.length && <Empty>No interviews here yet.</Empty>}
    </div>
  )
}
function periodText(now: number, prev: number, unit = '') {
  if (!prev) return now ? 'New' : '—'
  let d = unit ? now - prev : Math.round(((now - prev) / prev) * 100)
  return (d > 0 ? '+' : '') + d + (unit || '%')
}
export function Dashboard({
  org,
  go,
  select,
  invite,
  analytics = false,
}: { analytics?: boolean } & Props) {
  const [days, range] = useState(30),
    [course, filter] = useState('')
  const names = Array.from(new Set(org.interviews.map((i) => i.programme)))
  const items = org.interviews.filter((i) => !course || course === i.programme)
  const s = stats(items, days),
    prev = stats(items, days, days)
  const backlog = s.seriesIn.map((_, k) =>
    Math.max(
      0,
      prev.awaiting.length +
        s.seriesIn.slice(0, k + 1).reduce((n, v, j) => n + v - s.seriesOut[j], 0),
    ),
  )
  const cards = [
    {
      label: 'Total interviews',
      num: s.cohort.length,
      prev: prev.cohort.length,
      detail: 'Invitations created in this period',
      icon: Video,
      data: s.seriesNew,
    },
    {
      label: 'Completion rate',
      num: s.pct,
      prev: prev.pct,
      detail: 'Share of invitations created in this period that were submitted',
      icon: CheckCheck,
      data: s.seriesNew.map((v, k) => (v ? Math.round((s.seriesDone[k] / v) * 100) : 0)),
    },
    {
      label: 'Awaiting review',
      num: s.awaiting.length,
      prev: prev.awaiting.length,
      detail: 'All outstanding submissions at the end of the period',
      icon: Clock3,
      data: backlog,
    },
    {
      label: 'Reviewed',
      num: s.reviews.length,
      prev: prev.reviews.length,
      detail: 'Reviews completed during this period',
      icon: ClipboardCheck,
      data: s.seriesOut,
    },
  ]
  return (
    <>
      <div className="pageTitle">
        <div>
          <h1>{analytics ? 'Analytics' : 'Overview'}</h1>
          <p>
            {analytics
              ? 'Compare performance across programmes.'
              : 'Interview activity across ' + org.name + '.'}
          </p>
        </div>
        <div className="flex wrap">
          {analytics && (
            <Select label="Programme" value={course} change={filter}>
              <option value="">All programmes</option>
              {names.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </Select>
          )}
          <span className="select date">
            <CalendarDays />
            <select aria-label="Date range" value={days} onChange={(e) => range(+e.target.value)}>
              {[7, 30, 90].map((n) => (
                <option key={n} value={n}>
                  Last {n} days
                </option>
              ))}
            </select>
            <ChevronDown />
          </span>
          {!analytics && (
            <button className="primary" onClick={invite}>
              <Plus />
              New interview
            </button>
          )}
        </div>
      </div>
      <section className="kpis">
        {cards.map(({ label, num, prev, data, icon: Icon, detail }, k) => {
          const d = periodText(num, prev, k === 1 ? ' pp' : '')
          return (
            <div key={k} className="card kpi" title={detail}>
              <div className="flex">
                <span className={'tile c' + k}>
                  <Icon />
                </span>
                {label}
              </div>
              <div className="row">
                <strong>
                  {num}
                  {k === 1 ? '%' : ''}
                </strong>
                <Spark index={k} a={data} />
              </div>
              <div className="change">
                <em
                  className={
                    num === prev ? 'neutral' : num > prev !== (k === 2) ? 'positive' : 'negative'
                  }
                >
                  {d}
                </em>
                vs prior {days} days
              </div>
            </div>
          )
        })}
      </section>
      <section className="split">
        <Trend a={s.seriesIn} b={s.seriesOut} days={days} />
        {analytics ? (
          <div className="card pad">
            <h2>Experience</h2>
            <div className="statrow">
              <Star />
              Applicant rating <b>{s.satisfaction ? s.satisfaction.toFixed(1) + ' / 5' : '—'}</b>
            </div>
            <div className="statrow">
              <Clock3 />
              Mean review time <b>{s.avgHours !== null ? s.avgHours.toFixed(1) + ' h' : '—'}</b>
            </div>
            <div className="statrow">
              <FileCheck2 />
              Submitted from period <b>{s.completed.length}</b>
            </div>
          </div>
        ) : (
          <Suggestions items={items} go={go} />
        )}
      </section>
      {analytics ? (
        <div className="card pad">
          <h2>Completion by programme</h2>
          <p>Based on invitations created in the last {days} days.</p>
          {names
            .filter((n) => !course || n === course)
            .map((n) => {
              const r = s.cohort.filter((i) => i.programme === n),
                done = r.filter((i) => i.submitted).length
              return (
                <div className="statrow" key={n}>
                  <GraduationCap />
                  {n}
                  <b>
                    {done} of {r.length}
                  </b>
                  <progress max={r.length || 1} value={done} />
                </div>
              )
            })}
          {!items.length && <Empty>No interviews in this workspace yet.</Empty>}
        </div>
      ) : (
        <section className="card">
          <div className="tablehead row">
            <h2>
              Review queue <span className="counter">{s.awaiting.length}</span>
            </h2>
            <button className="link" onClick={() => go('Awaiting review')}>
              View all
              <ChevronRight />
            </button>
          </div>
          <Rows
            queue
            items={[...s.awaiting]
              .sort((a, b) => Date.parse(a.submitted!) - Date.parse(b.submitted!))
              .slice(0, 5)}
            select={select}
          />
        </section>
      )}
    </>
  )
}
function csv(items: Interview[]) {
  const cells = [
    [
      'ID',
      'Interviewee',
      'Programme',
      'Created',
      'Due',
      'Submitted',
      'Status',
      'Decision',
      'Reviewer',
    ],
    ...items.map((i) => [
      i.id,
      i.name,
      i.programme,
      i.created,
      i.due,
      i.submitted || '',
      state(i),
      i.review?.outcome || '',
      i.review?.by || '',
    ]),
  ]
  const rows = cells
    .map((a) =>
      a
        .map((v) => '"' + (/^[\s=+@-]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"')
        .join(','),
    )
    .join('\r\n')
  const l = document.createElement('a')
  l.download = 'Orivo-interviews.csv'
  l.href = URL.createObjectURL(new Blob([rows], { type: 'text/csv;charset=utf-8' }))
  l.click()
  setTimeout(() => URL.revokeObjectURL(l.href), 1000)
}
export function List({
  org,
  select,
  invite,
  filter,
  setFilter,
  queue = false,
}: Props & { filter: string; setFilter: (s: string) => void; queue?: boolean }) {
  const [search, query] = useState(''),
    [course, change] = useState(''),
    [page, to] = useState(0)
  const names = Array.from(new Set(org.interviews.map((i) => i.programme)))
  const rows = org.interviews
    .filter(
      (i) =>
        matches(i, filter) &&
        (!queue || state(i) === 'Awaiting review') &&
        (!course || i.programme === course) &&
        [i.id, i.name, i.email, i.programme].join(' ').toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      queue
        ? Date.parse(a.submitted!) - Date.parse(b.submitted!)
        : Date.parse(b.created) - Date.parse(a.created),
    )
  const n = Math.min(page, Math.max(0, Math.ceil(rows.length / 12) - 1))
  return (
    <>
      <div className="pageTitle">
        <div>
          <h1>{queue ? 'Review queue' : 'Interviews'}</h1>
          <p>
            {queue
              ? 'Oldest submissions appear first.'
              : 'Manage invitations and track each submission.'}
          </p>
        </div>
        <div className="flex">
          <button className="secondary" disabled={!rows.length} onClick={() => csv(rows)}>
            <Download />
            Export CSV
          </button>
          {!queue && (
            <button className="primary" onClick={invite}>
              <Plus />
              New interview
            </button>
          )}
        </div>
      </div>
      <div className="card">
        <div className="tools flex wrap">
          <span className="search">
            <Search />
            <input
              placeholder="Search interviews"
              aria-label="Search interviews"
              value={search}
              onChange={(e) => {
                query(e.target.value)
                to(0)
              }}
            />
          </span>
          <Select
            label="Filter status"
            value={filter}
            change={(s) => {
              setFilter(s)
              to(0)
            }}
          >
            {(queue ? ['Awaiting review', 'Waiting 48h+'] : filterNames).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </Select>
          <Select
            label="Filter programme"
            value={course}
            change={(s) => {
              change(s)
              to(0)
            }}
          >
            <option value="">All programmes</option>
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </Select>
        </div>
        <Rows items={rows.slice(n * 12, n * 12 + 12)} select={select} />
        <div className="row foot">
          <small>{rows.length} interviews</small>
          <div className="flex">
            <button
              aria-label="Previous page"
              className="icon"
              disabled={!n}
              onClick={() => to(n - 1)}
            >
              <ChevronLeft />
            </button>
            {n + 1} / {Math.max(1, Math.ceil(rows.length / 12))}
            <button
              aria-label="Next page"
              className="icon"
              disabled={rows.length <= (n + 1) * 12}
              onClick={() => to(n + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
