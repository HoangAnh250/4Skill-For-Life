import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AppShell } from '@/app/layouts/AppShell'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { CourseLibraryPage } from '@/features/courses/CourseLibraryPage'
import { CourseDetailPage } from '@/features/courses/CourseDetailPage'
import { LessonPlayerPage } from '@/features/lesson/LessonPlayerPage'
import { PhasePlaceholderPage } from '@/components/feedback/PhasePlaceholderPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'courses', element: <CourseLibraryPage /> },
      { path: 'courses/:courseId', element: <CourseDetailPage /> },
      {
        path: 'practice',
        element: (
          <PhasePlaceholderPage
            title="Luyện đề & Chữa đề TOEIC"
            phase={2}
            description="Làm đề Full Test / Mini Test với đoạn văn chung Part 7, bảng chuyển câu kiểu Study4, tự lưu bản nháp và chữa đề chi tiết sau khi nộp."
            operations={['startAttempt', 'getAttempt', 'saveAnswers', 'submitAttempt', 'getResult']}
            quickLessonId="00000000-0000-4000-8000-000000000502"
            quickLessonLabel="Xem bài Mini Test · Reading"
          />
        ),
      },
      {
        path: 'flashcards',
        element: (
          <PhasePlaceholderPage
            title="Từ vựng Flashcard & Ôn cách quãng"
            phase={2}
            description="Lật thẻ bằng phím Space, tự đánh giá 4 mức (Again / Hard / Good / Easy), phát âm và quản lý sổ từ cá nhân."
            operations={['listCards', 'personalCards', 'addCard', 'rateCard', 'listReviews']}
            quickLessonId="00000000-0000-4000-8000-000000000602"
            quickLessonLabel="Xem bài Day 01 · At work"
          />
        ),
      },
      {
        path: 'planner',
        element: (
          <PhasePlaceholderPage
            title="Lịch học tập (Study Planner)"
            phase={2}
            description="Đồng bộ kế hoạch học từng khóa theo lịch tuần, quản lý nhiệm vụ ngày cũ và dời buổi học."
            operations={['getPlanner', 'savePlan', 'listRuns', 'courseStats']}
          />
        ),
      },
      {
        path: 'marks',
        element: (
          <PhasePlaceholderPage
            title="Ghi chú & Mục đã đánh dấu"
            phase={2}
            description="Tổng hợp toàn bộ ghi chú, trang PDF, mốc audio khó nghe và bài cần ôn. Hiện tại bạn đã có thể tạo & mở ghi chú trực tiếp trong Trình học bài."
            operations={['listMarks', 'createMark', 'updateMark', 'deleteMark']}
            quickLessonId="00000000-0000-4000-8000-000000000004"
            quickLessonLabel="Mở ghi chú trong Day 01"
          />
        ),
      },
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
  {
    path: '/lessons/:lessonId',
    element: <LessonPlayerPage />,
  },
])

