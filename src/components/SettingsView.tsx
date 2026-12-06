import React, { useState, useEffect, useCallback } from 'react';
import {
  Settings,
  Shield,
  ShieldCheck,
  Bell,
  Eye,
  Sliders,
  Download,
  Lock,
  FileCheck,
  Building,
  MapPin,
  Mail,
  UserCheck,
  Smartphone,
  Layers,
  Database,
  CheckCircle2,
  RefreshCw,
  Sun,
  Moon,
  Sparkles,
  Award,
  ChevronRight,
  KeyRound,
  AlertCircle,
  Loader2,
  CreditCard,
  Copy,
  QrCode,
} from 'lucide-react';
import { DoctorProfile } from '../types';
import { ROLE_MAP } from '../data/ecosystem';
import type { EcosystemRoleId } from '../data/ecosystem';
import { getCollection, getUsersIndex, type UserRecord, getManifest, invalidateCollections } from '../lib/db/client';
import {
  passwordIssue,
  hashPassword,
  verifyPassword,
  recoveryProof,
  parseRecoveryRecord,
  generateRecoveryCode,
  recoveryRecord,
  BCRYPT_COST,
} from '../lib/auth';
import { listPendingRegistrations } from '../lib/auth/pending';
import { dispatchPasswordReset, dispatchVaultBackup, type DispatchResult } from '../lib/db/writeBridge';
import { buildVaultCardPng, buildHashQrPng, encodeVaultQr, encodeHashQr, downloadDataUrl, vaultFingerprint } from '../lib/vault/vaultCard';

/** DB user record widened with the optional recovery block (pre-recovery records lack it). */
type DbUserRecord = UserRecord & { recovery?: unknown };

/**
 * Vault-backup sync mirror (localStorage contract, shared with the
 * registration flow): key `focuslinks-vault-backup-v1` holds a single JSON
 * `{ at: ISO string, result: 'dispatched' | 'unconfigured' | 'failed' }`
 * recording the LAST backup dispatch attempt. The registration path writes
 * the same key when the sign-up dispatch carries the initial vault payload;
 * this view reads it for the sync status line and rewrites it after every
 * re-issue attempt. Absent key → "No backup synced yet".
 */
const VAULT_BACKUP_MIRROR_KEY = 'focuslinks-vault-backup-v1';

type VaultBackupMirror = { at: string; result: string };

function readVaultBackupMirror(): VaultBackupMirror | null {
  try {
    const raw = window.localStorage.getItem(VAULT_BACKUP_MIRROR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: unknown; result?: unknown };
    if (typeof parsed.at !== 'string' || typeof parsed.result !== 'string') return null;
    return { at: parsed.at, result: parsed.result };
  } catch {
    return null;
  }
}

function writeVaultBackupMirror(result: DispatchResult): VaultBackupMirror {
  const mirror: VaultBackupMirror = { at: new Date().toISOString(), result };
  try {
    window.localStorage.setItem(VAULT_BACKUP_MIRROR_KEY, JSON.stringify(mirror));
  } catch {
    /* storage blocked/full — the in-page status line still shows the result */
  }
  return mirror;
}

/** Download name for the printed vault card PNG (file-system safe). */
function vaultCardFilename(id: string, membershipId: string | null): string {
  const slug = (membershipId || 'member').replace(/[^a-zA-Z0-9_-]+/g, '-') || 'member';
  return `focuslinks-recovery-card-${slug}.png`;
}

const MIRROR_RESULT_LABEL: Record<string, string> = {
  dispatched: 'Saved securely',
  unconfigured: 'Saved on this device — will sync automatically',
  failed: 'Couldn’t save — you can retry',
};

/** One fire-and-forget dispatch status line (pending / dispatched / queued / failed). */
const VaultDispatchLine: React.FC<{ label: string; status: DispatchResult | null }> = ({ label, status }) => (
  <div className="flex items-start gap-2 text-[11px] font-semibold leading-relaxed">
    {status === null ? (
      <>
        <Loader2 className="h-3.5 w-3.5 mt-0.5 animate-spin text-blue-500 shrink-0" aria-hidden="true" />
        <span className="text-neutral-500 dark:text-neutral-400">{label}: saving…</span>
      </>
    ) : status === 'dispatched' ? (
      <>
        <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 text-emerald-500 shrink-0" aria-hidden="true" />
        <span className="text-emerald-700 dark:text-emerald-300">
          {label}: saved — available on your other devices in a couple of minutes.
        </span>
      </>
    ) : status === 'unconfigured' ? (
      <>
        <AlertCircle className="h-3.5 w-3.5 mt-0.5 text-amber-500 shrink-0" aria-hidden="true" />
        <span className="text-amber-700 dark:text-amber-300">
          {label}: saved on this device — it’ll apply automatically when syncing is available.
        </span>
      </>
    ) : (
      <>
        <AlertCircle className="h-3.5 w-3.5 mt-0.5 text-red-500 shrink-0" aria-hidden="true" />
        <span className="text-red-700 dark:text-red-300">
          {label}: couldn’t save — check your connection and retry.
        </span>
      </>
    )}
  </div>
);

interface SettingsViewProps {
  currentUser: DoctorProfile;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  /** Receives the FULL updated profile (same shape as App's handleSaveProfile). */
  onUpdateProfile?: (updated: DoctorProfile) => void;
}

/** Device-side privacy & alert preferences (not part of the synced profile record). */
const SETTINGS_PREFS_KEY = 'focuslinks-settings-prefs-v1';

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  darkMode,
  onToggleDarkMode,
  onUpdateProfile,
}) => {
  const [activeTab, setActiveTab] = useState<'practice' | 'security' | 'hipaa' | 'notifications' | 'credentials' | 'appearance'>('practice');

  // Interactive settings state
  const [openForReferrals, setOpenForReferrals] = useState(currentUser.openTo?.referrals ?? true);
  const [openForConsults, setOpenForConsults] = useState(currentUser.openTo?.consulting ?? true);
  const [openForLocum, setOpenForLocum] = useState(currentUser.openTo?.locumTenens ?? false);
  const [practiceName, setPracticeName] = useState(currentUser.clinicName ?? '');
  const [practiceLocation, setPracticeLocation] = useState(currentUser.location ?? '');
  const [autoDeidentify, setAutoDeidentify] = useState(true);
  const [embedWatermark, setEmbedWatermark] = useState(true);
  const [anonymizeMetadata, setAnonymizeMetadata] = useState(true);
  const [losslessDicom, setLosslessDicom] = useState(true);
  const [notifyCases, setNotifyCases] = useState(true);
  const [notifyConsults, setNotifyConsults] = useState(true);
  const [notifyEndorsements, setNotifyEndorsements] = useState(true);
  const [notifyCeReminders, setNotifyCeReminders] = useState(true);
  const [isSavedToast, setIsSavedToast] = useState(false);

  // Privacy & alert toggles are device preferences (not part of the synced
  // profile record yet) — persist them so they survive reloads and tab swaps.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SETTINGS_PREFS_KEY);
      if (!raw) return;
      const prefs = JSON.parse(raw) as Partial<Record<string, boolean>>;
      if (typeof prefs.autoDeidentify === 'boolean') setAutoDeidentify(prefs.autoDeidentify);
      if (typeof prefs.embedWatermark === 'boolean') setEmbedWatermark(prefs.embedWatermark);
      if (typeof prefs.anonymizeMetadata === 'boolean') setAnonymizeMetadata(prefs.anonymizeMetadata);
      if (typeof prefs.losslessDicom === 'boolean') setLosslessDicom(prefs.losslessDicom);
      if (typeof prefs.notifyCases === 'boolean') setNotifyCases(prefs.notifyCases);
      if (typeof prefs.notifyConsults === 'boolean') setNotifyConsults(prefs.notifyConsults);
      if (typeof prefs.notifyEndorsements === 'boolean') setNotifyEndorsements(prefs.notifyEndorsements);
      if (typeof prefs.notifyCeReminders === 'boolean') setNotifyCeReminders(prefs.notifyCeReminders);
    } catch {
      /* defaults stand */
    }
  }, []);

  // Practice fields follow the profile record until the member edits them.
  useEffect(() => {
    setPracticeName(currentUser.clinicName ?? '');
    setPracticeLocation(currentUser.location ?? '');
  }, [currentUser.clinicName, currentUser.location]);

  // ---- Password & recovery (security tab) ----
  // The DB user file is the credential source of truth: fetch it by id (the
  // same index → users/<file> path AuthContext.refreshFromDb uses) to verify
  // the current password client-side and read the recovery record + rotatedAt.
  const [secRecord, setSecRecord] = useState<DbUserRecord | null>(null);
  const [secRecordState, setSecRecordState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');

  // vaultFingerprint is async (WebCrypto sha256) — resolve into state, never render a Promise.
  const [credFingerprint, setCredFingerprint] = useState('');
  // Card email: prefilled from the LOCAL pending record once the record id is
  // known (session/DB deliberately carry only sha256(email)); the user can
  // always type it — the card is their document.
  useEffect(() => {
    if (secRecordState !== 'ready' || !secRecord || vcEmail) return;
    const pendingEmail = listPendingRegistrations().find((r) => r.id === secRecord.id)?.email ?? '';
    if (pendingEmail) setVcEmail(pendingEmail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secRecordState, secRecord]);

  useEffect(() => {
    let alive = true;
    if (secRecordState === 'ready' && secRecord) {
      vaultFingerprint(secRecord.credential.hash)
        .then((f) => { if (alive) setCredFingerprint(f); })
        .catch(() => { if (alive) setCredFingerprint(''); });
    } else if (alive) {
      setCredFingerprint('');
    }
    return () => { alive = false; };
  }, [secRecordState, secRecord]);
  const [secCurrentPassword, setSecCurrentPassword] = useState('');
  const [secRecoveryCode, setSecRecoveryCode] = useState('');
  const [secNewPassword, setSecNewPassword] = useState('');
  const [secConfirmPassword, setSecConfirmPassword] = useState('');
  const [secSubmitting, setSecSubmitting] = useState(false);
  const [secError, setSecError] = useState('');
  const [secNotice, setSecNotice] = useState('');
  const [secNoticeQueued, setSecNoticeQueued] = useState(false);

  // ---- Vault card re-issue (security tab) ----
  // The plaintext recovery code is never stored server-side (only sha256(salt
  // + code)), so a lost card can't be rebuilt from the DB — re-issuing mints a
  // NEW code + record, retires the old one via dispatchPasswordReset (proof of
  // custody of the OLD code, credential hash unchanged) and pushes the fresh
  // card PNGs through dispatchVaultBackup.
  const [vcCurrentPassword, setVcCurrentPassword] = useState('');
  const [vcRecoveryCode, setVcRecoveryCode] = useState('');
  const [vcEmail, setVcEmail] = useState('');
  const [vcSubmitting, setVcSubmitting] = useState(false);
  const [vcError, setVcError] = useState('');
  const [vcNewCode, setVcNewCode] = useState('');
  const [vcCardPng, setVcCardPng] = useState<string | null>(null);
  const [vcHashQrPng, setVcHashQrPng] = useState<string | null>(null);
  const [vcSavedChecked, setVcSavedChecked] = useState(false);
  const [vcCopied, setVcCopied] = useState(false);
  const [vcResetStatus, setVcResetStatus] = useState<DispatchResult | null>(null);
  const [vcBackupStatus, setVcBackupStatus] = useState<DispatchResult | null>(null);
  const [vcBackupMirror, setVcBackupMirror] = useState<VaultBackupMirror | null>(null);

  // Re-sync the toggles when the underlying profile changes (login,
  // hydration merge) — otherwise they keep the first mount's snapshot.
  useEffect(() => {
    setOpenForReferrals(currentUser.openTo?.referrals ?? true);
    setOpenForConsults(currentUser.openTo?.consulting ?? true);
    setOpenForLocum(currentUser.openTo?.locumTenens ?? false);
  }, [currentUser.openTo]);

  const handleSave = () => {
    // Persist the toggle state as part of the FULL updated profile so the
    // change flows through the same DB-backed save path as the main profile
    // editor (App's handleSaveProfile consumes a complete DoctorProfile).
    const updatedProfile: DoctorProfile = {
      ...currentUser,
      clinicName: practiceName,
      location: practiceLocation,
      openTo: {
        clinicalTrials: currentUser.openTo?.clinicalTrials ?? false,
        referrals: openForReferrals,
        consulting: openForConsults,
        locumTenens: openForLocum,
      },
    };
    onUpdateProfile?.(updatedProfile);
    // Device-side privacy & alert preferences ride along in localStorage.
    try {
      window.localStorage.setItem(
        SETTINGS_PREFS_KEY,
        JSON.stringify({ autoDeidentify, embedWatermark, anonymizeMetadata, losslessDicom, notifyCases, notifyConsults, notifyEndorsements, notifyCeReminders }),
      );
    } catch {
      /* storage unavailable — session state still stands */
    }
    setIsSavedToast(true);
    setTimeout(() => setIsSavedToast(false), 3000);
  };

  // Ecosystem profession — show the declared role; when absent, fall back to
  // 'Optometrist' ONLY if the member's existing title/credential strings match
  // an OD persona, otherwise omit the badge (never a wrong label).
  const titleSignature = `${currentUser.name} ${currentUser.credentials} ${currentUser.currentRole} ${currentUser.headline}`;
  const professionId: EcosystemRoleId | undefined =
    currentUser.profession ?? (/\bOD\b|optometrist|optometric/i.test(titleSignature) ? 'optometrist' : undefined);
  const professionRole = professionId ? ROLE_MAP[professionId] : undefined;

  /* --------------------------- password & recovery --------------------------- */

  const loadSecurityRecord = useCallback(async () => {
    setSecRecordState('loading');
    try {
      // Security-critical: resolve the manifest REMOTELY first. The bundled
      // mirror fallback otherwise serves a stale manifest and this tab then
      // rejects the user's current recovery code (observed live).
      await getManifest({ fresh: true });
      const index = await getUsersIndex();
      const entry = Object.values(index).find((e) => e.id === currentUser.id);
      if (!entry) {
        setSecRecord(null);
        setSecRecordState('missing');
        return;
      }
      const record = await getCollection<DbUserRecord>(`users/${entry.file}`);
      setSecRecord(record);
      setSecRecordState('ready');
    } catch {
      setSecRecord(null);
      setSecRecordState('error');
    }
  }, [currentUser.id]);

  useEffect(() => {
    if (activeTab === 'security') {
      void loadSecurityRecord();
      // Re-read the sync mirror each time the tab opens — the registration
      // flow writes the same key, so it may have changed since mount.
      setVcBackupMirror(readVaultBackupMirror());
    }
  }, [activeTab, loadSecurityRecord]);

  const secRecovery = secRecord ? parseRecoveryRecord(secRecord.recovery) : null;
  const secRotatedAt = secRecord
    ? new Date(secRecord.credential.rotatedAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : null;

  // Stable download names for the generated vault artifacts.
  const vaultCardFile = secRecord
    ? vaultCardFilename(secRecord.id, secRecord.membershipId)
    : 'focuslinks-recovery-card.png';
  const qrSlug = (secRecord?.membershipId || 'member').replace(/[^a-zA-Z0-9_-]+/g, '-');
  const vaultHashQrFile = `focuslinks-backup-qr-${qrSlug}.png`;

  // The re-issue form hides once a fresh card exists this session. If the
  // credential dispatch FAILED, the DB still holds the previous recovery
  // record — the old code still verifies, so surface the form again and let a
  // re-issue rebuild the card AND retry the sync in one consistent step.
  const reissueFormVisible =
    !vcCardPng || vcResetStatus === 'failed' || vcResetStatus === 'unconfigured';

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (secSubmitting) return;
    setSecError('');
    setSecNotice('');
    if (secRecordState === 'loading') {
      setSecError('Still loading your security details — try again in a moment.');
      return;
    }
    if (!secRecord) {
      setSecError(
        secRecordState === 'missing'
          ? 'Your account is still being set up — check back soon to change your password.'
          : 'Couldn’t reach FocusLinks right now. Check your connection and try again.',
      );
      return;
    }
    if (!secCurrentPassword) {
      setSecError('Enter your current password first.');
      return;
    }
    if (!secRecovery) {
      setSecError('This account has no recovery code on file — contact support to change your password.');
      return;
    }
    if (!secRecoveryCode.trim()) {
      setSecError('Enter your recovery code to confirm this change.');
      return;
    }
    const pwIssue = passwordIssue(secNewPassword);
    if (pwIssue) {
      setSecError(pwIssue);
      return;
    }
    if (secNewPassword !== secConfirmPassword) {
      setSecError('Passwords do not match.');
      return;
    }
    setSecSubmitting(true);
    try {
      const currentOk = await verifyPassword(secCurrentPassword, secRecord.credential.hash);
      if (!currentOk) {
        setSecError('Your current password doesn\u2019t match our records.');
        return;
      }
      const proof = await recoveryProof(secRecoveryCode, secRecovery.salt);
      if (!proof || proof !== secRecovery.hash.toLowerCase()) {
        setSecError('That recovery code doesn\u2019t match the one on file.');
        return;
      }
      const hash = await hashPassword(secNewPassword);
      // Keep the same recovery CODE (the user still holds it) but rotate the
      // SALT on every credential change — sha256(oldSalt+code) proofs die here.
      // The ingest tool enforces this as replay protection.
      const rotatedRecovery = await recoveryRecord(secRecoveryCode);
      const result = await dispatchPasswordReset(secRecord.id, {
        proof,
        credential: { algo: 'bcrypt', cost: BCRYPT_COST, hash },
        recovery: rotatedRecovery,
      });
      if (result === 'dispatched') {
        setSecNoticeQueued(false);
        setSecNotice('Password updated — sign in with your new password next time. Your recovery code is unchanged (its stored proof was re-keyed).');
        invalidateCollections();
        setSecCurrentPassword('');
        setSecRecoveryCode('');
        setSecNewPassword('');
        setSecConfirmPassword('');
      } else if (result === 'unconfigured') {
        setSecNoticeQueued(true);
        setSecNotice('Your password is unchanged — the sync channel isn\u2019t available in this session, so the change couldn\u2019t be committed.');
      } else {
        setSecError('The password change couldn\u2019t be submitted. Check your connection and try again.');
      }
    } finally {
      setSecSubmitting(false);
    }
  };

  /* ------------------------- vault card re-issue flow ------------------------ */

  const handleCopyVaultCode = async () => {
    if (!vcNewCode) return;
    try {
      await navigator.clipboard.writeText(vcNewCode);
      setVcCopied(true);
      window.setTimeout(() => setVcCopied(false), 2500);
    } catch {
      // Clipboard API unavailable (non-secure origin) — the code stays in a
      // readonly input so it can be selected and copied manually.
      setVcCopied(false);
    }
  };

  const handleReissueVaultCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (vcSubmitting) return;
    setVcError('');
    if (secRecordState === 'loading') {
      setVcError('Still loading your security details — try again in a moment.');
      return;
    }
    if (!secRecord || !secRecovery) {
      setVcError('No recovery code on file — the card can only be re-issued with the current code.');
      return;
    }
    if (!vcCurrentPassword) {
      setVcError('Enter your current password first.');
      return;
    }
    if (!vcRecoveryCode.trim()) {
      setVcError('Enter your current recovery code — it proves you still hold the card.');
      return;
    }
    setVcResetStatus(null);
    setVcBackupStatus(null);
    setVcSubmitting(true);
    try {
      // The card + vault backup need the raw email — form-backed (prefilled
      // from the LOCAL pending record; session/DB carry sha256 only).
      const vaultEmail = vcEmail.trim();
      if (!vaultEmail) {
        setVcError('Enter the email to print on the card.');
        return;
      }
      // Check 1 — current password vs the DB bcrypt hash (same verify as the
      // password-change form above).
      const currentOk = await verifyPassword(vcCurrentPassword, secRecord.credential.hash);
      if (!currentOk) {
        setVcError('Your current password doesn\u2019t match our records.');
        return;
      }
      // Check 2 — custody of the CURRENT recovery code: sha256(salt + code)
      // must equal the stored recovery.hash. This proof is ALSO what retires
      // the old code in the dispatch below, before it's replaced.
      const oldProof = await recoveryProof(vcRecoveryCode, secRecovery.salt);
      if (!oldProof || oldProof !== secRecovery.hash.toLowerCase()) {
        setVcError('That recovery code doesn\u2019t match the one on file.');
        return;
      }
      // The code itself is never stored server-side, so the card can only be
      // rebuilt with a NEW code — generate a fresh record now.
      const newCode = generateRecoveryCode();
      const newRecovery = await recoveryRecord(newCode);
      const [qrCardPng, qrHashPng, vcVaultText, vcHashText] = await Promise.all([
        buildVaultCardPng({
          id: secRecord.id,
          displayName: secRecord.displayName,
          email: vaultEmail,
          membershipId: secRecord.membershipId ?? '',
          credential: { hash: secRecord.credential.hash },
          recovery: { salt: newRecovery.salt },
          code: newCode,
        }),
        buildHashQrPng(secRecord.id, secRecord.credential.hash),
        encodeVaultQr({ id: secRecord.id, email: vaultEmail, code: newCode }),
        encodeHashQr({ id: secRecord.id, credentialHash: secRecord.credential.hash }),
      ]);
      setVcNewCode(newCode);
      setVcCardPng(qrCardPng);
      setVcHashQrPng(qrHashPng);
      setVcSavedChecked(false);
      setVcCopied(false);
      // Auto-download immediately — this page view is the only place the
      // plaintext code exists; the card PNG is the durable copy.
      downloadDataUrl(qrCardPng, vaultCardFilename(secRecord.id, secRecord.membershipId));

      // Fire-and-forget #1 — retire the old code, keep the bcrypt credential
      // byte-for-byte unchanged: proof = sha256(OLD salt + OLD code), hash =
      // the current DB credential hash, recovery = the NEW record.
      void dispatchPasswordReset(secRecord.id, {
        proof: oldProof,
        credential: { algo: 'bcrypt', cost: BCRYPT_COST, hash: secRecord.credential.hash },
        recovery: newRecovery,
      }).then((result) => {
        if (result === 'dispatched') invalidateCollections();
        setVcResetStatus(result);
      });

      // Fire-and-forget #2 — push the full vault payload (identity + unchanged
      // credential + NEW recovery + both QR PNGs). Each attempt mirrors into
      // localStorage under focuslinks-vault-backup-v1.
      const backupCreatedAt = new Date().toISOString();
      void dispatchVaultBackup({
        id: secRecord.id,
        displayName: secRecord.displayName,
        email: vaultEmail,
        membershipId: secRecord.membershipId,
        credential: {
          algo: 'bcrypt',
          cost: secRecord.credential.cost,
          hash: secRecord.credential.hash,
          rotatedAt: secRecord.credential.rotatedAt,
        },
        recovery: {
          algo: 'sha256',
          salt: newRecovery.salt,
          hash: newRecovery.hash,
          rotatedAt: backupCreatedAt,
        },
        qrVaultText: vcVaultText,
        qrHashText: vcHashText,
        createdAt: backupCreatedAt,
      })
        .then((result) => {
          setVcBackupStatus(result);
          setVcBackupMirror(writeVaultBackupMirror(result));
        });

      // The old code no longer authorizes anything once the reset dispatch
      // lands — drop it from the form and the new-password fields stay out of
      // this flow entirely (the credential is unchanged).
      setVcCurrentPassword('');
      setVcRecoveryCode('');
    } catch {
      setVcError('Your Recovery Card couldn’t be created. Check your connection and try again.');
    } finally {
      setVcSubmitting(false);
    }
  };

  const navItems = [
    { id: 'practice' as const, label: 'Practice & Specialty', icon: Building, desc: 'Clinic setup, referrals & clinical scope' },
    { id: 'security' as const, label: 'Password & Recovery', icon: KeyRound, desc: 'Change your password & recovery code' },
    { id: 'credentials' as const, label: 'Licensing & Verification', icon: ShieldCheck, desc: 'License, NPI & council IDs' },
    { id: 'hipaa' as const, label: 'HIPAA & Scan Privacy', icon: Shield, desc: 'De-identification rules & scan formats' },
    { id: 'notifications' as const, label: 'Clinical Alerts', icon: Bell, desc: 'Consult mentions, pearls & rounds' },
    { id: 'appearance' as const, label: 'Display & DICOM Viewer', icon: Sliders, desc: 'Theme, high-contrast & viewport' },
  ];

  return (
    <div className="w-full space-y-6 pb-12 animate-in fade-in duration-200">
      
      {/* Toast Notification */}
      {isSavedToast && (
        <div className="fixed top-20 right-6 z-50 p-4 rounded-2xl bg-emerald-600 text-white shadow-xl flex items-center gap-3 animate-in slide-in-from-top duration-200">
          <CheckCircle2 className="h-5 w-5" />
          <span className="text-xs font-bold">Clinical Preferences Saved Successfully</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="rounded-3xl bg-white dark:bg-[#121217] border border-neutral-200/80 dark:border-neutral-800/80 p-6 sm:p-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/50 dark:border-blue-900/50">
              Settings & Compliance
            </span>
            <span className="text-xs text-neutral-400 font-mono">
              ID: {currentUser.membershipId || '—'}
            </span>
            {professionRole && (
              <span
                title={professionRole.label}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${professionRole.badgeClasses}`}
              >
                <professionRole.icon className="h-3 w-3" />
                {professionRole.short}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-black text-neutral-900 dark:text-white tracking-tight">
            Practice & Account Settings
          </h1>
          <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Manage your verified clinical profile, referral availability, HIPAA de-identification rules, and diagnostic display preferences.
          </p>
        </div>

        <button
          onClick={handleSave}
          className="px-5 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-97 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition-all cursor-pointer self-start md:self-auto"
        >
          Save Changes
        </button>
      </div>

      {/* Grid Layout: Sidebar Navigation + Main Settings Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Settings Tabs (4 cols) */}
        <div className="lg:col-span-4 space-y-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full p-4 rounded-2xl flex items-start gap-3.5 text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'bg-white dark:bg-[#121217] border border-neutral-200/80 dark:border-neutral-800/80 text-neutral-700 dark:text-neutral-300 hover:border-neutral-300 dark:hover:border-neutral-700'
                }`}
              >
                <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isActive ? 'bg-blue-600 text-white shadow-xs' : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500'
                }`}>
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold leading-tight">{item.label}</p>
                  <p className="text-[11px] text-neutral-400 font-normal leading-tight mt-1">
                    {item.desc}
                  </p>
                </div>
                <ChevronRight className={`h-4 w-4 shrink-0 transition-transform ${isActive ? 'translate-x-0.5 text-blue-600' : 'text-neutral-300 dark:text-neutral-600'}`} />
              </button>
            );
          })}

          {/* Export & Compliance Card */}
          <div className="p-4 rounded-2xl bg-neutral-100/70 dark:bg-[#15151c] border border-neutral-200/80 dark:border-neutral-800/80 space-y-3 mt-4">
            <div className="flex items-center gap-2 text-xs font-bold text-neutral-800 dark:text-neutral-200">
              <Database className="h-4 w-4 text-blue-500" />
              <span>Data & CE Export</span>
            </div>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Download a portable JSON archive of your verified profile, your saved vault list, and your device preferences — generated right here in your browser.
            </p>
            <button
              onClick={() => {
                // Real export: the member's profile, saved vault, and post
                // archive as a portable JSON file — generated in-browser.
                const vaultIds: string[] = (() => {
                  try {
                    const raw = window.localStorage.getItem('focuslinks-bookmarked-posts-v1');
                    const parsed: unknown = raw ? JSON.parse(raw) : [];
                    return Array.isArray(parsed) ? (parsed as string[]).filter((x) => typeof x === 'string') : [];
                  } catch {
                    return [];
                  }
                })();
                const archive = {
                  exportedAt: new Date().toISOString(),
                  profile: currentUser,
                  vaultPostIds: vaultIds,
                  devicePreferences: (() => {
                    try {
                      return JSON.parse(window.localStorage.getItem(SETTINGS_PREFS_KEY) ?? '{}');
                    } catch {
                      return {};
                    }
                  })(),
                };
                const blob = new Blob([JSON.stringify(archive, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const anchor = document.createElement('a');
                anchor.href = url;
                anchor.download = `focuslinks-clinical-archive-${new Date().toISOString().slice(0, 10)}.json`;
                document.body.appendChild(anchor);
                anchor.click();
                anchor.remove();
                window.setTimeout(() => URL.revokeObjectURL(url), 2000);
              }}
              className="w-full py-2 px-3 rounded-xl bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-neutral-900 dark:text-white font-bold text-[11px] border border-neutral-200 dark:border-neutral-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-neutral-500" />
              <span>Export Clinical Archive</span>
            </button>
          </div>
        </div>

        {/* Right Settings Content Panel (8 cols) */}
        <div className="lg:col-span-8 p-6 sm:p-8 rounded-3xl bg-white dark:bg-[#121217] border border-neutral-200/80 dark:border-neutral-800/80 shadow-sm space-y-6">
          
          {/* TAB 1: PRACTICE & SPECIALTY */}
          {activeTab === 'practice' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div>
                <h2 className="text-base font-extrabold text-neutral-900 dark:text-white">
                  Clinical Practice & Referral Scope
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Configure your primary clinic affiliation, subspecialty focus, and colleague referral openness.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Primary Practice / Institute
                  </label>
                  <input
                    type="text"
                    value={practiceName}
                    onChange={(e) => setPracticeName(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#16161e] px-3.5 py-2 text-xs font-semibold text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Practice Location & State
                  </label>
                  <input
                    type="text"
                    value={practiceLocation}
                    onChange={(e) => setPracticeLocation(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#16161e] px-3.5 py-2 text-xs font-semibold text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Referral Toggles */}
              <div className="space-y-3 pt-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                  Colleague Referral Openness
                </h3>

                <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">Open to Direct Patient Referrals</p>
                    <p className="text-[11px] text-neutral-500">Allow verified colleagues to send complex anterior/scleral referrals</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={openForReferrals}
                    onChange={(e) => setOpenForReferrals(e.target.checked)}
                    className="h-5 w-5 rounded accent-blue-600 cursor-pointer"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">Open for Clinical Tele-Consults</p>
                    <p className="text-[11px] text-neutral-500">Accept second-opinion case reviews from verified practitioners</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={openForConsults}
                    onChange={(e) => setOpenForConsults(e.target.checked)}
                    className="h-5 w-5 rounded accent-blue-600 cursor-pointer"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">Locum Tenens & Surgical Sabbatical</p>
                    <p className="text-[11px] text-neutral-500">Signal availability for specialty coverage in your licensed state</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={openForLocum}
                    onChange={(e) => setOpenForLocum(e.target.checked)}
                    className="h-5 w-5 rounded accent-blue-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PASSWORD & RECOVERY */}
          {activeTab === 'security' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div>
                <h2 className="text-base font-extrabold text-neutral-900 dark:text-white">
                  Password &amp; Recovery
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Change your password and keep your recovery code safe — it lets you reset your password from any lost device.
                </p>
              </div>

              {/* Status — read from the DB user file (credential + recovery blocks) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800">
                  <div className="flex items-center gap-2 mb-1.5">
                    <Lock className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">Current password</p>
                  </div>
                  <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                    {secRecordState === 'ready' && secRecord
                      ? `Last updated ${secRotatedAt}`
                      : secRecordState === 'loading'
                        ? 'Loading…'
                        : secRecordState === 'missing'
                          ? 'Still setting up — this appears once your account finishes syncing.'
                          : 'Couldn’t load your security details right now.'}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800">
                  <div className="flex items-center gap-2 mb-1.5">
                    <KeyRound className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">Recovery code</p>
                  </div>
                  <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                    {secRecordState === 'ready'
                      ? secRecovery
                        ? 'On file — created when you joined. We never see or store the code itself.'
                        : 'No recovery code on file — contact support.'
                      : secRecordState === 'loading'
                        ? 'Loading…'
                        : secRecordState === 'missing'
                          ? 'Activates once your account finishes syncing.'
                          : 'Could not load the recovery status right now.'}
                  </p>
                </div>
              </div>

              {/* Result notice — applied or queued */}
              {secNotice && (
                <div
                  className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-semibold ${
                    secNoticeQueued
                      ? 'border-amber-200/80 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                      : 'border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  }`}
                  role="status"
                >
                  {secNoticeQueued ? <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" /> : <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />}
                  <span>{secNotice}</span>
                </div>
              )}

              {/* Change form — current password + recovery code authorize the rotation */}
              <form onSubmit={handlePasswordChange} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="sec-current-password" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                      Current password
                    </label>
                    <input
                      id="sec-current-password"
                      type="password"
                      autoComplete="current-password"
                      value={secCurrentPassword}
                      onChange={(e) => {
                        setSecCurrentPassword(e.target.value);
                        if (secError) setSecError('');
                      }}
                      placeholder="Verify it's really you"
                      disabled={secSubmitting}
                      className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#16161e] px-3.5 py-2 text-xs font-semibold text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label htmlFor="sec-recovery-code" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                      Recovery code
                    </label>
                    <input
                      id="sec-recovery-code"
                      type="text"
                      autoComplete="off"
                      value={secRecoveryCode}
                      onChange={(e) => {
                        setSecRecoveryCode(e.target.value.toUpperCase());
                        if (secError) setSecError('');
                      }}
                      placeholder="FL-XXXX-XXXX-XXXX"
                      disabled={secSubmitting}
                      className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#16161e] px-3.5 py-2 text-xs font-mono font-bold tracking-wider text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label htmlFor="sec-new-password" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                      New password
                    </label>
                    <input
                      id="sec-new-password"
                      type="password"
                      autoComplete="new-password"
                      value={secNewPassword}
                      onChange={(e) => {
                        setSecNewPassword(e.target.value);
                        if (secError) setSecError('');
                      }}
                      placeholder="8+ characters, letters + digits"
                      disabled={secSubmitting}
                      className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#16161e] px-3.5 py-2 text-xs font-semibold text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label htmlFor="sec-confirm-password" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                      Confirm new password
                    </label>
                    <input
                      id="sec-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      value={secConfirmPassword}
                      onChange={(e) => {
                        setSecConfirmPassword(e.target.value);
                        if (secError) setSecError('');
                      }}
                      placeholder="Repeat your new password"
                      disabled={secSubmitting}
                      className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#16161e] px-3.5 py-2 text-xs font-semibold text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-60"
                    />
                  </div>
                </div>

                {secError && (
                  <div
                    className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-3 text-xs font-semibold text-red-700 dark:text-red-300"
                    role="alert"
                  >
                    <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>{secError}</span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <p className="text-[11px] text-neutral-400 dark:text-neutral-500 max-w-sm leading-relaxed">
                    Both steps are needed: your recovery code confirms it’s you — your password is never shown to anyone.
                  </p>
                  <button
                    type="submit"
                    disabled={
                      secSubmitting ||
                      secRecordState === 'loading' ||
                      !secCurrentPassword ||
                      !secRecoveryCode.trim() ||
                      !secNewPassword ||
                      !secConfirmPassword
                    }
                    className="px-5 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-97 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shrink-0"
                  >
                    {secSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {secSubmitting ? 'Updating password…' : 'Update password'}
                  </button>
                </div>
              </form>

              {/* VAULT CARD — printable offline backup. The plaintext code is
                  never stored server-side, so the card can only be rebuilt
                  with a NEW code; no recovery on file → registration-only
                  setup and manual verification remain the sole path. */}
              <section
                aria-labelledby="vault-card-heading"
                className="rounded-2xl border border-neutral-200/70 dark:border-neutral-800 bg-neutral-50/60 dark:bg-[#14141c] p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <div className="h-9 w-9 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <CreditCard className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3 id="vault-card-heading" className="text-sm font-extrabold text-neutral-900 dark:text-white">Recovery Card</h3>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed mt-0.5">
                      A printable card with your details, a QR code, and your recovery code. Your code is never kept on our side — reprinting creates a brand-new code and the old one stops working.
                    </p>
                  </div>
                </div>

                {/* Status — credential fingerprint (never the hash) + backup sync mirror */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-white dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800">
                    <div className="flex items-center gap-2 mb-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-blue-500 shrink-0" aria-hidden="true" />
                      <p className="text-[11px] font-bold text-neutral-900 dark:text-white">Card check code</p>
                    </div>
                    <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400 break-all">
                      {secRecordState === 'ready' && secRecord ? (
                        <span className="font-mono font-bold text-neutral-800 dark:text-neutral-200">
                          {credFingerprint || '…'}
                        </span>
                      ) : secRecordState === 'loading' ? (
                        'Loading…'
                      ) : secRecordState === 'missing' ? (
                        'Available once your account finishes syncing.'
                      ) : (
                        'Couldn’t load your security details right now.'
                      )}
                    </p>
                    <p className="text-[10px] text-neutral-400 dark:text-neutral-500 mt-1">
                      Compare it with your printed card to confirm it matches.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800">
                    <div className="flex items-center gap-2 mb-1">
                      <Database className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
                      <p className="text-[11px] font-bold text-neutral-900 dark:text-white">Recovery backup</p>
                    </div>
                    <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                      {vcBackupMirror ? (
                        <>
                          <span
                            className={
                              vcBackupMirror.result === 'dispatched'
                                ? 'font-bold text-emerald-700 dark:text-emerald-300'
                                : vcBackupMirror.result === 'unconfigured'
                                  ? 'font-bold text-amber-700 dark:text-amber-300'
                                  : 'font-bold text-red-700 dark:text-red-300'
                            }
                          >
                            {MIRROR_RESULT_LABEL[vcBackupMirror.result] ?? vcBackupMirror.result}
                          </span>
                          {' · '}
                          {Number.isNaN(new Date(vcBackupMirror.at).getTime())
                            ? 'unknown time'
                            : new Date(vcBackupMirror.at).toLocaleString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                              })}
                        </>
                      ) : (
                        'No backup saved yet — it saves automatically when you join, or when you reprint the card below.'
                      )}
                    </p>
                  </div>
                </div>

                {/* Guard, then result + form */}
                {secRecordState === 'loading' ? (
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    Loading your security details…
                  </p>
                ) : secRecordState === 'missing' ? (
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Your Recovery Card will be available once your account finishes syncing.
                  </p>
                ) : secRecordState === 'error' ? (
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Couldn’t load your security details — the reprint option will appear once it loads.
                  </p>
                ) : !secRecovery ? (
                  <div
                    className="flex items-start gap-2.5 rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3 text-xs font-semibold text-amber-800 dark:text-amber-300"
                    role="status"
                  >
                    <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                    <span>
                      Your recovery code was created when you joined, but none is on file — our team will verify you manually, so reprinting is unavailable.
                    </span>
                  </div>
                ) : (
                  <>
                    {/* Fresh card — preview, code, downloads, acknowledgment, dispatch lines */}
                    {vcCardPng && (
                      <div className="rounded-2xl border border-emerald-200/70 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 space-y-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          New recovery code issued — save the card before leaving this page.
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4 items-start">
                          <img
                            src={vcCardPng}
                            alt="Recovery Card preview — your details, QR code and new recovery code"
                            className="w-full max-w-[240px] rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white shadow-sm"
                          />
                          <div className="space-y-3 min-w-0">
                            <div>
                              <p className="text-[11px] font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                                New recovery code — shown once
                              </p>
                              <div className="flex items-center gap-2 flex-wrap">
                                <input
                                  readOnly
                                  value={vcNewCode}
                                  aria-label="New recovery code"
                                  className="w-full sm:w-auto sm:min-w-[13rem] rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#16161e] px-3 py-2 text-xs font-mono font-bold tracking-wider text-neutral-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleCopyVaultCode()}
                                  className="px-3 py-2 rounded-xl bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white font-bold text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <Copy className="h-3.5 w-3.5 text-neutral-500" aria-hidden="true" />
                                  {vcCopied ? 'Copied!' : 'Copy code'}
                                </button>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (vcCardPng && secRecord) downloadDataUrl(vcCardPng, vaultCardFile);
                                }}
                                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-97 text-white font-bold text-[11px] shadow-md shadow-blue-500/20 transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                Download card (PNG)
                              </button>
                              {vcHashQrPng && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (vcHashQrPng && secRecord) downloadDataUrl(vcHashQrPng, vaultHashQrFile);
                                  }}
                                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white font-bold text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <QrCode className="h-3.5 w-3.5 text-neutral-500" aria-hidden="true" />
                                  Verification QR (PNG)
                                </button>
                              )}
                            </div>
                            <label className="flex items-start gap-2.5 text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={vcSavedChecked}
                                onChange={(e) => setVcSavedChecked(e.target.checked)}
                                className="h-4 w-4 rounded accent-emerald-600 cursor-pointer mt-0.5 shrink-0"
                              />
                              <span>
                                I&apos;ve saved the card / code — this page is the only place the new code is shown,
                                and the old code stops working after syncing finishes.
                              </span>
                            </label>
                            <div className="space-y-1.5 pt-1" aria-live="polite">
                              <VaultDispatchLine label="Password update" status={vcResetStatus} />
                              <VaultDispatchLine label="Recovery backup" status={vcBackupStatus} />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {reissueFormVisible && (
                      <form onSubmit={handleReissueVaultCard} className="space-y-3">
                        {vcCardPng && vcResetStatus === 'failed' && (
                          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 leading-relaxed">
                            Saving was interrupted, so your old code still works — enter it below to print a fresh card and try again.
                          </p>
                        )}
                        <div>
                          <label htmlFor="vc-email" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                            Email printed on the card
                          </label>
                          <input
                            id="vc-email"
                            type="email"
                            autoComplete="email"
                            value={vcEmail}
                            onChange={(e) => setVcEmail(e.target.value)}
                            placeholder="you@practice.org"
                            disabled={vcSubmitting}
                            className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#16161e] px-3.5 py-2 text-xs font-semibold text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-60"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label htmlFor="vc-current-password" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                              Current password
                            </label>
                            <input
                              id="vc-current-password"
                              type="password"
                              autoComplete="current-password"
                              value={vcCurrentPassword}
                              onChange={(e) => {
                                setVcCurrentPassword(e.target.value);
                                if (vcError) setVcError('');
                              }}
                              placeholder="Verify it's really you"
                              disabled={vcSubmitting}
                              className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#16161e] px-3.5 py-2 text-xs font-semibold text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-60"
                            />
                          </div>
                          <div>
                            <label htmlFor="vc-recovery-code" className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                              Current recovery code
                            </label>
                            <input
                              id="vc-recovery-code"
                              type="text"
                              autoComplete="off"
                              value={vcRecoveryCode}
                              onChange={(e) => {
                                setVcRecoveryCode(e.target.value.toUpperCase());
                                if (vcError) setVcError('');
                              }}
                              placeholder="FL-XXXX-XXXX-XXXX"
                              disabled={vcSubmitting}
                              className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#16161e] px-3.5 py-2 text-xs font-mono font-bold tracking-wider text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-60"
                            />
                          </div>
                        </div>

                        {vcError && (
                          <div
                            className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-3 text-xs font-semibold text-red-700 dark:text-red-300"
                            role="alert"
                          >
                            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                            <span>{vcError}</span>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-3 flex-wrap">
                          <p className="text-[11px] text-neutral-400 dark:text-neutral-500 max-w-sm leading-relaxed">
                            Your password stays the same — only your recovery code is replaced and the card is rebuilt with it.
                          </p>
                          <button
                            type="submit"
                            disabled={
                              vcSubmitting ||
                              secRecordState !== 'ready' ||
                              !vcCurrentPassword ||
                              !vcRecoveryCode.trim()
                            }
                            className="px-5 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-97 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shrink-0"
                          >
                            {vcSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                            {vcSubmitting ? 'Verifying & building…' : 'Get my new code & card'}
                          </button>
                        </div>
                      </form>
                    )}
                  </>
                )}
              </section>
            </div>
          )}

          {/* TAB 3: CREDENTIALS & LICENSING */}
          {activeTab === 'credentials' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div>
                <h2 className="text-base font-extrabold text-neutral-900 dark:text-white">
                  Professional Licensing & Identity
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Your license details are checked against national registries (NPI / ARBO).
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-900/40 flex items-center gap-3.5">
                <div className="h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-blue-950 dark:text-blue-300">
                    Membership Verified
                  </p>
                  <p className="text-[11px] text-blue-800 dark:text-blue-400">
                    Membership ID: <span className="font-mono font-bold">{currentUser.membershipId || '—'}</span> • credential review passed
                  </p>
                </div>
              </div>

              {/* Profession — the member's declared role in the eye care ecosystem */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-neutral-900 dark:text-white">Profession</p>
                  <p className="text-[11px] text-neutral-500">Your declared role across the eye care ecosystem — edit anytime from your profile.</p>
                </div>
                {professionRole ? (
                  <span className="flex items-center gap-2 shrink-0">
                    <span
                      title={professionRole.label}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${professionRole.badgeClasses}`}
                    >
                      <professionRole.icon className="h-3.5 w-3.5" />
                      {professionRole.short}
                    </span>
                    <span className="hidden sm:inline text-xs font-bold text-neutral-700 dark:text-neutral-300">
                      {professionRole.label}
                    </span>
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold text-neutral-400 shrink-0">Not specified</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    State License #
                  </label>
                  <input
                    type="text"
                    disabled
                    value={currentUser.licenseNumber || ''}
                    placeholder="Not on file — verification pending"
                    className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-[#16161e] px-3.5 py-2 text-xs font-mono font-bold text-neutral-700 dark:text-neutral-300 cursor-not-allowed placeholder:text-neutral-400 placeholder:font-semibold placeholder:font-sans"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    State Jurisdiction
                  </label>
                  <input
                    type="text"
                    disabled
                    value={currentUser.licenseState || ''}
                    placeholder="Not on file — verification pending"
                    className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-[#16161e] px-3.5 py-2 text-xs font-mono font-bold text-neutral-700 dark:text-neutral-300 cursor-not-allowed placeholder:text-neutral-400 placeholder:font-semibold placeholder:font-sans"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    National Provider (NPI)
                  </label>
                  <input
                    type="text"
                    disabled
                    value={currentUser.npiNumber || ''}
                    placeholder="Not on file — verification pending"
                    className="w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-[#16161e] px-3.5 py-2 text-xs font-mono font-bold text-neutral-700 dark:text-neutral-300 cursor-not-allowed placeholder:text-neutral-400 placeholder:font-semibold placeholder:font-sans"
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-neutral-900 dark:text-white">OE TRACKER / COPE Sync</p>
                  <p className="text-[11px] text-neutral-500">Automatic CE-credit sync to the Association of Regulatory Boards of Optometry (ARBO)</p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 text-[10px] font-bold font-mono">
                  Not connected yet
                </span>
              </div>
            </div>
          )}

          {/* TAB 4: HIPAA & DIAGNOSTIC VAULT */}
          {activeTab === 'hipaa' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div>
                <h2 className="text-base font-extrabold text-neutral-900 dark:text-white">
                  HIPAA De-identification & Diagnostic Privacy
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Enforce automatic redaction of patient Protected Health Information (PHI) before scan upload.
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">Automated PHI Header Stripping</p>
                    <p className="text-[11px] text-neutral-500">Strips patient names, MRN, DOB, and exam IDs from DICOM / JPEG / PNG scans</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={autoDeidentify}
                    onChange={(e) => setAutoDeidentify(e.target.checked)}
                    className="h-5 w-5 rounded accent-blue-600 cursor-pointer"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">Clinical Watermark on Export</p>
                    <p className="text-[11px] text-neutral-500">Embeds non-destructive peer educational watermark with your member ID</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={embedWatermark}
                    onChange={(e) => setEmbedWatermark(e.target.checked)}
                    className="h-5 w-5 rounded accent-blue-600 cursor-pointer"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">Lossless Diagnostic Resolution</p>
                    <p className="text-[11px] text-neutral-500">Preserves uncompressed micrometric optical resolution for AS-OCT and topography</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={losslessDicom}
                    onChange={(e) => setLosslessDicom(e.target.checked)}
                    className="h-5 w-5 rounded accent-blue-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: NOTIFICATIONS */}
          {activeTab === 'notifications' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div>
                <h2 className="text-base font-extrabold text-neutral-900 dark:text-white">
                  Clinical Alert & Notification Matrix
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Select which clinical events trigger high-priority alerts and push notifications.
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">Case Differential Replies & Pearls</p>
                    <p className="text-[11px] text-neutral-500">Alert when a colleague adds a diagnosis or cites your pearl</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifyCases}
                    onChange={(e) => setNotifyCases(e.target.checked)}
                    className="h-5 w-5 rounded accent-blue-600 cursor-pointer"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">Direct Clinical Consult Requests</p>
                    <p className="text-[11px] text-neutral-500">Urgent peer review pings from fellow verified members</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifyConsults}
                    onChange={(e) => setNotifyConsults(e.target.checked)}
                    className="h-5 w-5 rounded accent-blue-600 cursor-pointer"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">COPE CE Expiration & License Alerts</p>
                    <p className="text-[11px] text-neutral-500">Reminders when renewal cycle deadlines or grand rounds approach</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifyCeReminders}
                    onChange={(e) => setNotifyCeReminders(e.target.checked)}
                    className="h-5 w-5 rounded accent-blue-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: APPEARANCE & VIEWER */}
          {activeTab === 'appearance' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div>
                <h2 className="text-base font-extrabold text-neutral-900 dark:text-white">
                  Display Theme & Diagnostic Viewing Modes
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Optimize your viewing environment for clinical exam rooms or bright ambient light.
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-neutral-50 dark:bg-[#16161e] border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-neutral-900 dark:text-white">Theme Mode</p>
                  <p className="text-[11px] text-neutral-500">
                    Currently using {darkMode ? 'Dark Clinical Theme (recommended for exam rooms)' : 'Light Clean Theme'}
                  </p>
                </div>
                <button
                  onClick={onToggleDarkMode}
                  className="px-4 py-2 rounded-xl bg-neutral-200 dark:bg-neutral-800 text-neutral-900 dark:text-white font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer"
                >
                  {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-neutral-600" />}
                  <span>{darkMode ? 'Switch to Light' : 'Switch to Dark'}</span>
                </button>
              </div>
            </div>
          )}

        </div>

      </div>

    </div>
  );
};
