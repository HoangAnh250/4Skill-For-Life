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
import { PhasePlaceholderPage } from '@/components/feedback/PhasePlaceholderPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'courses', element: <CourseLibraryPage /> },
      { path: 'courses/:courseId', element: <CourseDetailPage /> },
      { path: 'courses/:courseId/stats', element: <CourseStatsPage /> },
      // Phase 2 live routes
      { path: 'practice', element: <PracticeHubPage /> },
      { path: 'attempts/:id/result', element: <ExamResultPage /> },
      { path: 'flashcards', element: <FlashcardHubPage /> },
      { path: 'flashcards/:activityId', element: <FlashcardStudyPage /> },
      { path: 'planner', element: <PlannerPage /> },
      { path: 'marks', element: <MarksPage /> },
      // Phase 3 placeholder routes
      {
        path: 'library',
        element: (
          <PhasePlaceholderPage
            title="Kho tài liệu cá nhân (R2)"
            phase={3}
            description="Duyệt thư mục theo khóa học, tải lên nhiều file hoặc cả thư mục giữ cấu trúc, đổi tên hiển thị và theo dõi hạn mức 1 GB / 9 GB."
            operations={['browseLibrary', 'getUsage', 'prepareUpload', 'finishUpload']}
          />
        ),
      },
      {
        path: 'trash',
        element: (
          <PhasePlaceholderPage
            title="Thùng rác (Khôi phục trong 15 ngày)"
            phase={3}
            description="Hiển thị các mục đã xóa kèm thời hạn khôi phục 15 ngày theo R35."
            operations={['listTrash', 'restoreItem']}
          />
        ),
      },
      {
        path: 'settings',
        element: (
          <PhasePlaceholderPage
            title="Hồ sơ học tập & Cài đặt tài khoản"
            phase={3}
            description="Cập nhật mục tiêu TOEIC 4 kỹ năng, thời lượng học mỗi ngày, lịch tuần và đổi mật khẩu."
            operations={['getProfile', 'updateProfile', 'changePassword']}
          />
        ),
      },
      {
        path: 'admin',
        element: (
          <PhasePlaceholderPage
            title="Quản trị hệ thống (Admin)"
            phase={3}
            description="Tạo & vô hiệu hóa mã mời, xem thống kê tài khoản, dung lượng và mở tài nguyên riêng tư theo ticket có nhật ký (R34)."
            operations={['listInvites', 'createInvite', 'listUsers', 'getUserStats', 'inspectResource']}
          />
        ),
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
  // Focus Shells (no main sidebar)
  {
    path: '/lessons/:lessonId',
    element: <LessonPlayerPage />,
  },
  {
    path: '/attempts/:id',
    element: <ExamAttemptPage />,
  },
])
