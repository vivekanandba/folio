export type SessionKind =
  | 'quiz'
  | 'classify'
  | 'detective'
  | 'calculator'
  | 'audit'
  | 'decision'
  | 'sequence'
  | 'estimate'
  | 'hotspot'
  | 'explainer'
  | 'lab'
  | 'blueprint'

export interface CatalogPackRef {
  id: string
  path: string
}

/** A floor of the museum (specs/048). The catalog lists them bottom first. */
export interface FloorRef {
  /** Part of the floor's address, so it never changes. */
  id: string
  name: string
  about: string
  /** Pack ids, in reading order. */
  halls: string[]
}

export interface Catalog {
  packs: CatalogPackRef[]
  /** Every new hall names its floor. Absent only in a copy kept from before floors. */
  floors?: FloorRef[]
}

/** What the pages that show many halls need of each: a part of its folio.json. */
export type HallMeta = Pick<FolioPackMeta, 'id' | 'title' | 'subject' | 'category' | 'concepts' | 'sessions'>

/**
 * What is the same until the next deploy, built by tools/content-index: the
 * halls, and the cross-links between concepts. Each edge is a pair of
 * `packId::conceptId` keys, undirected and sorted.
 */
export interface ContentIndex {
  version: number
  edges: [string, string][]
  /** Absent in a copy kept from before it had them. */
  halls?: HallMeta[]
}

/** What search lists besides the halls themselves, by hall. */
export interface SearchIndex {
  version: number
  halls: Record<string, { summary: string; tags: string[]; sessions: { id: string; title: string; kind: string; conceptIds: string[] }[] }>
}

/** The words of every concept note, for search: `pack::concept` → plain text. */
export interface SearchNotes {
  version: number
  notes: Record<string, string>
}

export interface FolioPackMeta {
  id: string
  title: string
  subject: string
  /** Broad umbrella for landing-page grouping (e.g. "Finance", "Software"). Falls back to a subject-derived label. */
  category?: string
  type: 'magazine' | 'course' | 'book' | 'notes'
  source: string
  summary: string
  tags: string[]
  concepts: string[]
  sessions: string[]
}

export interface QuizQuestion {
  prompt: string
  choices: string[]
  answerIndex: number
  explanation: string
  /** What this question tests: some of the quiz's own conceptIds. Without it, all of them. */
  conceptIds?: string[]
}

export interface QuizSession {
  id: string
  kind: 'quiz'
  title: string
  conceptIds: string[]
  intro?: string
  questions: QuizQuestion[]
}

export interface ClassifyCard {
  id: string
  text: string
  bucketId: string
}

export interface ClassifyBucket {
  id: string
  label: string
  hint?: string
  /** Visual accent: warm | cool | neutral */
  tone?: 'warm' | 'cool' | 'neutral'
}

export interface ClassifySession {
  id: string
  kind: 'classify'
  title: string
  conceptIds: string[]
  intro?: string
  buckets: ClassifyBucket[]
  cards: ClassifyCard[]
  debrief: string
}

export interface DetectiveFact {
  label: string
  value: string
  /** Diagnostic weight of this clue (≥0). When any fact has one, a live
   * evidence meter fills as clues open — and early diagnosis shows how much
   * evidence you left on the table. */
  signal?: number
}

export interface AllocationSegment {
  label: string
  pct: number
  /** Fact index (1-based) after which this segment appears/updates */
  revealAfter: number
  color?: string
}

export interface DetectiveSession {
  id: string
  kind: 'detective'
  title: string
  conceptIds: string[]
  intro?: string
  /** Label for the evidence meter (default "Evidence gathered"). */
  meterLabel?: string
  facts: DetectiveFact[]
  /** Optional live allocation chart that builds as clues appear */
  composition?: AllocationSegment[]
  question: string
  choices: string[]
  answerIndex: number
  debrief: string
}

export interface CalculatorHolding {
  name: string
  fundWeight: number
  indexWeight: number
}

export interface CalculatorSession {
  id: string
  kind: 'calculator'
  title: string
  conceptIds: string[]
  intro?: string
  holdings: CalculatorHolding[]
  judgmentPrompt: string
  judgmentChoices: string[]
  judgmentAnswerIndex: number
  debrief: string
}

export interface AuditPillar {
  id: string
  label: string
  prompt: string
  actions: string[]
}

export interface AuditSession {
  id: string
  kind: 'audit'
  title: string
  conceptIds: string[]
  intro?: string
  pillars: AuditPillar[]
  debrief: string
}

export interface DecisionChoice {
  label: string
  next: string
  note?: string
  /** Shift this choice applies to the session meter (needs session.meter). */
  effect?: number
  /** One-line projected consequence, shown live on hover/focus before committing. */
  preview?: string
}

export interface DecisionNode {
  id: string
  text?: string
  choices?: DecisionChoice[]
  ending?: { principle: string; debrief: string; score: number }
}

/** A quantity the decision journey pushes around (e.g. "Investor trust").
 * Hovering a choice previews the shift; committing applies it. */
export interface DecisionMeter {
  label: string
  min: number
  max: number
  start: number
  unit?: string
}

export interface DecisionSession {
  id: string
  kind: 'decision'
  title: string
  conceptIds: string[]
  intro?: string
  meter?: DecisionMeter
  startId: string
  nodes: DecisionNode[]
}

export interface SequenceStep {
  id: string
  text: string
}

export interface SequenceSession {
  id: string
  kind: 'sequence'
  title: string
  conceptIds: string[]
  intro?: string
  prompt: string
  /** Authored in the CORRECT order; shuffled at mount. */
  steps: SequenceStep[]
  debrief: string
}

/** Live consequence of the current guess, recomputed while the slider moves. */
export interface EstimateLive {
  /** Whitelisted compute name (src/computes.ts). */
  compute: string
  /** Which compute input the slider guess feeds. */
  inputKey: string
  /** Fixed values for the compute's other inputs. */
  inputs?: Record<string, number>
  label: string
  unit?: string
  decimals?: number
  /** If set, a meter under the readout fills as value/max. */
  max?: number
}

export interface EstimateSession {
  id: string
  kind: 'estimate'
  title: string
  conceptIds: string[]
  intro?: string
  prompt: string
  unit?: string
  min: number
  max: number
  step?: number
  /** The true value. */
  answer: number
  /** Fraction of the range counted as correct; default 0.1. */
  tolerance?: number
  /** Optional live readout that responds while the slider is dragged. */
  live?: EstimateLive
  debrief: string
}

export interface HotspotPoint {
  label: string
  value: number
  anomaly?: boolean
}

export interface HotspotSession {
  id: string
  kind: 'hotspot'
  title: string
  conceptIds: string[]
  intro?: string
  prompt: string
  /** ≥1 point must have anomaly:true. */
  series: HotspotPoint[]
  debrief: string
}

/** A guided teaching walkthrough (learn, not test). `body`/`recap` are markdown;
 * `viz` is an optional inline widget spec (see src/widgets.ts). */
export interface ExplainerStep {
  title: string
  body: string
  viz?: unknown
}

export interface ExplainerSession {
  id: string
  kind: 'explainer'
  title: string
  conceptIds: string[]
  intro?: string
  steps: ExplainerStep[]
  recap: string
}

/** One target the learner must reach (and hold) in a lab. */
export interface LabGoal {
  /** Readout scalar (e.g. "p99") or knob key (e.g. "servers") to test. */
  metric: string
  op: '<' | '<=' | '>' | '>='
  value: number
  label: string
}

export interface LabSession {
  id: string
  kind: 'lab'
  title: string
  conceptIds: string[]
  intro?: string
  /** Simulation model id from src/sim/models.ts (whitelisted, no eval). */
  model: string
  /** Starting knob values (merged over the model's defaults). */
  params?: Record<string, number>
  briefing: string
  goals: LabGoal[]
  /** Seconds all goals must hold simultaneously to win. Default 4. */
  holdSeconds?: number
  debrief: string
}

/** A component type available in the blueprint parts tray. */
export interface BlueprintPart {
  id: string
  label: string
  /** Max placeable instances (default 1). */
  max?: number
  /** Pre-placed and unremovable (one instance). */
  fixed?: boolean
}

/** Declarative rules the built topology must satisfy. */
export type BlueprintRule =
  | { rule: 'minCount'; part: string; count: number; label: string }
  | { rule: 'maxCount'; part: string; count: number; label: string }
  | { rule: 'connected'; a: string; b: string; label: string }
  | { rule: 'noDirect'; a: string; b: string; label: string }
  | { rule: 'pathExists'; from: string; to: string; label: string }
  /** Killing ANY single node not of `from`/`to` type must leave a from→to path. */
  | { rule: 'survivesKill'; from: string; to: string; label: string }
  /** EVERY placed `a` must touch some `b` (`connected` asks this of one). */
  | { rule: 'eachConnected'; a: string; b: string; label: string }
  /** Any wire whose two part types are not a listed pair is refused. */
  | { rule: 'onlyWires'; pairs: [string, string][]; label: string }

export interface BlueprintSession {
  id: string
  kind: 'blueprint'
  title: string
  conceptIds: string[]
  intro?: string
  briefing: string
  parts: BlueprintPart[]
  rules: BlueprintRule[]
  debrief: string
}

export type Session =
  | QuizSession
  | ClassifySession
  | DetectiveSession
  | CalculatorSession
  | AuditSession
  | DecisionSession
  | SequenceSession
  | EstimateSession
  | HotspotSession
  | ExplainerSession
  | LabSession
  | BlueprintSession

export interface SessionResult {
  packId: string
  sessionId: string
  kind: SessionKind
  score: number
  maxScore: number
  completedAt: string
}

export const PROGRESS_VERSION = 2

export type ReviewSource = 'session' | 'flashcard'

/** SM-2 grade, 0 (blackout) .. 5 (perfect). */
export type Grade = 0 | 1 | 2 | 3 | 4 | 5

/** Spaced-repetition state for one concept (keyed `${packId}::${conceptId}`). */
export interface ConceptSrsState {
  packId: string
  conceptId: string
  ease: number // EF, starts 2.5, floor 1.3
  intervalDays: number
  reps: number // consecutive successful reps
  lapses: number
  /** Next recall, yyyy-mm-dd. Absent until the concept is learned: an exercise alone sets none. */
  due?: string
  lastReviewedAt: string // ISO datetime, '' if never
  mastery: number // 0..1 kind-weighted EMA of normalized grades
  reviewCount: number
  /** Recall rounds in the daily review. Absent is none; the cards of the next one follow from it. */
  recalls?: number
  learnedAt?: string // ISO datetime the concept's explainer/page was marked read
}

/** One review event (session completion or flashcard round). Append-only, capped. */
export interface Attempt {
  id: string
  packId: string
  conceptIds: string[]
  source: ReviewSource
  ref: string // sessionId or concept id
  kind?: SessionKind
  normalized: number // 0..1
  grade: Grade
  at: string // ISO datetime
}

/** Derived on demand from quiz questions / concept notes — never persisted. */
export interface Flashcard {
  id: string
  packId: string
  conceptId: string
  front: string
  back: string
  origin: 'quiz' | 'note'
}

/** Legacy v1 store (no version field). */
export interface ProgressStore {
  sessions: Record<string, SessionResult>
  lastPackId?: string
}

export interface ProgressStoreV2 {
  version: 2
  sessions: Record<string, SessionResult>
  concepts: Record<string, ConceptSrsState>
  attempts: Attempt[]
  daily: Record<string, number> // yyyy-mm-dd -> reviews done that day
  lastPackId?: string
  /** Walkthroughs kept by the first version of the app have been given their recall dates (src/learn.ts). */
  walkthroughsSettled?: boolean
  /** The day the change to local days left out of `daily`, '' for none. Set once, see srs.ts. */
  bridgedDay?: string
  /**
   * Earned plaques: milestone id -> ISO datetime it was awarded. OPTIONAL and
   * without a version bump on purpose — importProgress() refuses anything
   * whose version is not 2, so a backup exported before milestones existed
   * must still be a valid v2 store. An absent map simply means none yet.
   */
  milestones?: Record<string, string>
}
