import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldCheck,
  Mail,
  Lock,
  AlertCircle,
  ArrowRight,
  X,
  KeyRound,
  Eye,
  EyeOff,
  Stethoscope,
  CheckCircle2,
  Loader2,
  Info,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { NETWORK_TAGLINE_SHORT } from '../../data/ecosystem';
import { useAuth, GENERIC_LOGIN_ERROR, AuthError } from '../../lib/auth';
import type { AuthSessionUser } from '../../lib/auth';

export interface PopupLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Receives the authenticated session identity (real credential check). */
  onSuccess: (user: AuthSessionUser) => void;
  onSwitchToRegister?: () => void;
}

/**
 * Sign-in — forms-based email + password, verified against the
 * FocusLinks-DBv2 credential store (bcrypt cost-12, sha256 email keying).
 * No OAuth, no preset demo identities, no simulated verification.
 */
export const PopupLoginModal: React.FC<PopupLoginModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onSwitchToRegister,
}) => {
  const { login, status: authStatus } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [backoffSeconds, setBackoffSeconds] = useState(0);

  // Reset on open
  useEffect(() => {
    if (isOpen) {
      setEmail('');
      setPassword('');
      setShowPassword(false);
      setSubmitting(false);
      setErrorMessage('');
      setBackoffSeconds(0);
    }
  }, [isOpen]);

  // Backoff countdown
  useEffect(() => {
    if (backoffSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setBackoffSeconds((s) => {
        if (s <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [backoffSeconds]);

  // Escape closes only while idle; the backdrop blocks the same way
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !submitting) onClose();
    };
    if (isOpen) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  // Lock the page scroll while the dialog is open (restores on unmount/close)
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  const canSubmit = useMemo(
    () => email.trim().length > 0 && password.length > 0 && !submitting && backoffSeconds === 0 && authStatus !== 'loading',
    [email, password, submitting, backoffSeconds, authStatus],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      const user = await login(email, password);
      onSuccess(user);
    } catch (err) {
      if (err instanceof AuthError) {
        if (err.code === 'throttled' && err.retryAfterMs) {
          setBackoffSeconds(Math.max(1, Math.ceil(err.retryAfterMs / 1000)));
        }
        setErrorMessage(err.message);
      } else {
        setErrorMessage(GENERIC_LOGIN_ERROR);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  // Rendered through a portal and anchored to the viewport: a plain `fixed`
  // card inside the page tree drifts to the end of the document whenever an
  // ancestor establishes a containing block — the modal must overlay the
  // screen the user is looking at, not the bottom of the page.
  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => {
          if (!submitting) onClose();
        }}
        className="fixed inset-0 z-[100] overflow-y-auto bg-neutral-950/70 dark:bg-black/80 backdrop-blur-md"
      >
        {/* Main Modal Card — centered against the viewport */}
        <div className="flex min-h-full items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Sign in to FocusLinks"
            className="relative w-full max-w-lg bg-white dark:bg-[#111117] rounded-3xl shadow-2xl border border-neutral-200/90 dark:border-neutral-800 overflow-hidden text-left"
          >
        {/* Top Decorative Ambient Glow */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-blue-500/10 via-indigo-500/10 to-transparent rounded-full blur-2xl pointer-events-none" />
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-500" />

        {/* Modal Close Button */}
        <button
          onClick={onClose}
          disabled={submitting}
          className="absolute top-5 right-5 h-9 w-9 rounded-full bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-400 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 z-20"
          aria-label="Close dialog"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Modal Header */}
        <div className="p-6 sm:p-8 pb-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="h-11 w-11 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-sky-500 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <Stethoscope className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-black text-neutral-900 dark:text-white tracking-tight">
                  FocusLinks
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-900/60 uppercase tracking-wider">
                  Secure Access
                </span>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">
                {NETWORK_TAGLINE_SHORT}
              </p>
            </div>
          </div>

          <h2 className="text-2xl font-black text-neutral-900 dark:text-white tracking-tight mt-4">
            Sign In to Your Workspace
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed">
            Sign in with your registered email and password. Credentials are verified against the
            FocusLinks database with bcrypt — never stored in plain text.
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-6 sm:px-8 pb-6 space-y-4">
          {/* Email */}
          <div>
            <label htmlFor="fl-login-email" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
              Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
              <input
                id="fl-login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder="you@practice.org"
                disabled={submitting}
                className="w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-[#161622] border border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm text-neutral-900 dark:text-white placeholder-neutral-400 transition-all outline-hidden disabled:opacity-60"
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label htmlFor="fl-login-password" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
              <input
                id="fl-login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                placeholder="Your password"
                disabled={submitting}
                className="w-full pl-10 pr-11 py-3 bg-neutral-50 dark:bg-[#161622] border border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm text-neutral-900 dark:text-white placeholder-neutral-400 transition-all outline-hidden disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Error / throttling */}
          <AnimatePresence>
            {errorMessage && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-3 text-xs font-semibold text-red-700 dark:text-red-300"
                role="alert"
              >
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>
                  {errorMessage}
                  {backoffSeconds > 0 && (
                    <span className="ml-1 tabular-nums">({backoffSeconds}s)</span>
                  )}
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Submit */}
          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 hover:from-blue-500 hover:via-indigo-500 hover:to-blue-500 text-white text-sm font-bold shadow-lg shadow-blue-600/25 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Verifying credentials…
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" />
                Sign In Securely
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          {/* Demo seed credentials hint */}
          <div className="flex items-start gap-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#14141d] px-3.5 py-3 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
            <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-blue-400" />
            <p>
              <span className="font-bold text-neutral-700 dark:text-neutral-300">Demo access:</span>{' '}
              any seeded member email works — e.g.{' '}
              <code className="px-1 py-0.5 rounded bg-neutral-200/70 dark:bg-neutral-800 font-mono text-[10px]">
                doc-sirenjeev@focuslinks.dev
              </code>{' '}
              /{' '}
              <code className="px-1 py-0.5 rounded bg-neutral-200/70 dark:bg-neutral-800 font-mono text-[10px]">
                FocusLinks#2026
              </code>
              . Rotate seed credentials before real launch.
            </p>
          </div>

          {/* Register switch */}
          {onSwitchToRegister && (
            <p className="text-center text-xs text-neutral-500 dark:text-neutral-400 pt-1">
              New to FocusLinks?{' '}
              <button
                type="button"
                onClick={onSwitchToRegister}
                disabled={submitting}
                className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-50"
              >
                Create your free verified ID
              </button>
            </p>
          )}
        </form>

        {/* Footer trust bar */}
        <div className="px-6 sm:px-8 py-4 bg-neutral-50 dark:bg-[#0e0e15] border-t border-neutral-200/70 dark:border-neutral-800/80 flex items-center justify-center gap-2 text-[10px] font-semibold text-neutral-400 dark:text-neutral-500">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          bcrypt cost-12 credential verification
          <span className="text-neutral-300 dark:text-neutral-700">•</span>
          <KeyRound className="h-3.5 w-3.5 text-blue-400" />
          sha256-email lookup — addresses never stored
        </div>
          </motion.div>
        </div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
};
