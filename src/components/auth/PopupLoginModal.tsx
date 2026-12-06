import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldCheck,
  Mail,
  Lock,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  X,
  KeyRound,
  Eye,
  EyeOff,
  Stethoscope,
  CheckCircle2,
  Loader2,
  Info,
  AlertTriangle,
  QrCode,
  UserCheck,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { NETWORK_TAGLINE_SHORT } from '../../data/ecosystem';
import {
  useAuth,
  GENERIC_LOGIN_ERROR,
  AuthError,
  emailSha,
  isValidEmail,
  passwordIssue,
  hashPassword,
  recoveryProof,
  parseRecoveryRecord,
  generateRecoveryCode,
  recoveryRecord,
  BCRYPT_COST,
  ensureDeviceKey,
} from '../../lib/auth';
import type { AuthSessionUser, RecoveryRecord } from '../../lib/auth';
import { getManifest, getUserBySha, clearDbCache, invalidateCollections, type UserRecord } from '../../lib/db/client';
import {
  dispatchPasswordReset,
  dispatchVaultVerifyRequest,
} from '../../lib/db/writeBridge';
import { decodeVaultQr } from '../../lib/vault/vaultCard';
import jsQR from 'jsqr';

export interface PopupLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Receives the authenticated session identity (real credential check). */
  onSuccess: (user: AuthSessionUser) => void;
  onSwitchToRegister?: () => void;
}

/** In-modal self-service reset: email lookup → recovery code → new password. */
type ResetStep = 'email' | 'code' | 'newPassword';

// Anti-enumeration wording — the users/ index is public anyway, so nothing
// here confirms or denies an account beyond what the flow already shows.
const GENERIC_RESET_LOOKUP_ERROR =
  'If that account exists, double-check the email you registered with and try again.';
const RESET_CODE_MISMATCH =
  'We couldn\u2019t verify that recovery code. Codes look like FL-XXXX-XXXX-XXXX — check the copy you saved at registration.';
const RESET_NETWORK_ERROR =
  'Couldn’t reach FocusLinks right now. Check your connection and try again.';

// Manual account recovery (human-reviewed fallback from the recovery-code step).
const MANUAL_REASON_MAX = 500;
const MANUAL_VERIFY_SENT_NOTICE =
  'Request sent — the FocusLinks team will review it and contact you.';
const MANUAL_VERIFY_QUEUED_NOTICE =
  'Request received — it sends as soon as you’re online. The FocusLinks team reviews requests by hand and will contact you.';
const MANUAL_VERIFY_FAILED_ERROR =
  'The verification request couldn\u2019t be sent. Check your connection and try again.';

/**
 * Same DB fetch path as AuthContext.login: sha256(email) index lookup with a
 * one-shot fresh-manifest retry, so a credential merged seconds ago is still
 * found despite the raw CDN's ~5-minute staleness window.
 */
async function fetchUserBySha(sha: string): Promise<UserRecord | null> {
  let record: UserRecord | null = null;
  try {
    record = await getUserBySha(sha);
  } catch {
    throw new Error(RESET_NETWORK_ERROR);
  }
  if (record) return record;
  clearDbCache();
  try {
    await getManifest({ fresh: true });
    record = await getUserBySha(sha);
  } catch {
    /* fall through with the original miss */
  }
  return record;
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

  // Forgot-password (self-service reset) state. `resetStep === null` shows the
  // sign-in form; the three reset steps swap the same card's content.
  const [resetStep, setResetStep] = useState<ResetStep | null>(null);
  const [resetEmail, setResetEmail] = useState('');
  const [resetUserId, setResetUserId] = useState('');
  const [resetRecovery, setResetRecovery] = useState<RecoveryRecord | null>(null);
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetSubmitting, setResetSubmitting] = useState(false);
  // The forgot-flow ROTATES the recovery code (the old card dies at first
  // use) — the fresh code is shown exactly once, here.
  const [resetNewCode, setResetNewCode] = useState<string | null>(null);
  const [resetError, setResetError] = useState('');
  const [resetNotice, setResetNotice] = useState('');

  // Vault Card QR scan (recovery-code step). Image bytes stay inside the
  // handler closure; state only ever holds the decoded outcome text.
  const [scanningCard, setScanningCard] = useState(false);
  const [cardScanNotice, setCardScanNotice] = useState('');
  const [cardScanKind, setCardScanKind] = useState<'success' | 'warning' | 'error' | null>(null);
  // Manual (human-reviewed) vault verification — swaps in for the code form.
  const [manualVerifyOpen, setManualVerifyOpen] = useState(false);
  const [manualEmail, setManualEmail] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualResult, setManualResult] = useState<'sent' | 'queued' | null>(null);
  const [manualError, setManualError] = useState('');
  // Focused after a successful QR import so Enter submits the code.
  const verifyButtonRef = React.useRef<HTMLButtonElement>(null);

  // Reset on open
  useEffect(() => {
    if (isOpen) {
      setEmail('');
      setPassword('');
      setShowPassword(false);
      setSubmitting(false);
      setErrorMessage('');
      setBackoffSeconds(0);
      setResetStep(null);
      setResetEmail('');
      setResetUserId('');
      setResetRecovery(null);
      setResetCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowNewPassword(false);
      setResetSubmitting(false);
      setResetError('');
      setResetNotice('');
      setScanningCard(false);
      setCardScanNotice('');
      setCardScanKind(null);
      setManualVerifyOpen(false);
      setManualEmail('');
      setManualReason('');
      setManualSubmitting(false);
      setManualResult(null);
      setManualError('');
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
      if (e.key === 'Escape' && isOpen && !submitting && !resetSubmitting && !manualSubmitting && !scanningCard) onClose();
    };
    if (isOpen) window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, resetSubmitting, manualSubmitting, onClose]);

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

  // Step indicator bookkeeping for the in-modal reset flow.
  const RESET_STEPS: ResetStep[] = ['email', 'code', 'newPassword'];
  const activeResetIndex = resetStep === null ? -1 : RESET_STEPS.indexOf(resetStep);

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

  /* --------------------------- forgot password flow --------------------------- */

  const clearCardScanStatus = () => {
    setCardScanNotice('');
    setCardScanKind(null);
  };

  const clearManualVerifyState = () => {
    setManualVerifyOpen(false);
    setManualEmail('');
    setManualReason('');
    setManualSubmitting(false);
    setManualResult(null);
    setManualError('');
  };

  const openManualVerify = () => {
    setResetError('');
    clearCardScanStatus();
    setManualEmail(resetEmail.trim());
    setManualReason('');
    setManualResult(null);
    setManualError('');
    setManualVerifyOpen(true);
  };

  /**
   * Vault Card QR import (recovery-code step): the picked image is read fully
   * on-device — FileReader → Image → canvas (≤1000px long edge) → jsQR →
   * decodeVaultQr. No image bytes or data URLs reach React state; only the
   * decoded code/email text does.
   */
  const handleVaultCardFile = (file: File | null) => {
    if (!file || resetStep !== 'code' || resetSubmitting || manualVerifyOpen || scanningCard) return;
    if (file.size > 10 * 1024 * 1024) {
      setCardScanNotice('That image is too large — pick a PNG under 10 MB.');
      setCardScanKind('error');
      return;
    }
    clearCardScanStatus();
    setResetError('');
    setScanningCard(true);
    const fail = (message: string) => {
      setCardScanKind('error');
      setCardScanNotice(message);
      setScanningCard(false);
    };
    const reader = new FileReader();
    reader.onerror = () =>
      fail('Could not read that image file. Try a different photo or screenshot.');
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string' || dataUrl.length === 0) {
        fail('Could not read that image file. Try a different photo or screenshot.');
        return;
      }
      const img = new Image();
      img.onerror = () =>
        fail('Could not read that image file. Try a different photo or screenshot.');
      img.onload = () => {
        try {
          const rawWidth = img.naturalWidth || 1;
          const rawHeight = img.naturalHeight || 1;
          // Downscale to ≤1000px on the long edge — jsQR is happiest with
          // modest buffers and phone photos are 4-12MP.
          const scale = Math.min(1, 1000 / Math.max(rawWidth, rawHeight));
          const width = Math.max(1, Math.round(rawWidth * scale));
          const height = Math.max(1, Math.round(rawHeight * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            fail('This browser couldn\u2019t process the image. Try again or type the code instead.');
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const imageData = ctx.getImageData(0, 0, width, height);
          const raw = jsQR(imageData.data, width, height);
          const card = raw ? decodeVaultQr(raw.data) : null;
          if (!card) {
            fail('That image isn’t a FocusLinks Recovery Card.');
            return;
          }
          setResetCode(card.code);
          if (card.email.trim().toLowerCase() === resetEmail.trim().toLowerCase()) {
            setCardScanKind('success');
            setCardScanNotice(`Card scanned — code imported for ${card.email}.`);
          } else {
            setCardScanKind('warning');
            setCardScanNotice(
              `Card belongs to ${card.email} — the code was imported anyway. Continue only if you know this card is yours.`,
            );
          }
          setScanningCard(false);
          // Auto-advance: hand focus to the verify button so Enter submits.
          window.setTimeout(() => verifyButtonRef.current?.focus(), 0);
        } catch {
          fail('Could not read that image file. Try a different photo or screenshot.');
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  /* ------------------- Manual account recovery (step 2) ------------------- */

  const handleManualVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (manualSubmitting) return;
    const emailValue = manualEmail.trim();
    const reasonValue = manualReason.trim();
    if (!emailValue || !isValidEmail(emailValue)) {
      setManualError('Enter the email address you registered with.');
      return;
    }
    if (!reasonValue) {
      setManualError('Describe your situation so the team can verify you.');
      return;
    }
    setManualSubmitting(true);
    setManualError('');
    try {
      const result = await dispatchVaultVerifyRequest({
        id: resetUserId || undefined,
        email: emailValue,
        reason: reasonValue,
        requestedAt: new Date().toISOString(),
      });
      if (result === 'dispatched') {
        setManualResult('sent');
      } else if (result === 'unconfigured') {
        setManualResult('queued');
      } else {
        setManualError(MANUAL_VERIFY_FAILED_ERROR);
      }
    } finally {
      setManualSubmitting(false);
    }
  };

  const startReset = () => {
    setErrorMessage('');
    setResetError('');
    setResetNotice('');
    clearCardScanStatus();
    clearManualVerifyState();
    setResetEmail(email.trim());
    setResetStep('email');
  };

  const backToSignIn = () => {
    setResetStep(null);
    setResetError('');
    setResetNotice('');
    setErrorMessage('');
  };

  const handleResetEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetSubmitting) return;
    const value = resetEmail.trim();
    if (!value || !isValidEmail(value)) {
      setResetError('Enter the email address you registered with.');
      return;
    }
    setResetSubmitting(true);
    setResetError('');
    try {
      const sha = await emailSha(value);
      let record: UserRecord | null = null;
      try {
        record = await fetchUserBySha(sha);
      } catch (err) {
        setResetError(err instanceof Error ? err.message : RESET_NETWORK_ERROR);
        return;
      }
      if (!record) {
        setResetError(GENERIC_RESET_LOOKUP_ERROR);
        return;
      }
      const recovery = parseRecoveryRecord((record as { recovery?: unknown }).recovery);
      if (!recovery) {
        setResetError('This account has no recovery code on file — contact support.');
        return;
      }
      setResetUserId(record.id);
      setResetRecovery(recovery);
      setResetCode('');
      clearCardScanStatus();
      clearManualVerifyState();
      setResetStep('code');
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleResetCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetSubmitting || !resetRecovery) return;
    setResetSubmitting(true);
    setResetError('');
    try {
      const proof = await recoveryProof(resetCode, resetRecovery.salt);
      if (!proof || proof !== resetRecovery.hash.toLowerCase()) {
        setResetError(RESET_CODE_MISMATCH);
        return;
      }
      clearCardScanStatus();
      clearManualVerifyState();
      setResetStep('newPassword');
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetSubmitting || !resetRecovery || !resetUserId) return;
    const pwIssue = passwordIssue(newPassword);
    if (pwIssue) {
      setResetError(pwIssue);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setResetError('Passwords do not match.');
      return;
    }
    setResetSubmitting(true);
    setResetError('');
    setResetNotice('');
    try {
      // Re-derive + re-verify the proof at submit time (cheap sha256) so the
      // dispatch always carries a proof matching the record on file.
      const proof = await recoveryProof(resetCode, resetRecovery.salt);
      if (!proof || proof !== resetRecovery.hash.toLowerCase()) {
        setResetError(RESET_CODE_MISMATCH);
        setResetStep('code');
        return;
      }
      const hash = await hashPassword(newPassword);
      // The device that just proved account ownership gets its write key
      // enrolled in the same commit — no separate activation step needed.
      const writePubKey = await ensureDeviceKey();
      // ROTATE the recovery block: the used code must die at first use, or a
      // captured card/proof replays forever. Mint a fresh code + record and
      // hand the new code to the user exactly once.
      const rotatedCode = generateRecoveryCode();
      const rotatedRecovery = await recoveryRecord(rotatedCode);
      const result = await dispatchPasswordReset(resetUserId, {
        proof,
        credential: { algo: 'bcrypt', cost: BCRYPT_COST, hash },
        recovery: { algo: 'sha256', salt: rotatedRecovery.salt, hash: rotatedRecovery.hash },
        writePubKey,
      }, { email: resetEmail.trim(), recoveryCode: rotatedCode });
      if (result === 'dispatched') {
        setResetNotice('Password updated — sign in with your new password.');
        setResetNewCode(rotatedCode);
        // the committed record changed under us — never verify against this
        // session's memoized copy of the user file or index
        invalidateCollections();
        // prefill the sign-in email before the reset fields are cleared
        setEmail(resetEmail.trim());
        setResetStep(null);
        setResetEmail('');
        setResetUserId('');
        setResetRecovery(null);
        setResetCode('');
        setNewPassword('');
        setConfirmNewPassword('');
        setShowNewPassword(false);
        clearCardScanStatus();
        clearManualVerifyState();
        setPassword('');
      } else if (result === 'unconfigured') {
        setResetNotice(
          'Your password is unchanged — the sync channel isn\u2019t available in this session, so the reset couldn\u2019t be committed. Your old password still works; try again from a session where syncing is available.',
        );
      } else {
        setResetError('The password reset couldn\u2019t be submitted. Check your connection and try again.');
      }
    } finally {
      setResetSubmitting(false);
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
          if (!submitting && !resetSubmitting && !manualSubmitting) onClose();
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
          disabled={submitting || resetSubmitting || manualSubmitting}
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
            {resetStep === null ? 'Sign In to Your Workspace' : 'Reset Your Password'}
          </h2>
          {resetStep === null ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed">
              Sign in with the email and password you registered. Your password is checked
              securely and never stored in readable form.
            </p>
          ) : (
            <>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed">
                {resetStep === 'email' &&
                  'Enter the email you registered with. The lookup happens on this device — your address itself is never sent anywhere.'}
                {resetStep === 'code' &&
                  'Enter the recovery code you saved at registration (FL-XXXX-XXXX-XXXX). It was shown only once — check wherever you stored it.'}
                {resetStep === 'newPassword' &&
                  'Choose a new password — 8+ characters with at least one letter and one digit. Your recovery code stays valid for future resets.'}
              </p>
              <div className="mt-3 flex items-center gap-2">
                {(['email', 'code', 'newPassword'] as const).map((s, i) => (
                  <React.Fragment key={s}>
                    {i > 0 && <span className="h-px w-4 bg-neutral-300 dark:bg-neutral-700" />}
                    <span
                      className={`h-1.5 w-8 rounded-full transition-colors ${
                        s === resetStep
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-500'
                          : i < activeResetIndex
                            ? 'bg-emerald-500'
                            : 'bg-neutral-200 dark:bg-neutral-800'
                      }`}
                    />
                  </React.Fragment>
                ))}
                <span className="ml-1 text-[10px] font-black uppercase tracking-wider text-neutral-400">
                  Step {activeResetIndex + 1} of 3
                </span>
              </div>
            </>
          )}
        </div>

        {/* Form — sign-in, or the in-modal 3-step forgot-password flow */}
        <form
          onSubmit={
            resetStep === null
              ? handleSubmit
              : resetStep === 'email'
                ? handleResetEmailSubmit
                : resetStep === 'code'
                  ? manualVerifyOpen
                    ? handleManualVerifySubmit
                    : handleResetCodeSubmit
                  : handleResetPasswordSubmit
          }
          className="px-6 sm:px-8 pb-6 space-y-4"
        >
          {/* Reset result notice — success (back on sign-in) or queued (stays on the form) */}
          {resetNotice && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-3 text-xs font-semibold ${
                resetStep === null
                  ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
              }`}
              role="status"
            >
              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{resetNotice}</span>
            </div>
          )}
                  {resetNewCode && (
                    <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-4 text-xs leading-relaxed text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100" role="status">
                      <p className="font-black">Your recovery code has been rotated — the old card is now dead.</p>
                      <p className="mt-1.5">
                        New code (shown once):{' '}
                        <span className="font-mono font-black tracking-wider select-all">{resetNewCode}</span>
                      </p>
                      <p className="mt-1.5 text-[11px] opacity-80">
                        Write it down or screenshot it now. Sign in, then open Settings → Password &amp; Recovery to
                        download a fresh branded Recovery Card with this code.
                      </p>
                    </div>
                  )}
          {resetStep === null ? (
            <>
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
                {/* Self-service reset — recovery code from registration */}
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={startReset}
                    disabled={submitting}
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Forgot password?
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
            </>
          ) : resetStep === 'email' ? (
            <>
              {/* Back to sign-in */}
              <button
                type="button"
                onClick={backToSignIn}
                disabled={resetSubmitting}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to sign in
              </button>

              {/* Email lookup */}
              <div>
                <label htmlFor="fl-reset-email" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Registered email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                  <input
                    id="fl-reset-email"
                    type="email"
                    autoComplete="email"
                    value={resetEmail}
                    onChange={(e) => {
                      setResetEmail(e.target.value);
                      if (resetError) setResetError('');
                    }}
                    placeholder="you@practice.org"
                    autoFocus
                    disabled={resetSubmitting}
                    className="w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-[#161622] border border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm text-neutral-900 dark:text-white placeholder-neutral-400 transition-all outline-hidden disabled:opacity-60"
                  />
                </div>
              </div>

              {resetError && (
                <div
                  className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-3 text-xs font-semibold text-red-700 dark:text-red-300"
                  role="alert"
                >
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <span>{resetError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={resetSubmitting || !resetEmail.trim()}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 hover:from-blue-500 hover:via-indigo-500 hover:to-blue-500 text-white text-sm font-bold shadow-lg shadow-blue-600/25 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
              >
                {resetSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Looking up your account…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Continue
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </>
          ) : resetStep === 'code' ? (
            manualVerifyOpen ? (
              <>
                {/* Manual verification — human-reviewed fallback, swaps in for the code form */}
                <button
                  type="button"
                  onClick={() => {
                    clearManualVerifyState();
                    clearCardScanStatus();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to recovery code
                </button>

                <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#161622] p-4 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
                      <UserCheck className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-neutral-900 dark:text-white">
                        Manual account recovery
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed">
                        Lost your recovery code? A person on the FocusLinks team checks your details by hand and contacts you at this address. It’s reviewed by a human, so it can take a little while.
                      </p>
                    </div>
                  </div>

                  {manualResult ? (
                    <div
                      role="status"
                      className={`flex items-start gap-2 rounded-xl border px-3.5 py-3 text-xs font-semibold ${
                        manualResult === 'sent'
                          ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
                      <span>
                        {manualResult === 'sent'
                          ? MANUAL_VERIFY_SENT_NOTICE
                          : MANUAL_VERIFY_QUEUED_NOTICE}
                      </span>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label htmlFor="fl-manual-email" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                          Registered email
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                          <input
                            id="fl-manual-email"
                            type="email"
                            autoComplete="email"
                            value={manualEmail}
                            onChange={(e) => {
                              setManualEmail(e.target.value);
                              if (manualError) setManualError('');
                            }}
                            disabled={manualSubmitting}
                            className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-[#1c1c28] border border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm text-neutral-900 dark:text-white transition-all outline-hidden disabled:opacity-60"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-baseline justify-between mb-1.5">
                          <label htmlFor="fl-manual-reason" className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                            What happened?
                          </label>
                          <span
                            id="fl-manual-reason-counter"
                            className={`text-[10px] font-bold tabular-nums ${
                              manualReason.length >= MANUAL_REASON_MAX
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-neutral-400 dark:text-neutral-500'
                            }`}
                          >
                            {manualReason.length}/{MANUAL_REASON_MAX}
                          </span>
                        </div>
                        <textarea
                          id="fl-manual-reason"
                          value={manualReason}
                          maxLength={MANUAL_REASON_MAX}
                          rows={4}
                          aria-describedby="fl-manual-reason-counter"
                          placeholder="Tell us who you are, when you lost access, and anything that helps us verify you…"
                          disabled={manualSubmitting}
                          onChange={(e) => {
                            setManualReason(e.target.value);
                            if (manualError) setManualError('');
                          }}
                          className="w-full px-4 py-2.5 bg-white dark:bg-[#1c1c28] border border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm text-neutral-900 dark:text-white placeholder-neutral-400 transition-all outline-hidden resize-none disabled:opacity-60"
                        />
                      </div>

                      {manualError && (
                        <div
                          className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-3 text-xs font-semibold text-red-700 dark:text-red-300"
                          role="alert"
                        >
                          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                          <span>{manualError}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={
                          manualSubmitting ||
                          manualEmail.trim().length === 0 ||
                          manualReason.trim().length === 0
                        }
                        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 hover:from-blue-500 hover:via-indigo-500 hover:to-blue-500 text-white text-sm font-bold shadow-lg shadow-blue-600/25 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
                      >
                        {manualSubmitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Sending request…
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-4 w-4" />
                            Send verification request
                            <ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </button>
                    </>
                  )}
                </div>
              </>
            ) : (
              <>
              {/* Back to email step */}
              <button
                type="button"
                onClick={() => {
                  setResetStep('email');
                  setResetError('');
                  clearCardScanStatus();
                  clearManualVerifyState();
                }}
                disabled={resetSubmitting}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>

              {/* Recovery code — compared as sha256(salt + code) against the DB record */}
              <div>
                <label htmlFor="fl-reset-code" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Recovery code
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                  <input
                    id="fl-reset-code"
                    type="text"
                    value={resetCode}
                    onChange={(e) => {
                      setResetCode(e.target.value.toUpperCase());
                      if (resetError) setResetError('');
                      if (cardScanKind !== null) clearCardScanStatus();
                    }}
                    placeholder="FL-XXXX-XXXX-XXXX"
                    autoComplete="off"
                    autoFocus
                    disabled={resetSubmitting}
                    className="w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-[#161622] border border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm font-mono font-bold tracking-wider text-neutral-900 dark:text-white placeholder-neutral-400 transition-all outline-hidden disabled:opacity-60"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-neutral-400 dark:text-neutral-500">
                  12 characters in 3 groups — dashes and case don&apos;t matter.
                </p>
              </div>

              {/* Vault Card QR scan — decoded locally, nothing is uploaded */}
              <div>
                <div className="flex items-center gap-3">
                  <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                  <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 dark:text-neutral-500 whitespace-nowrap">
                    or scan your Recovery Card QR
                  </span>
                  <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                </div>
                <label
                  htmlFor="fl-vault-card-file"
                  className={`mt-2.5 flex w-full items-center justify-center gap-2.5 rounded-xl border border-dashed px-4 py-3.5 text-xs font-bold transition-colors cursor-pointer ${
                    scanningCard
                      ? 'border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-300'
                      : 'border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#161622] text-neutral-600 dark:text-neutral-300 hover:border-blue-400 hover:bg-blue-50/60 hover:text-blue-700 dark:hover:border-blue-600 dark:hover:bg-blue-950/30 dark:hover:text-blue-300'
                  } ${resetSubmitting ? 'pointer-events-none opacity-50' : ''}`}
                >
                  <QrCode className="h-4 w-4 shrink-0" />
                  Scan Recovery Card QR from an image
                </label>
                <input
                  id="fl-vault-card-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files && e.target.files.length > 0 ? e.target.files[0] : null;
                    // Clear the value so picking the same file again still fires onChange.
                    e.target.value = '';
                    handleVaultCardFile(file);
                  }}
                  disabled={resetSubmitting}
                  className="sr-only"
                  aria-label="Upload an image of your Recovery Card to scan its QR code"
                />
                <p className="mt-1.5 text-[11px] text-neutral-400 dark:text-neutral-500">
                  The image is decoded on this device — it never leaves your browser.
                </p>

                {scanningCard && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-2 flex items-center gap-2 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/40 px-3.5 py-3 text-xs font-semibold text-blue-700 dark:text-blue-300"
                  >
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    <span>Reading card image…</span>
                  </div>
                )}
                {!scanningCard && cardScanKind !== null && cardScanNotice && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`mt-2 flex items-start gap-2 rounded-xl border px-3.5 py-3 text-xs font-semibold ${
                      cardScanKind === 'success'
                        ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : cardScanKind === 'warning'
                          ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                          : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                    }`}
                  >
                    {cardScanKind === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
                    ) : cardScanKind === 'warning' ? (
                      <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                    ) : (
                      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                    )}
                    <span>{cardScanNotice}</span>
                  </div>
                )}
              </div>

              {resetError && (
                <div
                  className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-3 text-xs font-semibold text-red-700 dark:text-red-300"
                  role="alert"
                >
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <span>{resetError}</span>
                </div>
              )}

              <button
                ref={verifyButtonRef}
                type="submit"
                disabled={resetSubmitting || resetCode.trim().length === 0}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 hover:from-blue-500 hover:via-indigo-500 hover:to-blue-500 text-white text-sm font-bold shadow-lg shadow-blue-600/25 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
              >
                {resetSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying recovery code…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Verify recovery code
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              {/* No code? Human-reviewed manual verification fallback */}
              <p className="text-center text-xs text-neutral-500 dark:text-neutral-400 pt-1">
                No recovery code?{' '}
                <button
                  type="button"
                  onClick={openManualVerify}
                  disabled={resetSubmitting}
                  className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-50"
                >
                  Request manual verification
                </button>
              </p>
            </>
            )
          ) : (
            <>
              {/* Back to code step */}
              <button
                type="button"
                onClick={() => {
                  setResetStep('code');
                  setResetError('');
                }}
                disabled={resetSubmitting}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>

              {/* New password — same policy as registration */}
              <div>
                <label htmlFor="fl-reset-new-password" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  New password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                  <input
                    id="fl-reset-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (resetError) setResetError('');
                    }}
                    placeholder="8+ characters, letters + digits"
                    autoFocus
                    disabled={resetSubmitting}
                    className="w-full pl-10 pr-11 py-3 bg-neutral-50 dark:bg-[#161622] border border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm text-neutral-900 dark:text-white placeholder-neutral-400 transition-all outline-hidden disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors cursor-pointer"
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    tabIndex={-1}
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm */}
              <div>
                <label htmlFor="fl-reset-confirm-password" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Confirm new password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
                  <input
                    id="fl-reset-confirm-password"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmNewPassword}
                    onChange={(e) => {
                      setConfirmNewPassword(e.target.value);
                      if (resetError) setResetError('');
                    }}
                    placeholder="Repeat your new password"
                    disabled={resetSubmitting}
                    className="w-full pl-10 pr-4 py-3 bg-neutral-50 dark:bg-[#161622] border border-neutral-200 dark:border-neutral-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl text-sm text-neutral-900 dark:text-white placeholder-neutral-400 transition-all outline-hidden disabled:opacity-60"
                  />
                </div>
              </div>

              {resetError && (
                <div
                  className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-3 text-xs font-semibold text-red-700 dark:text-red-300"
                  role="alert"
                >
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <span>{resetError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={resetSubmitting || newPassword.length === 0 || confirmNewPassword.length === 0}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 hover:from-blue-500 hover:via-indigo-500 hover:to-blue-500 text-white text-sm font-bold shadow-lg shadow-blue-600/25 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
              >
                {resetSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Updating your password…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Update password
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </>
          )}
        </form>

        {/* Footer trust bar */}
        <div className="px-6 sm:px-8 py-4 bg-neutral-50 dark:bg-[#0e0e15] border-t border-neutral-200/70 dark:border-neutral-800/80 flex items-center justify-center gap-2 text-[10px] font-semibold text-neutral-400 dark:text-neutral-500">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          Password checked securely at every sign-in
          <span className="text-neutral-300 dark:text-neutral-700">•</span>
          <KeyRound className="h-3.5 w-3.5 text-blue-400" />
          Your email stays private — never published or shared
        </div>
          </motion.div>
        </div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
};
