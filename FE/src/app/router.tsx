import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AppShell } from '@/app/layouts/AppShell'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { CourseLibraryPage } from '@/features/courses/CourseLibraryPage'
import { CourseDetailPage } from '@/features/courses/CourseDetailPage'
import { LessonPlayerPage } from '@/features/lesson/LessonPlayerPage'
import { PracticeHubPage } from '@/features/practice/PracticeHubPage'
import { ExamAttemptPage } from '@/features/practice/ExamAttemptPage'
import { ExamResultPage } from '@/features/practice/ExamResultPage'
import { FlashcardHubPage } from '@/features/flashcards/FlashcardHubPage'
import { FlashcardStudyPage } from '@/features/flashcards/FlashcardStudyPage'
import { PlannerPage } from '@/features/planner/PlannerPage'
import { MarksPage } from '@/features/planner/MarksPage'
import { CourseStatsPage } from '@/features/planner/CourseStatsPage'
import { LoginPage, RegisterPage, ResetPasswordPage } from '@/features/auth/AuthPages'
import { SettingsPage } from '@/features/auth/SettingsPage'
import { CourseEditorPage } from '@/features/authoring/CourseEditorPage'
import { CourseSharingPage } from '@/features/authoring/CourseSharingPage'
import { CourseImportPage } from '@/features/authoring/CourseImportPage'
import { LibraryPage } from '@/features/library/LibraryPage'
import { TrashPage } from '@/features/library/TrashPage'
import { AdminPage } from '@/features/admin/AdminPage'

export const router = createBrowserRouter([
  // Public Auth Routes
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/reset', element: <ResetPasswordPage /> },

  // Main App Shell
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'courses', element: <CourseLibraryPage /> },
      { path: 'courses/new/edit', element: <CourseEditorPage /> },
      { path: 'courses/:courseId', element: <CourseDetailPage /> },
      { path: 'courses/:courseId/stats', element: <CourseStatsPage /> },
      { path: 'courses/:courseId/edit', element: <CourseEditorPage /> },
      { path: 'courses/:courseId/sharing', element: <CourseSharingPage /> },
      { path: 'courses/:courseId/import', element: <CourseImportPage /> },
      { path: 'practice', element: <PracticeHubPage /> },
      { path: 'attempts/:id/result', element: <ExamResultPage /> },
      { path: 'flashcards', element: <FlashcardHubPage /> },
      { path: 'flashcards/:activityId', element: <FlashcardStudyPage /> },
      { path: 'planner', element: <PlannerPage /> },
      { path: 'marks', element: <MarksPage /> },
      { path: 'library', element: <LibraryPage /> },
      { path: 'trash', element: <TrashPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'admin', element: <AdminPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },

  // Focus Shells (no main sidebar)
  { path: '/lessons/:lessonId', element: <LessonPlayerPage /> },
  { path: '/attempts/:id', element: <ExamAttemptPage /> },
])
