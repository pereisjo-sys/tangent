import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { idbStorage } from './idb';
import type {
  Availability, Card, ChatMessage, Course, Deadline, ExamAttempt, ID, ISODate, Material, GeneratedContent,
  PlanTask, Question, Rating, Review, StudyLog, Topic, TutorThread, LogKind,
} from '@/lib/types';
import { schedule } from '@/lib/srs';
import { computeMastery } from '@/lib/mastery';
import { replan as replanFn } from '@/lib/planner';
import { today, uid } from '@/lib/util';

export interface DataState {
  hydrated: boolean;
  courses: Course[];
  topics: Topic[];
  deadlines: Deadline[];
  materials: Material[];
  cards: Card[];
  reviews: Review[];
  questions: Question[];
  attempts: ExamAttempt[];
  tasks: PlanTask[];
  availability: Availability;
  logs: StudyLog[];
  threads: TutorThread[];
}

export interface DataActions {
  replan: () => number;
  createCourse: (c: Omit<Course, 'id' | 'createdAt'>, topics: Omit<Topic, 'id' | 'courseId' | 'order' | 'prerequisites'>[]) => ID;
  updateCourse: (id: ID, p: Partial<Course>) => void;
  deleteCourse: (id: ID) => void;
  addTopic: (t: Omit<Topic, 'id' | 'order'>) => ID;
  updateTopic: (id: ID, p: Partial<Topic>) => void;
  deleteTopic: (id: ID) => void;
  addDeadline: (d: Omit<Deadline, 'id'>) => void;
  updateDeadline: (id: ID, p: Partial<Deadline>) => void;
  deleteDeadline: (id: ID) => void;
  addMaterial: (m: Omit<Material, 'id' | 'createdAt'>) => ID;
  updateMaterial: (id: ID, p: Partial<Material>) => void;
  setGenerated: (id: ID, g: GeneratedContent) => void;
  deleteMaterial: (id: ID) => void;
  addCards: (cs: Card[]) => void;
  updateCard: (id: ID, p: Partial<Card>) => void;
  deleteCard: (id: ID) => void;
  rateCard: (id: ID, rating: Rating) => Review | undefined;
  undoReview: (reviewId: ID, prev: Card['srs']) => void;
  addQuestions: (qs: Question[]) => void;
  deleteQuestion: (id: ID) => void;
  createAttempt: (a: Omit<ExamAttempt, 'id' | 'createdAt' | 'status'>) => ID;
  updateAttempt: (id: ID, p: Partial<ExamAttempt>) => void;
  deleteAttempt: (id: ID) => void;
  setAvailability: (a: Availability) => number;
  toggleTask: (id: ID) => number;
  moveTask: (id: ID, date: ISODate) => number;
  skipTask: (id: ID) => number;
  log: (l: { minutes: number; kind: LogKind; courseId?: ID; topicId?: ID; note?: string }) => void;
  deleteLog: (id: ID) => void;
  createThread: (courseId: ID, mode: TutorThread['mode'], title: string) => ID;
  appendMessage: (threadId: ID, m: ChatMessage) => void;
  updateThread: (id: ID, p: Partial<TutorThread>) => void;
  deleteThread: (id: ID) => void;
  replaceAll: (d: Partial<DataState>) => void;
}

export const emptyData = (): Omit<DataState, 'hydrated'> => ({
  courses: [], topics: [], deadlines: [], materials: [], cards: [], reviews: [], questions: [], attempts: [],
  tasks: [], availability: { hours: [2, 2, 2, 2, 1.5, 1, 0], blocked: [] }, logs: [], threads: [],
});

export const useData = create<DataState & DataActions>()(
  persist(
    (set, get) => {
      const doReplan = (): number => {
        const s = get();
        const mastery = computeMastery(s.topics, s.attempts, s.reviews);
        const { tasks, changed } = replanFn({ courses: s.courses, topics: s.topics, availability: s.availability, tasks: s.tasks, mastery, logs: s.logs });
        set({ tasks });
        return changed;
      };
      return {
        hydrated: false,
        ...emptyData(),
        replan: doReplan,

        createCourse: (c, topics) => {
          const id = uid();
          const course: Course = { ...c, id, createdAt: Date.now() };
          const ts: Topic[] = topics.map((t, i) => ({ ...t, id: uid(), courseId: id, order: i, prerequisites: [] }));
          // Default learning order: each topic builds on the one before it within the same chapter.
          ts.forEach((t, i) => { if (i > 0 && ts[i - 1].chapter === t.chapter && t.chapter) t.prerequisites = [ts[i - 1].id]; });
          set((s) => ({ courses: [...s.courses, course], topics: [...s.topics, ...ts] }));
          doReplan();
          return id;
        },
        updateCourse: (id, p) => { set((s) => ({ courses: s.courses.map((c) => (c.id === id ? { ...c, ...p } : c)) })); doReplan(); },
        deleteCourse: (id) => {
          set((s) => ({
            courses: s.courses.filter((c) => c.id !== id),
            topics: s.topics.filter((x) => x.courseId !== id),
            deadlines: s.deadlines.filter((x) => x.courseId !== id),
            materials: s.materials.filter((x) => x.courseId !== id),
            cards: s.cards.filter((x) => x.courseId !== id),
            reviews: s.reviews.filter((x) => x.courseId !== id),
            questions: s.questions.filter((x) => x.courseId !== id),
            attempts: s.attempts.filter((x) => x.courseId !== id),
            tasks: s.tasks.filter((x) => x.courseId !== id),
            logs: s.logs.filter((x) => x.courseId !== id),
            threads: s.threads.filter((x) => x.courseId !== id),
          }));
        },

        addTopic: (t) => {
          const id = uid();
          set((s) => ({ topics: [...s.topics, { ...t, id, order: s.topics.filter((x) => x.courseId === t.courseId).length }] }));
          doReplan();
          return id;
        },
        updateTopic: (id, p) => { set((s) => ({ topics: s.topics.map((t) => (t.id === id ? { ...t, ...p } : t)) })); doReplan(); },
        deleteTopic: (id) => {
          set((s) => ({
            topics: s.topics.filter((t) => t.id !== id).map((t) => ({ ...t, prerequisites: t.prerequisites.filter((p) => p !== id) })),
            tasks: s.tasks.filter((k) => k.topicId !== id),
            cards: s.cards.map((c) => (c.topicId === id ? { ...c, topicId: undefined } : c)),
            questions: s.questions.map((q) => (q.topicId === id ? { ...q, topicId: undefined } : q)),
          }));
          doReplan();
        },

        addDeadline: (d) => set((s) => ({ deadlines: [...s.deadlines, { ...d, id: uid() }] })),
        updateDeadline: (id, p) => set((s) => ({ deadlines: s.deadlines.map((d) => (d.id === id ? { ...d, ...p } : d)) })),
        deleteDeadline: (id) => set((s) => ({ deadlines: s.deadlines.filter((d) => d.id !== id) })),

        addMaterial: (m) => {
          const id = uid();
          set((s) => ({ materials: [{ ...m, id, createdAt: Date.now() }, ...s.materials] }));
          return id;
        },
        updateMaterial: (id, p) => set((s) => ({ materials: s.materials.map((m) => (m.id === id ? { ...m, ...p } : m)) })),
        setGenerated: (id, g) => set((s) => ({ materials: s.materials.map((m) => (m.id === id ? { ...m, generated: g } : m)) })),
        deleteMaterial: (id) =>
          set((s) => ({
            materials: s.materials.filter((m) => m.id !== id),
            cards: s.cards.map((c) => (c.materialId === id ? { ...c, materialId: undefined } : c)),
            questions: s.questions.map((q) => (q.materialId === id ? { ...q, materialId: undefined } : q)),
          })),

        addCards: (cs) => set((s) => ({ cards: [...s.cards, ...cs] })),
        updateCard: (id, p) => set((s) => ({ cards: s.cards.map((c) => (c.id === id ? { ...c, ...p } : c)) })),
        deleteCard: (id) => set((s) => ({ cards: s.cards.filter((c) => c.id !== id), reviews: s.reviews.filter((r) => r.cardId !== id) })),
        rateCard: (id, rating) => {
          const c = get().cards.find((x) => x.id === id);
          if (!c) return undefined;
          const next = schedule(c.srs, rating);
          const rev: Review = { id: uid(), cardId: id, courseId: c.courseId, topicId: c.topicId, rating, ts: Date.now(), prevInterval: c.srs.interval, newInterval: next.interval };
          set((s) => ({ cards: s.cards.map((x) => (x.id === id ? { ...x, srs: next } : x)), reviews: [...s.reviews, rev] }));
          return rev;
        },
        undoReview: (reviewId, prev) => {
          const r = get().reviews.find((x) => x.id === reviewId);
          if (!r) return;
          set((s) => ({ reviews: s.reviews.filter((x) => x.id !== reviewId), cards: s.cards.map((c) => (c.id === r.cardId ? { ...c, srs: prev } : c)) }));
        },

        addQuestions: (qs) => set((s) => ({ questions: [...s.questions, ...qs] })),
        deleteQuestion: (id) => set((s) => ({ questions: s.questions.filter((q) => q.id !== id) })),

        createAttempt: (a) => {
          const id = uid();
          set((s) => ({ attempts: [...s.attempts, { ...a, id, createdAt: Date.now(), status: 'active' }] }));
          return id;
        },
        updateAttempt: (id, p) => {
          set((s) => ({ attempts: s.attempts.map((a) => (a.id === id ? { ...a, ...p } : a)) }));
          if (p.status === 'finished') doReplan();
        },
        deleteAttempt: (id) => set((s) => ({ attempts: s.attempts.filter((a) => a.id !== id) })),

        setAvailability: (a) => { set({ availability: a }); return doReplan(); },
        toggleTask: (id) => {
          const k = get().tasks.find((x) => x.id === id);
          if (!k || k.date > today()) return 0;
          const done = !k.done;
          set((s) => ({
            tasks: s.tasks.map((x) => (x.id === id ? { ...x, done, doneAt: done ? Date.now() : undefined, missed: !done && x.date < today() } : x)),
            logs: done
              ? [...s.logs, { id: 'task-' + id, ts: Date.now(), minutes: k.minutes, courseId: k.courseId, topicId: k.topicId, kind: 'task' }]
              : s.logs.filter((l) => l.id !== 'task-' + id),
          }));
          return doReplan();
        },
        moveTask: (id, date) => {
          set((s) => ({ tasks: s.tasks.map((x) => (x.id === id ? { ...x, date, pinned: true, missed: false, done: false } : x)) }));
          return doReplan();
        },
        skipTask: (id) => {
          set((s) => ({ tasks: s.tasks.map((x) => (x.id === id ? { ...x, missed: true, pinned: false, done: false } : x)) }));
          return doReplan();
        },

        log: (l) => set((s) => ({ logs: [...s.logs, { ...l, id: uid(), ts: Date.now() }] })),
        deleteLog: (id) => set((s) => ({ logs: s.logs.filter((l) => l.id !== id) })),

        createThread: (courseId, mode, title) => {
          const id = uid();
          set((s) => ({ threads: [{ id, courseId, mode, title, messages: [], createdAt: Date.now(), updatedAt: Date.now() }, ...s.threads] }));
          return id;
        },
        appendMessage: (threadId, m) =>
          set((s) => ({ threads: s.threads.map((t) => (t.id === threadId ? { ...t, messages: [...t.messages, m], updatedAt: Date.now() } : t)) })),
        updateThread: (id, p) => set((s) => ({ threads: s.threads.map((t) => (t.id === id ? { ...t, ...p } : t)) })),
        deleteThread: (id) => set((s) => ({ threads: s.threads.filter((t) => t.id !== id) })),

        replaceAll: (d) => { set({ ...emptyData(), ...d }); doReplan(); },
      };
    },
    {
      name: 'tangent-data',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ hydrated: _h, ...rest }) => Object.fromEntries(Object.entries(rest).filter(([, v]) => typeof v !== 'function')) as Partial<DataState>,
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.hydrated = true;
          useData.setState({ hydrated: true });
          state.replan();
        } else useData.setState({ hydrated: true });
      },
    },
  ),
);

/** Recomputes mastery for all topics from current evidence. */
export const useMastery = () => {
  const topics = useData((s) => s.topics);
  const attempts = useData((s) => s.attempts);
  const reviews = useData((s) => s.reviews);
  return useMemoMastery(topics, attempts, reviews);
};

let _mk: unknown[] = [];
let _mv: ReturnType<typeof computeMastery> = {};
function useMemoMastery(t: Topic[], a: ExamAttempt[], r: Review[]) {
  if (_mk[0] !== t || _mk[1] !== a || _mk[2] !== r) {
    _mk = [t, a, r];
    _mv = computeMastery(t, a, r);
  }
  return _mv;
}
