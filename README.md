# Tangent

**Study smarter. Think deeper.**

Tangent is a free, local-first learning workspace for university students. It turns lecture notes, PDFs and textbook chapters into a study plan, spaced-repetition flashcards and practice exams, and it shows which topics you have mastered and what to study next. Every tool works without an account, a subscription or an API key. AI is optional and runs through your own proxy, so no key ever reaches the browser.

English and Swedish. Light and dark mode. Desktop, tablet and mobile.

![Overview](docs/screenshots/overview.png)

## Features

| | |
|---|---|
| **Study planner** | Courses with exam dates, chapters, confidence ratings, learning objectives and weekly availability. A day-by-day schedule that replans when you complete, skip or move a session. |
| **Study materials** | Upload PDFs (text extracted in the browser with PDF.js), paste lecture notes or enter textbook text. Generate a structured summary, key concepts, definitions, flashcards, multiple-choice and open questions. Every item links back to the sentence it came from. |
| **Adaptive flashcards** | Course decks, manual creation and editing, card flipping, Again / Hard / Good / Easy, a daily review queue with a new-card limit, undo, and keyboard shortcuts. |
| **AI tutor** | Six modes: explain simply, explain in depth, give me an example, test my understanding, Socratic tutoring and exam preparation. Conversations are tied to a course and its materials. |
| **Practice exams** | Multiple-choice and open questions, topic selection, difficulty, timed and untimed modes, auto-submit, explanations, topic breakdown, review of incorrect answers and retry. |
| **Knowledge map** | Concept map of topics and their prerequisites, coloured by measured mastery, with recommended next topics. |
| **Analytics** | Study time per day and week, quiz accuracy, flashcard retention, topic mastery, course completion and a readiness indicator. |
| **Focus mode** | Full-screen Pomodoro timer with custom intervals, session objectives and automatic time logging. |

Also included: a command palette (<kbd>Ctrl/⌘ K</kbd>) that searches courses, topics, materials and cards; onboarding for new users; confirmation dialogs for destructive actions; empty, loading and error states; backup export and import; and a demo course (Microeconomics and Statistics I) with clearly labelled example data.

| | | |
|---|---|---|
| ![Planner](docs/screenshots/planner.png) | ![Materials](docs/screenshots/materials.png) | ![Knowledge map](docs/screenshots/knowledge-map.png) |
| ![Flashcards](docs/screenshots/flashcards.png) | ![Analytics](docs/screenshots/analytics.png) | ![Swedish, dark mode](docs/screenshots/overview-sv-dark.png) |

## Learning methodology

Tangent builds the techniques into the tools rather than explaining them on a separate page.

- **Active recall.** Cards, questions and tutor prompts ask for an answer before showing one.
- **Spaced repetition.** Flashcards use a simplified SM-2 scheduler (below). The planner schedules spaced reviews at 1, 3, 7 and 14 days.
- **Interleaving.** Practice exams rotate between topics, and the planner avoids long single-topic runs.
- **Retrieval practice.** Low-stakes exams with immediate explanations, weighted towards questions you got wrong.
- **The Feynman technique.** The tutor asks you to explain ideas in plain words and compare with your material.
- **Metacognition.** You rate your confidence per topic. The knowledge map tells you when it does not match your results.

### Flashcard scheduling (simplified SM-2)

`src/lib/srs.ts`. Each card has an ease factor (start 2.5, minimum 1.3) and an interval in days.

| Rating | Interval | Ease |
|---|---|---|
| Again | 0 (seen again this session), counts as a lapse | −0.20 |
| Hard | previous × 1.2, at least 1 day | −0.15 |
| Good | 1 day, then 3 days, then previous × ease | unchanged |
| Easy | 4 days for a new card, otherwise previous × ease × 1.3 | +0.15 |

Good is always at least one day longer than Hard, and Easy longer than Good. Intervals are capped at 365 days.

### Mastery

`src/lib/mastery.ts`. Mastery comes only from performance: exam answers (weight 1) and flashcard reviews (weight 0.5; Again 0, Hard 0.6, Good and Easy 1). Evidence decays with a 21-day half-life, and a Beta(1,1) prior keeps small samples near 50 %. A topic without evidence is shown as *not assessed*, never as a made-up percentage. Levels: strong ≥ 75 %, developing 50–74 %, weak < 50 %.

### Study plan

`src/lib/planner.ts`. For each day until the exam, free minutes are filled with the topic that has the highest priority:

```
priority = 0.45 · gap · difficulty · (0.4 + 0.6 · urgency) + 0.35 · urgency + 0.20 · review due
           − 0.25 per session of the same topic that day − 0.05 per session of the same course
```

`gap` is 1 − measured mastery, or 1 − the self-rating when a topic has not been tested. `urgency` grows linearly over the last 60 days before the exam. New topics start with a learning session; within five days of the exam sessions become exam practice. Done, skipped and pinned sessions are kept; everything else is recalculated after each change.

### Readiness indicator

50 % average mastery (untested topics count as 30 %), 25 % share of topics tested, 25 % of planned sessions completed in the last two weeks. It is a study aid, not a validated prediction, and the interface says so.

## AI (optional)

Without AI, Tangent uses local, rule-based tools that are labelled as such:

- **Material processing** extracts definitions (patterns like "X is …", "X: …", and Swedish "X är …"), ranks key phrases, and builds a summary from the highest-scoring sentences per section. It never invents content.
- **The offline coach** retrieves passages from your material with BM25 and runs scripted routines for each tutor mode.
- **Open answers** get a keyword-coverage estimate that you can overrule with your own score.

With AI turned on, the tutor, material processing and grading of open answers go through a proxy that you deploy yourself (`proxy/`, a Cloudflare Worker). The tutor is told to cite your material as [1], [2] and to put anything else under **General knowledge**. AI grading is always labelled as an estimate.

1. `cd proxy && npx wrangler login`
2. Set `ALLOWED_ORIGIN` in `proxy/wrangler.toml` to your site, for example `https://your-name.github.io`.
3. `npx wrangler secret put ANTHROPIC_API_KEY`
4. `npx wrangler deploy`
5. In Tangent, open **Settings → AI features**, paste the Worker URL, then **Test connection** and **Save and turn on**.

The key lives only in the Worker's secret store. It is never in the frontend code, in browser storage or in this repository.

## Getting started

Requirements: Node.js 20 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests: scheduler, planner, generator, coach, translation coverage
npm run typecheck
npm run build      # production build in dist/
```

## Deployment

**GitHub Pages (included).** Push to `main`. The workflow in `.github/workflows/deploy.yml` type-checks, tests, builds with the right base path, writes `sitemap.xml` and `robots.txt`, and publishes to `https://<user>.github.io/<repo>/`. Enable it once under **Settings → Pages → Build and deployment → Source: GitHub Actions**.

**Any static host** (Netlify, Vercel, Cloudflare Pages, Lovable). Build command `npm run build`, output directory `dist`. The app uses hash routing, so no rewrite rules are needed. Set `BASE_PATH` only if the site is served from a subfolder.

**Search engines.** After the first deploy, add the site in Google Search Console and submit `sitemap.xml`. Indexing usually takes a few days and is not guaranteed.

## Architecture

```
src/
  App.tsx                 routes (HashRouter, lazy-loaded pages)
  components/             UI primitives, layout, command palette, onboarding, shared rows
  pages/                  Landing, Focus and the workspace pages under pages/app
  hooks/stats.ts          derived statistics (activity, retention, readiness)
  lib/
    types.ts              typed data model
    srs.ts                flashcard scheduler
    mastery.ts            topic mastery from evidence
    planner.ts            study plan
    generate.ts           local material processing, cards and questions
    retrieval.ts          BM25 passage search
    coach.ts              offline tutor
    ai.ts                 client for the optional proxy
    pdf.ts                PDF.js text extraction (lazy-loaded)
  store/                  zustand stores; data persisted to IndexedDB, preferences to localStorage
  i18n/                   English source strings, Swedish translations
  data/                   demo course
proxy/                    Cloudflare Worker for optional AI
.github/workflows/        CI and GitHub Pages deployment
```

Stack: React 18, TypeScript, Vite, Tailwind CSS, Zustand, Recharts, Lucide icons, PDF.js. UI primitives are small, dependency-free components written in the style of shadcn/ui. The knowledge map is a custom SVG instead of React Flow, which keeps the bundle small for a graph of this size.

## Privacy

All data stays in your browser (IndexedDB). Clearing site data deletes it, so use **Settings → Download backup** regularly. Nothing leaves the browser unless you turn on AI; the settings page lists exactly what is sent.

## License

[MIT](LICENSE)
