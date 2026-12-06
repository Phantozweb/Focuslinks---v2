import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Camera, MapPin, Building2, Stethoscope, Plus, Trash2,
  GraduationCap, BadgeCheck, FileText, Briefcase, Cpu, Check,
} from 'lucide-react';
import { DoctorProfile, ExperienceItem, EducationItem, CertificationItem, PublicationItem } from '../../types';
import { DoctorAvatar } from '../common/DoctorAvatar';
import { buildCleanProfile } from '../EditProfileModal';

/**
 * Immersive profile editor — replaces the old form-in-a-popup with a
 * full-screen canvas that mirrors the real profile page. The member edits
 * their profile exactly as it looks: the banner, avatar, name, headline,
 * location and about text are the display elements themselves, edited in
 * place. Lists (experience, education, certifications, publications) live
 * in a collapsed "full details" drawer at the bottom.
 */
export interface EditProfileImmersiveProps {
  isOpen: boolean;
  onClose: () => void;
  profile: DoctorProfile;
  onSave: (updatedProfile: DoctorProfile) => void;
}

/* Borderless inline input — text styles match the profile page's display styles. */
const inlineCls =
  'w-full bg-transparent outline-none border-b-2 border-dashed border-neutral-300/70 dark:border-neutral-700 focus:border-blue-500 focus:border-solid transition-colors placeholder:text-neutral-400';

const SectionHead: React.FC<{ icon: React.ReactNode; title: string; hint?: string }> = ({ icon, title, hint }) => (
  <div className="flex items-center gap-2 pt-1">
    <span className="text-blue-500">{icon}</span>
    <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-400">{title}</h3>
    {hint && <span className="text-[10px] text-neutral-400 font-medium">{hint}</span>}
  </div>
);

const ListRow: React.FC<{ onRemove: () => void; children: React.ReactNode }> = ({ onRemove, children }) => (
  <div className="relative rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-4 space-y-2.5">
    <button
      type="button"
      onClick={onRemove}
      aria-label="Remove this entry"
      className="absolute top-2.5 right-2.5 h-7 w-7 rounded-lg text-neutral-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
    >
      <Trash2 className="h-3.5 w-3.5" />
    </button>
    {children}
  </div>
);

const AddRowBtn: React.FC<{ onClick: () => void; label: string }> = ({ onClick, label }) => (
  <button
    type="button"
    onClick={onClick}
    className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-500 cursor-pointer"
  >
    <Plus className="h-3.5 w-3.5" />
    {label}
  </button>
);

export const EditProfileImmersive: React.FC<EditProfileImmersiveProps> = ({ isOpen, onClose, profile, onSave }) => {
  const [draft, setDraft] = useState<DoctorProfile>(() => structuredClone(profile));
  const [techTexts, setTechTexts] = useState<Record<string, string>>(() => {
    const seeded: Record<string, string> = {};
    for (const exp of profile.experiences ?? []) seeded[exp.id] = (exp.technologiesUsed ?? []).join(', ');
    return seeded;
  });
  const aboutRef = useRef<HTMLTextAreaElement>(null);

  // Fresh draft on every open (the underlying profile may have moved).
  useEffect(() => {
    if (!isOpen) return;
    setDraft(structuredClone(profile));
    const seeded: Record<string, string> = {};
    for (const exp of profile.experiences ?? []) seeded[exp.id] = (exp.technologiesUsed ?? []).join(', ');
    setTechTexts(seeded);
  }, [isOpen, profile]);

  // Full-screen takeover — lock the page scroll behind us.
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen]);

  useEffect(() => {
    if (aboutRef.current) {
      aboutRef.current.style.height = 'auto';
      aboutRef.current.style.height = `${aboutRef.current.scrollHeight}px`;
    }
  }, [draft.about, isOpen]);

  if (!isOpen) return null;

  const clean = () => buildCleanProfile(draft, techTexts);
  const dirty = JSON.stringify(clean()) !== JSON.stringify(buildCleanProfile(profile, techTexts));

  const set = <K extends keyof DoctorProfile>(key: K, value: DoctorProfile[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  const save = () => {
    onSave(buildCleanProfile(draft, techTexts));
    onClose();
  };

  const updateExperience = (id: string, patch: Partial<ExperienceItem>) =>
    setDraft((prev) => ({
      ...prev,
      experiences: prev.experiences.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    }));
  const addExperience = () =>
    setDraft((prev) => ({
      ...prev,
      experiences: [
        {
          id: `exp-${Date.now()}`,
          title: '', clinic: '', location: '', startDate: '', endDate: '',
          isCurrent: false, description: '', technologiesUsed: [],
        },
        ...prev.experiences,
      ],
    }));

  return createPortal(
    <div className="fixed inset-0 z-[70] bg-neutral-100 dark:bg-[#0b0b0e] overflow-y-auto overscroll-contain animate-in fade-in duration-150">
      {/* sticky action bar */}
      <div className="sticky top-0 z-20 bg-white/90 dark:bg-[#141418]/90 backdrop-blur border-b border-neutral-200 dark:border-neutral-800">
        <div className="max-w-[1200px] mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-black text-neutral-900 dark:text-white truncate">Editing your profile</p>
            <p className="text-[10px] text-neutral-500 font-medium">Changes appear exactly as they will look — nothing is published until you save.</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer flex items-center gap-1.5"
            >
              <X className="h-3.5 w-3.5" /> Discard
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!dirty}
              title={!dirty ? 'No changes yet' : undefined}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-md shadow-blue-500/25 cursor-pointer flex items-center gap-1.5"
            >
              <Check className="h-3.5 w-3.5" /> Save profile
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-[1200px] mx-auto px-3 sm:px-4 pb-24 pt-4 space-y-5">
        {/* ---------- Header card — the real profile header, editable ---------- */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] overflow-hidden">
          {/* Banner — live as it looks */}
          <div className="relative h-44 sm:h-56 bg-linear-to-r from-blue-900 via-indigo-950 to-neutral-900">
            {draft.bannerImage ? (
              <img src={draft.bannerImage} alt="Profile banner" className="absolute inset-0 w-full h-full object-cover" />
            ) : null}
            <div className="absolute inset-0 radial-fade bg-[radial-gradient(circle_at_top_right,rgba(59,130,246,0.28),transparent_55%)]" />
            <div className="absolute inset-x-0 bottom-3 px-4 sm:px-6 flex items-end justify-between gap-3">
              <label className="flex-1 min-w-0 flex items-center gap-2 max-w-xl rounded-xl bg-black/45 backdrop-blur px-3 py-2 border border-white/15">
                <Camera className="h-4 w-4 text-white/80 shrink-0" />
                <input
                  type="text"
                  value={draft.bannerImage ?? ''}
                  onChange={(e) => set('bannerImage', e.target.value)}
                  placeholder="https:// image link for your banner…"
                  className="flex-1 min-w-0 bg-transparent text-[11px] text-white placeholder:text-white/60 outline-none"
                />
              </label>
            </div>
          </div>

          {/* Avatar + name block */}
          <div className="px-4 sm:px-8 pb-6">
            <div className="-mt-14 sm:-mt-16 flex items-end gap-4">
              <div className="relative shrink-0">
                <div className="rounded-full ring-4 ring-white dark:ring-[#18181b]">
                  <DoctorAvatar src={draft.avatar || undefined} name={draft.name} profession={draft.profession} verified={draft.verified} size="lg" className="h-28 w-28 sm:h-36 sm:w-36" />
                </div>
                <label className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full bg-blue-600 text-white flex items-center justify-center cursor-pointer shadow-lg" title="Change avatar image link">
                  <Camera className="h-3.5 w-3.5" />
                  <input
                    type="text"
                    value={draft.avatar ?? ''}
                    onChange={(e) => set('avatar', e.target.value)}
                    className="sr-only"
                    aria-label="Avatar image link"
                  />
                </label>
              </div>
              <div className="hidden sm:block flex-1 pb-2">
                <input
                  type="text"
                  value={draft.avatar ?? ''}
                  onChange={(e) => set('avatar', e.target.value)}
                  placeholder="https:// image link for your avatar…"
                  className="w-full max-w-sm bg-neutral-100 dark:bg-[#202024] rounded-lg px-2.5 py-1.5 text-[11px] text-neutral-600 dark:text-neutral-300 outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {/* Name — same weight as the display h1 */}
              <div className="flex flex-wrap items-baseline gap-2">
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => set('name', e.target.value)}
                  placeholder="Your full name"
                  className="flex-1 min-w-[220px] text-2xl sm:text-3xl font-extrabold text-neutral-900 dark:text-white bg-transparent outline-none border-b-2 border-dashed border-neutral-300/70 dark:border-neutral-700 focus:border-blue-500 focus:border-solid transition-colors"
                />
                <input
                  type="text"
                  value={draft.credentials}
                  onChange={(e) => set('credentials', e.target.value)}
                  placeholder="OD, FAAO"
                  className="w-44 text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 rounded-lg px-2.5 py-1.5 outline-none border border-dashed border-blue-300/70 dark:border-blue-800/70 focus:border-solid focus:border-blue-500"
                />
              </div>

              {/* Headline — same weight as the display line */}
              <textarea
                value={draft.headline}
                onChange={(e) => set('headline', e.target.value)}
                placeholder="One-line headline peers will see everywhere (e.g. Optometry Intern | Founder, FocusLinks)"
                rows={1}
                className="w-full resize-none text-sm sm:text-base text-neutral-700 dark:text-neutral-200 bg-transparent outline-none border-b-2 border-dashed border-neutral-300/70 dark:border-neutral-700 focus:border-blue-500 focus:border-solid transition-colors placeholder:text-neutral-400"
              />

              {/* Role / clinic / location — the icon row, editable */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
                <span className="inline-flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                  <Stethoscope className="h-3.5 w-3.5 text-neutral-400" />
                  <input type="text" value={draft.currentRole} onChange={(e) => set('currentRole', e.target.value)} placeholder="Current role" className="w-40 bg-transparent outline-none border-b border-dashed border-neutral-300/70 dark:border-neutral-700 focus:border-blue-500" />
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                  <Building2 className="h-3.5 w-3.5 text-neutral-400" />
                  <input type="text" value={draft.clinicName} onChange={(e) => set('clinicName', e.target.value)} placeholder="Practice / institute" className="w-44 bg-transparent outline-none border-b border-dashed border-neutral-300/70 dark:border-neutral-700 focus:border-blue-500" />
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                  <MapPin className="h-3.5 w-3.5 text-neutral-400" />
                  <input type="text" value={draft.location} onChange={(e) => set('location', e.target.value)} placeholder="City, State" className="w-40 bg-transparent outline-none border-b border-dashed border-neutral-300/70 dark:border-neutral-700 focus:border-blue-500" />
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ---------- About — the real about card, editable ---------- */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-5 sm:p-6 space-y-3">
          <SectionHead icon={<FileText className="h-4 w-4" />} title="About" hint="write it exactly as peers will read it" />
          <textarea
            ref={aboutRef}
            value={draft.about}
            onChange={(e) => set('about', e.target.value)}
            rows={4}
            placeholder="Your clinical story — de-identified, first person, the way you'd introduce yourself at a congress…"
            className="w-full resize-none text-sm text-neutral-700 dark:text-neutral-200 leading-relaxed bg-transparent outline-none border-b-2 border-dashed border-neutral-300/70 dark:border-neutral-700 focus:border-blue-500 focus:border-solid transition-colors placeholder:text-neutral-400 whitespace-pre-line"
          />
        </div>

        {/* ---------- Open To — the real chip box, toggleable ---------- */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-5 sm:p-6 space-y-3">
          <SectionHead icon={<Briefcase className="h-4 w-4" />} title="Open to" />
          <div className="flex flex-wrap gap-2">
            {([
              ['referrals', 'Referrals'],
              ['consulting', 'Consulting'],
              ['locumTenens', 'Locum Tenens'],
              ['clinicalTrials', 'Clinical Trials'],
            ] as const).map(([key, label]) => {
              const on = draft.openTo?.[key] ?? false;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => set('openTo', { ...(draft.openTo ?? { referrals: false, locumTenens: false, clinicalTrials: false, consulting: false }), [key]: !on })}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    on
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-neutral-50 dark:bg-[#202024] border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {on ? '✓ ' : ''}{label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ---------- Full details drawer ---------- */}
        <details className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] overflow-hidden group">
          <summary className="px-5 sm:px-6 py-4 cursor-pointer flex items-center justify-between text-sm font-black text-neutral-900 dark:text-white select-none">
            <span>Experience, education, certifications & publications</span>
            <span className="text-[10px] font-bold text-blue-600 group-open:hidden">Open to edit</span>
            <span className="hidden group-open:inline text-[10px] font-bold text-neutral-400">Close</span>
          </summary>

          <div className="px-5 sm:px-6 pb-6 space-y-6">
            {/* Experience */}
            <div className="space-y-3">
              <SectionHead icon={<Briefcase className="h-4 w-4" />} title="Experience" />
              <div className="space-y-3">
                {draft.experiences.map((exp) => (
                  <ListRow key={exp.id} onRemove={() => setDraft((prev) => ({ ...prev, experiences: prev.experiences.filter((x) => x.id !== exp.id) }))}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input type="text" value={exp.title} onChange={(e) => updateExperience(exp.id, { title: e.target.value })} placeholder="Role / title" className={inlineCls} />
                      <input type="text" value={exp.clinic} onChange={(e) => updateExperience(exp.id, { clinic: e.target.value })} placeholder="Clinic / institute" className={inlineCls} />
                      <input type="text" value={exp.location} onChange={(e) => updateExperience(exp.id, { location: e.target.value })} placeholder="Location" className={inlineCls} />
                      <div className="flex gap-2">
                        <input type="text" value={exp.startDate} onChange={(e) => updateExperience(exp.id, { startDate: e.target.value })} placeholder="Start (2021)" className={inlineCls} />
                        <input type="text" value={exp.endDate} disabled={exp.isCurrent} onChange={(e) => updateExperience(exp.id, { endDate: e.target.value })} placeholder={exp.isCurrent ? 'Present' : 'End (2024)'} className={`${inlineCls} ${exp.isCurrent ? 'opacity-50' : ''}`} />
                      </div>
                    </div>
                    <textarea value={exp.description} onChange={(e) => updateExperience(exp.id, { description: e.target.value })} rows={2} placeholder="What you did there (de-identified)" className="w-full resize-none text-xs text-neutral-700 dark:text-neutral-200 bg-transparent outline-none border-b border-dashed border-neutral-300/70 dark:border-neutral-700 focus:border-blue-500" />
                    <input
                      type="text"
                      value={techTexts[exp.id] ?? ''}
                      onChange={(e) => {
                        setTechTexts((prev) => ({ ...prev, [exp.id]: e.target.value }));
                        updateExperience(exp.id, { technologiesUsed: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) });
                      }}
                      placeholder="Technologies (comma-separated)"
                      className="w-full text-[11px] text-neutral-600 dark:text-neutral-300 bg-transparent outline-none border-b border-dashed border-neutral-300/70 dark:border-neutral-700 focus:border-blue-500"
                    />
                    <label className="inline-flex items-center gap-2 text-[11px] font-bold text-neutral-500 cursor-pointer">
                      <input type="checkbox" checked={exp.isCurrent} onChange={(e) => updateExperience(exp.id, { isCurrent: e.target.checked, endDate: e.target.checked ? '' : exp.endDate })} className="accent-blue-600" />
                      I currently work here
                    </label>
                  </ListRow>
                ))}
              </div>
              <AddRowBtn onClick={addExperience} label="Add experience" />
            </div>

            {/* Education */}
            <div className="space-y-3">
              <SectionHead icon={<GraduationCap className="h-4 w-4" />} title="Education" />
              <div className="space-y-3">
                {draft.education.map((edu) => (
                  <ListRow key={edu.id} onRemove={() => setDraft((prev) => ({ ...prev, education: prev.education.filter((x) => x.id !== edu.id) }))}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input type="text" value={edu.degree} onChange={(e) => setDraft((prev) => ({ ...prev, education: prev.education.map((x) => (x.id === edu.id ? { ...x, degree: e.target.value } : x)) }))} placeholder="Degree (B.Optom)" className={inlineCls} />
                      <input type="text" value={edu.institution} onChange={(e) => setDraft((prev) => ({ ...prev, education: prev.education.map((x) => (x.id === edu.id ? { ...x, institution: e.target.value } : x)) }))} placeholder="Institution" className={inlineCls} />
                      <input type="text" value={edu.fieldOfStudy} onChange={(e) => setDraft((prev) => ({ ...prev, education: prev.education.map((x) => (x.id === edu.id ? { ...x, fieldOfStudy: e.target.value } : x)) }))} placeholder="Field of study" className={inlineCls} />
                      <div className="flex gap-2">
                        <input type="text" value={edu.startYear} onChange={(e) => setDraft((prev) => ({ ...prev, education: prev.education.map((x) => (x.id === edu.id ? { ...x, startYear: e.target.value } : x)) }))} placeholder="Start year" className={inlineCls} />
                        <input type="text" value={edu.endYear} onChange={(e) => setDraft((prev) => ({ ...prev, education: prev.education.map((x) => (x.id === edu.id ? { ...x, endYear: e.target.value } : x)) }))} placeholder="End year" className={inlineCls} />
                      </div>
                    </div>
                  </ListRow>
                ))}
              </div>
              <AddRowBtn
                onClick={() => setDraft((prev) => ({ ...prev, education: [{ id: `edu-${Date.now()}`, degree: '', institution: '', fieldOfStudy: '', startYear: '', endYear: '' }, ...prev.education] }))}
                label="Add education"
              />
            </div>

            {/* Certifications */}
            <div className="space-y-3">
              <SectionHead icon={<BadgeCheck className="h-4 w-4" />} title="Certifications" />
              <div className="space-y-3">
                {draft.certifications.map((cert) => (
                  <ListRow key={cert.id} onRemove={() => setDraft((prev) => ({ ...prev, certifications: prev.certifications.filter((x) => x.id !== cert.id) }))}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input type="text" value={cert.name} onChange={(e) => setDraft((prev) => ({ ...prev, certifications: prev.certifications.map((x) => (x.id === cert.id ? { ...x, name: e.target.value } : x)) }))} placeholder="Certification name" className={inlineCls} />
                      <input type="text" value={cert.issuingOrganization} onChange={(e) => setDraft((prev) => ({ ...prev, certifications: prev.certifications.map((x) => (x.id === cert.id ? { ...x, issuingOrganization: e.target.value } : x)) }))} placeholder="Issuing organization" className={inlineCls} />
                      <input type="text" value={cert.issueDate} onChange={(e) => setDraft((prev) => ({ ...prev, certifications: prev.certifications.map((x) => (x.id === cert.id ? { ...x, issueDate: e.target.value } : x)) }))} placeholder="Issued (2023)" className={inlineCls} />
                      <input type="text" value={cert.credentialId} onChange={(e) => setDraft((prev) => ({ ...prev, certifications: prev.certifications.map((x) => (x.id === cert.id ? { ...x, credentialId: e.target.value } : x)) }))} placeholder="Credential ID" className={inlineCls} />
                    </div>
                  </ListRow>
                ))}
              </div>
              <AddRowBtn
                onClick={() => setDraft((prev) => ({ ...prev, certifications: [{ id: `cert-${Date.now()}`, name: '', issuingOrganization: '', issueDate: '', credentialId: '' }, ...prev.certifications] }))}
                label="Add certification"
              />
            </div>

            {/* Publications */}
            <div className="space-y-3">
              <SectionHead icon={<FileText className="h-4 w-4" />} title="Publications" />
              <div className="space-y-3">
                {draft.publications.map((pub) => (
                  <ListRow key={pub.id} onRemove={() => setDraft((prev) => ({ ...prev, publications: prev.publications.filter((x) => x.id !== pub.id) }))}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input type="text" value={pub.title} onChange={(e) => setDraft((prev) => ({ ...prev, publications: prev.publications.map((x) => (x.id === pub.id ? { ...x, title: e.target.value } : x)) }))} placeholder="Paper title" className={inlineCls} />
                      <input type="text" value={pub.journal} onChange={(e) => setDraft((prev) => ({ ...prev, publications: prev.publications.map((x) => (x.id === pub.id ? { ...x, journal: e.target.value } : x)) }))} placeholder="Journal / source" className={inlineCls} />
                      <input type="text" value={pub.publicationDate} onChange={(e) => setDraft((prev) => ({ ...prev, publications: prev.publications.map((x) => (x.id === pub.id ? { ...x, publicationDate: e.target.value } : x)) }))} placeholder="Published (Mar 2024)" className={inlineCls} />
                      <input type="text" value={pub.authors} onChange={(e) => setDraft((prev) => ({ ...prev, publications: prev.publications.map((x) => (x.id === pub.id ? { ...x, authors: e.target.value } : x)) }))} placeholder="Authors" className={inlineCls} />
                      <input type="text" value={pub.doi ?? ''} onChange={(e) => setDraft((prev) => ({ ...prev, publications: prev.publications.map((x) => (x.id === pub.id ? { ...x, doi: e.target.value } : x)) }))} placeholder="DOI (optional)" className={inlineCls} />
                      <input type="text" value={pub.link ?? ''} onChange={(e) => setDraft((prev) => ({ ...prev, publications: prev.publications.map((x) => (x.id === pub.id ? { ...x, link: e.target.value } : x)) }))} placeholder="https:// link (optional)" className={inlineCls} />
                    </div>
                    <textarea value={pub.abstractSnippet} onChange={(e) => setDraft((prev) => ({ ...prev, publications: prev.publications.map((x) => (x.id === pub.id ? { ...x, abstractSnippet: e.target.value } : x)) }))} rows={2} placeholder="Abstract snippet" className="w-full resize-none text-xs text-neutral-700 dark:text-neutral-200 bg-transparent outline-none border-b border-dashed border-neutral-300/70 dark:border-neutral-700 focus:border-blue-500" />
                  </ListRow>
                ))}
              </div>
              <AddRowBtn
                onClick={() => setDraft((prev) => ({ ...prev, publications: [{ id: `pub-${Date.now()}`, title: '', journal: '', publicationDate: '', authors: '', abstractSnippet: '' }, ...prev.publications] }))}
                label="Add publication"
              />
            </div>

            <p className="text-[10px] text-neutral-400 leading-relaxed flex items-start gap-1.5">
              <Cpu className="h-3 w-3 mt-0.5 shrink-0" />
              Diagnostic technologies, specialties and endorsements are managed with the community's verification flow — they stay untouched by this editor.
            </p>
          </div>
        </details>
      </div>
    </div>,
    document.body,
  );
};
