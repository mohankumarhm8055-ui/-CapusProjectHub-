import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import HeroSection from './sections/HeroSection'
import WhyChooseSection from './sections/WhyChooseSection'
import HowItWorksSection from './sections/HowItWorksSection'
import AILearningSection from './sections/AILearningSection'
import TeamCollaborationSection from './sections/TeamCollaborationSection'
import FinalCTASection from './sections/FinalCTASection'
import Footer from './components/Footer'
import ProtectedRoute from './components/auth/ProtectedRoute'

const ExploreProjectsPage = lazy(() =>
  import('./pages/ExploreProjectsPage').then((m) => ({ default: m.ExploreProjectsPage }))
)
const ProjectDetailsPage = lazy(() =>
  import('./pages/ProjectDetailsPage').then((m) => ({ default: m.ProjectDetailsPage }))
)
const SignInPage = lazy(() => import('./pages/SignInPage'))
const SignUpPage = lazy(() => import('./pages/SignUpPage'))
const AIMentorPage = lazy(() => import('./pages/AIMentorPage'))
const ProposalEditorPage = lazy(() => import('./pages/ProposalEditorPage'))
const AcademicSchedulePage = lazy(() => import('./pages/AcademicSchedulePage'))
const StudentActivityTrackerPage = lazy(() => import('./pages/StudentActivityTrackerPage'))
const WeeklyReportsPage = lazy(() => import('./pages/WeeklyReportsPage'))
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'))
const FacultyReviewPage = lazy(() => import('./pages/FacultyReviewPage'))
const FinalCompletionPage = lazy(() => import('./pages/FinalCompletionPage'))
const ProjectRegistrationPage = lazy(() => import('./pages/ProjectRegistrationPage'))
const AdminPortalPage = lazy(() => import('./pages/AdminPortalPage'))
const ProjectWorkspacePage = lazy(() => import('./pages/ProjectWorkspacePage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const NetworkProfilePage = lazy(() => import('./pages/NetworkProfilePage'))
const ReproductionChallengesPage = lazy(() => import('./pages/ReproductionChallengesPage'))

// Helper component that scrolls to top whenever route pathname changes
function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return null
}

// Landing Page Layout (Without ProjectRepositorySection, as requested in Task 09 Redesign)
interface LandingPageProps {
  onSignIn: () => void
  onSignUp: () => void
  onAIMentor: () => void
}

function LandingPage({ onSignIn, onSignUp, onAIMentor }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-[var(--cph-canvas)] text-[var(--cph-text)] antialiased selection:bg-[#6658FF]/20 selection:text-[#6658FF] overflow-x-hidden">
      {/* 1. Fully preserved Hero Section with slow typography marquee, 12-sticker cursor trail, and Explore Projects CTA */}
      <HeroSection
        onSignInClick={onSignIn}
        onSignUpClick={onSignUp}
      />

      {/* 2. Feature Carousel Section — Why Choose CampusProjectHub? */}
      <WhyChooseSection />

      {/* 3. Workflow Stages Section — How It Works */}
      <HowItWorksSection />

      {/* 4. AI Learning Assistant Section */}
      <AILearningSection onExploreClick={onAIMentor} />

      {/* 5. Team Collaboration Section */}
      <TeamCollaborationSection onStartProjectClick={onSignUp} />

      {/* 6. Final Call-to-Action Section */}
      <FinalCTASection onGetStartedClick={onSignUp} />

      {/* 7. Global Footer */}
      <Footer
        onSignInClick={onSignIn}
        onSignUpClick={onSignUp}
      />
    </div>
  )
}

function AppRoutes() {
  const navigate = useNavigate()

  // Direct page navigation for Sign In, Sign Up, and AI Mentor
  const handleSignIn = () => navigate('/signin')
  const handleSignUp = () => navigate('/signup')
  const handleAIMentor = () => navigate('/ai-mentor')

  return (
    <>
      <ScrollToTop />
      <Suspense
        fallback={
          <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--cph-canvas)] gap-3 text-[var(--cph-text-muted)]">
            <div className="w-8 h-8 rounded-full border-3 border-[#6658FF]/25 border-t-[#6658FF] animate-spin" />
            <p className="text-xs font-semibold tracking-wide text-[var(--cph-text-muted)]">
              Loading CampusProjectHub workspace...
            </p>
          </div>
        }
      >
      <Routes>
        {/* Public Homepage — Focused on platform features and introduction */}
        <Route
          path="/"
          element={
            <LandingPage
              onSignIn={handleSignIn}
              onSignUp={handleSignUp}
              onAIMentor={handleAIMentor}
            />
          }
        />

        {/* Unified Role-Aware Command Center (Authenticated) */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />

        {/* Mentorship Directory, Connections & Academic Profile (Authenticated) */}
        <Route
          path="/network"
          element={
            <ProtectedRoute>
              <NetworkProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Dedicated AI Project Mentor Workspace (Authenticated) */}
        <Route
          path="/ai-mentor"
          element={
            <ProtectedRoute>
              <AIMentorPage />
            </ProtectedRoute>
          }
        />

        {/* Dedicated Academic Proposal Editor (Authenticated) */}
        <Route
          path="/ai-mentor/proposals/:proposalId"
          element={
            <ProtectedRoute>
              <ProposalEditorPage />
            </ProtectedRoute>
          }
        />

        {/* Academic Schedule Manager (Authenticated) */}
        <Route
          path="/academic-schedule"
          element={
            <ProtectedRoute>
              <AcademicSchedulePage />
            </ProtectedRoute>
          }
        />

        {/* Student Activity Tracker & Evidence Submission (Authenticated) */}
        <Route
          path="/activity-tracker"
          element={
            <ProtectedRoute>
              <StudentActivityTrackerPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/activity-tracker/:scheduleId"
          element={
            <ProtectedRoute>
              <StudentActivityTrackerPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/activity-tracker/:scheduleId/activities/:activityId"
          element={
            <ProtectedRoute>
              <StudentActivityTrackerPage />
            </ProtectedRoute>
          }
        />

        {/* Weekly Student Progress Reporting (Authenticated) */}
        <Route
          path="/weekly-reports"
          element={
            <ProtectedRoute>
              <WeeklyReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/weekly-reports/:scheduleId"
          element={
            <ProtectedRoute>
              <WeeklyReportsPage />
            </ProtectedRoute>
          }
        />

        {/* Student Project Registration & Team Management (Authenticated) */}
        <Route
          path="/project-registration"
          element={
            <ProtectedRoute>
              <ProjectRegistrationPage />
            </ProtectedRoute>
          }
        />

        {/* Institutional Admin Portal (Admin Only) */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminPortalPage />
            </ProtectedRoute>
          }
        />

        {/* Academic Notification Centre (Authenticated) */}
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />

        {/* Faculty Review & Approval Workspace (Authenticated Faculty / Admin) */}
        <Route
          path="/faculty-review"
          element={
            <ProtectedRoute>
              <FacultyReviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/faculty-review/submissions/:submissionId"
          element={
            <ProtectedRoute>
              <FacultyReviewPage />
            </ProtectedRoute>
          }
        />

        {/* Final Project Completion & Controlled Repository Publication */}
        <Route
          path="/final-completion"
          element={
            <ProtectedRoute>
              <FinalCompletionPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/final-completion/:scheduleId"
          element={
            <ProtectedRoute>
              <FinalCompletionPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/faculty-final-review"
          element={
            <ProtectedRoute>
              <FinalCompletionPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/faculty-final-review/:scheduleId"
          element={
            <ProtectedRoute>
              <FinalCompletionPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/workspace"
          element={
            <ProtectedRoute>
              <ProjectWorkspacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/workspace/:projectId"
          element={
            <ProtectedRoute>
              <ProjectWorkspacePage />
            </ProtectedRoute>
          }
        />

        {/* Fresh-Team Reproduction Challenge Workspace & Independent Supervision */}
        <Route
          path="/reproductions"
          element={
            <ProtectedRoute>
              <ReproductionChallengesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reproductions/:challengeId"
          element={
            <ProtectedRoute>
              <ReproductionChallengesPage />
            </ProtectedRoute>
          }
        />

        {/* Dedicated Explore Projects Platform */}
        <Route
          path="/explore-projects"
          element={
            <ExploreProjectsPage
              onSignInClick={handleSignIn}
              onSignUpClick={handleSignUp}
            />
          }
        />

        {/* Dedicated Project Details Route */}
        <Route
          path="/explore-projects/:projectId"
          element={
            <ProjectDetailsPage
              onSignInClick={handleSignIn}
              onSignUpClick={handleSignUp}
            />
          }
        />

        {/* Dedicated Sign In Page */}
        <Route path="/signin" element={<SignInPage />} />

        {/* Dedicated Sign Up Page (Task 13A Academic Registration) */}
        <Route path="/signup" element={<SignUpPage />} />

        {/* Fallback to Home */}
        <Route
          path="*"
          element={
            <LandingPage
              onSignIn={handleSignIn}
              onSignUp={handleSignUp}
              onAIMentor={handleAIMentor}
            />
          }
        />
      </Routes>
      </Suspense>
    </>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App
