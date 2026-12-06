import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X, Check, ShieldCheck, Briefcase, Award, Sparkles, Building2, MapPin, User, Stethoscope,
  ChevronDown, Plus, Trash2, BookOpen, FileText, GraduationCap, Monitor,
} from 'lucide-react';
import { DoctorProfile } from '../types';
import type {
  ExperienceItem, EducationItem, CertificationItem, PublicationItem, DiagnosticTechItem, SpecialtyEndorsement,
} from '../types';
import { DoctorAvatar } from './common/DoctorAvatar';
import { ECOSYSTEM_ROLES, ROLE_MAP } from '../data/ecosystem';
import type { EcosystemRoleId } from '../data/ecosystem';

/* ------------------------------------------------------------------
   Constants & small helpers
   ------------------------------------------------------------------ */

const SPECIALTY_CATEGORIES: SpecialtyEndorsement['category'][] = [
  'Anterior Segment',
  'Posterior Segment',
  'Specialty Lenses',
  'Pediatrics & Myopia',
  'Technology & Surgery',
  'Low Vision & Rehab',
  'Practice & Leadership',
  'Primary Care',
];

const PROFICIENCY_LEVELS: DiagnosticTechItem['proficiency'][] = [
  'Master / Clinical Expert',
  'Advanced Daily Operator',
  'Certified',
];

const INPUT_CLS =
  'w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500';

const SMALL_INPUT_CLS =
  'w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 focus:border-blue-500 focus:outline-none';

/** Prefer crypto.randomUUID(), with a last-resort fallback for non-secure contexts. */
const newId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

/** Trim; empty becomes undefined (for optional string fields). */
const trimOrUndefined = (v?: string): string | undefined => {
  const t = (v ?? '').trim();
  return t ? t : undefined;
};

/** Validation rule: URLs must start with https:// — normalize on save. */
const normalizeUrl = (v?: string): string | undefined => {
  const t = (v ?? '').trim();
  if (!t) return undefined;
  if (/^https:\/\//i.test(t)) return t;
  if (/^http:\/\//i.test(t)) return `https://${t.slice(7)}`;
  // Non-web schemes (data:, blob:, mailto:) must not get a fake https://
  // prefix — that would corrupt the value into "https://data:…".
  if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return undefined;
  // DB-hosted media refs ('media/…') and root-relative paths ('/…') are
  // app-resolved by resolveMedia — never prefix them with a scheme.
  if (/^media\//i.test(t) || t.startsWith('/')) return t;
  return `https://${t}`;
};

const normalizeUrlString = (v?: string): string => normalizeUrl(v) ?? '';

/** Years stay numeric-ish strings: strip everything but digits, cap at 4. */
const normalizeYear = (v?: string): string => (v ?? '').trim().replace(/\D/g, '').slice(0, 4);

/** Comma-separated text → trimmed string[] (used for technologiesUsed). */
const splitList = (v?: string): string[] =>
  (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const sanitizeYearsUsing = (n: number): number =>
  Number.isFinite(n) && n > 0 ? Math.round(n) : 0;

/**
 * Final pass before save: trim every edited string, enforce https:// on URL
 * fields, keep years numeric-ish, and convert the technologies draft text
 * back into string[]. Untouched pass-through fields (recommendations,
 * featuredPostsIds, counters, endorsement peer data, ...) ride along via ...f.
 */
/** Builds the trimmed, URL-normalized full profile from a draft. Exported for the immersive editor. */
export const buildCleanProfile = (f: DoctorProfile, techDrafts: Record<string, string>): DoctorProfile => ({
  ...f,
  name: f.name.trim(),
  credentials: f.credentials.trim(),
  headline: f.headline.trim(),
  currentRole: f.currentRole.trim(),
  clinicName: f.clinicName.trim(),
  location: f.location.trim(),
  avatar: normalizeUrlString(f.avatar),
  bannerImage: normalizeUrlString(f.bannerImage),
  licenseState: f.licenseState.trim(),
  licenseNumber: f.licenseNumber.trim(),
  npiNumber: f.npiNumber.trim(),
  about: f.about.trim(),
  experiences: f.experiences.map((x) => ({
    ...x,
    title: x.title.trim(),
    clinic: x.clinic.trim(),
    location: x.location.trim(),
    startDate: x.startDate.trim(),
    endDate: x.endDate.trim(),
    description: x.description.trim(),
    technologiesUsed: splitList(techDrafts[x.id] ?? x.technologiesUsed.join(', ')),
    caseVolume: trimOrUndefined(x.caseVolume),
  })),
  education: f.education.map((x) => ({
    ...x,
    institution: x.institution.trim(),
    degree: x.degree.trim(),
    fieldOfStudy: x.fieldOfStudy.trim(),
    startYear: normalizeYear(x.startYear),
    endYear: normalizeYear(x.endYear),
    honors: trimOrUndefined(x.honors),
  })),
  certifications: f.certifications.map((x) => ({
    ...x,
    name: x.name.trim(),
    issuingOrganization: x.issuingOrganization.trim(),
    issueDate: x.issueDate.trim(),
    credentialId: x.credentialId.trim(),
    badge: trimOrUndefined(x.badge),
  })),
  publications: f.publications.map((x) => ({
    ...x,
    title: x.title.trim(),
    journal: x.journal.trim(),
    publicationDate: x.publicationDate.trim(),
    authors: x.authors.trim(),
    abstractSnippet: x.abstractSnippet.trim(),
    doi: normalizeUrl(x.doi),
    link: normalizeUrl(x.link),
  })),
  diagnosticTechnologies: f.diagnosticTechnologies.map((t) => ({
    ...t,
    name: t.name.trim(),
    category: t.category.trim(),
    yearsUsing: sanitizeYearsUsing(t.yearsUsing),
  })),
  clinicalSpecialties: f.clinicalSpecialties.map((s) => ({
    ...s,
    name: s.name.trim(),
  })),
});

/* ------------------------------------------------------------------
   Small reusable field components (module-level so input focus is
   preserved across renders)
   ------------------------------------------------------------------ */

const FieldLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">{children}</label>
);

const TextField: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: 'text' | 'url' | 'number';
  inputMode?: 'numeric' | 'text';
  min?: number;
  className?: string;
}> = ({ label, value, onChange, placeholder, type = 'text', inputMode, min, className = '' }) => (
  <div className={className}>
    <FieldLabel>{label}</FieldLabel>
    <input
      type={type}
      value={value}
      min={min}
      inputMode={inputMode}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={INPUT_CLS}
    />
  </div>
);

const TextAreaField: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}> = ({ label, value, onChange, rows = 3, placeholder }) => (
  <div>
    <FieldLabel>{label}</FieldLabel>
    <textarea
      rows={rows}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 resize-none"
    />
  </div>
);

const SelectField: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}> = ({ label, value, onChange, options }) => (
  <div>
    <FieldLabel>{label}</FieldLabel>
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full appearance-none rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 pr-9 text-sm text-neutral-900 dark:text-neutral-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400 pointer-events-none" />
    </div>
  </div>
);

const Section: React.FC<{
  title: string;
  icon: React.ReactNode;
  accentCls: string;
  open: boolean;
  onToggle: () => void;
  first?: boolean;
  children: React.ReactNode;
}> = ({ title, icon, accentCls, open, onToggle, first = false, children }) => (
  <div className={first ? '' : 'pt-4 border-t border-neutral-200 dark:border-neutral-800'}>
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="w-full flex items-center justify-between gap-2 rounded-lg px-1 py-0.5 -mx-1 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition-colors cursor-pointer"
    >
      <span className={`text-xs font-bold uppercase tracking-wider ${accentCls} flex items-center gap-1.5`}>
        {icon} {title}
      </span>
      <ChevronDown
        className={`h-4 w-4 shrink-0 text-neutral-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
      />
    </button>
    {open && <div className="mt-4 space-y-4">{children}</div>}
  </div>
);

const SubHeader: React.FC<{ icon: React.ReactNode; children: React.ReactNode }> = ({ icon, children }) => (
  <h4 className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
    {icon} {children}
  </h4>
);

const ItemCard: React.FC<{
  label: string;
  index: number;
  meta?: string;
  onRemove: () => void;
  children: React.ReactNode;
}> = ({ label, index, meta, onRemove, children }) => (
  <div className="rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50/60 dark:bg-neutral-900/40 p-3 space-y-3">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
        {label} {index + 1}
        {meta && (
          <span className="ml-2 normal-case font-semibold text-neutral-400 dark:text-neutral-500">· {meta}</span>
        )}
      </span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
        title={`Remove this ${label.toLowerCase()}`}
        className="rounded-md p-1.5 text-neutral-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
    {children}
  </div>
);

const AddItemButton: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-600 px-3 py-2 text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:border-blue-400 transition-colors cursor-pointer"
  >
    <Plus className="h-3.5 w-3.5" /> {label}
  </button>
);

const ClearUrlButton: React.FC<{ disabled?: boolean; onClick: () => void; title: string }> = ({
  disabled = false,
  onClick,
  title,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    title={title}
    className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
  >
    Clear
  </button>
);

/* ------------------------------------------------------------------
   EditProfileModal
   ------------------------------------------------------------------ */

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: DoctorProfile;
  onSave: (updatedProfile: DoctorProfile) => void;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  isOpen,
  onClose,
  profile,
  onSave,
}) => {
  const [formData, setFormData] = useState<DoctorProfile>(profile);
  // Draft text (pre-split) for each experience's technologiesUsed — a
  // record keyed by experience id, so comma typing is never round-tripped
  // through the string[] storage on every keystroke.
  const [techTexts, setTechTexts] = useState<Record<string, string>>({});
  // Collapsible section groups (identity open by default).
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({ identity: true });

  // Re-sync the form whenever the modal opens or the underlying profile
  // changes — otherwise a stale first-render snapshot is edited & saved.
  useEffect(() => {
    if (isOpen) {
      setFormData(profile);
      const drafts: Record<string, string> = {};
      profile.experiences.forEach((x) => {
        drafts[x.id] = x.technologiesUsed.join(', ');
      });
      setTechTexts(drafts);
    }
  }, [isOpen, profile]);

  // Selected ecosystem role (optional — falls back to "Not specified")
  const selectedRole = formData.profession ? ROLE_MAP[formData.profession] : undefined;

  const toggleSection = (id: string) => setOpenSections({ ...openSections, [id]: !openSections[id] });

  /* ---- list mutation helpers ---- */

  const addExperience = () =>
    setFormData({
      ...formData,
      experiences: [
        ...formData.experiences,
        {
          id: newId(),
          title: '',
          clinic: '',
          location: '',
          startDate: '',
          endDate: '',
          isCurrent: false,
          description: '',
          technologiesUsed: [],
        },
      ],
    });

  const updateExperience = (id: string, patch: Partial<ExperienceItem>) =>
    setFormData({
      ...formData,
      experiences: formData.experiences.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    });

  const removeExperience = (id: string) =>
    setFormData({ ...formData, experiences: formData.experiences.filter((x) => x.id !== id) });

  const addEducation = () =>
    setFormData({
      ...formData,
      education: [
        ...formData.education,
        { id: newId(), institution: '', degree: '', fieldOfStudy: '', startYear: '', endYear: '' },
      ],
    });

  const updateEducation = (id: string, patch: Partial<EducationItem>) =>
    setFormData({
      ...formData,
      education: formData.education.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    });

  const removeEducation = (id: string) =>
    setFormData({ ...formData, education: formData.education.filter((x) => x.id !== id) });

  const addCertification = () =>
    setFormData({
      ...formData,
      certifications: [
        ...formData.certifications,
        { id: newId(), name: '', issuingOrganization: '', issueDate: '', credentialId: '' },
      ],
    });

  const updateCertification = (id: string, patch: Partial<CertificationItem>) =>
    setFormData({
      ...formData,
      certifications: formData.certifications.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    });

  const removeCertification = (id: string) =>
    setFormData({ ...formData, certifications: formData.certifications.filter((x) => x.id !== id) });

  const addPublication = () =>
    setFormData({
      ...formData,
      publications: [
        ...formData.publications,
        { id: newId(), title: '', journal: '', publicationDate: '', authors: '', abstractSnippet: '' },
      ],
    });

  const updatePublication = (id: string, patch: Partial<PublicationItem>) =>
    setFormData({
      ...formData,
      publications: formData.publications.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    });

  const removePublication = (id: string) =>
    setFormData({ ...formData, publications: formData.publications.filter((x) => x.id !== id) });

  // DiagnosticTechItem has no id field — index-based updates.
  const addTech = () =>
    setFormData({
      ...formData,
      diagnosticTechnologies: [
        ...formData.diagnosticTechnologies,
        { name: '', category: '', proficiency: 'Certified', yearsUsing: 1 },
      ],
    });

  const updateTech = (index: number, patch: Partial<DiagnosticTechItem>) =>
    setFormData({
      ...formData,
      diagnosticTechnologies: formData.diagnosticTechnologies.map((t, i) =>
        i === index ? { ...t, ...patch } : t
      ),
    });

  const removeTech = (index: number) =>
    setFormData({
      ...formData,
      diagnosticTechnologies: formData.diagnosticTechnologies.filter((_, i) => i !== index),
    });

  // Peer data (endorsementsCount / endorsers / userEndorsed) is created with
  // neutral defaults and then passed through untouched — never editable here.
  const addSpecialty = () =>
    setFormData({
      ...formData,
      clinicalSpecialties: [
        ...formData.clinicalSpecialties,
        { id: newId(), name: '', category: 'Primary Care', endorsementsCount: 0, endorsers: [] },
      ],
    });

  const updateSpecialty = (id: string, patch: Partial<SpecialtyEndorsement>) =>
    setFormData({
      ...formData,
      clinicalSpecialties: formData.clinicalSpecialties.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });

  const removeSpecialty = (id: string) =>
    setFormData({
      ...formData,
      clinicalSpecialties: formData.clinicalSpecialties.filter((s) => s.id !== id),
    });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(buildCleanProfile(formData, techTexts));
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#18181b] border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 px-6 py-4 bg-neutral-50/70 dark:bg-[#141416]">
            <div>
              <h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                <Briefcase className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                Edit Professional Profile
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Update your identity, practice, background, publications, and licensure details
              </p>
            </div>
            <button
              onClick={onClose}
              className="rounded-full p-2 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-700 dark:hover:text-neutral-200"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Form Content */}
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* ---------------- Identity ---------------- */}
            <Section
              title="Identity"
              icon={<User className="h-4 w-4" />}
              accentCls="text-blue-600 dark:text-blue-400"
              open={!!openSections.identity}
              onToggle={() => toggleSection('identity')}
              first
            >
              {/* Profile avatar: custom URL + live preview */}
              <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50/60 dark:bg-neutral-900/50 flex flex-col sm:flex-row items-center gap-4">
                <div className="flex flex-col items-center">
                  <DoctorAvatar
                    src={formData.avatar}
                    alt={formData.name}
                    className="h-18 w-18 rounded-full border-2 border-blue-500 shadow-md"
                    verified={formData.verified}
                    badgeSize="md"
                    profession={formData.profession}
                  />
                  <span className="text-[10px] text-neutral-500 mt-1">Live Avatar</span>
                </div>
                <div className="flex-1 w-full min-w-0 space-y-2">
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                    Profile Photo URL
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={formData.avatar || ''}
                      onChange={(e) => setFormData({ ...formData, avatar: e.target.value })}
                      className={`${SMALL_INPUT_CLS} flex-1 min-w-0`}
                      placeholder="Paste an https:// image URL..."
                    />
                    <ClearUrlButton
                      title="Clear avatar (falls back to your initials)"
                      disabled={!formData.avatar}
                      onClick={() => setFormData({ ...formData, avatar: '' })}
                    />
                  </div>
                  <p className="text-[11px] text-neutral-400 dark:text-neutral-500">
                    Leave empty to use your initials avatar.
                  </p>
                </div>
              </div>

              {/* Profile banner image */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                  Profile Banner Image URL
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={formData.bannerImage || ''}
                    onChange={(e) => setFormData({ ...formData, bannerImage: e.target.value })}
                    className={`${SMALL_INPUT_CLS} flex-1 min-w-0`}
                    placeholder="Paste an https:// image URL for your profile banner..."
                  />
                  <ClearUrlButton
                    title="Clear banner image"
                    disabled={!formData.bannerImage}
                    onClick={() => setFormData({ ...formData, bannerImage: '' })}
                  />
                </div>
                <p className="text-[11px] text-neutral-400 dark:text-neutral-500 mt-1">
                  Shown behind your name and credentials on your profile page.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">Full Name & Title</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    placeholder="e.g. Dr. A. Raman, OD"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">Credentials / Fellowships</label>
                  <input
                    type="text"
                    value={formData.credentials}
                    onChange={(e) => setFormData({ ...formData, credentials: e.target.value })}
                    className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    placeholder="e.g. OD, FAAO, FSLS, Diplomate"
                    required
                  />
                </div>
              </div>

              {/* Profession — declares WHO the member is in the eye care ecosystem */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="profession-select" className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                    Profession
                  </label>
                  {selectedRole && (
                    <span
                      title={selectedRole.label}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${selectedRole.badgeClasses}`}
                    >
                      <selectedRole.icon className="h-3 w-3" />
                      {selectedRole.short}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <select
                    id="profession-select"
                    value={formData.profession ?? ''}
                    onChange={(e) => {
                      const value = e.target.value as EcosystemRoleId | '';
                      setFormData({ ...formData, profession: value || undefined });
                    }}
                    className="w-full appearance-none rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 pr-9 text-sm text-neutral-900 dark:text-neutral-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="">Not specified</option>
                    {ECOSYSTEM_ROLES.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.label} ({role.short})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400 pointer-events-none" />
                </div>
                <p className="text-[11px] text-neutral-400 dark:text-neutral-500 mt-1">
                  Your role across the eye care ecosystem — all 12 professions are welcome.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                  Professional Practice Headline
                </label>
                <textarea
                  rows={2}
                  value={formData.headline}
                  onChange={(e) => setFormData({ ...formData, headline: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 resize-none"
                  placeholder="Summarize your clinical focus, faculty appointments, and subspecialties..."
                />
              </div>
            </Section>

            {/* ---------------- Practice ---------------- */}
            <Section
              title="Practice"
              icon={<Building2 className="h-4 w-4" />}
              accentCls="text-blue-600 dark:text-blue-400"
              open={!!openSections.practice}
              onToggle={() => toggleSection('practice')}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">Current Clinical Role</label>
                  <input
                    type="text"
                    value={formData.currentRole}
                    onChange={(e) => setFormData({ ...formData, currentRole: e.target.value })}
                    className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">Clinic / Hospital / Academic Center</label>
                  <input
                    type="text"
                    value={formData.clinicName}
                    onChange={(e) => setFormData({ ...formData, clinicName: e.target.value })}
                    className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">Location</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] pl-9 pr-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>
            </Section>

            {/* ---------------- Credentials & Licensure ---------------- */}
            <Section
              title="Credentials & Licensure"
              icon={<ShieldCheck className="h-4 w-4" />}
              accentCls="text-emerald-600 dark:text-emerald-400"
              open={!!openSections.licensure}
              onToggle={() => toggleSection('licensure')}
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">State Board</label>
                  <input
                    type="text"
                    value={formData.licenseState}
                    onChange={(e) => setFormData({ ...formData, licenseState: e.target.value })}
                    className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">License #</label>
                  <input
                    type="text"
                    value={formData.licenseNumber}
                    onChange={(e) => setFormData({ ...formData, licenseNumber: e.target.value })}
                    className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">National Provider Identifier (NPI)</label>
                  <input
                    type="text"
                    value={formData.npiNumber}
                    onChange={(e) => setFormData({ ...formData, npiNumber: e.target.value })}
                    className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 font-mono"
                  />
                </div>
              </div>
            </Section>

            {/* ---------------- Open To ---------------- */}
            <Section
              title="Open To"
              icon={<Sparkles className="h-4 w-4" />}
              accentCls="text-purple-600 dark:text-purple-400"
              open={!!openSections.openTo}
              onToggle={() => toggleSection('openTo')}
            >
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700/80 cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                  <input
                    type="checkbox"
                    checked={formData.openTo.referrals}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        openTo: { ...formData.openTo, referrals: e.target.checked },
                      })
                    }
                    className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                  />
                  <span className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
                    Patient Referrals & Co-Management
                  </span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700/80 cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                  <input
                    type="checkbox"
                    checked={formData.openTo.consulting}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        openTo: { ...formData.openTo, consulting: e.target.checked },
                      })
                    }
                    className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                  />
                  <span className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
                    Peer Consultations & Scleral Review
                  </span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700/80 cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                  <input
                    type="checkbox"
                    checked={formData.openTo.clinicalTrials}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        openTo: { ...formData.openTo, clinicalTrials: e.target.checked },
                      })
                    }
                    className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                  />
                  <span className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
                    Clinical Research & Investigator
                  </span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700/80 cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                  <input
                    type="checkbox"
                    checked={formData.openTo.locumTenens}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        openTo: { ...formData.openTo, locumTenens: e.target.checked },
                      })
                    }
                    className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                  />
                  <span className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
                    Locum Tenens / Surgical Coverage
                  </span>
                </label>
              </div>
            </Section>

            {/* ---------------- Background ---------------- */}
            <Section
              title="Background"
              icon={<Briefcase className="h-4 w-4" />}
              accentCls="text-amber-600 dark:text-amber-400"
              open={!!openSections.background}
              onToggle={() => toggleSection('background')}
            >
              {/* Experience list editor */}
              <div className="space-y-3">
                <SubHeader icon={<Briefcase className="h-3.5 w-3.5" />}>Experience</SubHeader>
                {formData.experiences.length === 0 && (
                  <p className="text-xs text-neutral-400 dark:text-neutral-500 italic">
                    No experience entries yet — add your first role.
                  </p>
                )}
                {formData.experiences.map((exp, idx) => (
                  <ItemCard
                    key={exp.id}
                    label="Experience"
                    index={idx}
                    onRemove={() => removeExperience(exp.id)}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <TextField
                        label="Title"
                        value={exp.title}
                        onChange={(v) => updateExperience(exp.id, { title: v })}
                        placeholder="e.g. Attending Optometrist, Cornea & Sclerals"
                      />
                      <TextField
                        label="Clinic / Institution"
                        value={exp.clinic}
                        onChange={(v) => updateExperience(exp.id, { clinic: v })}
                        placeholder="e.g. Park Ridge Eye Center"
                      />
                      <TextField
                        label="Location"
                        value={exp.location}
                        onChange={(v) => updateExperience(exp.id, { location: v })}
                        placeholder="e.g. Chicago, IL"
                      />
                      <TextField
                        label="Start Date"
                        value={exp.startDate}
                        onChange={(v) => updateExperience(exp.id, { startDate: v })}
                        placeholder="e.g. Mar 2019"
                      />
                      <TextField
                        label="End Date"
                        value={exp.endDate}
                        onChange={(v) => updateExperience(exp.id, { endDate: v })}
                        placeholder={exp.isCurrent ? 'Present' : 'e.g. Jun 2022'}
                      />
                      <TextField
                        label="Case Volume (optional)"
                        value={exp.caseVolume ?? ''}
                        onChange={(v) => updateExperience(exp.id, { caseVolume: v })}
                        placeholder="e.g. 1,200+ scleral fits / year"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exp.isCurrent}
                        onChange={(e) =>
                          // A current role has no end date — clear it so
                          // "isCurrent: true" never ships with a stale endDate.
                          updateExperience(exp.id, {
                            isCurrent: e.target.checked,
                            endDate: e.target.checked ? '' : exp.endDate,
                          })
                        }
                        className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                      />
                      Currently in this role
                    </label>
                    <TextAreaField
                      label="Description"
                      rows={2}
                      value={exp.description}
                      onChange={(v) => updateExperience(exp.id, { description: v })}
                      placeholder="Scope of practice, patient mix, achievements..."
                    />
                    <TextField
                      label="Technologies Used (comma-separated)"
                      value={techTexts[exp.id] ?? ''}
                      onChange={(v) => setTechTexts({ ...techTexts, [exp.id]: v })}
                      placeholder="e.g. Medmont E300, Pentacam AXL, sMap3D corneo-scleral topographer"
                    />
                  </ItemCard>
                ))}
                <AddItemButton label="Add Experience" onClick={addExperience} />
              </div>

              {/* Education list editor */}
              <div className="space-y-3 pt-2">
                <SubHeader icon={<GraduationCap className="h-3.5 w-3.5" />}>Education</SubHeader>
                {formData.education.length === 0 && (
                  <p className="text-xs text-neutral-400 dark:text-neutral-500 italic">
                    No education entries yet — add your first degree.
                  </p>
                )}
                {formData.education.map((edu, idx) => (
                  <ItemCard
                    key={edu.id}
                    label="Education"
                    index={idx}
                    onRemove={() => removeEducation(edu.id)}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <TextField
                        label="Institution"
                        value={edu.institution}
                        onChange={(v) => updateEducation(edu.id, { institution: v })}
                        placeholder="e.g. New England College of Optometry"
                      />
                      <TextField
                        label="Degree"
                        value={edu.degree}
                        onChange={(v) => updateEducation(edu.id, { degree: v })}
                        placeholder="e.g. Doctor of Optometry (OD)"
                      />
                      <TextField
                        label="Field of Study"
                        value={edu.fieldOfStudy}
                        onChange={(v) => updateEducation(edu.id, { fieldOfStudy: v })}
                        placeholder="e.g. Cornea & Contact Lenses"
                      />
                      <TextField
                        label="Honors (optional)"
                        value={edu.honors ?? ''}
                        onChange={(v) => updateEducation(edu.id, { honors: v })}
                        placeholder="e.g. Magna cum laude, Beta Sigma Kappa"
                      />
                      <TextField
                        label="Start Year"
                        value={edu.startYear}
                        inputMode="numeric"
                        onChange={(v) => updateEducation(edu.id, { startYear: v })}
                        placeholder="e.g. 2015"
                      />
                      <TextField
                        label="End Year"
                        value={edu.endYear}
                        inputMode="numeric"
                        onChange={(v) => updateEducation(edu.id, { endYear: v })}
                        placeholder="e.g. 2019"
                      />
                    </div>
                  </ItemCard>
                ))}
                <AddItemButton label="Add Education" onClick={addEducation} />
              </div>
            </Section>

            {/* ---------------- Certifications & Equipment ---------------- */}
            <Section
              title="Certifications & Equipment"
              icon={<Award className="h-4 w-4" />}
              accentCls="text-cyan-600 dark:text-cyan-400"
              open={!!openSections.certs}
              onToggle={() => toggleSection('certs')}
            >
              {/* Certifications list editor */}
              <div className="space-y-3">
                <SubHeader icon={<Award className="h-3.5 w-3.5" />}>Certifications</SubHeader>
                {formData.certifications.length === 0 && (
                  <p className="text-xs text-neutral-400 dark:text-neutral-500 italic">
                    No certifications yet — add your first credential.
                  </p>
                )}
                {formData.certifications.map((cert, idx) => (
                  <ItemCard
                    key={cert.id}
                    label="Certification"
                    index={idx}
                    onRemove={() => removeCertification(cert.id)}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <TextField
                        label="Name"
                        value={cert.name}
                        onChange={(v) => updateCertification(cert.id, { name: v })}
                        placeholder="e.g. FSLS — Fellow of the Scleral Lens Society"
                      />
                      <TextField
                        label="Issuing Organization"
                        value={cert.issuingOrganization}
                        onChange={(v) => updateCertification(cert.id, { issuingOrganization: v })}
                        placeholder="e.g. Scleral Lens Education Society"
                      />
                      <TextField
                        label="Issue Date"
                        value={cert.issueDate}
                        onChange={(v) => updateCertification(cert.id, { issueDate: v })}
                        placeholder="e.g. Mar 2021"
                      />
                      <TextField
                        label="Credential ID"
                        value={cert.credentialId}
                        onChange={(v) => updateCertification(cert.id, { credentialId: v })}
                        placeholder="e.g. SLS-2021-04827"
                      />
                      <TextField
                        label="Badge (optional)"
                        value={cert.badge ?? ''}
                        onChange={(v) => updateCertification(cert.id, { badge: v })}
                        placeholder="e.g. FAAO — or an https:// badge image URL"
                        className="sm:col-span-2"
                      />
                    </div>
                  </ItemCard>
                ))}
                <AddItemButton label="Add Certification" onClick={addCertification} />
              </div>

              {/* Diagnostic technologies list editor */}
              <div className="space-y-3 pt-2">
                <SubHeader icon={<Monitor className="h-3.5 w-3.5" />}>Diagnostic Technologies</SubHeader>
                {formData.diagnosticTechnologies.length === 0 && (
                  <p className="text-xs text-neutral-400 dark:text-neutral-500 italic">
                    No technologies listed yet — add the equipment you operate.
                  </p>
                )}
                {formData.diagnosticTechnologies.map((tech, idx) => (
                  <ItemCard
                    key={`tech-${idx}`}
                    label="Technology"
                    index={idx}
                    onRemove={() => removeTech(idx)}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <TextField
                        label="Name"
                        value={tech.name}
                        onChange={(v) => updateTech(idx, { name: v })}
                        placeholder="e.g. Pentacam AXL Scheimpflug"
                      />
                      <TextField
                        label="Category"
                        value={tech.category}
                        onChange={(v) => updateTech(idx, { category: v })}
                        placeholder="e.g. Corneal Topographer"
                      />
                      <SelectField
                        label="Proficiency"
                        value={tech.proficiency}
                        onChange={(v) => updateTech(idx, { proficiency: v as DiagnosticTechItem['proficiency'] })}
                        options={PROFICIENCY_LEVELS.map((p) => ({ value: p, label: p }))}
                      />
                      <TextField
                        label="Years Using"
                        type="number"
                        min={0}
                        value={String(tech.yearsUsing)}
                        onChange={(v) => updateTech(idx, { yearsUsing: Math.max(0, Math.round(Number(v)) || 0) })}
                        placeholder="e.g. 6"
                      />
                    </div>
                  </ItemCard>
                ))}
                <AddItemButton label="Add Diagnostic Technology" onClick={addTech} />
              </div>
            </Section>

            {/* ---------------- Publications ---------------- */}
            <Section
              title="Publications"
              icon={<BookOpen className="h-4 w-4" />}
              accentCls="text-rose-600 dark:text-rose-400"
              open={!!openSections.publications}
              onToggle={() => toggleSection('publications')}
            >
              {formData.publications.length === 0 && (
                <p className="text-xs text-neutral-400 dark:text-neutral-500 italic">
                  No publications yet — add your first paper or poster.
                </p>
              )}
              {formData.publications.map((pub, idx) => (
                <ItemCard
                  key={pub.id}
                  label="Publication"
                  index={idx}
                  onRemove={() => removePublication(pub.id)}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <TextField
                      label="Title"
                      value={pub.title}
                      onChange={(v) => updatePublication(pub.id, { title: v })}
                      placeholder="e.g. Scleral Lens Touch-Down Zones in Keratoconus"
                    />
                    <TextField
                      label="Journal"
                      value={pub.journal}
                      onChange={(v) => updatePublication(pub.id, { journal: v })}
                      placeholder="e.g. Contact Lens & Anterior Eye"
                    />
                    <TextField
                      label="Publication Date"
                      value={pub.publicationDate}
                      onChange={(v) => updatePublication(pub.id, { publicationDate: v })}
                      placeholder="e.g. Jul 2024"
                    />
                    <TextField
                      label="Authors"
                      value={pub.authors}
                      onChange={(v) => updatePublication(pub.id, { authors: v })}
                      placeholder="e.g. Raman A, Vance E, Okonkwo C"
                    />
                    <TextField
                      label="DOI URL (optional)"
                      type="url"
                      value={pub.doi ?? ''}
                      onChange={(v) => updatePublication(pub.id, { doi: v })}
                      placeholder="e.g. https://doi.org/10.1016/j.clae.2024.01.005"
                    />
                    <TextField
                      label="Article Link (optional)"
                      type="url"
                      value={pub.link ?? ''}
                      onChange={(v) => updatePublication(pub.id, { link: v })}
                      placeholder="e.g. https://www.journal.example/full-text"
                    />
                    <TextAreaField
                      label="Abstract Snippet"
                      rows={2}
                      value={pub.abstractSnippet}
                      onChange={(v) => updatePublication(pub.id, { abstractSnippet: v })}
                      placeholder="One- or two-sentence summary of the findings..."
                      />
                  </div>
                </ItemCard>
              ))}
              <AddItemButton label="Add Publication" onClick={addPublication} />
            </Section>

            {/* ---------------- Specialties ---------------- */}
            <Section
              title="Specialties"
              icon={<Stethoscope className="h-4 w-4" />}
              accentCls="text-violet-600 dark:text-violet-400"
              open={!!openSections.specialties}
              onToggle={() => toggleSection('specialties')}
            >
              <p className="text-[11px] text-neutral-400 dark:text-neutral-500">
                Endorsement counts and endorsers are peer-maintained — they stay exactly as-is when you save.
              </p>
              {formData.clinicalSpecialties.length === 0 && (
                <p className="text-xs text-neutral-400 dark:text-neutral-500 italic">
                  No specialties yet — add your first clinical specialty.
                </p>
              )}
              {formData.clinicalSpecialties.map((spec, idx) => (
                <ItemCard
                  key={spec.id}
                  label="Specialty"
                  index={idx}
                  meta={`${spec.endorsementsCount} peer endorsement${spec.endorsementsCount === 1 ? '' : 's'}`}
                  onRemove={() => removeSpecialty(spec.id)}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <TextField
                      label="Specialty Name"
                      value={spec.name}
                      onChange={(v) => updateSpecialty(spec.id, { name: v })}
                      placeholder="e.g. Scleral Lens Fitting for Ocular Surface Disease"
                    />
                    <SelectField
                      label="Category"
                      value={spec.category}
                      onChange={(v) => updateSpecialty(spec.id, { category: v as SpecialtyEndorsement['category'] })}
                      options={SPECIALTY_CATEGORIES.map((c) => ({ value: c, label: c }))}
                    />
                  </div>
                </ItemCard>
              ))}
              <AddItemButton label="Add Specialty" onClick={addSpecialty} />
            </Section>

            {/* ---------------- About ---------------- */}
            <Section
              title="About"
              icon={<FileText className="h-4 w-4" />}
              accentCls="text-neutral-600 dark:text-neutral-400"
              open={!!openSections.about}
              onToggle={() => toggleSection('about')}
            >
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                About / Clinical Philosophy Statement
              </label>
              <textarea
                rows={4}
                value={formData.about}
                onChange={(e) => setFormData({ ...formData, about: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 text-sm text-neutral-900 dark:text-neutral-100 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="Detail your clinical passions, fellowship credentials, and research..."
              />
            </Section>
          </form>

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-3 border-t border-neutral-200 dark:border-neutral-800 px-6 py-4 bg-neutral-50/70 dark:bg-[#141416]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 text-sm font-semibold shadow-sm transition-colors"
            >
              <Check className="h-4 w-4" /> Save Profile Changes
            </button>
          </div>
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>
  );
};
