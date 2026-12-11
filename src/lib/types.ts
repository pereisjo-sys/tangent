// Typed data model for Tangent. Everything is stored locally in IndexedDB.

export type ID = string;
export type ISODate = string; // YYYY-MM-DD (local calendar date)

export type Lang = 'en' | 'sv';
export type Theme = 'system' | 'light' | 'dark';

export interface Course {
  id: ID;
  name: string;
  code?: string;
  examDate: ISODate;
  objectives: string[];
  createdAt: number;
  demo?: boolean;
  archived?: boolean;
}

export interface Topic {
  id: ID;
  courseId: ID;
  name: string;
  chapter?: string;
  /** Student's own rating 1–5. Used by the planner only, never as mastery. */
  confidence: number;
  /** 1 easy, 2 medium, 3 hard */
  difficulty: 1 | 2 | 3;
  order: number;
  /** Ids of topics this one builds on (drawn as edges in the knowledge map). */
  prerequisites: ID[];
}

export interface Deadline {
  id: ID;
  courseId: ID;
  title: string;
  date: ISODate;
  done?: boolean;
}

export type Engine = 'local' | 'ai';

export interface Definition { term: string; definition: string; excerpt: string }
export interface Concept { term: string; score: number }
export interface SummarySection { heading?: string; points: string[] }

export interface GeneratedContent {
  engine: Engine;
  createdAt: number;
  summary: SummarySection[];
  concepts: Concept[];
  definitions: Definition[];
  /** For AI output: text the model marked as general knowledge (not in the source). */
  generalNotes?: string[];
}

export interface Material {
  id: ID;
  courseId: ID;
  topicId?: ID;
  title: string;
  kind: 'pdf' | 'notes' | 'text';
  text: string;
  pages?: number;
  createdAt: number;
  generated?: GeneratedContent;
}

export interface SrsState {
  /** SM-2 ease factor, starts at 2.5, never below 1.3 */
  ease: number;
  /** Current interval in days (0 = new / learning) */
  interval: number;
  reps: number;
  lapses: number;
  due: ISODate;
  lastReviewed?: number;
}

export type CardSource = 'manual' | 'generated' | 'ai' | 'demo';

export interface Card {
  id: ID;
  courseId: ID;
  topicId?: ID;
  materialId?: ID;
  front: string;
  back: string;
  source: CardSource;
  createdAt: number;
  srs: SrsState;
  suspended?: boolean;
}

export type Rating = 1 | 2 | 3 | 4; // Again, Hard, Good, Easy

export interface Review {
  id: ID;
  cardId: ID;
  courseId: ID;
  topicId?: ID;
  rating: Rating;
  ts: number;
  prevInterval: number;
  newInterval: number;
}

export type QuestionSource = 'demo' | 'generated' | 'manual' | 'ai';

export interface Question {
  id: ID;
  courseId: ID;
  topicId?: ID;
  materialId?: ID;
  type: 'mcq' | 'open';
  difficulty: 1 | 2 | 3;
  prompt: string;
  options?: string[];
  answerIndex?: number;
  explanation: string;
  modelAnswer?: string;
  keywords?: string[];
  source: QuestionSource;
  createdAt: number;
}

export interface ExamItem {
  questionId: ID;
  topicId?: ID;
  type: 'mcq' | 'open';
  /** For mcq: shuffled order of option indices. */
  order?: number[];
  choice?: number; // index into original options
  text?: string;
  flagged?: boolean;
  correct?: boolean;
  /** 0–1. For open answers: keyword-based estimate, replaced by self-assessment if given. */
  score?: number;
  estimate?: number;
  selfScore?: number;
  aiFeedback?: string;
}

export interface ExamAttempt {
  id: ID;
  courseId: ID;
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
  timed: boolean;
  minutes?: number;
  difficulty: 'mixed' | 1 | 2 | 3;
  items: ExamItem[];
  status: 'active' | 'finished';
}

export type TaskKind = 'learn' | 'recall' | 'review' | 'practice';

/** Why the planner chose a task. Stored as data so it can be shown in either language. */
export interface PlanReason {
  code: 'new' | 'gap' | 'review' | 'exam' | 'manual';
  /** gap: estimated knowledge 0–1, review: days since last study, exam: days left */
  value?: number;
}

export interface PlanTask {
  id: ID;
  courseId: ID;
  topicId: ID;
  date: ISODate;
  minutes: number;
  kind: TaskKind;
  reason: PlanReason;
  done: boolean;
  doneAt?: number;
  pinned: boolean;
  missed: boolean;
}

export interface Availability {
  /** Hours available per weekday, Monday first. */
  hours: [number, number, number, number, number, number, number];
  blocked: ISODate[];
}

export type LogKind = 'focus' | 'task' | 'flashcards' | 'exam' | 'manual';

export interface StudyLog {
  id: ID;
  ts: number;
  minutes: number;
  courseId?: ID;
  topicId?: ID;
  kind: LogKind;
  note?: string;
}

export type TutorMode = 'simple' | 'depth' | 'example' | 'test' | 'socratic' | 'exam';

export interface SourceRef { materialId: ID; title: string; excerpt: string }

export interface ChatMessage {
  id: ID;
  role: 'user' | 'assistant';
  content: string;
  ts: number;
  engine?: Engine;
  sources?: SourceRef[];
  /** For "test my understanding": the reference answer to compare against. */
  pending?: { kind: 'test' | 'socratic' | 'exam'; questionId?: ID; answer?: string; keywords?: string[]; step?: number; concept?: string };
  error?: boolean;
}

export interface TutorThread {
  id: ID;
  courseId: ID;
  mode: TutorMode;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface Pomodoro {
  focus: number;
  short: number;
  long: number;
  cycles: number;
  autoStartBreaks: boolean;
  sound: boolean;
}

export interface AiSettings {
  enabled: boolean;
  /** URL of the user's own proxy (see /proxy). The API key lives only on that server. */
  endpoint: string;
}
