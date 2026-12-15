import { lazy, Suspense, useState } from 'react';
import { BrowserRouter, Navigate, Routes, Route } from 'react-router';
import { AuthProvider } from './contexts/AuthContext';
import { AvatarPickerProvider } from './components/avatar/AvatarPickerProvider';
import { MaintenanceGate } from './components/layout/MaintenanceGate';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { RouteTitle } from './components/layout/RouteTitle';
import { RouteFocus } from './components/layout/RouteFocus';
import { RouteScroll } from './components/layout/RouteScroll';
import { RouteSeen } from './components/layout/RouteSeen';
import { OpeningToast } from './components/layout/OpeningToast';
import { GlobalShortcuts } from './components/shortcuts/GlobalShortcuts';
import { CommandPalette } from './components/layout/CommandPalette';
import { AnnouncementCard } from './components/ui/AnnouncementCard';
import { CookieNotice } from './components/ui/CookieNotice';
import { InstallPrompt } from './components/ui/InstallPrompt';
import { AppUpdater } from './components/ui/AppUpdater';
import { OfflineGate } from './components/layout/OfflineGate';
import { TelegramChrome } from './components/layout/TelegramChrome';
import { inTelegram } from './lib/telegramWebApp';
import { HomeRoute } from './components/layout/HomeRoute';
import { WritingGate } from './components/writing/WritingGate';
import { AssistantEntryGuard } from './components/writing/AssistantEntryGuard';
import { GoalRedirect } from './components/layout/GoalRedirect';
import { loadedQuestionPages, loadQuestionPages } from './pages/questions/loadQuestionPages';
import { LogoLoader } from '@/components/ui/LogoLoader';
import { SeasonEffect } from '@/components/layout/SeasonEffect';

// The landing page (with its animation library) and the sign-in page are
// their own downloads, so the Mini App and the signed-in pages load less.
// Opened at their own address, they start downloading right away (the
// landing page does the same in HomeRoute).
const loadAuth = () => import('./pages/AuthPage');
const loadTelegramApp = () => import('./pages/TelegramAppPage');
if (typeof window !== 'undefined') {
  const path = window.location.pathname;
  if (path === '/auth') void loadAuth();
  else if (path === '/app') void loadTelegramApp();
}
const SampleReportPage = lazy(() => import('./pages/SampleReportPage').then(m => ({ default: m.SampleReportPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then(m => ({ default: m.NotFoundPage })));
const AuthPage = lazy(() => loadAuth().then(m => ({ default: m.AuthPage })));
const WelcomePage = lazy(() => import('./pages/WelcomePage').then(m => ({ default: m.WelcomePage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const FeedbackPage = lazy(() => import('./pages/FeedbackPage').then(m => ({ default: m.FeedbackPage })));
const PricingPage = lazy(() => import('./pages/PricingPage').then(m => ({ default: m.PricingPage })));
const AccountPage = lazy(() => import('./pages/AccountPage').then(m => ({ default: m.AccountPage })));
const Mock = lazy(() => import('./pages/writing/Mock'));
const Practice = lazy(() => import('./pages/writing/Practice'));
const Relax = lazy(() => import('./pages/writing/Relax'));
const Quick = lazy(() => import('./pages/writing/Quick'));
const Admin = lazy(() => import('./pages/writing/AdminPage'));
const CenterAdminPage = lazy(() => import('./pages/CenterAdminPage'));
const TeacherPortalPage = lazy(() => import('./pages/TeacherPortalPage'));
const HumanReviewPage = lazy(() => import('./pages/HumanReviewPage').then(m => ({ default: m.HumanReviewPage })));
const BlogIndexPage = lazy(() => import('./pages/blog/BlogIndexPage').then(m => ({ default: m.BlogIndexPage })));
const BlogPostPage = lazy(() => import('./pages/blog/BlogPostPage').then(m => ({ default: m.BlogPostPage })));
const PrivacyPolicyPage = lazy(() => import('./pages/legal/PrivacyPolicyPage').then(m => ({ default: m.PrivacyPolicyPage })));
const TermsPage = lazy(() => import('./pages/legal/TermsPage').then(m => ({ default: m.TermsPage })));
const FaqPage = lazy(() => import('./pages/FaqPage').then(m => ({ default: m.FaqPage })));
const ResultsPage = lazy(() => import('./pages/ResultsPage').then(m => ({ default: m.ResultsPage })));
const VerifyPage = lazy(() => import('./pages/VerifyPage').then(m => ({ default: m.VerifyPage })));
const TelegramLinkPage = lazy(() => import('./pages/TelegramLinkPage').then(m => ({ default: m.TelegramLinkPage })));
const JoinPage = lazy(() => import('./pages/JoinPage').then(m => ({ default: m.JoinPage })));
const StaffSetupPage = lazy(() => import('./pages/StaffSetupPage').then(m => ({ default: m.StaffSetupPage })));
const SupportPage = lazy(() => import('./pages/SupportPage').then(m => ({ default: m.SupportPage })));
const BandCalculatorPage = lazy(() => import('./pages/BandCalculatorPage').then(m => ({ default: m.BandCalculatorPage })));
const SupportProjectPage = lazy(() => import('./pages/SupportProjectPage').then(m => ({ default: m.SupportProjectPage })));
const TelegramAppPage = lazy(() => loadTelegramApp().then(m => ({ default: m.TelegramAppPage })));
const GuideRoute = lazy(() => import('./pages/GuidePage').then(m => ({ default: m.GuideRoute })));
const VocabularyPage = lazy(() => import('./pages/vocabulary/VocabularyPage').then(m => ({ default: m.VocabularyPage })));
const VocabularyReviewPage = lazy(() => import('./pages/vocabulary/ReviewPage').then(m => ({ default: m.ReviewPage })));
const VocabularyTopicPage = lazy(() => import('./pages/vocabulary/TopicPage').then(m => ({ default: m.TopicPage })));
const LevelTestPage = lazy(() => import('./pages/LevelTestPage').then(m => ({ default: m.LevelTestPage })));

const LazyQuestionPages = {
  QuestionsIndexPage: lazy(() => loadQuestionPages().then(m => ({ default: m.QuestionsIndexPage }))),
  QuestionPage: lazy(() => loadQuestionPages().then(m => ({ default: m.QuestionPage }))),
};

const PageSpinner = (
  <div className="min-h-screen flex items-center justify-center">
    <LogoLoader />
  </div>
);

function withSuspense(element: React.ReactNode) {
  return <Suspense fallback={PageSpinner}>{element}</Suspense>;
}

/**
 * Drawn directly when the code is already here (a visit that started on a
 * question address), because a lazy component shows its fallback for a moment
 * even then.
 */
function QuestionRoute({ name }: { name: keyof typeof LazyQuestionPages }) {
  const [Ready] = useState(() => loadedQuestionPages()?.[name]);
  if (Ready) return <Ready />;
  const Page = LazyQuestionPages[name];
  return withSuspense(<Page />);
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        {/* A writing mode never opens while Grammarly or a similar tool is on: the press shows a card instead. */}
        <AssistantEntryGuard />
        {/* Admin -> Settings -> Season decoration. Skips the writing modes itself. */}
        <SeasonEffect />
        {/* Inside the router so a crashed page can still offer a way back,
            and so the report carries the route the user was actually on. */}
        <ErrorBoundary>
        <MaintenanceGate>
        <AvatarPickerProvider>
          <RouteTitle />
          <RouteFocus />
          <RouteScroll />
          <RouteSeen />
          {/* A new account's two welcome steps (/welcome) before the dashboard or a writing mode. */}
          <GoalRedirect />
          <GlobalShortcuts />
          <OpeningToast />
          <CommandPalette />
          <AnnouncementCard />
          <CookieNotice />
          {/* Inside Telegram the bot is already the app: no "install" offer. */}
          {!inTelegram() && <InstallPrompt />}
          <TelegramChrome />
          <AppUpdater />
          <OfflineGate />
          {/* vercel.json lists these same paths, so unknown addresses can be
              served with a real 404 status. Add a route there too. */}
          <Routes>
            <Route path="/" element={<HomeRoute />} />
            <Route path="/auth" element={withSuspense(<AuthPage />)} />
            <Route path="/welcome" element={withSuspense(<WelcomePage />)} />
            <Route path="/dashboard" element={withSuspense(<DashboardPage />)} />
            <Route path="/feedback/:id" element={withSuspense(<FeedbackPage />)} />
            <Route path="/app" element={withSuspense(<TelegramAppPage />)} />
            <Route path="/tg/:code" element={withSuspense(<TelegramLinkPage />)} />
            <Route path="/join/:token" element={withSuspense(<JoinPage />)} />
            <Route path="/setup/:token" element={withSuspense(<StaffSetupPage />)} />
            {/* Vocabulary: review (and, later, notebook) come before :topicId, and parse.ts refuses them as slugs. */}
            <Route path="/vocabulary" element={withSuspense(<VocabularyPage />)} />
            <Route path="/vocabulary/review" element={withSuspense(<VocabularyReviewPage />)} />
            <Route path="/vocabulary/notebook" element={<Navigate to="/vocabulary" replace />} />
            <Route path="/vocabulary/:topicId" element={withSuspense(<VocabularyTopicPage />)} />
            <Route path="/vocabulary/:topicId/:tab" element={withSuspense(<VocabularyTopicPage />)} />
            <Route path="/level-test" element={withSuspense(<LevelTestPage />)} />
            <Route path="/band-calculator" element={withSuspense(<BandCalculatorPage />)} />
            {/* The guide pages (src/lib/guidePages.ts). vercel.json, pageSeo and the sitemap list the same addresses. */}
            <Route path="/ielts-writing-task-1-checker" element={withSuspense(<GuideRoute />)} />
            <Route path="/ielts-writing-task-2-checker" element={withSuspense(<GuideRoute />)} />
            <Route path="/ielts-writing-uzbekistan" element={withSuspense(<GuideRoute />)} />
            <Route path="/how-scoring-works" element={withSuspense(<GuideRoute />)} />
            <Route path="/pricing" element={withSuspense(<PricingPage />)} />
            <Route path="/account" element={withSuspense(<AccountPage />)} />
            <Route path="/admin" element={withSuspense(<Admin />)} />
            <Route path="/admin/:section" element={withSuspense(<Admin />)} />
            {/* Admin -> Vocabulary -> one topic's editor. vercel.json sends this address to the app too. */}
            <Route path="/admin/vocabulary/:topicId" element={withSuspense(<Admin />)} />
            <Route path="/center-admin" element={withSuspense(<CenterAdminPage />)} />
            <Route path="/teacher-portal" element={withSuspense(<TeacherPortalPage />)} />
            <Route path="/human-review/:id" element={withSuspense(<HumanReviewPage />)} />
            <Route path="/writing/mock" element={withSuspense(<WritingGate mode="mock"><Mock /></WritingGate>)} />
            <Route path="/writing/practice" element={withSuspense(<WritingGate mode="practice"><Practice /></WritingGate>)} />
            <Route path="/writing/relax" element={withSuspense(<WritingGate mode="relax"><Relax /></WritingGate>)} />
            <Route path="/writing/quick" element={withSuspense(<WritingGate mode="quick"><Quick /></WritingGate>)} />
            {/* One question from WriteReady Reports (reports.writeready.uz), opened by its id. */}
            <Route path="/writing/report-quick" element={withSuspense(<WritingGate mode="quick"><Quick source="reports" /></WritingGate>)} />
            <Route path="/writing/report-mock" element={withSuspense(<WritingGate mode="mock"><Mock source="reports" /></WritingGate>)} />
            <Route path="/faq" element={withSuspense(<FaqPage />)} />
            <Route path="/sample-report" element={withSuspense(<SampleReportPage />)} />
            <Route path="/results" element={withSuspense(<ResultsPage />)} />
            <Route path="/support" element={withSuspense(<SupportPage />)} />
            <Route path="/support-the-project" element={withSuspense(<SupportProjectPage />)} />
            <Route path="/v" element={withSuspense(<VerifyPage />)} />
            <Route path="/v/:code" element={withSuspense(<VerifyPage />)} />
            <Route path="/privacy" element={withSuspense(<PrivacyPolicyPage />)} />
            <Route path="/terms" element={withSuspense(<TermsPage />)} />
            <Route path="/blog" element={withSuspense(<BlogIndexPage />)} />
            <Route path="/blog/:slug" element={withSuspense(<BlogPostPage />)} />
            <Route path="/questions" element={<QuestionRoute key="index" name="QuestionsIndexPage" />} />
            <Route path="/questions/:taskType/:slug" element={<QuestionRoute key="question" name="QuestionPage" />} />
            <Route path="*" element={withSuspense(<NotFoundPage />)} />
          </Routes>
        </AvatarPickerProvider>
        </MaintenanceGate>
        </ErrorBoundary>
      </BrowserRouter>
    </AuthProvider>
  );
}
