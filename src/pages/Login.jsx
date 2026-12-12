import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Logo from '@/components/Logo';

export default function Login() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);

    const { error: authError } = await signIn(email, password);
    if (authError) {
      toast.error(authError.message);
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4"><Logo size="lg" /></div>
          <p className="text-sm text-slate-500 mt-1">Sign in to manage content</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="space-y-4">
            <div>
              <Label className="text-sm text-slate-700 mb-1.5">Email</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus placeholder="you@example.com" />
            </div>
            <div>
              <Label className="text-sm text-slate-700 mb-1.5">Password</Label>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Your password" />
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => navigate('/forgot-password')} className="text-xs text-blue-600 hover:text-blue-700">
                Forgot password?
              </button>
            </div>
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? 'Signing in...' : 'Sign in'}
            </Button>
          </div>
        </form>

        <p className="mt-4 text-center text-xs text-slate-400">
          First time here?{' '}
          <button type="button" onClick={() => navigate('/setup')} className="text-blue-600 hover:text-blue-700">Set up your database and account</button>
        </p>
      </div>
    </div>
  );
}
