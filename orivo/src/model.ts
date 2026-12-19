export type View = 'reviewer' | 'interviewee'
export type Role = View | 'admin'
export type Status = 'Invited' | 'In progress' | 'Awaiting review' | 'Reviewed'
export type Answer = {
  text: string
  path?: string
  bytes?: number
  seconds: number
  skipped?: boolean
}
export type Review = { scores: number[]; notes: string; outcome: string; by: string; at: string }
export type Template = { id: string; name: string; questions: string[] }
export type Interview = {
  id: string
  name: string
  email: string
  programme: string
  questions: string[]
  created: string
  due: string
  submitted?: string
  consent?: string
  answers: Answer[]
  rating?: number
  feedback?: string
  review?: Review
  example?: boolean
  unclaimed?: boolean
}
export type Member = { email: string; role: Role; active: boolean }
export type Org = {
  id: string
  name: string
  role: Role
  interviews: Interview[]
  templates: Template[]
  members: Member[]
}
export type Account = { guest?: boolean; email: string; orgs: Org[] }
export const core = [
  'Please introduce yourself and tell us which programme you have chosen.',
  'Why have you chosen this programme, and what do you hope to learn?',
  'How has your experience prepared you for this subject? Give a specific example.',
  'Which part of the course interests you most, and why?',
  'How would you manage deadlines alongside your other commitments?',
  'How does this programme fit your plans after graduation?',
]
export const rubric = [
  'Programme motivation',
  'Relevant experience',
  'Academic readiness',
  'Career planning',
]
export const outcomes = ['Recommend progression', 'Follow-up needed', 'Refer to panel']
export function state(i: Interview): Status {
  return i.review
    ? 'Reviewed'
    : i.submitted
      ? 'Awaiting review'
      : i.consent
        ? 'In progress'
        : 'Invited'
}
export const day = 86400000
export const ago = (n: number) => new Date(Date.now() - day * n).toISOString()
export const fmt = (s: string, time = false) =>
  new Date(s).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(time ? { hour: '2-digit', minute: '2-digit' } : { year: 'numeric' }),
  })
export const mins = (s: number) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
export const initials = (name: string) =>
  name
    .split(/[ .@]+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase()
export const label = (email: string) =>
  email
    .split('@')[0]
    .replace(/[._+-]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
export const statusClass = (s: Status) =>
  ['Invited', 'In progress', 'Awaiting review', 'Reviewed'].indexOf(s)
export const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export function stats(items: Interview[], days: number, offset = 0, now = Date.now()) {
  const end = now - offset * day,
    start = end - days * day
  const within = (s?: string) => !!s && Date.parse(s) > start && Date.parse(s) <= end
  const cohort = items.filter((i) => within(i.created))
  const completed = cohort.filter((i) => i.submitted && Date.parse(i.submitted) <= end)
  const awaiting = items.filter(
    (i) =>
      i.submitted && Date.parse(i.submitted) <= end && (!i.review || Date.parse(i.review.at) > end),
  )
  const reviews = items.filter((i) => within(i.review?.at))
  const slots = days === 7 ? 7 : days === 30 ? 15 : 18
  const series = (dates: (string | undefined)[]) => {
    let a: number[] = Array(slots).fill(0)
    for (let s of dates)
      if (s && within(s))
        a[Math.max(0, slots - 1 - Math.floor((end - Date.parse(s)) / ((days * day) / slots)))]++
    return a
  }
  const seriesIn = series(items.map((i) => i.submitted)),
    seriesOut = series(items.map((i) => i.review?.at))
  const rating = completed.filter((i) => i.rating)
  return {
    cohort,
    completed,
    awaiting,
    reviews,
    seriesIn,
    seriesOut,
    seriesNew: series(items.map((i) => i.created)),
    seriesDone: series(completed.map((i) => i.created)),
    pct: cohort.length ? Math.round((completed.length / cohort.length) * 100) : 0,
    avgHours: reviews.length
      ? reviews.reduce(
          (s, i) => s + (Date.parse(i.review!.at) - Date.parse(i.submitted!)) / 3600000,
          0,
        ) / reviews.length
      : null,
    satisfaction: rating.length ? rating.reduce((s, i) => s + i.rating!, 0) / rating.length : null,
  }
}
const names = [
  'Amara Okafor',
  'Ethan Brooks',
  'Priya Sharma',
  'Leo Martinez',
  'Lina Chen',
  'Oliver Bennett',
  'Zara Ahmed',
  'James Wilson',
  'Matilda Jones',
  'Noah Shah',
  'Sofia Garcia',
  'Ishan Gupta',
  'Emily Davis',
  'Ravi Kapoor',
  'Sara Ali',
  'Chen Wu',
  'Jack Morris',
  'Tara Nair',
  'Elena Rossi',
  'Max Turner',
  'Maya Singh',
  'Yusuf Khan',
  'Ava Campbell',
  'Ben Hughes',
  'Grace Hall',
  'Kai Taylor',
  'Hana Kim',
  'Isaac Baker',
  'Ria Thomas',
  'Theo Miller',
  'Ellie Adams',
  'Nina Park',
]
export const courses = [
  'MSc Data Science',
  'MBA International Business',
  'BSc Computer Science',
  'LLB Law',
  'MSc Marketing',
]
export const exampleEmail = 'maya.ellis@example.org'
export function sample(): Account {
  const all: Interview[] = []
  let seed = 142
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const dist = [14, 10, 15, 13, 8, 11, 16, 10, 5, 9, 14, 10, 6, 9, 5]
  for (let n = 0; n < 45; n++) {
    const count = n < 15 ? dist[n] : Math.round(3 + rand() * 9)
    for (let j = 0; j < count; j++) {
      const k = all.length,
        course = courses[(k * 7 + n) % 5]
      const age = n * 2 + ((j + 0.4) * 2) / count,
        person =
          names[k % 32].split(' ')[0] + ' ' + names[(k + Math.floor(k / 32) * 5) % 32].split(' ')[1]
      const submitted = n === 0 ? j < 8 : rand() > 0.16,
        reviewed = submitted && age > 1.9 && (age > 6 || rand() > 0.4)
      const topic = [
        'statistics',
        'team leadership',
        'software design',
        'public law',
        'customer research',
      ][(k * 7 + n) % 5]
      const lines = [
        'I’m ' +
          person +
          ' and I’ve applied for ' +
          course +
          '. I want to take what I learned during my placement into a more structured setting.',
        'I chose this course because of its focus on ' +
          topic +
          '. I want to work on real cases with people from other backgrounds and learn to explain my reasoning more clearly.',
        'During my placement I helped a small team redesign its reporting process. I interviewed five colleagues, tested a weekly report and changed the layout based on their feedback.',
        'The applied work in ' +
          topic +
          ' interests me most. I would like to connect it with the project I started during my placement.',
        'I plan each week on Sunday and reserve two evenings to prepare assignments. When deadlines overlap I work backwards from the earliest one and check in with my tutor.',
        'I would like to join a graduate programme and use my experience in ' +
          topic +
          ' to work on projects with a wider team.',
      ]
      const answers = lines.map((text) => ({
        text,
        seconds: 22 + Math.round(18 * rand()),
        skipped: false,
      }))
      const started = submitted || rand() > 0.5
      all.push({
        id: 'sample-' + k,
        email: 'applicant' + k + '@example.org',
        name: person,
        programme: course,
        questions: core,
        created: ago(age + (submitted ? 0.5 : 0)),
        due: ago(age - 7),
        consent: started ? ago(age + (submitted ? 0.01 : -0.01)) : undefined,
        submitted: submitted ? ago(age) : undefined,
        answers: submitted ? answers : started ? answers.slice(0, 1) : [],
        rating: submitted ? 3 + Math.round(rand() * 2) : undefined,
        review: reviewed
          ? {
              scores: [4, 3, 4, 4],
              outcome: outcomes[k % 31 === 0 ? 1 : 0],
              notes:
                'Specific example from a placement. Confirm module selection in the next discussion.',
              at: ago(age - (0.25 + rand() * 1.55)),
              by: exampleEmail,
            }
          : undefined,
        example: true,
      })
    }
  }
  return {
    email: exampleEmail,
    orgs: [
      {
        name: 'Westbridge University',
        id: 'sample',
        role: 'admin',
        members: [
          { email: exampleEmail, active: true, role: 'admin' },
          { email: 'noah.reed@example.org', active: true, role: 'reviewer' },
        ],
        templates: [
          { id: 'general', name: 'General admissions', questions: core },
          {
            id: 'graduate',
            name: 'Postgraduate study',
            questions: [
              core[0],
              core[1],
              'Talk us through a challenging research project.',
              core[4],
              core[5],
            ],
          },
        ],
        interviews: [
          {
            id: 'practice',
            name: 'Maya Ellis',
            email: exampleEmail,
            programme: courses[0],
            questions: core,
            created: ago(0.1),
            due: ago(-5),
            answers: [],
          },
          ...all,
        ],
      },
    ],
  }
}
export function guidance(i: Interview) {
  const skipped = i.answers.filter((a) => a.skipped).length
  const missing = i.answers.filter((a) => !a.skipped && !a.text.trim()).length
  const shortest = i.answers.findIndex((a) => !a.skipped && a.seconds < 15)
  return [
    ...(skipped
      ? [
          'Follow up on ' +
            skipped +
            ' skipped question' +
            (skipped > 1 ? 's' : '') +
            ' before concluding the review.',
        ]
      : []),
    ...(missing
      ? [
          'Listen to ' +
            missing +
            ' recording' +
            (missing > 1 ? 's' : '') +
            ' without a transcript.',
        ]
      : []),
    ...(shortest >= 0
      ? [
          'Check question ' +
            (shortest + 1) +
            ' for any recording issues. The response is under 15 seconds.',
        ]
      : []),
    'Check that the applicant gives a specific example relevant to ' + i.programme + '.',
    'Compare the stated goals with the programme content.',
  ]
}
