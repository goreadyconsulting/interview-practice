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

const requested = new URLSearchParams(location.search).get('login')
const role: View = requested === 'interviewee' ? 'interviewee' : 'reviewer'
const initialView = () =>
  requested
    ? role
    : sessionStorage.getItem('orivo.role') === 'interviewee'
      ? 'interviewee'
      : 'reviewer'
type Page =
  | 'Overview'
  | 'Interviews'
  | 'Review queue'
  | 'Analytics'
  | 'Question sets'
  | 'Team'
  | 'My interviews'
function Login({
  start,
  back,
  success,
}: {
  start: View
  back: () => void
  success: (v: View) => Promise<void>
}) {
  const [who, choose] = useState(start),
    [mode, set] = useState<'login' | 'signup' | 'reset'>('login'),
    [message, note] = useState('')
  if (!supa) {
    return (
      <div className="signin">
        <div className="loginPanel">
          <Brand />
          <h1>Practice workspace</h1>
          <p>
            This build uses sample data on this device. Live sign-in requires a configured Supabase
            project.
          </p>
          <button className="primary" onClick={back}>
            Explore sample workspace
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="signin">
      <div className="loginPanel">
        <Brand />
        <div>
          <h1>
            {mode === 'login'
              ? 'Welcome back'
              : mode === 'signup'
                ? 'Create an account'
                : 'Reset your password'}
          </h1>
          <p>
            {mode === 'reset'
              ? 'Request a password reset by email.'
              : 'Access your interview workspace.'}
          </p>
        </div>
        <div className="seg">
          {(['interviewee', 'reviewer'] as View[]).map((r) => (
            <button key={r} onClick={() => choose(r)} className={who === r ? 'active' : ''}>
              {r === 'reviewer' ? <ClipboardCheck /> : <Video />}
              {titleCase(r)}
            </button>
          ))}
        </div>
        <AsyncForm
          key={mode}
          action={async (f) => {
            if (!supa) throw Error('Live accounts are not connected.')
            note('')
            const email = String(f.get('email')).toLowerCase().trim(),
              password = String(f.get('password'))
            sessionStorage.setItem('orivo.role', who)
            if (mode === 'reset') {
              const { error } = await supa.auth.resetPasswordForEmail(email, {
                redirectTo: url() + '?recovery=1',
              })
              if (error) throw error
              note('Check your email for the recovery link.')
              return
            }
            const { data, error } =
              mode === 'signup'
                ? await supa.auth.signUp({ email, password, options: { emailRedirectTo: url() } })
                : await supa.auth.signInWithPassword({ email, password })
            if (error) throw error
            if (!data.session) {
              note('Check your email to confirm the account, then return here to sign in.')
              set('login')
              return
            }
            await success(who)
          }}
          submit={
            mode === 'signup'
              ? 'Create account'
              : mode === 'reset'
                ? 'Send recovery link'
                : 'Sign in as ' + who
          }
        >
          <label>
            Email address
            <input
              name="email"
              autoComplete="email"
              type="email"
              required
              placeholder="name@example.edu"
            />
          </label>
          {mode !== 'reset' && (
            <label>
              Password
              <input
                required
                name="password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={mode === 'signup' ? 10 : 1}
                placeholder={mode === 'signup' ? 'At least 10 characters' : 'Your password'}
              />
            </label>
          )}
          {message && <div className="success">{message}</div>}
          <small>
            {who === 'reviewer'
              ? 'Review access requires a team invitation or your own institution workspace.'
              : 'Use the same email address as your interview invitation.'}
          </small>
        </AsyncForm>
        <div className="row wrap">
          <button
            className="link"
            onClick={() => {
              set(mode === 'login' ? 'signup' : 'login')
              note('')
            }}
          >
            {mode === 'login' ? 'Create account' : 'Back to sign in'}
          </button>
          {mode === 'login' && (
            <button
              className="link"
              onClick={() => {
                set('reset')
                note('')
              }}
            >
              Forgot password?
            </button>
          )}
        </div>
        <button className="secondary" onClick={back}>
          Explore sample workspace
        </button>
      </div>
    </div>
  )
}
function App() {
  const [account, assign] = useState<Account | null>(null),
    [demo, trial] = useState(true),
    [login, showLogin] = useState(!!requested),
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
    changeView(v)
    showLogin(false)
    fail('')
    history.replaceState({}, '', url())
  }
  function enterDemo(v: View = 'reviewer') {
    trial(true)
    assign(preview())
    setOrg('')
    changeView(v)
    showLogin(false)
    fail('')
    history.replaceState({}, '', url())
  }
  function signIn() {
    showLogin(true)
    modalSet('')
    toggle(false)
  }
  async function leave() {
    try {
      await supa?.auth.signOut({ scope: 'local' })
    } finally {
      enterDemo(view)
      signIn()
    }
  }
  useEffect(() => {
    let active = true
    const sub = supa?.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') recover(true)
      if (event === 'SIGNED_OUT' && !session && active) {
        assign(preview())
        trial(true)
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
          if (new URLSearchParams(location.search).has('recovery')) recover(true)
          await loadLive(initialView())
        } else {
          assign(preview())
          trial(true)
        }
      } catch (e) {
        fail(err(e))
        assign(preview())
        showLogin(true)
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
    }
  }
  if (recovery)
    return (
      <div className="signin">
        <div className="loginPanel">
          <Brand />
          <h1>Choose a password</h1>
          <AsyncForm
            submit="Update password"
            action={async (f) => {
              const r = await supa!.auth.updateUser({ password: String(f.get('password')) })
              if (r.error) throw r.error
              recover(false)
              await loadLive(view)
            }}
          >
            <label>
              New password
              <input required minLength={10} type="password" name="password" />
            </label>
          </AsyncForm>
        </div>
      </div>
    )
  if (login)
    return (
      <>
        {error && <ErrorBox msg={error} />}
        <Login start={view} back={() => enterDemo()} success={loadLive} />
      </>
    )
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
          <button
            className="swap"
            onClick={() => changeView(candidate ? 'reviewer' : 'interviewee')}
          >
            <ArrowLeftRight />
            {candidate ? 'Reviewer' : 'Interviewee'} view
          </button>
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
            {(!account.orgs.some((o) => o.role === 'admin') || demo) && (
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
              <button className="secondary" onClick={leave}>
                <LogOut />
                Sign out
              </button>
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
              Sign in with your invited email. Check your camera and microphone, record each answer
              and save it. Submit at the end to receive your reference.
            </p>
            <h3>Reviewers</h3>
            <p>
              Create an interview, then share the sign-in link yourself. Review the submitted
              answers and record your recommendation. Suggestions flag deadlines, delays and missing
              evidence using rules.
            </p>
            <h3>Administrators</h3>
            <p>
              Create your institution under Workspaces. Use Team to grant reviewer access. Access to
              this private site is separate from an Orivo account.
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
