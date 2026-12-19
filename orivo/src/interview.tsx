import { storageLocation } from './config'
import { useEffect, useState, useRef } from 'react'
import {
  Video,
  Volume2,
  Mic,
  CheckCircle2,
  Square,
  RotateCcw,
  PauseCircle,
  Check,
  SkipForward,
  Play,
  LoaderCircle,
} from 'lucide-react'
import { type Interview, type Org, state, fmt, mins } from './model'
import { type Save, upload } from './data'
import { ErrorBox, Empty, AsyncForm, Badge, err } from './shared'
import { Player } from './manage'

export function Portal({
  org,
  email,
  open,
  demo,
}: {
  org: Org
  email: string
  open: (i: Interview) => void
  demo: boolean
}) {
  const items = org.interviews.filter((i) => i.email === email || org.role === 'interviewee')
  return (
    <>
      <div className="pageTitle">
        <div>
          <h1>My interviews</h1>
          <p>
            {org.name} · {email}
          </p>
        </div>
      </div>
      {demo && (
        <p className="note">
          Practice mode saves your answers on this device. Use fictional details. You can clear
          recordings from the account menu.
        </p>
      )}
      <div className="grid2">
        {items.map((i) => (
          <div className="card pad stack" key={i.id}>
            <div className="row">
              <span className="tile c0">
                <Video />
              </span>
              <Badge status={i.submitted ? 'Submitted' : state(i)} />
            </div>
            <h2>{i.programme}</h2>
            <p>
              {i.name} · {i.questions.length} questions
            </p>
            <progress max={i.questions.length} value={i.answers.length} />
            <small>
              {i.submitted
                ? 'Submitted ' + fmt(i.submitted, true)
                : i.answers.length + ' saved · Due ' + fmt(i.due, true)}
            </small>
            <button className="primary" onClick={() => open(i)}>
              {i.submitted
                ? 'View receipt'
                : i.consent
                  ? 'Resume interview'
                  : 'Prepare for interview'}
            </button>
          </div>
        ))}
      </div>
      {!items.length && (
        <div className="card">
          <Empty>
            There are no interviews for this email address. Sign in with the address on your
            invitation.
          </Empty>
        </div>
      )}
    </>
  )
}
function stopStream(s: MediaStream | null) {
  s?.getTracks().forEach((t) => t.stop())
}
type Phase = 'ready' | 'recording' | 'processing' | 'recorded' | 'saving'
export function Session({
  i,
  save,
  exit,
  demo,
}: {
  i: Interview
  save: Save
  exit: () => void
  demo: boolean
}) {
  const [testSource, testMode] = useState(false),
    pattern = useRef(0)
  const [ready, setReady] = useState(false),
    [checked, consent] = useState(false),
    [recognise, optIn] = useState(false)
  const [error, fail] = useState(''),
    [loading, busy] = useState(false),
    [sound, meter] = useState(0)
  const [started, begin] = useState(false),
    [phase, step] = useState<Phase>('ready'),
    [seconds, tick] = useState(0),
    [local, setLocal] = useState(''),
    [read, say] = useState(false)
  const [rating, rate] = useState(0),
    [receipt, view] = useState(-1),
    [exitPrompt, ask] = useState(false)
  const preview = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream | null>(null),
    ctx = useRef<AudioContext | null>(null),
    raf = useRef(0)
  const recorder = useRef<MediaRecorder | null>(null),
    timer = useRef(0),
    blob = useRef<Blob | null>(null),
    path = useRef(''),
    transcript = useRef(''),
    speech = useRef<any>(null),
    alive = useRef(true),
    localRef = useRef('')
  const index = i.answers.length,
    total = i.questions.length,
    finished = index === total
  const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  function clearMedia() {
    cancelAnimationFrame(raf.current)
    cancelAnimationFrame(pattern.current)
    clearInterval(timer.current)
    speech.current?.abort()
    window.speechSynthesis?.cancel()
    if (recorder.current?.state === 'recording') {
      recorder.current.onstop = null
      recorder.current.stop()
    }
    stopStream(stream.current)
    stream.current = null
    ctx.current?.close().catch(() => {})
    ctx.current = null
    if (localRef.current) URL.revokeObjectURL(localRef.current)
  }
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      clearMedia()
    }
  }, [])
  useEffect(() => {
    if (preview.current) preview.current.srcObject = stream.current
  }, [ready, started, phase, index])
  useEffect(() => {
    if (finished) clearMedia()
  }, [finished])
  useEffect(() => {
    if (phase === 'ready') return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [phase])
  function simulatedSource(c: AudioContext) {
    const canvas = document.createElement('canvas')
    canvas.width = 800
    canvas.height = 480
    const g = canvas.getContext('2d')!
    function frame() {
      const time = performance.now() / 800
      g.fillStyle = '#242143'
      g.fillRect(0, 0, 800, 480)
      for (let k = 0; k < 39; k++) {
        const h = 10 + Math.sin(k * 0.37 + time) ** 2 * Math.exp(-((k - 19) ** 2) / 150) * 70
        g.fillStyle = k % 3 === 0 ? '#b7abff' : '#9380f4'
        g.beginPath()
        g.roundRect(167 + k * 12, 216 - h, 7, h * 2, 4)
        g.fill()
      }
      g.textAlign = 'center'
      g.font = 'bold 24px sans-serif'
      g.fillStyle = '#f0edff'
      g.fillText('Orivo  /  Test recording', 400, 360)
      pattern.current = requestAnimationFrame(frame)
    }
    frame()
    const v = canvas.captureStream(20),
      out = c.createMediaStreamDestination()
    const tone = c.createOscillator(),
      gain = c.createGain()
    tone.frequency.value = 240
    gain.gain.value = 0.02
    tone.connect(gain).connect(out)
    tone.start()
    v.addTrack(out.stream.getAudioTracks()[0])
    return v
  }
  async function check(test = false) {
    fail('')
    busy(true)
    setReady(false)
    clearMedia()
    testMode(test)
    if (test) optIn(false)
    try {
      if ((!test && !navigator.mediaDevices?.getUserMedia) || !window.MediaRecorder)
        throw Error('Use a recent browser with a camera and microphone on a secure connection.')
      const c = new AudioContext()
      ctx.current = c
      await c.resume()
      const s =
        test && demo
          ? simulatedSource(c)
          : await navigator.mediaDevices.getUserMedia({
              video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: 'user' },
              audio: { echoCancellation: true, noiseSuppression: true },
            })
      if (!alive.current) {
        stopStream(s)
        return
      }
      stream.current = s
      if (!s.getVideoTracks().length || !s.getAudioTracks().length)
        throw Error('Both camera and microphone are required.')
      const el = preview.current!
      el.srcObject = s
      await el.play()
      const a = c.createAnalyser()
      c.createMediaStreamSource(s).connect(a)
      const b = new Uint8Array(a.fftSize)
      function draw() {
        if (c.state === 'closed') return
        a.getByteTimeDomainData(b)
        let rms = Math.sqrt(b.reduce((t, v) => t + (v - 128) ** 2, 0) / b.length)
        meter(Math.round(Math.min(100, rms * 10)))
        raf.current = requestAnimationFrame(draw)
      }
      draw()
      await new Promise((r) => setTimeout(r, 650))
      if (!alive.current) return
      const canvas = document.createElement('canvas')
      canvas.width = 64
      canvas.height = 36
      const pen = canvas.getContext('2d')!
      pen.drawImage(el, 0, 0, 64, 36)
      const pixels = pen.getImageData(0, 0, 64, 36).data
      let brightness = 0
      for (let p = 0; p < pixels.length; p += 4)
        brightness += pixels[p] + pixels[p + 1] + pixels[p + 2]
      if (brightness / (64 * 36 * 3) < 12)
        throw Error('Your camera looks dark. Check lighting or open the shutter and retry.')
      setReady(true)
    } catch (ex) {
      clearMedia()
      fail('Device check failed. ' + err(ex) + ' Check permissions and retry.')
    } finally {
      busy(false)
    }
  }
  async function start() {
    if (!ready || !checked) return
    busy(true)
    fail('')
    try {
      if (!i.consent) await save('start', { id: i.id })
      begin(true)
    } catch (e) {
      fail(err(e))
    } finally {
      busy(false)
    }
  }
  function stop() {
    clearInterval(timer.current)
    if (recorder.current?.state === 'recording') {
      step('processing')
      recorder.current.stop()
      speech.current?.stop()
    }
  }
  function reset() {
    URL.revokeObjectURL(localRef.current)
    localRef.current = ''
    setLocal('')
    blob.current = null
    path.current = ''
    step('ready')
    tick(0)
    fail('')
  }
  function record() {
    fail('')
    window.speechSynthesis?.cancel()
    say(false)
    transcript.current = ''
    try {
      const s = stream.current
      if (!s || s.getTracks().some((t) => t.readyState !== 'live')) {
        begin(false)
        setReady(false)
        throw Error('Device disconnected. Check your camera and microphone again.')
      }
      const mimeType = ['video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm'].find((t) =>
        MediaRecorder.isTypeSupported(t),
      )
      const r = new MediaRecorder(s, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 950000,
        audioBitsPerSecond: 64000,
      })
      recorder.current = r
      const chunks: Blob[] = []
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      const now = Date.now()
      r.onerror = () => {
        clearInterval(timer.current)
        fail('Recording failed. Please try again.')
        step('ready')
        r.onstop = null
      }
      r.onstop = () => {
        if (!alive.current) return
        clearInterval(timer.current)
        speech.current?.stop()
        const data = new Blob(chunks, { type: r.mimeType || chunks[0]?.type || 'video/webm' })
        if (!data.size) {
          step('ready')
          fail('No recording was captured. Try again.')
          return
        }
        tick(Math.max(1, Math.round((Date.now() - now) / 1000)))
        blob.current = data
        localRef.current = URL.createObjectURL(data)
        setLocal(localRef.current)
        step('recorded')
      }
      r.start(1000)
      step('recording')
      tick(0)
      timer.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - now) / 1000)
        tick(sec)
        if (sec >= 90) stop()
      }, 250)
      if (Speech && recognise && !testSource)
        try {
          const t = new Speech()
          speech.current = t
          t.lang = 'en-GB'
          t.continuous = true
          t.interimResults = true
          t.onresult = (e: any) => {
            if (recorder.current === r)
              transcript.current = Array.from(e.results, (v: any) => v[0].transcript)
                .join(' ')
                .trim()
                .slice(0, 8000)
          }
          t.start()
        } catch {}
    } catch (ex) {
      fail(err(ex))
    }
  }
  async function next(skip = false) {
    window.speechSynthesis?.cancel()
    say(false)
    ask(false)
    step('saving')
    fail('')
    try {
      if (!skip && !path.current) path.current = await upload(i.id, index, blob.current!, demo)
      const answer = skip
        ? { text: '', seconds: 0, skipped: true }
        : { text: transcript.current, seconds, path: path.current, bytes: blob.current!.size }
      await save('answer', { id: i.id, index, answer })
      reset()
    } catch (ex) {
      step(skip ? 'ready' : 'recorded')
      fail('Answer not confirmed. ' + err(ex) + ' Retry or refresh to check saved answers.')
    }
  }
  function speak() {
    window.speechSynthesis?.cancel()
    if (read) {
      say(false)
      return
    }
    const t = new SpeechSynthesisUtterance(i.questions[index])
    t.lang = 'en-GB'
    t.onend = () => say(false)
    t.onerror = () => say(false)
    say(true)
    window.speechSynthesis.speak(t)
  }
  const leave = () => {
    if (phase !== 'ready' && !exitPrompt) {
      ask(true)
      return
    }
    clearMedia()
    exit()
  }
  if (i.submitted)
    return (
      <div className="compact card pad stack">
        <span className="tile c1">
          <CheckCircle2 />
        </span>
        <h1>{demo ? 'Practice complete' : 'Interview submitted'}</h1>
        <p>
          {demo
            ? 'Saved on this device. No information was sent to admissions.'
            : i.programme + ' · ' + fmt(i.submitted, true)}
        </p>
        <div className="note">
          Reference ID
          <br />
          <strong>{i.id}</strong>
        </div>
        <p>
          {i.answers.filter((a) => !a.skipped).length} recorded ·{' '}
          {i.answers.filter((a) => a.skipped).length} skipped
        </p>
        {i.answers.map(
          (a, k) =>
            a.path && (
              <div key={k}>
                <button className="link" onClick={() => view(k === receipt ? -1 : k)}>
                  <Play />
                  Question {k + 1} · {mins(a.seconds)}
                </button>
                {receipt === k && <Player path={a.path} demo={demo} />}
              </div>
            ),
        )}
        <button className="primary" onClick={exit}>
          Back to interviews
        </button>
      </div>
    )
  if (finished)
    return (
      <div className="compact card pad stack">
        <h1>Ready to submit?</h1>
        <p>
          {i.answers.filter((a) => !a.skipped).length} recorded ·{' '}
          {i.answers.filter((a) => a.skipped).length} skipped. Your saved answers will be final.
        </p>
        <AsyncForm
          action={async (f) =>
            save('submit', {
              id: i.id,
              rating: rating || undefined,
              feedback: String(f.get('feedback')),
            })
          }
          submit={demo ? 'Finish practice' : 'Submit interview'}
        >
          <div className="criterion">
            <strong>Rate your experience (optional)</strong>
            <p>1 = difficult · 5 = excellent</p>
            <div className="flex">
              {[1, 2, 3, 4, 5].map((v) => (
                <button
                  key={v}
                  className={rating === v ? 'selected' : ''}
                  type="button"
                  onClick={() => rate(rating === v ? 0 : v)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <label>
            Optional feedback
            <textarea name="feedback" maxLength={1200} rows={4} />
          </label>
          <small>Your feedback is visible to the review team.</small>
        </AsyncForm>
        <button className="link" onClick={exit}>
          Return later
        </button>
      </div>
    )
  return (
    <>
      <div className="pageTitle">
        <div>
          <h1>{started ? 'Question ' + (index + 1) + ' of ' + total : 'Device check'}</h1>
          <p>
            {i.programme} · {i.name}
          </p>
        </div>
        <button className="secondary" disabled={phase === 'saving' || loading} onClick={leave}>
          <PauseCircle />
          Exit interview
        </button>
      </div>
      {exitPrompt && (
        <div className="error wrap">
          Only previously saved answers will be kept.
          <button className="link" onClick={() => ask(false)}>
            Stay
          </button>
          <button className="link" onClick={leave}>
            Discard current answer
          </button>
        </div>
      )}
      <div className="session card">
        <div>
          <div className="camera">
            <video
              playsInline
              muted
              className={testSource ? 'simulated' : ''}
              ref={preview}
              autoPlay
              style={{ display: local ? 'none' : 'block' }}
            />
            {local && <video src={local} playsInline controls />}
            {!ready && !loading && (
              <div>
                <Video size={36} />
                <p>Camera preview</p>
              </div>
            )}
            {phase === 'recording' && <span>Recording · {mins(90 - seconds)} left</span>}
          </div>
          <div className="flex mic">
            <Mic />
            Microphone <progress max={100} value={sound} />
          </div>
          {ready && !started && (
            <small>
              {testSource
                ? 'Using test video and a quiet tone. Your camera and microphone are off.'
                : 'Speak to check the microphone meter. Make sure your face is clearly visible.'}
            </small>
          )}
        </div>
        <div className="stack">
          {!started ? (
            <>
              <h2>Before you start</h2>
              <p>
                {total} questions · Up to 90 seconds per answer. Record one answer at a time, then
                replay it or try again before saving.
              </p>
              <button className="secondary" disabled={loading} onClick={() => check(false)}>
                <Video />
                {ready && !testSource ? 'Check again' : 'Check camera and microphone'}
              </button>
              {demo && !testSource && (
                <button className="link" disabled={loading} onClick={() => check(true)}>
                  Use test video without a camera
                </button>
              )}
              <label className="check">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => consent(e.target.checked)}
                />
                {demo
                  ? 'I agree to save practice videos in this browser until I clear the preview.'
                  : `I agree to have my video and audio recorded, stored in ${storageLocation}, and shared with the institution’s admissions team for review.`}
              </label>
              {Speech && !testSource && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={recognise}
                    onChange={(e) => optIn(e.target.checked)}
                  />
                  Include a browser transcript. This may send audio to the browser’s speech service.
                </label>
              )}
              <button className="primary" onClick={start} disabled={!ready || !checked || loading}>
                {index ? 'Continue interview' : 'Start interview'}
              </button>
            </>
          ) : (
            <>
              <progress value={index} max={total} />
              <h2>{i.questions[index]}</h2>
              {phase === 'ready' && (
                <>
                  {'speechSynthesis' in window && (
                    <button className="link" onClick={speak}>
                      <Volume2 />
                      {read ? 'Stop reading' : 'Read aloud'}
                    </button>
                  )}
                  <p>Start recording when you are ready. Recording stops after 90 seconds.</p>
                  <button className="primary" onClick={record}>
                    <Video />
                    Record answer
                  </button>
                  {(index < total - 1 || i.answers.some((a) => a.path)) && (
                    <button className="link" onClick={() => next(true)}>
                      <SkipForward />
                      Skip question
                    </button>
                  )}
                </>
              )}
              {phase === 'recording' && (
                <button className="primary danger" onClick={stop}>
                  <Square />
                  Stop recording
                </button>
              )}
              {phase === 'recorded' && (
                <>
                  <p>Play your answer back before saving. You can’t change it after saving.</p>
                  <button className="primary" onClick={() => next()}>
                    <Check />
                    Save answer
                  </button>
                  <button className="secondary" onClick={reset}>
                    <RotateCcw />
                    Record again
                  </button>
                </>
              )}
              {(phase === 'saving' || phase === 'processing') && (
                <div className="hint">
                  <LoaderCircle className="spin" />
                  {phase === 'saving' ? 'Saving response…' : 'Preparing recording…'}
                </div>
              )}
            </>
          )}
          <ErrorBox msg={error} />
        </div>
      </div>
    </>
  )
}
