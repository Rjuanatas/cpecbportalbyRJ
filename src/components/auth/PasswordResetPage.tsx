import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle, Lock, Mail } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

interface PasswordResetPageProps {
  mode: 'request' | 'update';
  onGoLogin: () => void;
}

export default function PasswordResetPage({ mode, onGoLogin }: PasswordResetPageProps) {
  const { requestPasswordReset, updatePassword, signOut } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    const result = await requestPasswordReset(email);
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setSuccess(true);
  };

  const handleUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    const result = await updatePassword(password);
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    await signOut();
    setSuccess(true);
  };

  return (
    <div className="min-h-screen bg-cpecb-bg flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-md animate-fadeInUp">
        <div className="flex flex-col items-center mb-8">
          <img src="/CPECB-Logo.png" alt="CPECB Logo" className="h-20 w-20 object-contain mb-3" />
          <h1 className="text-navy-900 font-bold text-xl text-center">CPECB Renewal Portal</h1>
          <p className="text-gray-500 text-sm mt-1">
            {mode === 'request' ? 'Reset your account password' : 'Choose a new password'}
          </p>
        </div>

        <div className="card p-8">
          {success ? (
            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle className="w-8 h-8 text-green-600" />
              </div>
              <h2 className="text-navy-900 text-2xl font-bold mb-2">
                {mode === 'request' ? 'Check your email' : 'Password updated'}
              </h2>
              <p className="text-gray-500 text-sm mb-6">
                {mode === 'request'
                  ? 'If an account exists for that email, we sent a password reset link.'
                  : 'Your password has been changed successfully. You can now sign in with your new password.'}
              </p>
              <button onClick={onGoLogin} className="btn-primary w-full">
                Return to Sign In
              </button>
            </div>
          ) : (
            <>
              <div className="mb-7">
                <h2 className="text-navy-900 text-2xl font-bold">
                  {mode === 'request' ? 'Forgot password?' : 'Set a new password'}
                </h2>
                <p className="text-gray-500 text-sm mt-1">
                  {mode === 'request'
                    ? 'Enter your account email and we will send you a secure reset link.'
                    : 'Use at least 8 characters for your new password.'}
                </p>
              </div>

              {error && (
                <div className="mb-5 flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-red-700 text-sm">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={mode === 'request' ? handleRequest : handleUpdate} className="space-y-5">
                {mode === 'request' ? (
                  <div>
                    <label className="label">Email Address</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        className="input-field pl-10"
                        placeholder="you@example.com"
                        required
                        autoComplete="email"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="label">New Password</label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                          type="password"
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          className="input-field pl-10"
                          placeholder="Min. 8 characters"
                          required
                          minLength={8}
                          autoComplete="new-password"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="label">Confirm New Password</label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                          type="password"
                          value={confirmPassword}
                          onChange={(event) => setConfirmPassword(event.target.value)}
                          className="input-field pl-10"
                          placeholder="Re-enter your password"
                          required
                          minLength={8}
                          autoComplete="new-password"
                        />
                      </div>
                    </div>
                  </>
                )}

                <button type="submit" disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2">
                  {loading ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      {mode === 'request' ? 'Sending link...' : 'Updating password...'}
                    </>
                  ) : mode === 'request' ? 'Send Reset Link' : 'Update Password'}
                </button>
              </form>

              <button onClick={onGoLogin} className="mt-6 w-full flex items-center justify-center gap-2 text-sm text-royal-500 hover:text-royal-700 font-semibold transition-colors">
                <ArrowLeft className="w-4 h-4" />
                Return to Sign In
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
