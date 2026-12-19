import { createClient } from '@supabase/supabase-js'
import { projectUrl, publicKey } from './config'
import { sample, ago, core, type Account, type Answer, type Role, type Review } from './model'
const rawGuest = new URLSearchParams(location.search).get('guest') || ''
export const guestId = /^[a-f0-9-]{36}$/.test(rawGuest) ? rawGuest : ''
export const invitation = guestId
  ? new URLSearchParams(location.hash.slice(1)).get('invite') || ''
  : ''
if (guestId && location.hash) history.replaceState({}, '', location.pathname + location.search)

export const supa =
  projectUrl && publicKey
    ? createClient(projectUrl, publicKey, {
        auth: {
          flowType: 'pkce',
          storageKey: guestId ? 'orivo.guest.' + guestId : 'orivo.auth.v1',
          detectSessionInUrl: !guestId,
        },
      })
    : null
export const bucket = 'orivo-responses'
const CACHE = 'orivo.preview.3'
export function preview(): Account {
  const local = localStorage.getItem(CACHE)
  if (local)
    try {
      return JSON.parse(local)
    } catch {}
  const a = sample()
  localStorage.setItem(CACHE, JSON.stringify(a))
  return a
}
export const url = () => location.origin + location.pathname.replace(/index[.]html$/, '')
export const enter = (role: string) =>
  url() + '?login=' + (role === 'interviewee' ? 'interviewee' : 'reviewer')
export async function request(action: string, payload: Record<string, unknown> = {}) {
  if (!supa) throw Error('Live accounts have not been connected yet.')
  const { data, error } = await supa.rpc('orivo_action', { op: action, p: payload })
  if (error) throw new Error(error.message)
  return data
}
export type Action =
  | 'invite'
  | 'create'
  | 'member'
  | 'template'
  | 'remove'
  | 'start'
  | 'answer'
  | 'submit'
  | 'review'
export type Command = {
  org?: string
  id?: string
  name?: string
  role?: Role
  email?: string
  programme?: string
  questions?: string[]
  due?: string
  index?: number
  answer?: Answer
  review?: Review
  rating?: number
  feedback?: string
}
export type Save = (action: Action, p?: Command) => Promise<void | string>
export function simulate(account: Account, action: Action, p: Command) {
  const a = structuredClone(account),
    o = a.orgs.find((x) => x.id === p.org)!
  const i = o?.interviews.find((x) => x.id === p.id)
  const id = crypto.randomUUID(),
    now = ago(0)
  if (action === 'create')
    a.orgs.push({
      id,
      name: p.name!,
      role: 'admin',
      members: [{ email: a.email, role: 'admin', active: true }],
      templates: [{ id, name: 'General admissions', questions: core }],
      interviews: [],
    })
  if (action === 'invite')
    o.interviews.unshift({
      id,
      name: p.name!,
      email: p.email!,
      programme: p.programme!,
      questions: p.questions!,
      due: p.due!,
      created: now,
      answers: [],
    })
  if (action === 'member') {
    if (o.members.some((m) => m.email === p.email)) throw Error('Already on this team.')
    o.members.push({ email: p.email!, role: 'reviewer', active: false })
  }
  if (action === 'remove')
    o.members = o.members.filter((m) => m.email !== p.email || m.role === 'admin')
  if (action === 'template') {
    o.templates = [
      { id: p.id || id, name: p.name!, questions: p.questions! },
      ...o.templates.filter((t) => t.id !== p.id),
    ]
  }
  if (i && action === 'start') i.consent = now
  if (i && action === 'answer') {
    if (i.answers.length !== p.index || i.submitted)
      throw Error('This response has already been saved. Refresh to continue.')
    i.answers.push(p.answer!)
  }
  if (i && action === 'submit') {
    if (!i.consent || i.answers.length !== i.questions.length || i.answers.every((a) => a.skipped))
      throw Error('At least one recorded response is required.')
    Object.assign(i, { submitted: now, rating: p.rating, feedback: p.feedback })
  }
  if (i && action === 'review' && i.submitted) i.review = { ...p.review!, at: now, by: a.email }
  localStorage.setItem(CACHE, JSON.stringify(a))
  return a
}
function localBlobs(path: string, blob?: Blob) {
  return new Promise<Blob>((resolve, reject) => {
    const q = indexedDB.open('orivo-preview', 1)
    q.onupgradeneeded = () => q.result.createObjectStore('video')
    q.onerror = () => reject(q.error)
    q.onsuccess = () => {
      const db = q.result,
        tx = db.transaction('video', blob ? 'readwrite' : 'readonly'),
        store = tx.objectStore('video')
      const op = blob ? store.put(blob, path) : store.get(path)
      tx.oncomplete = () => {
        db.close()
        resolve(blob || (op.result as Blob))
      }
      tx.onabort = () => reject(tx.error)
    }
  })
}
export async function upload(id: string, index: number, blob: Blob, demo: boolean) {
  if (!blob.size) throw Error('Empty recording. Please record this answer again.')
  if (blob.size > 25000000)
    throw Error('This answer exceeds 25 MB. Please record a shorter answer.')
  const path =
    id + '/' + index + '-' + crypto.randomUUID() + (blob.type.includes('mp4') ? '.mp4' : '.webm')
  if (demo) await localBlobs(path, blob)
  else {
    const { error } = await supa!.storage.from(bucket).upload(path, blob, {
      contentType: blob.type.split(';')[0] || 'video/webm',
      upsert: false,
      cacheControl: '0',
    })
    if (error) throw Error(error.message)
  }
  return path
}
export async function playback(path: string, demo: boolean) {
  if (demo) {
    const b = await localBlobs(path)
    if (!b) throw Error('Recording unavailable in this browser.')
    return URL.createObjectURL(b)
  }
  const { data, error } = await supa!.storage.from(bucket).createSignedUrl(path, 600)
  if (error) throw Error(error.message)
  return data.signedUrl
}
export async function clearPreview() {
  localStorage.removeItem(CACHE)
  indexedDB.deleteDatabase('orivo-preview')
}
