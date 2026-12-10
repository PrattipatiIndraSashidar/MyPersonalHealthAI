import { ArrowLeft, CheckCircle2, Globe, KeyRound, Mail, Moon, Sun } from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { type LanguageCode, SUPPORTED_LANGUAGES } from '../shared/languages.ts';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export const AuthPage: React.FC<{
  initialMode?: 'login' | 'register';
  onBackLanding: () => void;
  onSuccess: () => void;
}> = ({ initialMode = 'login', onBackLanding, onSuccess }) => {
  const { signInWithGoogle, signInWithEmail, registerWithEmail, verifyEmailCode, previewVerificationCode } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>('en-IN');
  const [code, setCode] = useState('');
  const [previewResetCode, setPreviewResetCode] = useState<string | null>(null);
  const [pendingVerify, setPendingVerify] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Google sign-in was canceled or failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        onSuccess();
      } else if (mode === 'register') {
        await registerWithEmail(name, email, password, preferredLanguage);
        setPendingVerify(true);
        setNotice('Account created. Enter the 6-digit verification code below to verify your email.');
      } else if (mode === 'forgot') {
        const res = await apiFetch<{ message: string; previewResetCode?: string }>(
          '/api/auth/forgot-password',
          { method: 'POST', body: JSON.stringify({ email }) }
        );
        setPreviewResetCode(res.previewResetCode ?? null);
        setNotice(res.message);
        setMode('reset');
      } else if (mode === 'reset') {
        await apiFetch('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ email, code, newPassword: password }),
        });
        setNotice('Password updated successfully. You can now sign in.');
        setMode('login');
        setPassword('');
        setCode('');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await verifyEmailCode(code);
      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen hm-atmosphere flex flex-col justify-center py-10 px-4">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackLanding}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-[#A6B5C8] hover:text-[#172B3A] dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to HealthMate AI</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded-lg hm-glass text-slate-600 dark:text-[#A6B5C8] hover:text-[#172B3A] dark:hover:text-white cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="hm-glass rounded-2xl p-8 space-y-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#172B3A] dark:text-[#F5F8FC]">
              {pendingVerify
                ? 'Verify Your Email'
                : mode === 'login'
                ? 'Sign in to HealthMate AI'
                : mode === 'register'
                ? 'Create your health account'
                : mode === 'forgot'
                ? 'Reset your password'
                : 'Enter new password'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-[#A6B5C8] mt-1">
              {pendingVerify
                ? 'Confirm your email address to protect your personal health records.'
                : 'Access personalized meal plans, hydration targets, and your 12-language AI coach.'}
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-800 dark:text-emerald-300">
              {notice}
            </div>
          )}

          {pendingVerify ? (
            <form onSubmit={handleVerify} className="space-y-4">
              {previewVerificationCode && (
                <div className="p-3 rounded-xl hm-surface text-xs text-slate-700 dark:text-[#A6B5C8]">
                  <span className="font-semibold text-[#172B3A] dark:text-[#F5F8FC]">Preview Email Verification Code: </span>
                  <span className="font-mono-num font-bold text-[#0F9F76] dark:text-[#20D6A1]">{previewVerificationCode}</span>
                  <span className="block text-slate-500 dark:text-[#A6B5C8] mt-0.5">
                    Displayed locally because external SMTP delivery is not configured.
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1.5">
                  6-Digit Verification Code
                </label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Enter 6-digit code"
                  className="w-full px-3.5 py-2.5 text-sm hm-input rounded-xl font-mono-num"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl transition-opacity disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Verifying...' : 'Verify & Continue'}
              </button>

              <button
                type="button"
                onClick={onSuccess}
                className="w-full py-2 text-xs font-medium text-slate-500 dark:text-[#A6B5C8] hover:text-[#172B3A] dark:hover:text-white cursor-pointer"
              >
                Continue to onboarding and verify later
              </button>
            </form>
          ) : (
            <>
              {(mode === 'login' || mode === 'register') && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogle}
                    className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 text-sm font-semibold text-[#172B3A] dark:text-[#F5F8FC] hm-surface hover:opacity-90 rounded-xl transition-opacity cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#0F9F76] dark:text-[#20D6A1]" />
                    <span>Continue with Google</span>
                  </button>

                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-slate-200/80 dark:border-white/10" />
                    <span className="px-3 text-xs text-slate-400 dark:text-[#7E90A6]">or use email</span>
                    <div className="flex-grow border-t border-slate-200/80 dark:border-white/10" />
                  </div>
                </>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1.5">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Aarav Sharma"
                        className="w-full px-3.5 py-2.5 text-sm hm-input rounded-xl"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1.5">
                        Preferred AI &amp; Health Language
                      </label>
                      <div className="relative">
                        <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                        <select
                          value={preferredLanguage}
                          onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
                          className="w-full pl-9 pr-3.5 py-2.5 text-sm hm-input rounded-xl"
                        >
                          {SUPPORTED_LANGUAGES.map((lang) => (
                            <option key={lang.code} value={lang.code}>
                              {lang.name} ({lang.nativeName})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-9 pr-3.5 py-2.5 text-sm hm-input rounded-xl"
                    />
                  </div>
                </div>

                {mode === 'reset' && (
                  <div>
                    {previewResetCode && (
                      <div className="p-2.5 mb-3 rounded-xl hm-surface text-xs text-slate-700 dark:text-[#A6B5C8]">
                        Preview Reset Code:{' '}
                        <span className="font-mono-num font-bold text-[#0F9F76] dark:text-[#20D6A1]">
                          {previewResetCode}
                        </span>
                      </div>
                    )}
                    <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1.5">
                      Reset Code
                    </label>
                    <input
                      type="text"
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="6-digit code"
                      className="w-full px-3.5 py-2.5 text-sm hm-input rounded-xl font-mono-num"
                    />
                  </div>
                )}

                {mode !== 'forgot' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-[#A6B5C8] mb-1.5">
                      {mode === 'reset' ? 'New Password' : 'Password'}
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="w-full pl-9 pr-3.5 py-2.5 text-sm hm-input rounded-xl"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 text-sm font-semibold text-white dark:text-[#08111F] bg-[#0F9F76] dark:bg-[#20D6A1] hover:opacity-90 rounded-xl transition-opacity disabled:opacity-50 cursor-pointer"
                >
                  {busy
                    ? 'Please wait...'
                    : mode === 'login'
                    ? 'Sign In'
                    : mode === 'register'
                    ? 'Create Account'
                    : mode === 'forgot'
                    ? 'Send Reset Code'
                    : 'Update Password'}
                </button>
              </form>

              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-[#A6B5C8] pt-3 border-t border-slate-200/70 dark:border-white/10">
                {mode === 'login' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setError(null);
                      }}
                      className="hover:text-[#172B3A] dark:hover:text-white font-medium cursor-pointer"
                    >
                      Create an account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setError(null);
                      }}
                      className="hover:text-[#172B3A] dark:hover:text-white cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className="hover:text-[#172B3A] dark:hover:text-white font-medium cursor-pointer"
                  >
                    Already have an account? Sign in
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
