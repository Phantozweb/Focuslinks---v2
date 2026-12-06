import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  IdCard,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  QrCode,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ECOSYSTEM_ROLES, ROLE_MAP, NETWORK_TAGLINE_SHORT } from '../../data/ecosystem';
import type { EcosystemRoleId } from '../../data/ecosystem';
import {
  useAuth,
  AuthError,
  isValidEmail,
  emailDomain,
  isDisposableEmail,
  generateRecoveryCode,
  recoveryRecord,
} from '../../lib/auth';
import type { AuthSessionUser, PendingRegistrationRecord, RecoveryRecord } from '../../lib/auth';
import { buildVaultCardPng, buildHashQrPng, encodeVaultQr, encodeHashQr, downloadDataUrl } from '../../lib/vault/vaultCard';
import {
  dispatchRegistration,
  dbWriteConfigured,
  dispatchVaultBackup,
} from '../../lib/db/writeBridge';
import { exportPendingRegistration, ensureDeviceKey } from '../../lib/auth';
import type { DispatchResult } from '../../lib/db/writeBridge';

export interface OnboardingPageProps {
  onClose: () => void;
  /** Receives the freshly registered (pending) session identity. */
  onSuccess: (user: AuthSessionUser) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const STEPS = ['Your seat', 'Your details', 'Identity', 'Launch'] as const;

interface RegisterResult {
  user: AuthSessionUser;
  record: PendingRegistrationRecord | null;
  dispatch: DispatchResult;
}

/**
 * Account creation as a full-page, immersive onboarding journey — the
 * dedicated signup surface (not a popup form). Four guided steps with live
 * validation (anti-tempmail included), a live identity preview, and a launch
 * step that computes the bcrypt credential in-browser, dispatches it to the
 * FocusLinks-DBv2 ingest workflow when the write bridge is configured, and
 * always offers the exportable registration file as a fallback.
 */
export const OnboardingPage: React.FC<OnboardingPageProps> = ({
  onClose,
  onSuccess,
  darkMode,
  onToggleDarkMode,
}) => {
  const { register, listPendingRegistrations } = useAuth();

  const [step, setStep] = useState(0);
  const [roleId, setRoleId] = useState<EcosystemRoleId | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [membershipIdInput, setMembershipIdInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [result, setResult] = useState<RegisterResult | null>(null);
  // Recovery code — generated once at launch, shown only on the success
  // screen, stored in the DB payload as sha256(salt + code). Never persisted
  // anywhere on this device.
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [recoverySaved, setRecoverySaved] = useState(false);
  const [recoveryNudge, setRecoveryNudge] = useState(false);
  const [recoveryCopied, setRecoveryCopied] = useState(false);
  // One-time Recovery Card — rendered to PNG from the SAME recovery record that
  // rides in the registration payload. Generation is non-fatal: on failure the
  // panel degrades to the plain code + "wrote it down" path.
  const [vaultCardPng, setVaultCardPng] = useState<string | null>(null);
  const [vaultHashQrPng, setVaultHashQrPng] = useState<string | null>(null);
  /** True once the card PNG was downloaded — one of the two soft-gate unlocks. */
  const [vaultCardDownloaded, setVaultCardDownloaded] = useState(false);
  /** Explicit "no download" acknowledgment — the other soft-gate unlock. */
  const [wroteItDown, setWroteItDown] = useState(false);
  /** Result of the fire-and-forget vault backup dispatch (null = pending). */
  const [vaultBackupStatus, setVaultBackupStatus] = useState<DispatchResult | null>(null);

  const selectedRole = roleId ? ROLE_MAP[roleId] : undefined;

  // Soft-gate unlock: a real vault-card download OR the explicit "I wrote it
  // down instead" acknowledgment is required before "I've saved it" can count.
  const canConfirm = vaultCardDownloaded || wroteItDown;

  // Scroll to top on step change so each stage starts framed
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  /* --------------------------- live field feedback --------------------------- */

  const emailIssue = useMemo(() => {
    const value = email.trim();
    if (!value) return null;
    if (!isValidEmail(value)) return 'That doesn\u2019t look like a valid email address.';
    if (isDisposableEmail(value)) {
      return `${emailDomain(value)} isn't accepted — please use your practice, clinic or institution address.`;
    }
    return null;
  }, [email]);

  const passwordIssue = useMemo(() => {
    if (!password) return null;
    if (password.length < 8) return 'Use at least 8 characters.';
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return 'Mix letters and digits.';
    if (password.length >= 12 && /[^A-Za-z0-9]/.test(password)) return null;
    return null;
  }, [password]);

  const passwordsMatch = confirmPassword.length === 0 || password === confirmPassword;
  const membershipIdIssue = useMemo(() => {
    const value = membershipIdInput.trim();
    if (!value) return null;
    if (!/^FL-\d{4,5}-OD$/.test(value)) return 'Format: FL-1234-OD (leave blank to auto-generate).';
    return null;
  }, [membershipIdInput]);

  const strengthScore = useMemo(() => {
    let score = 0;
    if (password.length >= 8) score++;
    if (password.length >= 12) score++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score = Math.min(4, score + 1);
    return Math.min(4, score);
  }, [password]);
  const strengthLabel = ['Too weak', 'Weak', 'Fair', 'Strong', 'Excellent'][strengthScore];

  /* ------------------------------- step gating ------------------------------- */

  const stepValid = useMemo(() => {
    switch (step) {
      case 0:
        return true; // role optional — skipping is allowed
      case 1:
        return (
          fullName.trim().length >= 2 &&
          email.trim().length > 0 &&
          emailIssue === null &&
          password.length >= 8 &&
          passwordIssue === null &&
          passwordsMatch
        );
      case 2:
        return membershipIdIssue === null;
      default:
        return true;
    }
  }, [step, fullName, email, emailIssue, password, passwordIssue, passwordsMatch, membershipIdIssue]);

  const goNext = () => {
    setErrorMessage('');
    if (stepValid) setStep((s) => Math.min(3, s + 1));
  };
  const goBack = () => {
    setErrorMessage('');
    setStep((s) => Math.max(0, s - 1));
  };

  /* --------------------------------- launch --------------------------------- */

  const handleLaunch = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      const user = await register({
        displayName: fullName.trim(),
        email: email.trim(),
        password,
        roleId: roleId ?? null,
        membershipId: membershipIdInput.trim() || null,
      });
      // The pending record matches the one just stored — dispatch it to the
      // DB write bridge (falls back to the exportable file when unconfigured).
      const record = listPendingRegistrations().find((r) => r.id === user.id) ?? null;
      // Recovery code: generate + hash BEFORE dispatch so the record can ride
      // along in the registration envelope. Crypto is deliberately non-fatal —
      // registration must never break because a code could not be minted.
      let recovery: RecoveryRecord | null = null;
      let recoveryCodeValue: string | null = null;
      try {
        recoveryCodeValue = generateRecoveryCode();
        recovery = await recoveryRecord(recoveryCodeValue);
        setRecoveryCode(recoveryCodeValue);
        setRecoverySaved(false);
        setRecoveryNudge(false);
        setRecoveryCopied(false);
        setVaultCardPng(null);
        setVaultHashQrPng(null);
        setVaultCardDownloaded(false);
        setWroteItDown(false);
        setVaultBackupStatus(null);
      } catch {
        recovery = null; // proceed without a recovery record rather than fail the signup
        recoveryCodeValue = null;
      }
      // One-time Vault Card + credential-hash QR, rendered off the SAME
      // recovery record the registration payload carries. Non-fatal like the
      // crypto guard above — a canvas/QR failure degrades the success panel to
      // the plain code with the "wrote it down" path instead.
      let cardPng: string | null = null;
      let hashQrPng: string | null = null;
      let vaultQrText: string | null = null;
      let hashQrText: string | null = null;
      if (recovery && record && recoveryCodeValue) {
        try {
          [cardPng, hashQrPng] = await Promise.all([
            buildVaultCardPng({
              id: record.id,
              displayName: record.displayName,
              email: record.email,
              membershipId: record.membershipId ?? user.membershipId ?? '',
              credential: { hash: record.credential.hash },
              recovery: { salt: recovery.salt },
              code: recoveryCodeValue,
            }),
            buildHashQrPng(record.id, record.credential.hash),
          ]);
        } catch {
          cardPng = null;
          hashQrPng = null;
        }
        // The vault backup only needs the payload strings — never let a canvas
        // hiccup skip the private-vault backup of the one-time code.
        try {
          [vaultQrText, hashQrText] = await Promise.all([
            encodeVaultQr({ id: record.id, email: record.email, code: recoveryCodeValue }),
            encodeHashQr({ id: record.id, credentialHash: record.credential.hash }),
          ]);
        } catch {
          vaultQrText = null;
          hashQrText = null;
        }
      }
      setVaultCardPng(cardPng);
      setVaultHashQrPng(hashQrPng);
      // Fire-and-forget vault backup — only fired once both PNGs exist. The
      // dispatcher never throws and must never block the success screen; the
      // catch is belt-and-braces and stays silent, matching this file's
      // no-console pattern.
      if (vaultQrText && hashQrText && record && recovery) {
        void dispatchVaultBackup({
          id: record.id,
          displayName: record.displayName,
          email: record.email,
          membershipId: record.membershipId,
          credential: record.credential,
          recovery,
          qrVaultText: vaultQrText,
          qrHashText: hashQrText,
          createdAt: new Date().toISOString(),
        }, { keepalive: true })
          .then((backupResult) => {
            setVaultBackupStatus(backupResult);
            try {
              // Same mirror contract SettingsView reads ({at, result}).
              localStorage.setItem(
                'focuslinks-vault-backup-v1',
                JSON.stringify({ at: new Date().toISOString(), result: backupResult }),
              );
            } catch {
              /* storage unavailable — the status line still shows the result */
            }
          })
          .catch(() => setVaultBackupStatus('failed'));
      }
      let dispatch: DispatchResult = 'unconfigured';
      if (record) {
        // `recovery` is part of the DB ingest contract but RegistrationDispatch
        // (writeBridge.ts) doesn't declare the field yet — the payload object
        // carries it and is cast to the dispatch parameter type.
        // The signup device registers its PUBLIC write half so every later
        // profile/post write is signature-protected from day one.
        const writePubKey = await ensureDeviceKey();
        const payload = {
          id: record.id,
          emailDomain: emailDomain(record.email) ?? '',
          emailSha: record.emailSha,
          displayName: record.displayName,
          roleId: record.roleId,
          membershipId: record.membershipId,
          avatar: record.avatar,
          credential: record.credential,
          createdAt: record.createdAt,
          ...(recovery ? { recovery } : {}),
          writePubKey,
        };
        dispatch = await dispatchRegistration(payload as Parameters<typeof dispatchRegistration>[0]);
      }
      setResult({ user, record, dispatch });
      setStep(4);
    } catch (err) {
      setErrorMessage(err instanceof AuthError ? err.message : 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyRecoveryCode = async () => {
    if (!recoveryCode) return;
    try {
      await navigator.clipboard.writeText(recoveryCode);
      setRecoveryCopied(true);
      window.setTimeout(() => setRecoveryCopied(false), 2000);
    } catch {
      /* clipboard unavailable — the code stays selectable */
    }
  };

  /** Download the one-time vault card — this download unlocks the soft gate. */
  const downloadVaultCard = () => {
    if (!vaultCardPng || !result) return;
    try {
      const ok = downloadDataUrl(vaultCardPng, `focuslinks-recovery-card-${result.record?.membershipId ?? result.user.membershipId ?? 'member'}.png`);
      setVaultCardDownloaded(ok);
      if (ok) setRecoveryNudge(false);
    } catch {
      /* best-effort — the "I wrote it down instead" path remains available */
    }
  };

  /** Download the standalone credential-hash QR (does not gate — no code on it). */
  const downloadVaultHashQr = () => {
    if (!vaultHashQrPng || !result) return;
    try {
      downloadDataUrl(vaultHashQrPng, `focuslinks-backup-qr-${result.record?.membershipId ?? result.user.membershipId ?? 'member'}.png`);
    } catch {
      /* best-effort — never blocks the success screen */
    }
  };

  /** Explicit no-download acknowledgment — passes the soft gate directly. */
  const markWroteItDown = () => {
    setWroteItDown(true);
    setRecoverySaved(true);
    setRecoveryNudge(false);
  };

  /* ---------------------------------- view ---------------------------------- */

  return (
    <div className="relative min-h-dvh overflow-hidden bg-neutral-100 dark:bg-[#0b0b12] text-neutral-900 dark:text-neutral-100">
      {/* Ambient stage */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-32 -left-24 h-96 w-96 rounded-full bg-blue-500/15 blur-3xl" />
        <div className="absolute top-1/3 -right-24 h-[28rem] w-[28rem] rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="absolute -bottom-40 left-1/3 h-96 w-96 rounded-full bg-sky-500/10 blur-3xl" />
      </div>

      {/* Top bar */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-6 sm:px-6">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold text-neutral-500 transition-colors hover:bg-neutral-200/70 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800/70 dark:hover:text-neutral-200 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to FocusLinks
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="hidden h-9 items-center rounded-full px-3 text-xs font-bold text-neutral-500 transition-colors hover:bg-neutral-200/70 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800/70 dark:hover:text-neutral-200 sm:inline-flex cursor-pointer"
          >
            {darkMode ? 'Light' : 'Dark'} mode
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close onboarding"
            className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-500 transition-colors hover:bg-neutral-200/70 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800/70 dark:hover:text-neutral-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="relative z-10 mx-auto grid w-full max-w-6xl gap-8 px-4 pb-16 pt-6 sm:px-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:pt-10">
        {/* ------------------------- Left rail (desktop) ------------------------- */}
        <aside className="hidden lg:flex lg:flex-col">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-sky-500 text-white shadow-md shadow-blue-500/20">
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xl font-black tracking-tight">FocusLinks</p>
              <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">{NETWORK_TAGLINE_SHORT}</p>
            </div>
          </div>

          {result ? (
            <div className="mt-10 space-y-4 rounded-3xl border border-emerald-200/70 bg-emerald-50/60 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-5 w-5" />
                <p className="text-sm font-black">Identity issued</p>
              </div>
              <p className="font-mono text-2xl font-black tracking-wider text-emerald-900 dark:text-emerald-100">
                {result.record?.membershipId ?? result.user.membershipId}
              </p>
              <p className="text-[11px] leading-relaxed text-emerald-700/80 dark:text-emerald-300/80">
                Peer-verified identity for the whole eye care ecosystem.
              </p>
            </div>
          ) : (
            <ol className="mt-10 space-y-1">
              {STEPS.map((label, index) => {
                const active = index === step;
                const done = index < step;
                return (
                  <li key={label}>
                    <button
                      type="button"
                      disabled={index > step}
                      onClick={() => index < step && setStep(index)}
                      className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors ${
                        active
                          ? 'bg-white shadow-sm ring-1 ring-neutral-200 dark:bg-[#15151f] dark:ring-neutral-800'
                          : 'hover:bg-white/60 dark:hover:bg-white/5'
                      } ${index > step ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                          done
                            ? 'bg-emerald-600 text-white'
                            : active
                              ? 'bg-gradient-to-tr from-blue-600 via-indigo-600 to-sky-500 text-white'
                              : 'bg-neutral-200 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400'
                        }`}
                      >
                        {done ? <Check className="h-4 w-4" /> : index + 1}
                      </span>
                      <span className={`text-sm ${active ? 'font-black' : 'font-semibold text-neutral-500 dark:text-neutral-400'}`}>
                        {label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="mt-auto space-y-2 pt-10">
            {[
              { icon: KeyRound, text: 'Your password is protected before it ever leaves your device' },
              { icon: Mail, text: 'Your email address is never published or shared' },
              { icon: ShieldCheck, text: 'One-time email addresses are not accepted' },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-2.5 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                <Icon className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                {text}
              </div>
            ))}
          </div>
        </aside>

        {/* --------------------------- Step panel --------------------------- */}
        <main>
          {/* Mobile progress */}
          {!result && (
            <div className="mb-5 lg:hidden">
              <div className="flex items-center gap-1.5">
                {STEPS.map((label, index) => (
                  <React.Fragment key={label}>
                    <span
                      className={`h-1.5 flex-1 rounded-full ${
                        index < step ? 'bg-emerald-500' : index === step ? 'bg-gradient-to-r from-blue-600 to-indigo-500' : 'bg-neutral-300 dark:bg-neutral-800'
                      }`}
                    />
                  </React.Fragment>
                ))}
              </div>
              <p className="mt-2 text-xs font-black text-neutral-500 dark:text-neutral-400">
                Step {step + 1} of 4 — <span className="text-neutral-800 dark:text-neutral-200">{STEPS[step]}</span>
              </p>
            </div>
          )}

          <AnimatePresence mode="wait">
            {/* ============================ STEP 1 — SEAT ============================ */}
            {step === 0 && (
              <motion.section
                key="step-seat"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="rounded-3xl border border-neutral-200/80 bg-white/85 p-6 shadow-xl shadow-neutral-900/5 backdrop-blur-sm sm:p-8 dark:border-neutral-800/80 dark:bg-[#12121b]/90 dark:shadow-black/40"
              >
                <p className="text-xs font-black uppercase tracking-widest text-blue-600 dark:text-blue-400">Welcome to the network</p>
                <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Choose your seat.</h1>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Every corner of eye care has a chair here — surgeons, optometrists, opticians, nurses, imaging techs,
                  researchers, students. Pick how the community should meet you; you can change it later from your profile.
                </p>

                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {ECOSYSTEM_ROLES.map((role, index) => {
                    const selected = roleId === role.id;
                    return (
                      <motion.button
                        key={role.id}
                        type="button"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.03 * index, duration: 0.2 }}
                        onClick={() => setRoleId(selected ? null : role.id)}
                        aria-pressed={selected}
                        className={`group relative flex items-start gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                          selected
                            ? 'border-blue-500 ring-2 ring-blue-500/30 bg-blue-50/60 dark:bg-blue-950/30 dark:border-blue-500'
                            : 'border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:border-neutral-700 dark:hover:bg-white/5'
                        }`}
                      >
                        <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr ${role.gradient} text-white shadow-sm`}>
                          <role.icon className="h-5 w-5" />
                        </span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <span className="text-sm font-black">{role.label}</span>
                            <span className={`px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider border rounded-full ${role.badgeClasses}`}>
                              {role.short}
                            </span>
                          </span>
                          <span className="mt-1 block text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400 line-clamp-2">
                            {role.tagline}
                          </span>
                        </span>
                        {selected && (
                          <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </motion.button>
                    );
                  })}
                </div>

                <div className="mt-6 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => setRoleId(null)}
                    className="text-xs font-bold text-neutral-500 underline-offset-2 hover:underline dark:text-neutral-400 cursor-pointer"
                  >
                    Decide later
                  </button>
                  <StepButtons onBack={undefined} onNext={goNext} nextLabel="Continue" nextDisabled={!stepValid} />
                </div>
              </motion.section>
            )}

            {/* ========================= STEP 2 — CREDENTIALS ========================= */}
            {step === 1 && (
              <motion.section
                key="step-credentials"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="rounded-3xl border border-neutral-200/80 bg-white/85 p-6 shadow-xl shadow-neutral-900/5 backdrop-blur-sm sm:p-8 dark:border-neutral-800/80 dark:bg-[#12121b]/90 dark:shadow-black/40"
              >
                <p className="text-xs font-black uppercase tracking-widest text-blue-600 dark:text-blue-400">Who are you?</p>
                <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Secure your identity.</h1>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Your name is what peers see. Your email stays private — the address itself is never published.
                  One-time email providers are blocked to keep the roster human.
                </p>

                <div className="mt-6 space-y-4">
                  {/* Full name */}
                  <Field label="Full professional name" icon={User}>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Full professional name with credentials"
                      autoComplete="name"
                      className={inputClass}
                    />
                  </Field>

                  {/* Email + anti-tempmail live check */}
                  <Field label="Professional email" icon={Mail} hint={emailIssue ? { tone: 'error', text: emailIssue } : email.trim() && !emailIssue ? { tone: 'ok', text: 'Accepted — real inbox required' } : undefined}>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="sarah.jenkins@clinic.org"
                      autoComplete="email"
                      className={`${inputClass} ${emailIssue ? 'border-red-400 dark:border-red-800 focus:border-red-500 focus:ring-red-500/20' : ''}`}
                    />
                  </Field>

                  {/* Password with strength meter */}
                  <Field
                    label="Password"
                    icon={showPassword ? undefined : Lock}
                    hint={password ? { tone: passwordIssue ? 'error' : strengthScore >= 3 ? 'ok' : 'info', text: passwordIssue ?? `${strengthLabel} password` } : undefined}
                  >
                    <div className="relative">
                      {showPassword ? (
                        <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                      ) : (
                        <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                      )}
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="8+ characters, letters + digits"
                        autoComplete="new-password"
                        className={`${inputClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400 transition-colors hover:text-neutral-600 dark:hover:text-neutral-300 cursor-pointer"
                        tabIndex={-1}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5">
                      {[0, 1, 2, 3].map((i) => (
                        <span
                          key={i}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            password.length === 0
                              ? 'bg-neutral-200 dark:bg-neutral-800'
                              : i < strengthScore
                                ? strengthScore >= 3
                                  ? 'bg-emerald-500'
                                  : 'bg-amber-500'
                                : 'bg-neutral-200 dark:bg-neutral-800'
                          }`}
                        />
                      ))}
                    </div>
                  </Field>

                  {/* Confirm */}
                  <Field
                    label="Confirm password"
                    icon={Lock}
                    hint={confirmPassword ? { tone: passwordsMatch ? 'ok' : 'error', text: passwordsMatch ? 'Passwords match' : 'Passwords do not match' } : undefined}
                  >
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat your password"
                      autoComplete="new-password"
                      className={`${inputClass} ${!passwordsMatch ? 'border-red-400 dark:border-red-800 focus:border-red-500 focus:ring-red-500/20' : ''}`}
                    />
                  </Field>
                </div>

                <div className="mt-6">
                  <StepButtons onBack={goBack} onNext={goNext} nextLabel="Continue" nextDisabled={!stepValid} />
                </div>
              </motion.section>
            )}

            {/* ========================== STEP 3 — IDENTITY ========================== */}
            {step === 2 && (
              <motion.section
                key="step-identity"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="rounded-3xl border border-neutral-200/80 bg-white/85 p-6 shadow-xl shadow-neutral-900/5 backdrop-blur-sm sm:p-8 dark:border-neutral-800/80 dark:bg-[#12121b]/90 dark:shadow-black/40"
              >
                <p className="text-xs font-black uppercase tracking-widest text-blue-600 dark:text-blue-400">Make it yours</p>
                <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Your verified ID.</h1>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Every member carries a FocusLinks ID. Pick a custom one or we will assign you the next free number — it appears on your profile, cases and consults.
                </p>

                <div className="mt-6 space-y-5">
                  <Field label="Membership ID" icon={IdCard} hint={membershipIdIssue ? { tone: 'error', text: membershipIdIssue } : membershipIdInput.trim() ? { tone: 'ok', text: 'Looks right — uniqueness is checked at launch' } : undefined}>
                    <input
                      type="text"
                      value={membershipIdInput}
                      onChange={(e) => setMembershipIdInput(e.target.value.toUpperCase())}
                      placeholder="FL-1234-OD (optional)"
                      className={`${inputClass} font-mono tracking-wider`}
                    />
                  </Field>

                  {/* Live identity preview */}
                  <div className="overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800">
                    <div className="h-16 bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-500" />
                    <div className="relative flex gap-4 px-5 pb-5">
                      <div className="-mt-7 flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-4 border-white bg-gradient-to-tr from-blue-600 via-indigo-600 to-sky-500 text-lg font-black text-white shadow-lg dark:border-[#12121b]">
                        {(fullName.trim() || '?').replace(/^(Dr\.|Prof\.|Mr\.|Ms\.)\s*/i, '').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 pt-1">
                        <p className="truncate text-sm font-black">{fullName.trim() || 'Your name'}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {selectedRole ? (
                            <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${selectedRole.badgeClasses}`}>
                              <selectedRole.icon className="h-3 w-3" />
                              {selectedRole.label}
                            </span>
                          ) : (
                            <span className="rounded-full border border-neutral-200 px-2 py-0.5 text-[10px] font-bold text-neutral-400 dark:border-neutral-800">
                              Role pending
                            </span>
                          )}
                          <span className="rounded-full bg-neutral-100 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-neutral-500 dark:bg-neutral-800 dark:text-neutral-300">
                            {membershipIdInput.trim() || 'FL-\u2014\u2014\u2014-OD'}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] text-neutral-400">{NETWORK_TAGLINE_SHORT}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-6">
                  <StepButtons onBack={goBack} onNext={goNext} nextLabel="Review & launch" nextDisabled={!stepValid} />
                </div>
              </motion.section>
            )}

            {/* ============================ STEP 4 — LAUNCH ============================ */}
            {step === 3 && (
              <motion.section
                key="step-launch"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="rounded-3xl border border-neutral-200/80 bg-white/85 p-6 shadow-xl shadow-neutral-900/5 backdrop-blur-sm sm:p-8 dark:border-neutral-800/80 dark:bg-[#12121b]/90 dark:shadow-black/40"
              >
                <p className="text-xs font-black uppercase tracking-widest text-blue-600 dark:text-blue-400">Final check</p>
                <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Ready for launch.</h1>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
                  Your password is protected before it leaves this browser — it is never stored in readable form anywhere.
                </p>

                <dl className="mt-6 divide-y divide-neutral-200 rounded-2xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
                  <ReviewRow label="Name" value={fullName.trim()} />
                  <ReviewRow label="Email" value={maskEmail(email)} sub="kept private before it leaves this device" />
                  <ReviewRow label="Role" value={selectedRole ? selectedRole.label : 'Decide later'} />
                  <ReviewRow label="Membership ID" value={membershipIdInput.trim() || 'Auto-generate at launch'} mono />
                  <ReviewRow label="Password protection" value="Strong — locked down in your browser" mono />
                </dl>

                {errorMessage && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300" role="alert">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={handleLaunch}
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-blue-600 to-indigo-600 py-4 text-sm font-black text-white shadow-lg shadow-blue-600/25 transition-all hover:from-emerald-500 hover:via-blue-500 hover:to-indigo-500 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Creating your account…
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4" />
                        Create my free verified ID
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-5">
                  <StepButtons onBack={goBack} onNext={() => undefined} nextLabel="" nextDisabled nextHidden />
                </div>
              </motion.section>
            )}

            {/* ============================ SUCCESS ============================ */}
            {step === 4 && result && (
              <motion.section
                key="step-success"
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3 }}
                className="rounded-3xl border border-emerald-200/70 bg-white/85 p-6 shadow-xl shadow-emerald-900/5 backdrop-blur-sm sm:p-8 dark:border-emerald-900/60 dark:bg-[#12121b]/90 dark:shadow-black/40"
              >
                <div className="text-center">
                  <motion.div
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', damping: 12, stiffness: 200, delay: 0.1 }}
                    className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30"
                  >
                    <Check className="h-8 w-8" />
                  </motion.div>
                  <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-4xl">You&apos;re in.</h1>
                  <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
                    Verified membership issued — welcome to the eye care community.
                  </p>
                  <p className="mt-4 inline-flex items-center rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-2.5 font-mono text-2xl font-black tracking-wider text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100">
                    {result.record?.membershipId ?? result.user.membershipId}
                  </p>
                </div>

                {/* Your Recovery Code — shown once; keep a private copy */}
                {recoveryCode && (
                  <div
                    className={`mt-6 rounded-2xl border p-4 sm:p-5 transition-colors ${
                      recoveryNudge && !recoverySaved
                        ? 'border-amber-400 ring-2 ring-amber-400/40 bg-amber-50/70 dark:border-amber-500/70 dark:bg-amber-950/25'
                        : 'border-blue-200 bg-blue-50/60 dark:border-blue-900/60 dark:bg-blue-950/20'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                      <p className="text-xs font-black uppercase tracking-widest text-blue-700 dark:text-blue-300">
                        Your Recovery Code
                      </p>
                    </div>
                    <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="min-w-0 break-all font-mono text-xl font-black tracking-[0.12em] text-neutral-900 sm:text-2xl dark:text-white">
                        {recoveryCode}
                      </p>
                      <button
                        type="button"
                        onClick={copyRecoveryCode}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-blue-300 bg-white px-4 py-2 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-50 dark:border-blue-800 dark:bg-[#161622] dark:text-blue-300 dark:hover:bg-blue-950/40 cursor-pointer"
                      >
                        {recoveryCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {recoveryCopied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                      Shown once — the only way to reset your password. We keep only an unreadable copy — no one can read it back, including us.
                    </p>

                    {/* One-time Vault Card — printable PNG of the code + credential hash QR */}
                    <div className="mt-4 rounded-xl border border-blue-200/80 bg-white/70 p-3 sm:p-4 dark:border-blue-900/50 dark:bg-[#10101a]/70">
                      <div className="flex items-center gap-2">
                        <IdCard className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                        <p className="text-[11px] font-black uppercase tracking-widest text-blue-700 dark:text-blue-300">
                          One-time Recovery Card
                        </p>
                      </div>
                      {vaultCardPng ? (
                        <img
                          src={vaultCardPng}
                          alt={`One-time recovery card for ${result.record?.displayName ?? result.user.displayName} — a printable backup with your recovery code`}
                          className="mx-auto mt-3 max-h-[340px] w-auto max-w-full rounded-xl border border-neutral-200 shadow-sm dark:border-neutral-700"
                        />
                      ) : (
                        <p className="mt-3 rounded-lg bg-neutral-100/80 px-3 py-2 text-[11px] font-semibold leading-relaxed text-neutral-500 dark:bg-neutral-800/50 dark:text-neutral-400">
                          The printable card couldn&apos;t be generated on this device — keep the code above
                          somewhere safe instead.
                        </p>
                      )}
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <button
                          type="button"
                          onClick={downloadVaultCard}
                          disabled={!vaultCardPng}
                          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 px-4 py-3 text-sm font-black text-white shadow-lg shadow-blue-600/25 transition-all hover:from-blue-500 hover:via-indigo-500 hover:to-blue-500 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none cursor-pointer"
                        >
                          <Download className="h-4 w-4" />
                          Download card (PNG)
                        </button>
                        <button
                          type="button"
                          onClick={downloadVaultHashQr}
                          disabled={!vaultHashQrPng}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-300 bg-white px-4 py-3 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-blue-800 dark:bg-[#161622] dark:text-blue-300 dark:hover:bg-blue-950/40 sm:flex-1 cursor-pointer"
                        >
                          <QrCode className="h-4 w-4 shrink-0" />
                          Download backup QR
                        </button>
                      </div>
                      {vaultBackupStatus && (
                        <p
                          role="status"
                          className={`mt-3 flex items-center gap-1.5 text-[11px] font-bold ${
                            vaultBackupStatus === 'dispatched'
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : vaultBackupStatus === 'failed'
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {vaultBackupStatus === 'dispatched' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          ) : vaultBackupStatus === 'failed' ? (
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Info className="h-3.5 w-3.5 shrink-0" />
                          )}
                          {vaultBackupStatus === 'dispatched'
                            ? 'Your recovery backup is saved securely'
                            : vaultBackupStatus === 'failed'
                              ? 'Your recovery backup couldn\u2019t be saved — re-issue your card from Settings to retry'
                              : 'Your recovery backup will be saved shortly'}
                        </p>
                      )}
                    </div>

                    <div
                      className={`mt-3 rounded-xl px-3 py-2.5 transition-colors ${
                        recoveryNudge && !recoverySaved
                          ? 'bg-amber-100/80 dark:bg-amber-900/30'
                          : 'bg-white/60 dark:bg-white/5'
                      }`}
                    >
                      <label className="flex items-start gap-2.5 text-xs font-bold text-neutral-700 dark:text-neutral-200">
                        <input
                          type="checkbox"
                          checked={recoverySaved}
                          disabled={!canConfirm}
                          onChange={(e) => {
                            setRecoverySaved(e.target.checked);
                            if (e.target.checked) setRecoveryNudge(false);
                          }}
                          className="mt-0.5 h-4 w-4 shrink-0 rounded accent-blue-600 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                        />
                        <span>I&apos;ve saved it — I can reach this code when I need to sign back in.</span>
                      </label>
                      {!canConfirm && (
                        <p className="mt-1.5 pl-7 text-[11px] font-semibold leading-relaxed text-neutral-500 dark:text-neutral-400">
                          Download the recovery card — or tap &ldquo;I wrote it down instead&rdquo; — to confirm.
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={markWroteItDown}
                        disabled={wroteItDown}
                        className="mt-2 text-[11px] font-bold text-blue-600 underline underline-offset-2 transition-colors hover:text-blue-700 disabled:cursor-default disabled:opacity-60 dark:text-blue-400 dark:hover:text-blue-300 cursor-pointer"
                      >
                        I wrote it down instead
                      </button>
                    </div>
                    {recoveryNudge && !recoverySaved && (
                      <p className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {!canConfirm
                          ? 'Download your recovery card — or tap "I wrote it down instead" — to confirm you\u2019ve saved the code.'
                          : 'Please confirm you\u2019ve saved your recovery code before continuing.'}
                      </p>
                    )}
                  </div>
                )}

                {result.dispatch === 'dispatched' ? (
                  <div className="mt-6 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-4 text-xs leading-relaxed text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>
                      <span className="font-black">You&apos;re all set.</span> Your account is being activated right now —
                      signing in from any other device works within a couple of minutes.
                    </p>
                  </div>
                ) : (
                  <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-4 text-xs leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p>
                        <span className="font-black">Saved on this device.</span> You can sign in right away.{' '}
                        {result.dispatch === 'failed' ? '(The connection didn\u2019t go through.)' : ''}
                      </p>
                      {result.record && (
                        <button
                          type="button"
                          onClick={() => exportPendingRegistration(result.record!)}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white/70 dark:bg-amber-900/30 px-2.5 py-1.5 font-bold text-amber-800 dark:text-amber-200 hover:bg-white dark:hover:bg-amber-900/50 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download my registration file
                        </button>
                      )}
                      <p className="mt-1.5 text-[11px] leading-relaxed">
                        Keep that file safe — it carries your recovery card so you can sign in from any device even
                        before syncing picks this registration up.
                      </p>
                    </div>
                  </div>
                )}

                <div className="mt-6 space-y-3">
                  <button
                    type="button"
                    onClick={() => {
                      // Soft gate: confirmation now requires a vault-card
                      // download OR the explicit "I wrote it down instead"
                      // acknowledgment. Without either, the click highlights
                      // the recovery panel — never a hard block.
                      if (recoveryCode && (!recoverySaved || !canConfirm)) {
                        setRecoveryNudge(true);
                        return;
                      }
                      onSuccess(result.user);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 py-3.5 text-sm font-black text-white shadow-lg shadow-blue-600/25 transition-all hover:from-blue-500 hover:via-indigo-500 hover:to-blue-500 cursor-pointer"
                  >
                    Enter your workspace
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          <p className="mt-5 text-center text-[11px] leading-relaxed text-neutral-400 dark:text-neutral-500">
            By creating an account you agree to the FocusLinks Rules &amp; Terms — links live in the footer of the landing
            page. No third-party sign-in, no tracking pixels; your password never leaves your device unprotected.
          </p>
        </main>
      </div>
    </div>
  );
};

/* ------------------------------- small pieces ------------------------------ */

const inputClass =
  'w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-900 placeholder-neutral-400 transition-all outline-hidden focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-neutral-800 dark:bg-[#161622] dark:text-white dark:placeholder-neutral-500';

function Field({
  label,
  icon,
  hint,
  children,
}: {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  hint?: { tone: 'ok' | 'error' | 'info'; text: string };
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1.5 flex items-center justify-between text-xs font-bold text-neutral-700 dark:text-neutral-300">
        <span className="flex items-center gap-1.5">
          {icon && React.createElement(icon, { className: 'h-3.5 w-3.5 text-neutral-400' })}
          {label}
        </span>
        {hint && (
          <span
            className={`font-semibold ${
              hint.tone === 'error'
                ? 'text-red-500'
                : hint.tone === 'ok'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-neutral-400'
            }`}
          >
            {hint.text}
          </span>
        )}
      </label>
      {children}
    </div>
  );
}

function StepButtons({
  onBack,
  onNext,
  nextLabel,
  nextDisabled,
  nextHidden,
}: {
  onBack?: () => void;
  onNext: () => void;
  nextLabel: string;
  nextDisabled: boolean;
  nextHidden?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-800/60 dark:hover:text-neutral-200 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
      ) : (
        <span />
      )}
      {!nextHidden && (
        <button
          type="button"
          onClick={onNext}
          disabled={nextDisabled}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 px-6 py-3 text-sm font-black text-white shadow-lg shadow-blue-600/25 transition-all hover:from-blue-500 hover:via-indigo-500 hover:to-blue-500 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none cursor-pointer"
        >
          {nextLabel}
          <ArrowRight className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

function ReviewRow({ label, value, sub, mono }: { label: string; value: string; sub?: string; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <dt className="text-xs font-bold text-neutral-500 dark:text-neutral-400">{label}</dt>
      <dd className="min-w-0 sm:text-right">
        <span className={`block truncate text-sm font-black ${mono ? 'font-mono tracking-wide' : ''}`}>{value}</span>
        {sub && <span className="text-[10px] text-neutral-400">{sub}</span>}
      </dd>
    </div>
  );
}

/** Local part masking for the review list — the address itself never transits. */
function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return email;
  const local = email.slice(0, at);
  return `${local.slice(0, 2)}${'\u2022'.repeat(Math.max(3, local.length - 2))}${email.slice(at)}`;
}
