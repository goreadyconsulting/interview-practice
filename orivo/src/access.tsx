import { useState, memo, type ReactNode } from 'react'
import {
  Video,
  ClipboardCheck,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  PlayCircle,
  FileText,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react'
import { type View, titleCase } from './model'
import { Brand, AsyncForm, ErrorBox } from './shared'
import { supa, url, guestId, invitation, request } from './data'

const Voice = memo(function Voice() {
  // A ribbon drawn around the central voice bars. No media permissions needed.
  const traces = Array.from({ length: 106 }, (_, j) => {
    const t = j / 105
    const path =
      Array.from({ length: 155 }, (_, k) => {
        const a = (k * Math.PI * 2) / 154
        const r = 172 + 32 * Math.cos(3 * a + 5 * t) + 13 * Math.sin(4 * a - 2 * t) + 43 * t
        const x = 350 + r * Math.cos(a) + 32 * Math.sin(a * 2 + 3 * t)
        const y = 280 + r * 0.92 * Math.sin(a) + 18 * Math.sin(2 * a - 6 * t)
        return (k ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)
      }).join('') + 'Z'
    return (
      <path
        key={j}
        d={path}
        stroke={j < 55 ? 'url(#iris)' : 'url(#orchid)'}
        strokeOpacity={0.34 + 0.32 * Math.abs(Math.cos(j / 18))}
        strokeWidth={j % 15 === 0 ? 1.35 : 0.8}
      />
    )
  })
  return (
    <svg className="voiceArt" viewBox="0 0 700 555" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="iris" x1="0" x2="1" y1="0" y2=".8">
          <stop stopColor="#67f1ff" />
          <stop offset=".32" stopColor="#a799ff" />
          <stop offset=".65" stopColor="#8d53ff" />
          <stop offset="1" stopColor="#ff91e7" />
        </linearGradient>
        <linearGradient id="orchid" x1="0" y1="1" x2="1" y2=".2">
          <stop stopColor="#7673ff" />
          <stop offset=".42" stopColor="#7a57ff" />
          <stop offset=".8" stopColor="#f18afe" />
          <stop offset="1" stopColor="#fac3ed" />
        </linearGradient>
        <radialGradient id="aura">
          <stop stopColor="#39257a" stopOpacity=".12" />
          <stop offset=".59" stopColor="#6135ef" stopOpacity=".24" />
          <stop offset="1" stopColor="#28185e" stopOpacity="0" />
        </radialGradient>
        <filter id="glow">
          <feGaussianBlur stdDeviation="11" />
        </filter>
      </defs>
      <circle cx="350" cy="275" r="338" fill="url(#aura)" />
      <g opacity=".57" filter="url(#glow)">
        {traces.filter((_, k) => k % 4 === 0)}
      </g>
      {traces}
      <g transform="translate(350,278)" strokeLinecap="round" strokeWidth="9">
        {[12, 33, 74, 42, 103, 67, 36, 54, 22, 10].map((h, i) => (
          <path
            key={i}
            stroke={i === 0 || i === 9 ? '#ae9cff' : '#f4f1ff'}
            d={'M' + (i * 16 - 72) + ' ' + -h / 2 + 'v' + h}
          />
        ))}
      </g>
    </svg>
  )
})
export function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="entry">
      <section className="identity">
        <Brand />
        <Voice />
        <div className="identityText">
          <h2>
            From first question
            <br />
            to final review.
          </h2>
          <p>One workspace for video interviews, feedback and admissions decisions.</p>
        </div>
      </section>
      <section className="entryForm">
        <div className="authBody">{children}</div>
        <a className="cvLink" href="./practice/">
          <FileText />
          Practising for a job? <b>Try CV practice</b>
        </a>
      </section>
    </div>
  )
}
export function Password({ fresh = false }: { fresh?: boolean }) {
  const [visible, toggle] = useState(false)
  return (
    <div className="inputBox">
      <LockKeyhole />
      <input
        aria-label={fresh ? 'New password' : 'Password'}
        name="password"
        required
        autoComplete={fresh ? 'new-password' : 'current-password'}
        minLength={fresh ? 10 : 1}
        type={visible ? 'text' : 'password'}
        placeholder={fresh ? 'At least 10 characters' : 'Enter your password'}
      />
      <button
        type="button"
        aria-label={visible ? 'Hide password' : 'Show password'}
        onClick={() => toggle(!visible)}
      >
        {visible ? <EyeOff /> : <Eye />}
      </button>
    </div>
  )
}
export function Login({
  start,
  back,
  success,
  error,
}: {
  start: View
  back: (v: View) => void
  success: (v: View) => Promise<void>
  error: string
}) {
  const [who, choose] = useState(start)
  const [mode, set] = useState<'login' | 'signup' | 'reset'>('login')
  const [message, note] = useState(''),
    [address, email] = useState('')
  const registering = mode === 'signup',
    reset = mode === 'reset'
  function change(m: typeof mode) {
    set(m)
    note('')
  }
  function select(v: View) {
    choose(v)
    sessionStorage.setItem('orivo.role', v)
    history.replaceState({}, '', url() + '?login=' + v)
    note('')
  }
  return (
    <Frame>
      {supa ? (
        <>
          <div className="entryHeading">
            <h1>
              {reset ? 'Reset your password' : registering ? 'Create your account' : 'Welcome back'}
            </h1>
            <p>
              {reset
                ? 'Enter your email to request a recovery link.'
                : registering
                  ? who === 'reviewer'
                    ? 'Join a review team or set up your institution.'
                    : 'Use the email on your interview invitation.'
                  : 'Sign in to your Orivo workspace.'}
            </p>
          </div>
          {!reset && (
            <div className="seg" role="group" aria-label="Choose a role">
              {(['interviewee', 'reviewer'] as View[]).map((r) => (
                <button
                  type="button"
                  aria-pressed={r === who}
                  key={r}
                  className={who === r ? 'active' : ''}
                  onClick={() => select(r)}
                >
                  {r === 'reviewer' ? <ClipboardCheck /> : <Video />}
                  {titleCase(r)}
                </button>
              ))}
            </div>
          )}
          <ErrorBox msg={error} />
          {message ? (
            <div className="stack">
              <div className="success" role="status">
                <CheckCircle2 />
                {message}
              </div>
              <button className="primary" onClick={() => change('login')}>
                Back to sign in
              </button>
            </div>
          ) : (
            <AsyncForm
              key={mode + who}
              submit={registering ? 'Create account' : reset ? 'Send reset link' : 'Sign in'}
              action={async (f) => {
                const userEmail = String(f.get('email')).trim().toLowerCase(),
                  password = String(f.get('password'))
                sessionStorage.setItem('orivo.role', who)
                if (reset) {
                  const r = await supa!.auth.resetPasswordForEmail(userEmail, {
                    redirectTo: url() + '?recovery=1',
                  })
                  if (r.error) throw r.error
                  note(
                    'If your account is eligible, a reset link will arrive by email. Open it in this browser.',
                  )
                  return
                }
                const r = registering
                  ? await supa!.auth.signUp({
                      email: userEmail,
                      password,
                      options: { emailRedirectTo: url() },
                    })
                  : await supa!.auth.signInWithPassword({ email: userEmail, password })
                if (r.error) {
                  if (
                    /not authorized|email_address_not_authorized|email rate limit|error sending confirmation/i.test(
                      r.error.code + ' ' + r.error.message,
                    )
                  )
                    throw Error(
                      'Email delivery is unavailable for this address. Contact the workspace administrator.' +
                        (who === 'interviewee'
                          ? ' You can also request a one-time interview link.'
                          : ''),
                    )
                  throw r.error
                }
                if (!r.data.session) {
                  note('Check your email and open the confirmation link in this browser.')
                  return
                }
                await success(who)
              }}
            >
              <label>
                Email address
                <div className="inputBox">
                  <Mail />
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    name="email"
                    value={address}
                    onChange={(e) => email(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
              </label>
              {!reset && (
                <div className="pwField">
                  <div className="row">
                    <span>Password</span>
                    {!registering && (
                      <button type="button" className="link" onClick={() => change('reset')}>
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <Password fresh={registering} />
                </div>
              )}
              {registering && (
                <small>
                  During the pilot, confirmation emails are limited to project team addresses.{' '}
                  {who === 'interviewee'
                    ? 'If you received a one-time link, open it directly.'
                    : 'Ask your administrator about reviewer access.'}
                </small>
              )}
            </AsyncForm>
          )}
          {!message && (
            <div className="regLink">
              {mode === 'login' ? (
                <>
                  New to Orivo?{' '}
                  <button className="link" onClick={() => change('signup')}>
                    Create account
                  </button>
                </>
              ) : (
                <button className="link" onClick={() => change('login')}>
                  Back to sign in
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="entryHeading">
          <h1>Try Orivo</h1>
          <p>Live accounts are turned off in this local build.</p>
        </div>
      )}
      <div className="orDivider">or</div>
      <button className="secondary tourButton" onClick={() => back(who)}>
        <PlayCircle />
        Explore the demo
      </button>
    </Frame>
  )
}
export function Redeem({ done }: { done: () => Promise<void> }) {
  return (
    <Frame>
      <div className="entryHeading">
        <span className="tile c0">
          <ShieldCheck />
        </span>
        <h1>Your interview invitation</h1>
        <p>
          Only open this link if the invitation is for you. Use a private device and the same
          browser throughout your interview.
        </p>
      </div>
      {supa && /^[a-f0-9]{64}$/.test(invitation) ? (
        <AsyncForm
          submit="Accept invitation"
          action={async () => {
            const existing = (await supa!.auth.getSession()).data.session
            if (!existing) {
              const result = await supa!.auth.signInAnonymously()
              if (result.error) throw result.error
            }
            await request('claim', { id: guestId, token: invitation })
            await done()
          }}
        >
          <div className="note">
            Accepting reserves the interview for this browser. You can reopen the original link here
            to resume. Clearing browser data or signing out will end your access.
          </div>
        </AsyncForm>
      ) : (
        <ErrorBox msg="Open the complete invitation link from your institution, or return to the browser you used to accept it." />
      )}
      <a className="link" href={url()}>
        Return to sign in
      </a>
    </Frame>
  )
}
