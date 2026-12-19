import { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  Video,
  ClipboardCheck,
  ChartNoAxesCombined,
  Files,
  Users,
  ChevronsUpDown,
  Building2,
  Check,
  LogIn,
  LogOut,
  ArrowLeftRight,
  Menu,
  X,
  ChevronRight,
  RotateCw,
  UserRound,
  LoaderCircle,
  CircleHelp,
} from 'lucide-react'
import { state, label, type Account, type View, type Interview, titleCase } from './model'
import { preview, simulate, request, supa, clearPreview, url, type Save } from './data'
import { Dashboard, List } from './dashboard'
import { Invitation, Templates, Team, Review } from './manage'
import { Session, Portal } from './interview'
import { AsyncForm, Avatar, Brand, Modal, ErrorBox, err } from './shared'
import './style.css'
import './entry.css'
import { Frame, Login, Password, Redeem } from './access'
import { guestId } from './data'

const requested = new URLSearchParams(location.search).get('login')
const role: View = requested === 'reviewer' ? 'reviewer' : 'interviewee'
const initialView = () =>
  requested
    ? role
    : sessionStorage.getItem('orivo.role') === 'reviewer'
      ? 'reviewer'
      : 'interviewee'
type Page =
  | 'Overview'
  | 'Interviews'
  | 'Review queue'
  | 'Analytics'
  | 'Question sets'
  | 'Team'
  | 'My interviews'
function App() {
  const [account, assign] = useState<Account | null>(null),
    [demo, trial] = useState(true),
    [login, showLogin] = useState(false),
    [ready, prepared] = useState(false),
    [recovery, recover] = useState(false)
  const [view, switchView] = useState<View>(initialView),
    [orgId, setOrg] = useState(''),
    [page, go] = useState<Page>('Overview')
  const [modal, modalSet] = useState(''),
    [selection, pick] = useState(''),
    [filter, change] = useState('All statuses'),
    [error, fail] = useState(''),
    [pending, wait] = useState(false),
    [menu, toggle] = useState(false),
    [refresh, count] = useState(0)

  const org =
    account?.orgs.find((o) => o.id === orgId) ||
    account?.orgs.find((o) =>
      view === 'reviewer'
        ? o.role !== 'interviewee'
        : o.role === 'interviewee' || o.interviews.some((i) => i.email === account.email),
    ) ||
    account?.orgs[0]
  const item = org?.interviews.find((i) => i.id === selection)
  const candidate = view === 'interviewee'
  const canReview = org && org.role !== 'interviewee'
  const n = org?.interviews.filter((i) => state(i) === 'Awaiting review').length || 0
  function nav(p: Page) {
    go(p)
    change(p === 'Review queue' ? 'Awaiting review' : 'All statuses')
    pick('')
    toggle(false)
    modalSet('')
    window.scrollTo(0, 0)
  }
  function changeView(v: View) {
    switchView(v)
    sessionStorage.setItem('orivo.role', v)
    nav(v === 'reviewer' ? 'Overview' : 'My interviews')
  }
  async function loadLive(v: View) {
    let a = (await request('load')) as Account
    assign(a)
    trial(false)
    setOrg('')
    const initial = a.guest ? 'interviewee' : v
    changeView(initial)
    if (initial === 'reviewer' && !a.orgs.some((o) => o.role !== 'interviewee'))
      modalSet('workspace')
    showLogin(false)
    fail('')
    history.replaceState({}, '', url() + (guestId ? '?guest=' + guestId : ''))
  }
  function enterDemo(v: View = 'reviewer') {
    trial(true)
    assign(preview())
    setOrg('')
    changeView(v)
    showLogin(false)
    fail('')
    history.replaceState({}, '', url() + '?demo=' + v)
  }
  function signIn() {
    showLogin(true)
    history.replaceState({}, '', url() + '?login=' + view)
    modalSet('')
    toggle(false)
  }
  async function leave() {
    try {
      await supa?.auth.signOut({ scope: 'local' })
    } finally {
      location.replace(guestId ? url() : url() + '?login=' + view)
    }
  }
  useEffect(() => {
    let active = true
    const sub = supa?.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') recover(true)
      if (event === 'SIGNED_OUT' && !session && active) {
        assign(null)
        trial(false)
        showLogin(true)
        pick('')
        modalSet('')
        setOrg('')
      }
    })
    async function init() {
      try {
        const user = (await supa?.auth.getSession())?.data.session
        if (!active) return
        if (user) {
          if (!guestId && new URLSearchParams(location.search).has('recovery')) {
            recover(true)
            return
          }
          await loadLive(initialView())
        } else {
          const params = new URLSearchParams(location.search)
          if (params.has('demo') && !guestId && !requested)
            enterDemo(params.get('demo') === 'interviewee' ? 'interviewee' : 'reviewer')
          else {
            if (!guestId && (params.has('error') || params.has('recovery') || params.has('code')))
              fail(
                'This email link could not be verified. Open a new link in the same browser that requested it.',
              )
            showLogin(true)
          }
        }
      } catch (e) {
        if (!guestId) fail(err(e))
        showLogin(true)
      } finally {
        prepared(true)
      }
    }
    init()
    return () => {
      active = false
      sub?.data.subscription.unsubscribe()
    }
  }, [])
  async function reload() {
    wait(true)
    fail('')
    try {
      assign(demo ? preview() : await request('load'))
      count((v) => v + 1)
    } catch (e) {
      fail(err(e))
    } finally {
      wait(false)
    }
  }
  const save: Save = async (action, cmd = {}) => {
    const p = { ...cmd, org: org?.id }
    if (demo) {
      const a = simulate(account!, action, p)
      assign(a)
      if (action === 'create') setOrg(a.orgs.at(-1)!.id)
    } else {
      const result = await request(action, p)
      try {
        const a = await request('load')
        assign(a)
      } catch {
        throw Error('Saved, but unable to reload. Please refresh before continuing.')
      }
      if (action === 'create') setOrg(result)
      if (action === 'invite') return result
    }
  }
  if (!ready)
    return (
      <div className="loading">
        <LoaderCircle className="spin" />
        Opening Orivo…
      </div>
    )
  if (guestId && !account) return <Redeem done={() => loadLive('interviewee')} />
  if (recovery)
    return (
      <Frame>
        <h1>Choose a password</h1>
        <AsyncForm
          submit="Update password"
          action={async (f) => {
            const r = await supa!.auth.updateUser({ password: String(f.get('password')) })
            if (r.error) throw r.error
            await loadLive(view)
            recover(false)
          }}
        >
          <div className="pwField">
            New password
            <Password fresh />
          </div>
        </AsyncForm>
        <a className="link" href={url()}>
          Cancel
        </a>
      </Frame>
    )
  if (login) return <Login start={view} back={enterDemo} success={loadLive} error={error} />
  if (!account)
    return (
      <div className="loading">
        <LoaderCircle className="spin" />
        Opening Orivo…
      </div>
    )
  const close = () => modalSet('')
  const actions = { org: org!, demo, save }
  const common = {
    org: org!,
    go: (s: string) => {
      nav(['Awaiting review', 'Waiting 48h+'].includes(s) ? 'Review queue' : 'Interviews')
      change(s)
    },
    select: (i: Interview) => {
      pick(i.id)
      modalSet('review')
    },
    invite: () => modalSet('invite'),
  }
  const activePage = candidate ? 'My interviews' : page === 'My interviews' ? 'Overview' : page
  const buttons = [
    ['Overview', LayoutDashboard],
    ['Interviews', Video],
    ['Review queue', ClipboardCheck],
    ['Analytics', ChartNoAxesCombined],
    ['Question sets', Files],
    ['Team', Users],
  ] as const
  const inSession = candidate && item
  if (inSession)
    return (
      <div className="studio">
        <div className="studioHead">
          <Brand />
          <b>{demo ? 'Practice workspace' : org!.name}</b>
        </div>
        <div className="content">
          <Session key={item.id} i={item} demo={demo} save={save} exit={() => pick('')} />
        </div>
      </div>
    )
  const navButton = ([name, Icon]: (typeof buttons)[number]) => (
    <button key={name} className={activePage === name ? 'current' : ''} onClick={() => nav(name)}>
      <Icon />
      {name}
      {name === 'Review queue' && !!n && <small>{n}</small>}
    </button>
  )
  return (
    <div className="shell">
      {menu && (
        <button aria-label="Close navigation" className="overlay" onClick={() => toggle(false)} />
      )}
      <aside className={menu ? 'open' : ''}>
        <div className="row">
          <Brand />
          <button aria-label="Close" className="mobile icon" onClick={() => toggle(false)}>
            <X />
          </button>
        </div>
        <button className="org" onClick={() => modalSet('workspace')}>
          <span>
            <Building2 />
          </span>
          <div>
            <b title={org?.name}>
              {org?.id === 'sample' ? 'Westbridge' : org?.name || 'Choose institution'}
            </b>
            <small>
              {demo
                ? 'Demo workspace'
                : candidate
                  ? 'Interviewee'
                  : titleCase(org?.role || 'reviewer')}
            </small>
          </div>
          <ChevronsUpDown />
        </button>
        <nav>
          <small>Workspace</small>
          {candidate ? (
            <button className="current" onClick={() => nav('My interviews')}>
              <Video />
              My interviews
            </button>
          ) : canReview ? (
            <>
              {buttons.slice(0, 4).map(navButton)}
              <small>Management</small>
              {navButton(buttons[4])}
              {org.role === 'admin' && navButton(buttons[5])}
            </>
          ) : (
            <button onClick={() => modalSet('workspace')}>
              <Building2 />
              Workspaces
            </button>
          )}
        </nav>
        <div className="bottom">
          {!account.guest && (
            <button
              className="swap"
              onClick={() => changeView(candidate ? 'reviewer' : 'interviewee')}
            >
              <ArrowLeftRight />
              {candidate ? 'Reviewer' : 'Interviewee'} view
            </button>
          )}
          <button className="person" onClick={() => modalSet('account')}>
            <Avatar name={label(account.email)} />
            <div>
              <b>{label(account.email)}</b>
              <small>
                {candidate ? 'Interviewee' : demo ? 'Reviewer' : titleCase(org?.role || 'Account')}
              </small>
            </div>
            <ChevronsUpDown />
          </button>
        </div>
      </aside>
      <main>
        <header>
          <div className="flex crumbs">
            <button className="icon mobile" aria-label="Menu" onClick={() => toggle(true)}>
              <Menu />
            </button>
            <span>{candidate ? 'Interviewee' : 'Reviewer'} workspace</span>
            <ChevronRight />
            <strong>{activePage}</strong>
          </div>
          <div className="flex headActions">
            {demo && <span className="demoTag">Preview</span>}
            <button
              className="icon"
              onClick={reload}
              title="Refresh data"
              aria-label="Refresh data"
              disabled={pending}
            >
              <RotateCw key={refresh} className={pending ? 'spin' : 'single'} />
            </button>
            <button
              className="icon"
              onClick={() => modalSet('help')}
              title="Help"
              aria-label="Help"
            >
              <CircleHelp />
            </button>
            {demo ? (
              <button className="secondary sign" onClick={signIn}>
                <LogIn />
                Sign in
              </button>
            ) : (
              <button className="icon" aria-label="Account" onClick={() => modalSet('account')}>
                <UserRound />
              </button>
            )}
          </div>
        </header>
        <div className="content">
          <ErrorBox msg={error} />
          {candidate && org ? (
            <Portal
              org={org}
              email={account.email}
              demo={demo}
              open={(i) => {
                pick(i.id)
                window.scrollTo(0, 0)
              }}
            />
          ) : !org || !canReview ? (
            <div className="card pad compact stack">
              <span className="tile c0">
                <Building2 />
              </span>
              <h1>{candidate ? 'Waiting for an invitation' : 'Your workspace'}</h1>
              <p>
                Signed in as {account.email}.{' '}
                {candidate
                  ? 'Ask your institution to add this address, then refresh.'
                  : 'Choose a workspace where you are a reviewer, or set up your own institution.'}
              </p>
              {!candidate && (
                <button className="primary" onClick={() => modalSet('workspace')}>
                  Manage workspaces
                </button>
              )}
              <button className="secondary" onClick={reload}>
                Refresh invitations
              </button>
            </div>
          ) : activePage === 'Analytics' || activePage === 'Overview' ? (
            <Dashboard
              key={org.id + activePage}
              {...common}
              analytics={activePage === 'Analytics'}
            />
          ) : activePage === 'Question sets' ? (
            <Templates {...actions} />
          ) : activePage === 'Team' && org.role === 'admin' ? (
            <Team {...actions} />
          ) : (
            <List
              key={org.id + activePage}
              {...common}
              filter={filter}
              setFilter={change}
              queue={activePage === 'Review queue'}
            />
          )}
        </div>
      </main>
      {modal === 'invite' && <Invitation {...actions} close={close} />}
      {modal === 'review' && item && (
        <Review {...actions} i={item} close={close} own={item.email === account.email} />
      )}
      {modal === 'workspace' && (
        <Modal title="Workspaces" close={close}>
          <div className="stack">
            {account.orgs.map((o) => (
              <button
                key={o.id}
                className="secondary choose"
                onClick={() => {
                  setOrg(o.id)
                  changeView(o.role === 'interviewee' ? 'interviewee' : 'reviewer')
                }}
              >
                <Building2 />
                {o.name} · {titleCase(o.role)}
                {org?.id === o.id && <Check />}
              </button>
            ))}
            {!account.guest && (!account.orgs.some((o) => o.role === 'admin') || demo) && (
              <AsyncForm
                submit="Create workspace"
                action={async (f) => {
                  const name = String(f.get('name')).trim()
                  if (name.length < 2) throw Error('Enter your institution name.')
                  await save('create', { name })
                  changeView('reviewer')
                }}
              >
                <label>
                  New institution
                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    name="name"
                    placeholder="Institution name"
                  />
                </label>
                <small>
                  {demo
                    ? 'Creates an isolated practice workspace in this browser.'
                    : 'You will be administrator of this new workspace.'}
                </small>
              </AsyncForm>
            )}
            {demo && (
              <button className="link" onClick={signIn}>
                Sign in to a live workspace
              </button>
            )}
          </div>
        </Modal>
      )}
      {modal === 'account' && (
        <Modal title="Account" close={close}>
          <div className="stack">
            <h3>{account.email}</h3>
            {demo ? (
              <>
                <p>
                  Fictional preview data and practice recordings are stored in this browser.
                  Resetting removes all preview changes.
                </p>
                <button className="primary" onClick={signIn}>
                  Sign in
                </button>
                <button className="secondary" onClick={() => modalSet('reset')}>
                  Reset preview
                </button>
              </>
            ) : (
              <>
                {account.guest && (
                  <div className="note">
                    Signing out ends your one-time access. Finish your interview before signing out.
                  </div>
                )}
                <button className="secondary" onClick={leave}>
                  <LogOut />
                  Sign out
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
      {modal === 'reset' && (
        <Modal title="Reset this preview?" close={close}>
          <AsyncForm
            submit="Clear preview and recordings"
            action={async () => {
              await clearPreview()
              enterDemo()
            }}
          >
            <p>
              Practice interviews and saved videos in this browser will be permanently removed. Live
              data is unaffected.
            </p>
          </AsyncForm>
        </Modal>
      )}
      {modal === 'help' && (
        <Modal title="Using Orivo" close={close}>
          <div className="stack">
            {demo && (
              <p className="note">
                This preview uses sample records. To test both sides, switch to Interviewee view,
                finish the practice interview, then find Maya Ellis in the review queue.
              </p>
            )}
            <h3>Interviewees</h3>
            <p>
              Open your one-time link or sign in with your invited email. Check your camera and
              microphone, record each answer and save it. Submit at the end to receive your
              reference.
            </p>
            <h3>Reviewers</h3>
            <p>
              Create an interview, then share the sign-in link yourself. Review the submitted
              answers and record your recommendation. Suggestions flag deadlines, delays and missing
              evidence using rules.
            </p>
            <h3>Administrators</h3>
            <p>
              Create your institution under Workspaces. Use Team to grant reviewer access. Staff
              need verified accounts. Use one-time links to invite applicants without an account.
            </p>
            <h3>How statistics work</h3>
            <p>
              Completion is the share of invitations created in a period that were submitted.
              Outstanding reviews include older submissions. Activity groups submissions and
              completed reviews by event date. Comparisons use the preceding period.
            </p>
          </div>
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
