import { lazy, Suspense, useEffect } from 'react';
import { HashRouter, Route, Routes, Link } from 'react-router-dom';
import { AppLayout } from '@/components/Layout';
import { ConfirmHost, ToastHost, Spinner, Button } from '@/components/ui';
import { usePrefs, applyTheme } from '@/store/prefs';
import { useT } from '@/i18n';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import Landing from '@/pages/Landing';

const Overview = lazy(() => import('@/pages/app/Overview'));
const Courses = lazy(() => import('@/pages/app/Courses'));
const CourseDetail = lazy(() => import('@/pages/app/CourseDetail'));
const MaterialView = lazy(() => import('@/pages/app/MaterialView'));
const Planner = lazy(() => import('@/pages/app/Planner'));
const Tutor = lazy(() => import('@/pages/app/Tutor'));
const Flashcards = lazy(() => import('@/pages/app/Flashcards'));
const Review = lazy(() => import('@/pages/app/Review'));
const Deck = lazy(() => import('@/pages/app/Deck'));
const Exams = lazy(() => import('@/pages/app/Exams'));
const ExamTake = lazy(() => import('@/pages/app/ExamTake'));
const ExamResult = lazy(() => import('@/pages/app/ExamResult'));
const KnowledgeMap = lazy(() => import('@/pages/app/KnowledgeMap'));
const Analytics = lazy(() => import('@/pages/app/Analytics'));
const SettingsPage = lazy(() => import('@/pages/app/Settings'));
const Focus = lazy(() => import('@/pages/Focus'));

function NotFound() {
  const t = useT();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <p className="eyebrow">404</p>
      <h1 className="display text-[32px]">{t('This page does not exist')}</h1>
      <Link to="/app"><Button variant="primary">{t('Go to overview')}</Button></Link>
    </div>
  );
}

export function App() {
  const theme = usePrefs((p) => p.theme);
  const lang = usePrefs((p) => p.lang);
  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => applyTheme('system');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [theme]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  return (
    <HashRouter>
      <ErrorBoundary>
        <Suspense fallback={<div className="p-10"><Spinner /></div>}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/focus" element={<Focus />} />
            <Route path="/app" element={<AppLayout />}>
              <Route index element={<Overview />} />
              <Route path="courses" element={<Courses />} />
              <Route path="courses/:id" element={<CourseDetail />} />
              <Route path="courses/:id/materials/:mid" element={<MaterialView />} />
              <Route path="planner" element={<Planner />} />
              <Route path="tutor" element={<Tutor />} />
              <Route path="flashcards" element={<Flashcards />} />
              <Route path="flashcards/review/:courseId" element={<Review />} />
              <Route path="flashcards/deck/:courseId" element={<Deck />} />
              <Route path="exams" element={<Exams />} />
              <Route path="exams/:id" element={<ExamTake />} />
              <Route path="exams/:id/results" element={<ExamResult />} />
              <Route path="map" element={<KnowledgeMap />} />
              <Route path="analytics" element={<Analytics />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
      <ConfirmHost />
      <ToastHost />
    </HashRouter>
  );
}
