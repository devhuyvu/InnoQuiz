import { createBrowserRouter, Navigate } from "react-router-dom";
import LoginPage from "../features/auth/pages/LoginPage";
import SocialCallbackPage from "../features/auth/pages/SocialCallbackPage";
import RegisterPage from "../features/auth/pages/RegisterPage";
import VerifyEmailPage from "../features/auth/pages/VerifyEmailPage";
import { PrivateRoute, PublicOnlyRoute, HomeRoute } from "./RouteGuards";
import News from "../features/news/pages/NewsPage";
import AllNews from "../features/news/pages/tabs/AllNews";
import ExamPrepTips from "../features/news/pages/tabs/ExamPrepTips";
import AdmissionsInfo from "../features/news/pages/tabs/AdmissionsInfo";
import ExamStructure from "../features/news/pages/tabs/ExamStructure";
import ApplicationGuide from "../features/news/pages/tabs/ApplicationGuide";
import ContactPageWrapper from "../features/contact/pages";
import ProfilePage from "../features/profile/pages";
import QuizListPage from "../features/quizzes/pages/QuizListPage";
import QuizDetailPage from "../features/quizzes/pages/QuizDetailPage";
import QuizTakingPage from "../features/quizzes/pages/QuizTakingPage";
import QuizResultPage from "../features/quizzes/pages/QuizResultPage";
import PetsPage from "../features/pet/PetsPage";
import MyQuizzesPage from "../features/quizzes/pages/MyQuizzesPage";
import MyProgressPage from "../features/quizzes/pages/MyProgressPage";
import WrongAnswersPage from "../features/quizzes/pages/WrongAnswersPage";
import Notfound from "../components/layout/Notfound";
import ForgotPasswordPage from "../features/auth/pages/ForgotPasswordPage";
import FavoritesPage from "../features/community/pages/FavoritesPage";
import FeatureRequestsPage from "../features/community/pages/FeatureRequestsPage";
import SupportInboxPage from "../features/community/pages/SupportInboxPage";
import MajorsPage from "../features/community/pages/MajorsPage";
import HistoryPage from "../features/community/pages/HistoryPage";
import LegalPage from "../features/community/pages/LegalPage";
import { WorkspacePage } from "../features/workspace/WorkspacePage";
import DashboardLayout from "../layouts/Dashboard";
import ActivityPage from "../features/activities/ActivityPage";
import RoleRoute from "../components/auth/RoleRoute";
import AdminLayout from "../layouts/AdminLayout";
import TeacherLayout from "../layouts/TeacherLayout";
import AdminDashboardPage from "../features/admin/pages/AdminDashboardPage";
import ClassDetailPage from "../features/admin/pages/ClassDetailPage";
import SubjectsManagementPage from "../features/admin/pages/SubjectsManagementPage";
import StudentsManagementPage from "../features/admin/pages/StudentsManagementPage";
import TeachersManagementPage from "../features/admin/pages/TeachersManagementPage";
import QuizzesManagementPage from "../features/admin/pages/QuizzesManagementPage";
import AdminSecurityPage from "../features/admin/pages/AdminSecurityPage";
import AdminReportsPage from "../features/admin/pages/AdminReportsPage";
import AdminAuditLogPage from "../features/admin/pages/AdminAuditLogPage";
import AdminSettingsPage from "../features/admin/pages/AdminSettingsPage";
import TeacherDashboardPage from "../features/teacher/pages/TeacherDashboardPage";

import TeacherStudentsPage from "../features/teacher/pages/TeacherStudentsPage";
import TeacherQuizzesPage from "../features/teacher/pages/TeacherQuizzesPage";

const loadEditQuiz = async () => {
  const { default: EditQuizPage } = await import("../features/quiz-builder/pages/EditQuizPage");
  return { Component: () => <PrivateRoute><EditQuizPage /></PrivateRoute> };
};

const router = createBrowserRouter([
  { path: "/forgot-password", element: <ForgotPasswordPage /> },
  { path: "/auth/social/:provider/callback", element: <SocialCallbackPage /> },
  { path: "/terms", element: <DashboardLayout><LegalPage kind="terms" /></DashboardLayout> },
  { path: "/privacy", element: <DashboardLayout><LegalPage kind="privacy" /></DashboardLayout> },
  { path: "/roadmap", element: <DashboardLayout><FeatureRequestsPage /></DashboardLayout> },
  { path: "/classes", element: <PrivateRoute><ActivityPage kind="classes" /></PrivateRoute> },
  { path: "/assignments", element: <PrivateRoute><ActivityPage kind="assignments" /></PrivateRoute> },
  { path: "/exam-rooms", element: <PrivateRoute><ActivityPage kind="rooms" /></PrivateRoute> },
  { path: "/pets", element: <PrivateRoute><PetsPage /></PrivateRoute> },
  {
    path: "/",
    element: <HomeRoute />,
  },
  {
    path: "/login",
    element: (
      <PublicOnlyRoute>
        <LoginPage />
      </PublicOnlyRoute>
    ),
  },
  {
    path: "/register",
    element: (
      <PublicOnlyRoute>
        <RegisterPage />
      </PublicOnlyRoute>
    ),
  },
  {
    path: "/verify-email",
    element: <VerifyEmailPage />,
  },
  {
    path: "/auth/verify-email",
    element: <Navigate to="/verify-email" replace />,
  },
  {
    path: "/auth/register",
    element: <Navigate to="/register" replace />,
  },
  {
    path: "/auth/login",
    element: <Navigate to="/login" replace />,
  },
  {
    path: "/profile",
    element: (
      <PrivateRoute>
        <ProfilePage />
      </PrivateRoute>
    ),
  },
  {
    path: "/news",
    element: <News />,
    children: [
      { index: true, element: <AllNews /> },
      { path: "examPrepTips", element: <ExamPrepTips /> },
      { path: "admissionsInformation", element: <AdmissionsInfo /> },
      { path: "examStructure", element: <ExamStructure /> },
      { path: "applicationGuide", element: <ApplicationGuide /> },
    ],
  },
  {
    path: "/contact",
    element: <ContactPageWrapper />,
  },
  {
    path: "/explore",
    element: <QuizListPage />,
  },
  {
    path: "/quiz",
    element: <QuizListPage />,
  },
  {
    path: "/quiz/:id",
    element: <QuizDetailPage />,
  },
  {
    path: "/quiz/:id/take/:attemptId",
    element: (
      <PrivateRoute>
        <QuizTakingPage />
      </PrivateRoute>
    ),
  },
  {
    path: "/quiz/:id/result/:attemptId",
    element: (
      <PrivateRoute>
        <QuizResultPage />
      </PrivateRoute>
    ),
  },
  {
    path: "/exam/:attemptId",
    element: (
      <PrivateRoute>
        <QuizTakingPage />
      </PrivateRoute>
    ),
  },
  {
    path: "/exam/:attemptId/result",
    element: (
      <PrivateRoute>
        <QuizResultPage />
      </PrivateRoute>
    ),
  },
  {
    path: "/quizzes",
    element: <Navigate to="/quiz" replace />,
  },
  { path: "/majors", element: <DashboardLayout><MajorsPage /></DashboardLayout> },
  {
    path: "/history",
    element: (
      <PrivateRoute>
        <DashboardLayout><HistoryPage /></DashboardLayout>
      </PrivateRoute>
    ),
  },
  {
    path: "/my/history",
    element: (
      <PrivateRoute>
        <DashboardLayout><HistoryPage /></DashboardLayout>
      </PrivateRoute>
    ),
  },
  {
    path: "/my/progress",
    element: (
      <PrivateRoute>
        <MyProgressPage />
      </PrivateRoute>
    ),
  },
  {
    path: "/my/wrong-answers",
    element: (
      <PrivateRoute>
        <WrongAnswersPage />
      </PrivateRoute>
    ),
  },
  {
    path: "/my/exams",
    element: (
      <PrivateRoute>
        <MyQuizzesPage />
      </PrivateRoute>
    ),
  },
  { path: "/favorites", element: <PrivateRoute><DashboardLayout><FavoritesPage /></DashboardLayout></PrivateRoute> },
  {
    path: "/practice",
    element: <QuizListPage />,
  },
  {
    path: "/mock-exam",
    element: <QuizListPage />,
  },
  {
    path: "/flashcards",
    element: <QuizListPage />,
  },
  { path: "/feature-requests", element: <DashboardLayout><FeatureRequestsPage /></DashboardLayout> },
  {
    path: "/create-quiz",
    lazy: async () => {
      const { default: CreateQuizPage } = await import("../features/quiz-builder/pages/CreateQuizPage");
      return { Component: () => <PrivateRoute><CreateQuizPage /></PrivateRoute> };
    },
  },
  {
    path: "/quizzes/:id/edit",
    lazy: loadEditQuiz,
  },
  {
    path: "/quiz/:id/edit",
    lazy: loadEditQuiz,
  },
  {
    path: "/my-quizzes",
    element: (
      <PrivateRoute>
        <MyQuizzesPage />
      </PrivateRoute>
    ),
  },
  {
    path: "/converter",
    lazy: async () => ({ Component: (await import("../features/tools/pages/PdfConverterPage")).default }),
  },
  {
    path: "/tools/pdf-converter",
    element: <Navigate to="/converter" replace />,
  },
  {
    path: "/admin",
    element: (
      <RoleRoute allowedRoles={["ADMIN"]}>
        <AdminLayout />
      </RoleRoute>
    ),
    children: [
      { index: true, element: <AdminDashboardPage /> },
      // Quản lý đào tạo
      { path: "faculties", element: <WorkspacePage section="faculties" /> },
      { path: "majors", lazy: async () => ({ Component: (await import("../features/admin/pages/MajorsManagementPage")).default }) },
      { path: "classes", lazy: async () => ({ Component: (await import("../features/admin/pages/ClassesManagementPage")).default }) },
      { path: "classes/:id", element: <ClassDetailPage /> },
      { path: "subjects", element: <SubjectsManagementPage /> },
      // Người dùng
      { path: "students", element: <StudentsManagementPage /> },
      { path: "teachers", element: <TeachersManagementPage /> },
      { path: "users", element: <WorkspacePage section="users" /> },
      // Ngân hàng đề
      { path: "quizzes", element: <QuizzesManagementPage /> },
      { path: "questions", element: <WorkspacePage section="questions" /> },
      { path: "practice-bank", element: <WorkspacePage section="practice-bank" /> },
      // Hoạt động
      { path: "activities", element: <ActivityPage embedded kind="all" /> },
      { path: "exam-rooms", element: <ActivityPage embedded kind="rooms" /> },
      { path: "assignments", element: <ActivityPage embedded kind="assignments" /> },
      { path: "activity-log", element: <AdminAuditLogPage /> },
      // Báo cáo & Hệ thống
      { path: "reports", element: <AdminReportsPage /> },
      { path: "security", element: <AdminSecurityPage /> },
      { path: "audit-log", element: <AdminAuditLogPage /> },
      { path: "settings", element: <AdminSettingsPage /> },
      { path: "support", element: <SupportInboxPage /> },
      { path: "notifications", lazy: async () => ({ Component: (await import("../features/admin/pages/AdminNotificationsPage")).default }) },
    ],
  },
  {
    path: "/teacher",
    element: (
      <RoleRoute allowedRoles={["TEACHER"]}>
        <TeacherLayout />
      </RoleRoute>
    ),
    children: [
      { index: true, element: <TeacherDashboardPage /> },
      // Giảng dạy
      { path: "classes", element: <ActivityPage embedded kind="classes" /> },
      { path: "students", element: <TeacherStudentsPage /> },
      { path: "subjects", element: <WorkspacePage section="subjects" /> },
      // Ngân hàng đề
      { path: "quizzes", element: <TeacherQuizzesPage /> },
      { path: "questions", element: <WorkspacePage section="questions" /> },
      // Hoạt động
      { path: "assignments", element: <ActivityPage embedded kind="assignments" /> },
      { path: "exam-rooms", element: <ActivityPage embedded kind="rooms" /> },
      { path: "exam-rooms/history", element: <ActivityPage embedded kind="rooms" history /> },
      // Kết quả
      { path: "submissions", element: <WorkspacePage section="submissions" /> },
      { path: "class-analytics", element: <WorkspacePage section="class-analytics" /> },
      { path: "question-analytics", element: <WorkspacePage section="question-analytics" /> },
      { path: "reports", element: <WorkspacePage section="reports" /> },
    ],
  },
  {
    path: "*",
    element: <Notfound />,
  },
]);

export default router;
