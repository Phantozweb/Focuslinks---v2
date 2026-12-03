import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Mail,
  Lock,
  AlertCircle,
  Check,
  User,
  IdCard,
  Users,
  Loader2,
  Download,
  ArrowRight,
  Info,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ECOSYSTEM_ROLES, ROLE_MAP, NETWORK_TAGLINE_SHORT } from '../data/ecosystem';
import type { EcosystemRoleId } from '../data/ecosystem';
import { useAuth, AuthError } from '../lib/auth';
import type { AuthSessionUser, PendingRegistrationRecord } from '../lib/auth';

interface AuthGateModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Receives the freshly registered (pending) session identity. */
  onSuccess: (user: AuthSessionUser) => void;
}

/**
 * Free ID registration — the single onboarding surface.
 *
 * Creates a real credential record: bcrypt cost-12 hash computed in-browser,
 * email stored only as sha256. The record is queued locally and exportable as
 * a JSON envelope that the FocusLinks-DBv2 maintainer merges via
 * `tools/merge-registration.js` (a static GitHub Pages app cannot write to the
 * database repo directly). The session starts immediately with `pending: true`.
 */
export const AuthGateModal: React.FC<AuthGateModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { register, exportPendingRegistration, listPendingRegistrations } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [profession, setProfession] = useState<EcosystemRoleId | ''>('');
  const [membershipIdInput, setMembershipIdInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [succeeded, setSucceeded] = useState<PendingRegistrationRecord | null>(null);
  const [sessionUser, setSessionUser] = useState<AuthSessionUser | null>(null);

  const selectedRole = profession ? ROLE_MAP[profession] : undefined;

  // Reset on open
  useEffect(() => {
    if (isOpen) {
      setFullName('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setProfession('');
      setMembershipIdInput('');
      setSubmitting(false);
      setErrorMessage('');
      setSucceeded(null);
      setSessionUser(null);
    }
  }, [isOpen]);

  // Escape closes only while idle
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !submitting) onClose();
    };
    if (isOpen) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  const passwordsMatch = confirmPassword.length === 0 || password === confirmPassword;
  const canSubmit = useMemo(
    () =>
      fullName.trim().length >= 2 &&
      email.trim().length > 0 &&
      password.length >= 8 &&
      password === confirmPassword &&
      !submitting &&
      !succeeded,
    [fullName, email, password, confirmPassword, submitting, succeeded],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    setErrorMessage('');
    try {
      const user = await register({
        displayName: fullName.trim(),
        email: email.trim(),
        password,
        roleId: profession || null,
        membershipId: membershipIdInput.trim() || null,
      });
      // The pending record matches the one just stored — find it for export.
      const pending = listPendingRegistrations().find((r) => r.id === user.id) ?? null;
      setSessionUser(user);
      setSucceeded(pending);
    } catch (err) {
      setErrorMessage(err instanceof AuthError ? err.message : 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => {
          if (!submitting) onClose();
        }}
        className="fixed inset-0 bg-neutral-950/70 dark:bg-black/80 backdrop-blur-md transition-opacity"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="relative w-full max-w-lg bg-white dark:bg-[#111117] rounded-3xl shadow-2xl border border-neutral-200/90 dark:border-neutral-800 overflow-hidden z-10 text-left my-8 max-h-[92vh] overflow-y-auto"
      >
        <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-emerald-500/10 via-blue-500/10 to-transparent rounded-full blur-2xl pointer-events-none" />
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-600 via-blue-600 to-indigo-500" />

        <button
          onClick={onClose}
          disabled={submitting}
          className="absolute top-5 right-5 h-9 w-9 rounded-full bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-400 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 z-20"
          aria-label="Close dialog"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="p-6 sm:p-8 pb-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="h-11 w-11 rounded-2xl bg-gradient-to-tr from-emerald-600 via-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <IdCard className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-black text-neutral-900 dark:text-white tracking-tight">FocusLinks</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-900/60 uppercase tracking-wider">
                  Free Verified ID
                </span>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">{NETWORK_TAGLINE_SHORT}</p>
            </div>
          </div>

          {succeeded ? (
            <>
              <h2 className="text-2xl font-black text-neutral-900 dark:text-white tracking-tight mt-4">
                Registration Created
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed">
                Your verified identity is queued. Save the registration file so a maintainer can merge
                your credentials into the public database — after that you can sign in on any device.
              </p>
            </>
          ) : (
            <>
              <h2 className="text-2xl font-black text-neutral-900 dark:text-white tracking-tight mt-4">
                Create Your Free Verified ID
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed">
                Peer-verified identity for the entire eye care ecosystem. Your password is hashed with
                bcrypt in-browser — we never see or store it in plain text.
              </p>
            </>
          )}
        </div>

        {succeeded ? (
          /* ---------------- SUCCESS STEP ---------------- */
          <div className="px-6 sm:px-8 pb-8 space-y-4">
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-4 flex items-start gap-3">
              <CheckCircleIcon />
              <div className="min-w-0">
                <p className="text-sm font-bold text-emerald-800 dark:text-emerald-200">
                  Membership ID issued
                </p>
                <p className="font-mono text-lg font-black tracking-wider text-emerald-900 dark:text-emerald-100 mt-0.5">
                  {succeeded.membershipId}
                </p>
                <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 mt-1 leading-relaxed">
                  Pending maintainer merge into FocusLinks-DBv2. Until merged, this account works on
                  this device only.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => exportPendingRegistration(succeeded)}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#161622] hover:bg-neutral-50 dark:hover:bg-[#1a1a28] text-sm font-bold text-neutral-800 dark:text-neutral-200 transition-all cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Download registration file
            </button>

            <button
              type="button"
              onClick={() => sessionUser && onSuccess(sessionUser)}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 via-blue-600 to-indigo-600 hover:from-emerald-500 hover:via-blue-500 hover:to-indigo-500 text-white text-sm font-bold shadow-lg shadow-blue-600/25 transition-all cursor-pointer"
            >
              Continue to your workspace
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ) : (
          /* ---------------- REGISTRATION FORM ---------------- */
          <form onSubmit={handleSubmit} className="px-6 sm:px-8 pb-6 space-y-4">
            {/* Full name */}
            <div>
              <label htmlFor="fl-reg-name" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                Full Professional Name
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                <input
                  id="fl-reg-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Dr. Sarah Jenkins, OD"
                  disabled={submitting}
                  className="w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-[#161622] border border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm text-neutral-900 dark:text-white placeholder-neutral-400 transition-all outline-hidden disabled:opacity-60"
                />
              </div>
            </div>

            {/* Email */}
            <div>
              <label htmlFor="fl-reg-email" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                Professional Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                <input
                  id="fl-reg-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="sarah.jenkins@clinic.org"
                  disabled={submitting}
                  className="w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-[#161622] border border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm text-neutral-900 dark:text-white placeholder-neutral-400 transition-all outline-hidden disabled:opacity-60"
                />
              </div>
            </div>

            {/* Profession picker */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="fl-reg-profession" className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                  Profession
                </label>
                {selectedRole ? (
                  <span
                    title={selectedRole.label}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${selectedRole.badgeClasses}`}
                  >
                    <selectedRole.icon className="h-3 w-3" />
                    {selectedRole.short}
                  </span>
                ) : (
                  <span className="text-[10px] text-neutral-400">All 12 eye care roles welcome</span>
                )}
              </div>
              <div className="relative">
                {selectedRole ? (
                  <selectedRole.icon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                ) : (
                  <Users className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                )}
                <select
                  id="fl-reg-profession"
                  value={profession}
                  onChange={(e) => setProfession(e.target.value as EcosystemRoleId | '')}
                  disabled={submitting}
                  className="w-full pl-10 pr-9 py-3 bg-neutral-50 dark:bg-[#161622] border border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm text-neutral-900 dark:text-white transition-all outline-hidden appearance-none cursor-pointer disabled:opacity-60"
                >
                  <option value="">Select your profession (optional)…</option>
                  {ECOSYSTEM_ROLES.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Password + confirm */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="fl-reg-password" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                  <input
                    id="fl-reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder="8+ chars, letters + digits"
                    disabled={submitting}
                    className="w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-[#161622] border border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm text-neutral-900 dark:text-white placeholder-neutral-400 transition-all outline-hidden disabled:opacity-60"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="fl-reg-confirm" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                  <input
                    id="fl-reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder="Repeat password"
                    disabled={submitting}
                    className={`w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-[#161622] border rounded-xl text-sm transition-all outline-hidden disabled:opacity-60 ${
                      passwordsMatch
                        ? 'border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 text-neutral-900 dark:text-white placeholder-neutral-400'
                        : 'border-red-400 dark:border-red-800 focus:border-red-500 focus:ring-2 focus:ring-red-500/20 text-neutral-900 dark:text-white placeholder-neutral-400'
                    }`}
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                tabIndex={-1}
              >
                {showPassword ? 'Hide passwords' : 'Show passwords'}
              </button>
              <span className={`font-semibold ${passwordsMatch ? 'text-neutral-400' : 'text-red-500'}`}>
                {passwordsMatch ? '' : 'Passwords do not match'}
              </span>
            </div>

            {/* Membership ID (optional) */}
            <div>
              <label htmlFor="fl-reg-mid" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                Membership ID <span className="font-normal text-neutral-400">(optional — auto-generated if blank)</span>
              </label>
              <div className="relative">
                <IdCard className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                <input
                  id="fl-reg-mid"
                  type="text"
                  value={membershipIdInput}
                  onChange={(e) => {
                    setMembershipIdInput(e.target.value.toUpperCase());
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="FL-1234-OD"
                  disabled={submitting}
                  className="w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-[#161622] border border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm font-mono tracking-wider text-neutral-900 dark:text-white placeholder-neutral-400 transition-all outline-hidden disabled:opacity-60"
                />
              </div>
            </div>

            {/* Errors */}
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
                  <span>{errorMessage}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Submit */}
            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 via-blue-600 to-indigo-600 hover:from-emerald-500 hover:via-blue-500 hover:to-indigo-500 text-white text-sm font-bold shadow-lg shadow-blue-600/25 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Hashing credentials (bcrypt cost-12)…
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  Create Free Verified ID
                </>
              )}
            </button>

            <div className="flex items-start gap-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#14141d] px-3.5 py-3 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              <Info className="h-3.5 w-3.5 mt-0.5 shrink-0 text-blue-400" />
              <p>
                Registration records are queued locally and exportable for a maintainer to merge into
                the public database — this is the current static-host flow and is documented in the
                FocusLinks-DBv2 README.
              </p>
            </div>
          </form>
        )}
      </motion.div>
    </AnimatePresence>
  );
};

function CheckCircleIcon() {
  return (
    <span className="h-9 w-9 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
      <Check className="h-5 w-5" />
    </span>
  );
}
