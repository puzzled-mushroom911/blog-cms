import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import { useConnection } from './contexts/ConnectionContext';
import { Toaster } from "@/components/ui/sonner";
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import Setup from './pages/Setup';
import Login from './pages/Login';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import CreateWorkspace from './pages/CreateWorkspace';
import Content from './pages/Content';
import PostEditor from './pages/PostEditor';
import Topics from './pages/Topics';
import TopicDetail from './pages/TopicDetail';
import Settings from './pages/Settings';
import SeoPages from './pages/SeoPages';
import SeoPageEditor from './pages/SeoPageEditor';
import ApprovalQueue from './pages/ApprovalQueue';
import Calendar from './pages/Calendar';
import Analytics from './pages/Analytics';
import Docs from './pages/Docs';

export default function App() {
  const { loading } = useAuth();
  const { connected } = useConnection();

  if (!connected) return <NotConfigured />;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/setup" element={<Setup />} />
        <Route path="/create-workspace" element={<CreateWorkspace />} />

        <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route index element={<Content />} />
          <Route path="posts/:id" element={<PostEditor />} />
          <Route path="topics" element={<Topics />} />
          <Route path="topics/:id" element={<TopicDetail />} />
          <Route path="settings" element={<Settings />} />
          <Route path="seo-pages" element={<SeoPages />} />
          <Route path="seo-pages/:id" element={<SeoPageEditor />} />
          <Route path="approval" element={<ApprovalQueue />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="seo" element={<Navigate to="/analytics" replace />} />
          <Route path="docs" element={<Docs />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster richColors position="bottom-right" />
    </>
  );
}

// Shown until VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set in .env.
function NotConfigured() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 p-6 shadow-sm text-sm">
        <h1 className="text-lg font-semibold text-slate-900 mb-2">Connect your Supabase project</h1>
        <ol className="list-decimal pl-5 space-y-1.5 text-slate-600">
          <li>Create a free project at <a className="text-blue-600 hover:text-blue-700" href="https://supabase.com" target="_blank" rel="noreferrer">supabase.com</a>.</li>
          <li>Copy <code className="text-slate-800">.env.example</code> to <code className="text-slate-800">.env</code>.</li>
          <li>Fill in <code className="text-slate-800">VITE_SUPABASE_URL</code> and <code className="text-slate-800">VITE_SUPABASE_ANON_KEY</code> (Project Settings → API).</li>
          <li>Restart <code className="text-slate-800">npm run dev</code>. The setup page will create your tables and account.</li>
        </ol>
      </div>
    </div>
  );
}
