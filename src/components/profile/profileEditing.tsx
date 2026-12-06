import React, { useState } from 'react';
import { Plus, Trash2, Loader2 } from 'lucide-react';
import { DoctorProfile, ExperienceItem, EducationItem, CertificationItem, PublicationItem } from '../../types';
import { buildCleanProfile } from '../EditProfileModal';

/**
 * In-page profile editing. There is no popup and no takeover: the profile
 * page itself is the editor. This module owns the draft state and the inline
 * field primitives — LinkedInProfileView swaps its display markup for these
 * fields while an edit session is open.
 */

/* Soft "live field" look: reads as the display element, with a quiet blue
   halo that says it's editable right now. */
export const eFieldCls =
  'w-full rounded-xl bg-blue-50/70 dark:bg-blue-500/10 px-3 py-2 text-neutral-900 dark:text-neutral-100 outline-none ring-1 ring-blue-400/40 hover:ring-blue-400/70 focus:ring-2 focus:ring-blue-500 transition-all placeholder:text-neutral-400/90';

export const EInput: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({ className = '', ...rest }) => (
  <input {...rest} className={`${eFieldCls} ${className}`} />
);

export const ETextarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({ className = '', ...rest }) => (
  <textarea {...rest} className={`${eFieldCls} resize-none leading-relaxed ${className}`} />
);

const RowShell: React.FC<{ onRemove: () => void; removeLabel: string; children: React.ReactNode }> = ({ onRemove, removeLabel, children }) => (
  <div className="relative rounded-2xl border border-blue-200/70 dark:border-blue-900/50 bg-blue-50/30 dark:bg-blue-500/[0.06] p-4 pr-11 space-y-2.5">
    <button
      type="button"
      onClick={onRemove}
      aria-label={removeLabel}
      title={removeLabel}
      className="absolute top-2.5 right-2.5 h-8 w-8 rounded-xl text-neutral-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer transition-colors"
    >
      <Trash2 className="h-4 w-4" />
    </button>
    {children}
  </div>
);

export const AddChip: React.FC<{ onClick: () => void; label: string }> = ({ onClick, label }) => (
  <button
    type="button"
    onClick={onClick}
    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-dashed border-blue-400/70 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors cursor-pointer"
  >
    <Plus className="h-3.5 w-3.5" /> {label}
  </button>
);

const labelCls = 'block text-[10px] font-bold uppercase tracking-wider text-blue-500/80 mb-1';

/* ------------------------------------------------------------------ */
/* Draft state                                                         */
/* ------------------------------------------------------------------ */

type ListKey = 'experiences' | 'education' | 'certifications' | 'publications';

export function useProfileDraft(profile: DoctorProfile) {
  const [draft, setDraft] = useState<DoctorProfile | null>(null);
  const [techTexts, setTechTexts] = useState<Record<string, string>>({});

  const start = () => {
    setDraft(structuredClone(profile));
    const seeded: Record<string, string> = {};
    for (const exp of profile.experiences ?? []) seeded[exp.id] = (exp.technologiesUsed ?? []).join(', ');
    setTechTexts(seeded);
  };
  const cancel = () => {
    setDraft(null);
    setTechTexts({});
  };

  const editing = draft !== null;

  const setField = <K extends keyof DoctorProfile>(key: K, value: DoctorProfile[K]) =>
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));

  const patchList = <K extends ListKey>(key: K, id: string, patch: Record<string, unknown>) =>
    setDraft((prev) => {
      if (!prev) return prev;
      const list = (prev[key] as { id: string }[]).map((item) => (item.id === id ? { ...item, ...patch } : item));
      return { ...prev, [key]: list } as DoctorProfile;
    });

  const addToList = (key: ListKey, item: { id: string }) =>
    setDraft((prev) => (prev ? ({ ...prev, [key]: [item, ...(prev[key] as { id: string }[])] } as DoctorProfile) : prev));

  const removeFromList = (key: ListKey, id: string) =>
    setDraft((prev) =>
      prev ? ({ ...prev, [key]: (prev[key] as { id: string }[]).filter((x) => x.id !== id) } as DoctorProfile) : prev,
    );

  const clean = () => (draft ? buildCleanProfile(draft, techTexts) : null);
  const dirty = !!draft && JSON.stringify(buildCleanProfile(draft, techTexts)) !== JSON.stringify(buildCleanProfile(profile, techTexts));

  return {
    editing, draft, techTexts, dirty,
    start, cancel, setField, setTechTexts,
    patchList, addToList, removeFromList, clean,
  };
}

export type ProfileDraftApi = ReturnType<typeof useProfileDraft>;

/* ------------------------------------------------------------------ */
/* The edit session dock — a strip on the page, not a dialog           */
/* ------------------------------------------------------------------ */

export const EditDock: React.FC<{
  dirty: boolean;
  saving: boolean;
  onCancel: () => void;
  onSave: () => void;
}> = ({ dirty, saving, onCancel, onSave }) => (
  <div className="sticky top-0 z-40 rounded-2xl bg-linear-to-r from-blue-600 via-blue-600 to-indigo-600 text-white shadow-xl shadow-blue-600/25 overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="relative flex h-2.5 w-2.5 shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-60" />
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-black leading-tight">Editing your profile</p>
          <p className="text-[10px] text-blue-100 font-medium leading-tight">The page is the editor — every card below is live. Nothing changes until you save.</p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onCancel}
          className="px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer transition-colors"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saving || (!dirty && !saving)}
          title={!dirty ? 'Nothing to save yet' : undefined}
          className="px-4 py-1.5 rounded-xl bg-white text-blue-700 hover:bg-blue-50 disabled:opacity-60 disabled:cursor-not-allowed text-xs font-black cursor-pointer transition-colors flex items-center gap-1.5"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="hidden" />}
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </div>
  </div>
);

/* ------------------------------------------------------------------ */
/* Row editors — one per background item, styled like the real cards   */
/* ------------------------------------------------------------------ */

export const ExperienceEditor: React.FC<{
  value: ExperienceItem;
  techText: string;
  onChange: (patch: Partial<ExperienceItem>) => void;
  onTechText: (text: string) => void;
  onRemove: () => void;
}> = ({ value: exp, techText, onChange, onTechText, onRemove }) => (
  <RowShell onRemove={onRemove} removeLabel="Remove this experience">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <div><label className={labelCls}>Role / title</label><EInput value={exp.title} onChange={(e) => onChange({ title: e.target.value })} placeholder="Optometry Intern" /></div>
      <div><label className={labelCls}>Clinic / institute</label><EInput value={exp.clinic} onChange={(e) => onChange({ clinic: e.target.value })} placeholder="FocusLinks Foundation" /></div>
      <div><label className={labelCls}>Location</label><EInput value={exp.location} onChange={(e) => onChange({ location: e.target.value })} placeholder="City, State" /></div>
      <div className="grid grid-cols-2 gap-2.5">
        <div><label className={labelCls}>Start</label><EInput value={exp.startDate} onChange={(e) => onChange({ startDate: e.target.value })} placeholder="2021" /></div>
        <div><label className={labelCls}>End</label><EInput value={exp.endDate} disabled={exp.isCurrent} onChange={(e) => onChange({ endDate: e.target.value })} placeholder={exp.isCurrent ? 'Present' : '2024'} className={exp.isCurrent ? 'opacity-50' : ''} /></div>
      </div>
    </div>
    <div><label className={labelCls}>What you did there (de-identified)</label>
      <ETextarea rows={2} value={exp.description} onChange={(e) => onChange({ description: e.target.value })} /></div>
    <div><label className={labelCls}>Technologies (comma-separated)</label>
      <EInput value={techText} onChange={(e) => onTechText(e.target.value)} placeholder="OCT, Topography, Scleral fitting sets" /></div>
    <label className="inline-flex items-center gap-2 text-[11px] font-bold text-blue-700 dark:text-blue-300 cursor-pointer pt-0.5">
      <input type="checkbox" checked={exp.isCurrent} onChange={(e) => onChange({ isCurrent: e.target.checked, endDate: e.target.checked ? '' : exp.endDate })} className="accent-blue-600 h-3.5 w-3.5" />
      I currently work here
    </label>
  </RowShell>
);

export const EducationEditor: React.FC<{
  value: EducationItem;
  onChange: (patch: Partial<EducationItem>) => void;
  onRemove: () => void;
}> = ({ value: edu, onChange, onRemove }) => (
  <RowShell onRemove={onRemove} removeLabel="Remove this education entry">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <div><label className={labelCls}>Institution</label><EInput value={edu.institution} onChange={(e) => onChange({ institution: e.target.value })} /></div>
      <div><label className={labelCls}>Degree</label><EInput value={edu.degree} onChange={(e) => onChange({ degree: e.target.value })} placeholder="B.Optom" /></div>
      <div><label className={labelCls}>Field of study</label><EInput value={edu.fieldOfStudy} onChange={(e) => onChange({ fieldOfStudy: e.target.value })} /></div>
      <div className="grid grid-cols-2 gap-2.5">
        <div><label className={labelCls}>Start year</label><EInput value={edu.startYear} onChange={(e) => onChange({ startYear: e.target.value })} /></div>
        <div><label className={labelCls}>End year</label><EInput value={edu.endYear} onChange={(e) => onChange({ endYear: e.target.value })} /></div>
      </div>
    </div>
    <div><label className={labelCls}>Honors (optional)</label><EInput value={edu.honors ?? ''} onChange={(e) => onChange({ honors: e.target.value })} /></div>
  </RowShell>
);

export const CertificationEditor: React.FC<{
  value: CertificationItem;
  onChange: (patch: Partial<CertificationItem>) => void;
  onRemove: () => void;
}> = ({ value: cert, onChange, onRemove }) => (
  <RowShell onRemove={onRemove} removeLabel="Remove this certification">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <div><label className={labelCls}>Certification</label><EInput value={cert.name} onChange={(e) => onChange({ name: e.target.value })} /></div>
      <div><label className={labelCls}>Issuing organization</label><EInput value={cert.issuingOrganization} onChange={(e) => onChange({ issuingOrganization: e.target.value })} /></div>
      <div><label className={labelCls}>Issued</label><EInput value={cert.issueDate} onChange={(e) => onChange({ issueDate: e.target.value })} placeholder="2023" /></div>
      <div><label className={labelCls}>Credential ID</label><EInput value={cert.credentialId} onChange={(e) => onChange({ credentialId: e.target.value })} /></div>
    </div>
  </RowShell>
);

export const PublicationEditor: React.FC<{
  value: PublicationItem;
  onChange: (patch: Partial<PublicationItem>) => void;
  onRemove: () => void;
}> = ({ value: pub, onChange, onRemove }) => (
  <RowShell onRemove={onRemove} removeLabel="Remove this publication">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <div className="sm:col-span-2"><label className={labelCls}>Paper title</label><EInput value={pub.title} onChange={(e) => onChange({ title: e.target.value })} /></div>
      <div><label className={labelCls}>Journal / source</label><EInput value={pub.journal} onChange={(e) => onChange({ journal: e.target.value })} /></div>
      <div><label className={labelCls}>Published</label><EInput value={pub.publicationDate} onChange={(e) => onChange({ publicationDate: e.target.value })} placeholder="Mar 2024" /></div>
      <div><label className={labelCls}>Authors</label><EInput value={pub.authors} onChange={(e) => onChange({ authors: e.target.value })} /></div>
      <div><label className={labelCls}>DOI (optional)</label><EInput value={pub.doi ?? ''} onChange={(e) => onChange({ doi: e.target.value })} /></div>
    </div>
    <div><label className={labelCls}>Abstract snippet</label><ETextarea rows={2} value={pub.abstractSnippet} onChange={(e) => onChange({ abstractSnippet: e.target.value })} /></div>
  </RowShell>
);

/* Factory row templates for the Add chips. */
export const newExperience = (): ExperienceItem => ({ id: `exp-${Date.now()}`, title: '', clinic: '', location: '', startDate: '', endDate: '', isCurrent: false, description: '', technologiesUsed: [] });
export const newEducation = (): EducationItem => ({ id: `edu-${Date.now()}`, degree: '', institution: '', fieldOfStudy: '', startYear: '', endYear: '' });
export const newCertification = (): CertificationItem => ({ id: `cert-${Date.now()}`, name: '', issuingOrganization: '', issueDate: '', credentialId: '' });
export const newPublication = (): PublicationItem => ({ id: `pub-${Date.now()}`, title: '', journal: '', publicationDate: '', authors: '', abstractSnippet: '' });
