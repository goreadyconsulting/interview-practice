import { useEffect, useState, useRef, type ReactNode, type FormEvent } from 'react'
import { X, Check, Copy, AlertCircle, ChevronDown, LoaderCircle, Inbox } from 'lucide-react'
import { initials, type Status, statusClass } from './model'
export function Brand() {
  return (
    <div className="brand">
      <img width="36" height="36" src={new URL('./mark.svg', import.meta.url).href} alt="" />
      Orivo
    </div>
  )
}
export function Avatar({ name }: { name: string }) {
  return (
    <span
      className={'avatar tone' + (Array.from(name).reduce((n, c) => c.charCodeAt(0) + n, 0) % 6)}
    >
      {initials(name)}
    </span>
  )
}
export function Badge({ status }: { status: Status | 'Submitted' }) {
  return (
    <span className={'badge stage' + (status === 'Submitted' ? 3 : statusClass(status))}>
      {status}
    </span>
  )
}
export function ErrorBox({ msg }: { msg: string }) {
  return msg ? (
    <div role="alert" className="error">
      <AlertCircle size={17} />
      {msg}
    </div>
  ) : null
}
export function err(e: unknown) {
  return e instanceof Error ? e.message : String(e)
}
export function Modal({
  title,
  close,
  children,
  large = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  large?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={large ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label={title}
    >
      <div className="modalHead">
        <h2>{title}</h2>
        <button className="icon" onClick={close} aria-label="Close">
          <X />
        </button>
      </div>
      <div className="modalBody">{children}</div>
    </dialog>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Inbox size={26} />
      {children}
    </div>
  )
}
export function CopyLink({ text, label = 'Copy link' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false),
    [manual, setManual] = useState(false)
  return (
    <>
      {manual && (
        <input
          readOnly
          value={text}
          onFocus={(e) => e.target.select()}
          aria-label="Invitation text"
        />
      )}
      <button
        className="secondary"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
            setTimeout(() => setCopied(false), 2500)
          } catch {
            setManual(true)
          }
        }}
      >
        {copied ? <Check /> : <Copy />}
        {copied ? 'Copied' : label}
      </button>
    </>
  )
}
export function Select({
  value,
  change,
  children,
  label,
}: {
  value: string
  change: (s: string) => void
  children: ReactNode
  label: string
}) {
  return (
    <span className="select">
      <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
        {children}
      </select>
      <ChevronDown />
    </span>
  )
}
export function AsyncForm({
  action,
  children,
  submit,
  disabled = false,
}: {
  action: (form: FormData) => Promise<unknown>
  children: ReactNode
  submit: string
  disabled?: boolean
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await action(new FormData(e.currentTarget))
    } catch (ex) {
      setError(err(ex))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={send} className="stack">
      {children}
      <ErrorBox msg={error} />
      <button className="primary" disabled={busy || disabled}>
        {busy && <LoaderCircle className="spin" />}
        {busy ? 'Saving…' : submit}
      </button>
    </form>
  )
}
