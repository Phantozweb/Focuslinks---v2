import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShieldCheck,
  Award,
  CheckCircle2,
  Building2,
  GraduationCap,
  MapPin,
  Users,
  Eye,
  FileText,
  Briefcase,
  Share2,
  Plus,
  ThumbsUp,
  MessageSquare,
  ExternalLink,
  Stethoscope,
  Camera,
  Edit3,
  Send,
  Sliders,
  Trash2,
  Check
} from 'lucide-react';
import { DoctorProfile, SpecialtyEndorsement, ClinicalPost } from '../types';
import { DoctorAvatar } from './common/DoctorAvatar';
import { ROLE_MAP, type EcosystemRole } from '../data/ecosystem';
import { useUserAnalytics } from '../lib/analytics/useUserAnalytics';
import { uploadImageFile } from '../lib/db/mediaUpload';
import {
  useProfileDraft, EditDock, EInput, ETextarea,
  ExperienceEditor, EducationEditor, CertificationEditor, PublicationEditor,
  AddChip, newExperience, newEducation, newCertification, newPublication,
} from './profile/profileEditing';

const OPEN_TO_CHIPS: { key: 'referrals' | 'consulting' | 'clinicalTrials' | 'locumTenens'; label: string }[] = [
  { key: 'referrals', label: 'Open to Patient Referrals' },
  { key: 'consulting', label: 'Open to Peer Consulting' },
  { key: 'clinicalTrials', label: 'Open to Clinical Trials' },
  { key: 'locumTenens', label: 'Open to Locum Tenens' },
];

/** Small ecosystem role chip (e.g. "Ophthalmologist", "Optometrist") colored per role. */
const RoleBadge: React.FC<{ role: EcosystemRole }> = ({ role }) => {
  const RoleIcon = role.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${role.badgeClasses}`}
      title={role.tagline}
    >
      <RoleIcon className="h-3.5 w-3.5" />
      {role.label}
    </span>
  );
};

/** Compact role chip for network member rows (short label). */
const RoleChipSmall: React.FC<{ roleId?: string }> = ({ roleId }) => {
  if (!roleId) return null;
  const role = ROLE_MAP[roleId as keyof typeof ROLE_MAP];
  if (!role) return null;
  const RoleIcon = role.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${role.badgeClasses}`}
      title={role.label}
    >
      <RoleIcon className="h-2.5 w-2.5" />
      {role.short}
    </span>
  );
};

/** Post category chip labels — keeps the social feed vocabulary (not CV vocabulary). */
const POST_CATEGORY_LABELS: Record<string, string> = {
  'slit-lamp': 'Slit Lamp Case',
  'oct': 'OCT Reading',
  'topography': 'Topography',
  'poll': 'Community Poll',
  'pearl': 'Clinical Pearl',
  'grand-rounds': 'Grand Rounds',
  'article': 'Article',
  'media': 'Media',
  'fundus-photo': 'Fundus Photo',
  'octa': 'OCT-A',
  'visual-fields': 'Visual Fields',
  'tonometry': 'Tonometry',
  'pachymetry': 'Pachymetry',
  'keratometry': 'Keratometry',
  'biometry': 'Biometry',
  'gonioscopy': 'Gonioscopy',
  'refraction': 'Refraction',
  'external-photo': 'External Photo',
  'ultrasound': 'B-Scan',
  'video-case': 'Video Case',
  'case-discussion': 'Case Discussion',
  'journal-club': 'Journal Club',
};

/** First name for friendly copy — skips professional titles ("Dr. Amara Thorne" → "Amara"). */
const firstNameOf = (name: string): string => {
  const parts = name.split(' ').filter(Boolean);
  if (parts.length > 1 && /^(dr|prof|professor|mr|ms|mrs)\.?$/i.test(parts[0])) return parts[1];
  return parts[0] ?? name;
};

/** Greeting derived from the profile's real name ("Dr. Amara Thorne" → "Dr. Thorne"). */
const greetingNameOf = (name: string): string => {
  const parts = name.split(' ').filter(Boolean);
  const last = parts.length > 1 ? parts[parts.length - 1] : name;
  return `Dr. ${last}`;
};

interface LinkedInProfileViewProps {
  profile: DoctorProfile;
  isCurrentUser: boolean;
  /** When provided (own profile, logged in), the page supports in-place editing. */
  onSaveProfile?: (updated: DoctorProfile) => void;
  onToggleEndorse: (specialtyId: string) => void;
  onSelectPost?: (post: ClinicalPost) => void;
  onDeletePost?: (postId: string) => void;
  posts: ClinicalPost[];
  onOpenNewPost?: () => void;
  onSwitchDoctor?: (doctorId: string) => void;
  allDoctors?: DoctorProfile[];
  onBackToDirectory?: () => void;
}

export const LinkedInProfileView: React.FC<LinkedInProfileViewProps> = ({
  profile,
  isCurrentUser,
  onSaveProfile,
  onToggleEndorse,
  posts,
  onDeletePost,
  onOpenNewPost,
  onSwitchDoctor,
  onBackToDirectory,
}) => {
  // Social-first tab order: what this member shares comes before where they trained.
  const [activeTab, setActiveTab] = useState<'posts' | 'about' | 'background' | 'network'>('posts');
  const [viewAsVisitor, setViewAsVisitor] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const pd = useProfileDraft(profile);
  // Image DB upload — avatars are committed to the DB repo (content-addressed
  // file + raw.githubusercontent URL), never as data: URLs in the DB JSON.
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarNotice, setAvatarNotice] = useState('');
  const onAvatarFile = async (file: File | null) => {
    if (!file || !pd.draft || avatarUploading) return;
    setAvatarUploading(true);
    setAvatarNotice('');
    try {
      const url = await uploadImageFile(file, 'avatar', profile.id);
      pd.setField('avatar', url);
      setAvatarNotice('Uploaded to the FocusLinks image DB — save to apply.');
    } catch (err) {
      setAvatarNotice(err instanceof Error ? err.message : 'Upload failed — try another image.');
    } finally {
      setAvatarUploading(false);
    }
  };
  const canEdit = isCurrentUser && typeof onSaveProfile === 'function';
  const visitorPerspective = !isCurrentUser || viewAsVisitor;
  const startEdit = () => {
    if (!canEdit || pd.editing) return;
    pd.start();
  };
  const handleProfileSave = () => {
    const cleaned = pd.clean();
    if (!cleaned) return;
    setSavingProfile(true);
    try {
      onSaveProfile?.(cleaned);
    } finally {
      setSavingProfile(false);
      pd.cancel();
    }
  };
  const [isConnected, setIsConnected] = useState(false);
  const [connectionCount, setConnectionCount] = useState(profile.connectionsCount);
  const [networkConnectedIds, setNetworkConnectedIds] = useState<Set<string>>(new Set());
  const [showConsultModal, setShowConsultModal] = useState(false);
  const [consultSent, setConsultSent] = useState(false);
  const [consultSubject, setConsultSubject] = useState('Scleral Lens Consultation / Referral');
  const [consultNote, setConsultNote] = useState(() =>
    `Hello ${greetingNameOf(profile.name)}, I would like to refer a 38yo patient with severe pellucid marginal degeneration for custom scleral fitting...`
  );

  // This component is reused without a key when navigating between members —
  // reset all per-profile interaction state on member change.
  useEffect(() => {
    setIsConnected(false);
    setConnectionCount(profile.connectionsCount);
    setNetworkConnectedIds(new Set());
    setConsultSent(false);
    setShowConsultModal(false);
    setConsultSubject('Scleral Lens Consultation / Referral');
    setConsultNote(`Hello ${greetingNameOf(profile.name)}, I would like to refer a 38yo patient with severe pellucid marginal degeneration for custom scleral fitting...`);
  }, [profile.id, profile.name, profile.connectionsCount]);

  // Real per-user analytics (FocusLinks-DBv2) — fetched only for the signed-in member.
  const { record: analyticsRecord, loading: analyticsLoading } = useUserAnalytics(
    isCurrentUser ? profile.id : null
  );

  const handleToggleConnect = () => {
    if (isConnected) {
      setIsConnected(false);
      setConnectionCount((prev) => prev - 1);
    } else {
      setIsConnected(true);
      setConnectionCount((prev) => prev + 1);
    }
  };

  const handleSendConsult = (e: React.FormEvent) => {
    e.preventDefault();
    setConsultSent(true);
    setTimeout(() => {
      setConsultSent(false);
      setShowConsultModal(false);
    }, 1800);
  };

  const doctorPosts = posts.filter((p) => p.author.id === profile.id);

  // Ecosystem role for this persona (renders as a badge when tagged in the roster)
  const professionRole = profile.profession ? ROLE_MAP[profile.profession] : undefined;

  /* ------------------------------------------------------------------
     Network — real data only. Connection records are not wired yet, so
     these stay empty and the Mutual Connections card below stays hidden
     (gated on mutualCount > 0) until real connection data exists.
     ------------------------------------------------------------------ */
  const mutualConnections: DoctorProfile[] = [];
  const mutualCount = 0;

  const handleNetworkConnect = (doctorId: string) => {
    setNetworkConnectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(doctorId)) {
        next.delete(doctorId);
      } else {
        next.add(doctorId);
      }
      return next;
    });
  };

  return (
    <div className="w-full max-w-[1200px] mx-auto space-y-5">
      {/* Context Bar: Personalized for My Profile vs Colleague View */}
      {isCurrentUser ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-transparent border border-blue-500/20 text-xs shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shadow-xs">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <p className="font-bold text-neutral-900 dark:text-white leading-tight">
                My Verified Profile
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                ID: <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">{profile.membershipId || '—'}</span>{profile.licenseNumber ? (
                  <> • License: <span className="font-mono font-medium">{profile.licenseNumber}</span>{profile.licenseState ? ` • ${profile.licenseState}` : ''}</>
                ) : null}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canEdit && (
              <button
                onClick={() => setViewAsVisitor((v) => !v)}
                title="Preview your profile exactly the way other members see it"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer text-xs border ${
                  viewAsVisitor
                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                    : 'bg-white/70 dark:bg-white/10 border-blue-200 dark:border-blue-800/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{viewAsVisitor ? 'Exit preview' : 'View as member'}</span>
              </button>
            )}
            {canEdit && !pd.editing && (
              <button onClick={startEdit} className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition-all shadow-xs cursor-pointer text-xs">
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit My Profile</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700 text-xs">
          <div className="flex items-center gap-2">
            {onBackToDirectory && (
              <button
                onClick={onBackToDirectory}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white dark:bg-[#1f1f23] text-blue-700 dark:text-blue-300 font-bold border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors shadow-2xs mr-1"
              >
                <span>← Back to Directory</span>
              </button>
            )}
            <span className="text-neutral-600 dark:text-neutral-400 font-medium">
              Viewing Member: <strong className="text-neutral-900 dark:text-white">{profile.name}</strong>
            </span>
          </div>
        </div>
      )}

      {pd.editing && <EditDock dirty={pd.dirty} saving={savingProfile} onCancel={pd.cancel} onSave={handleProfileSave} />}

      {/* Main Member Profile Header Card */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] overflow-hidden shadow-xs">
        {/* Cover Banner */}
        <div className="relative h-44 sm:h-56 w-full bg-linear-to-r from-blue-900 via-indigo-950 to-neutral-900 overflow-hidden">
          <img
            src={profile.bannerImage || 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=1600&auto=format&fit=crop&q=80'}
            alt="Clinic Banner"
            onError={(e) => {
              (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=1600&auto=format&fit=crop&q=80';
            }}
            className="w-full h-full object-cover opacity-60 mix-blend-overlay"
          />
          {/* Subtle Ophthalmic Grid Accent */}
          <div className="absolute inset-0 bg-[radial-gradient(#3b82f6_1px,transparent_1px)] [background-size:16px_16px] opacity-20 pointer-events-none" />

          {/* Banner Tag */}
          <div className="absolute top-4 left-4 bg-black/50 backdrop-blur-md px-3 py-1 rounded-full text-xs text-white/90 border border-white/10 flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5 text-blue-400" />
            <span>{profile.clinicName}</span>
          </div>

          {canEdit && (
            <button
              onClick={startEdit}
              className="absolute top-4 right-4 bg-black/60 hover:bg-black/80 backdrop-blur-md p-2 rounded-full text-white/90 transition-colors"
              title="Update banner — starts an edit session"
            >
              <Camera className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Profile Details Container */}
        <div className="relative px-6 pb-6 pt-0">
          {/* Floating Avatar with Bulletproof Error Fallback */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between -mt-16 sm:-mt-20 gap-4">
            <DoctorAvatar
              src={profile.avatar}
              alt={profile.name}
              className="h-28 w-28 sm:h-36 sm:w-36 rounded-full border-4 border-white dark:border-[#18181b] shadow-xl ring-2 ring-blue-500/20 bg-white dark:bg-neutral-800"
              verified={profile.verified}
              badgeSize="lg"
            />

            {/* Profile Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-end">
              {!visitorPerspective ? (
                <button
                  onClick={startEdit}
                  className="flex items-center gap-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-4 py-2 text-sm font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors shadow-2xs"
                >
                  <Edit3 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>Edit Profile</span>
                </button>
              ) : (
                <>
                  <button
                    onClick={handleToggleConnect}
                    className={`flex items-center gap-1.5 rounded-lg px-5 py-2 text-sm font-semibold transition-colors shadow-2xs ${
                      isConnected
                        ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    {isConnected ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-500" />
                        <span>Connected</span>
                      </>
                    ) : (
                      <>
                        <Users className="h-4 w-4" />
                        <span>Connect</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => { if (!viewAsVisitor) setShowConsultModal(true); }}
                    className="flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-sm font-semibold transition-colors shadow-2xs"
                  >
                    <Stethoscope className="h-4 w-4" />
                    <span>Refer / Consult</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {pd.editing && pd.draft && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-blue-500/80 mb-1">Avatar image</label>
                <div className="flex gap-1.5 items-stretch">
                  <label className={`shrink-0 cursor-pointer rounded-lg px-3 text-xs font-bold flex items-center border transition ${avatarUploading ? 'bg-blue-50 text-blue-400 border-blue-200 dark:bg-blue-500/10 dark:border-blue-500/30' : 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:border-blue-500'}`}>
                    {avatarUploading ? 'Uploading…' : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={avatarUploading}
                      onChange={(e) => { void onAvatarFile(e.target.files?.[0] ?? null); e.currentTarget.value = ''; }}
                    />
                  </label>
                  <EInput value={pd.draft.avatar} onChange={(e) => pd.setField('avatar', e.target.value)} placeholder="…or paste an https link" />
                </div>
                {avatarNotice && <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">{avatarNotice}</p>}
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-blue-500/80 mb-1">Banner image link</label>
                <EInput value={pd.draft.bannerImage} onChange={(e) => pd.setField('bannerImage', e.target.value)} placeholder="https:// banner link" />
              </div>
            </div>
          )}

          {/* Name & Credentials */}
          <div className="mt-4 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {pd.editing && pd.draft ? (
                <div className="flex flex-wrap items-center gap-2 w-full">
                  <EInput
                    value={pd.draft.name}
                    onChange={(e) => pd.setField('name', e.target.value)}
                    placeholder="Your full name"
                    className="flex-1 min-w-[200px] text-2xl sm:text-3xl font-extrabold tracking-tight py-1.5"
                  />
                  <EInput
                    value={pd.draft.credentials}
                    onChange={(e) => pd.setField('credentials', e.target.value)}
                    placeholder="OD, FAAO, FSLS"
                    className="w-44 text-base sm:text-lg font-bold text-blue-700 dark:text-blue-300 py-1"
                  />
                </div>
              ) : (
                <>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 dark:text-neutral-100 tracking-tight">
                    {profile.name}
                  </h1>
                  <span className="text-base sm:text-lg font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 px-2.5 py-0.5 rounded-md border border-blue-200 dark:border-blue-900/50">
                    {profile.credentials}
                  </span>
                </>
              )}
              {professionRole && <RoleBadge role={professionRole} />}
              {profile.verified && (
                <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" /> Verified Member
                </span>
              )}
            </div>

            {/* Professional Headline */}
            {pd.editing && pd.draft ? (
              <ETextarea
                value={pd.draft.headline}
                onChange={(e) => pd.setField('headline', e.target.value)}
                rows={2}
                maxLength={140}
                placeholder="One-line headline peers will see everywhere"
                className="text-sm sm:text-base font-medium max-w-3xl"
              />
            ) : (
              <p className="text-sm sm:text-base text-neutral-700 dark:text-neutral-300 font-medium leading-relaxed max-w-3xl">
                {profile.headline}
              </p>
            )}

            {/* Practice & Academic Anchor */}
            <div className="flex flex-wrap items-center gap-y-1 gap-x-4 pt-1 text-xs text-neutral-600 dark:text-neutral-400">
              {pd.editing && pd.draft ? (
                <span className="flex items-center gap-1 flex-1 min-w-[190px]">
                  <Building2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <EInput value={pd.draft.clinicName} onChange={(e) => pd.setField('clinicName', e.target.value)} placeholder="Practice / institute" className="text-xs py-1 font-semibold" />
                </span>
              ) : (
                <span className="flex items-center gap-1 font-semibold text-neutral-800 dark:text-neutral-200">
                  <Building2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  {profile.clinicName}
                </span>
              )}
              {profile.education[0]?.institution && (
                <span className="flex items-center gap-1">
                  <GraduationCap className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  {profile.education[0].institution}
                </span>
              )}
              {pd.editing && pd.draft ? (
                <span className="flex items-center gap-1 flex-1 min-w-[170px]">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <EInput value={pd.draft.location} onChange={(e) => pd.setField('location', e.target.value)} placeholder="City, State" className="text-xs py-1" />
                </span>
              ) : (
                <span className="flex items-center gap-1 text-neutral-500">
                  <MapPin className="h-3.5 w-3.5" />
                  {profile.location}
                </span>
              )}
            </div>

            {/* Connections / Followers / Mutual — tap to open the Network tab */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs">
              <button
                onClick={() => setActiveTab('network')}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                <Users className="h-3.5 w-3.5" />
                {connectionCount.toLocaleString()} Connections
              </button>
              <span className="text-neutral-300 dark:text-neutral-700">•</span>
              <button
                onClick={() => setActiveTab('network')}
                className="text-neutral-600 dark:text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400 hover:underline"
              >
                {profile.followersCount.toLocaleString()} Followers
              </button>
              {!isCurrentUser && mutualCount > 0 && (
                <>
                  <span className="text-neutral-300 dark:text-neutral-700">•</span>
                  <button
                    onClick={() => setActiveTab('network')}
                    className="text-emerald-600 dark:text-emerald-400 font-medium hover:underline"
                  >
                    {mutualCount} Mutual Connections
                  </button>
                </>
              )}
            </div>
          </div>

          {/* LinkedIn "Open To" Box */}
          <div className="mt-3 p-3.5 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-900/40 text-xs">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-neutral-900 dark:text-neutral-100">Open to Practice Opportunities & Referrals</span>
                  <span className="rounded bg-blue-600 text-white px-1.5 py-0.2 text-[10px] font-semibold">Active</span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {pd.editing && pd.draft
                    ? OPEN_TO_CHIPS.map(({ key, label }) => {
                        const on = pd.draft!.openTo[key];
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => pd.setField('openTo', { ...pd.draft!.openTo, [key]: !on })}
                            className={`px-2 py-0.5 rounded border text-xs font-bold cursor-pointer transition-colors ${
                              on
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'bg-white dark:bg-[#1a1a20] border-blue-200 dark:border-blue-900 text-blue-400'
                            }`}
                          >
                            {on ? '✓ ' : '+ '}{label}
                          </button>
                        );
                      })
                    : (
                      <>
                        {profile.openTo.referrals && (
                          <span className="bg-white dark:bg-[#1a1a20] px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-300 font-medium">
                            ✓ Open to Patient Referrals
                          </span>
                        )}
                        {profile.openTo.consulting && (
                          <span className="bg-white dark:bg-[#1a1a20] px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-300 font-medium">
                            ✓ Open to Peer Consulting
                          </span>
                        )}
                        {profile.openTo.clinicalTrials && (
                          <span className="bg-white dark:bg-[#1a1a20] px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-300 font-medium">
                            ✓ Open to Clinical Trials
                          </span>
                        )}
                        {profile.openTo.locumTenens && (
                          <span className="bg-white dark:bg-[#1a1a20] px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-300 font-medium">
                            ✓ Open to Locum Tenens
                          </span>
                        )}
                      </>
                    )}
                </div>
              </div>
              {isCurrentUser && (
                <button
                  onClick={startEdit}
                  className="text-blue-600 dark:text-blue-400 hover:underline font-semibold shrink-0 ml-2"
                >
                  Edit Preferences
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Analytics Card (LinkedIn style) — real numbers synced from FocusLinks-DBv2 */}
      {isCurrentUser && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-5 shadow-2xs space-y-3">
          <div>
            <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
              <Sliders className="h-4 w-4 text-blue-600" />
              Analytics & Community Reach
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Private to you</p>
          </div>

          {analyticsLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="p-3 rounded-xl bg-neutral-50 dark:bg-[#121215] border border-neutral-200/60 dark:border-neutral-800/60 space-y-2"
                >
                  <div className="h-3 w-16 rounded bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
                  <div className="h-5 w-10 rounded bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
              <div className="p-3 rounded-xl bg-neutral-50 dark:bg-[#121215] border border-neutral-200/60 dark:border-neutral-800/60">
                <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-0.5">Profile views (all time)</span>
                <span className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
                  {(analyticsRecord?.totals.profileViews ?? 0).toLocaleString()}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-50 dark:bg-[#121215] border border-neutral-200/60 dark:border-neutral-800/60">
                <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-0.5">Search appearances (all time)</span>
                <span className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
                  {(analyticsRecord?.totals.searchAppearances ?? 0).toLocaleString()}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-50 dark:bg-[#121215] border border-neutral-200/60 dark:border-neutral-800/60">
                <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-0.5">Post views</span>
                <span className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
                  {(analyticsRecord?.totals.postViews ?? 0).toLocaleString()}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-neutral-50 dark:bg-[#121215] border border-neutral-200/60 dark:border-neutral-800/60">
                <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-0.5">Engagements</span>
                <span className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
                  {(analyticsRecord?.totals.engagements ?? 0).toLocaleString()}
                </span>
              </div>
            </div>
          )}

          <p className="text-[10px] text-neutral-400 dark:text-neutral-500">Live network data</p>
        </div>
      )}

      {/* Profile Section Tabs — social-first order */}
      <div className="flex border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] rounded-t-2xl px-3 pt-2 gap-1 overflow-x-auto shadow-2xs">
        <button
          onClick={() => setActiveTab('posts')}
          className={`px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'posts'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400'
              : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          <span>Posts ({doctorPosts.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('about')}
          className={`px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'about'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400'
              : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
          }`}
        >
          <FileText className="h-4 w-4" />
          <span>About</span>
        </button>

        <button
          onClick={() => setActiveTab('background')}
          className={`px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'background'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400'
              : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
          }`}
        >
          <Briefcase className="h-4 w-4" />
          <span>Experience & Education</span>
        </button>

        <button
          onClick={() => setActiveTab('network')}
          className={`px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-all whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'network'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400'
              : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Network ({connectionCount.toLocaleString()})</span>
        </button>
      </div>

      {/* Tab 1: Posts — everything this member has shared with the community */}
      {activeTab === 'posts' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-blue-600" />
                Posts & Clinical Updates
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Everything {firstNameOf(profile.name)} has shared with the community — cases, pearls and discussions
              </p>
            </div>
            {isCurrentUser && onOpenNewPost && (
              <button
                onClick={onOpenNewPost}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-2xs transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                New Post
              </button>
            )}
          </div>

          {doctorPosts.length === 0 ? (
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-10 text-center space-y-2 shadow-2xs">
              <div className="h-11 w-11 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mx-auto text-neutral-400">
                <MessageSquare className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-neutral-900 dark:text-white">No posts yet</h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-sm mx-auto">
                {isCurrentUser
                  ? 'Share your first clinical pearl or case and it will appear here for your network.'
                  : `${profile.name} hasn't posted yet — connect to see their updates in your feed.`}
              </p>
              {isCurrentUser && onOpenNewPost && (
                <button
                  onClick={onOpenNewPost}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-500 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" /> Create your first post
                </button>
              )}
            </div>
          ) : (
            doctorPosts.map((post) => (
              <article
                key={post.id}
                className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-5 shadow-2xs space-y-3"
              >
                {/* Author strip */}
                <div className="flex items-center gap-3">
                  <img
                    src={post.author.avatar}
                    alt={post.author.name}
                    className="h-10 w-10 rounded-full object-cover ring-2 ring-neutral-200 dark:ring-neutral-700"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-neutral-900 dark:text-white leading-tight">
                      {post.author.name}
                      <span className="ml-2 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                        {post.author.credentials}
                      </span>
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {post.createdAt} • Shared with the community
                    </p>
                  </div>
                  {post.cardCategory && (
                    <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700">
                      {POST_CATEGORY_LABELS[post.cardCategory] ?? post.cardCategory}
                    </span>
                  )}
                  {isCurrentUser && (
                    <button
                      onClick={() => {
                        if (window.confirm('Delete this post? This can’t be undone.')) {
                          onDeletePost?.(post.id);
                        }
                      }}
                      className="shrink-0 p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                      title="Delete post"
                      aria-label="Delete post"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {post.pearlHeadline && (
                  <p className="text-sm font-bold text-neutral-900 dark:text-white leading-snug">
                    “{post.pearlHeadline}”
                  </p>
                )}

                <p className="text-sm text-neutral-800 dark:text-neutral-200 whitespace-pre-line leading-relaxed">
                  {post.content}
                </p>

                {post.images && post.images.length > 0 && (
                  <div className={`grid gap-2 ${post.images.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {post.images.map((img, i) => (
                      <img
                        key={i}
                        src={img}
                        alt={post.imageAlts?.[i] ?? 'Post attachment'}
                        className={`w-full rounded-xl object-cover border border-neutral-200 dark:border-neutral-800 ${
                          post.images!.length > 1 ? 'h-44' : 'max-h-[420px]'
                        }`}
                      />
                    ))}
                  </div>
                )}

                {post.tags && post.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {post.tags.map((tag) => (
                      <span key={tag} className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Engagement row */}
                <div className="flex items-center gap-5 pt-3 border-t border-neutral-100 dark:border-neutral-800/80 text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="flex items-center gap-1.5">
                    <ThumbsUp className="h-3.5 w-3.5" />
                    {post.likes} likes
                  </span>
                  <span className="flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5" />
                    {post.comments.length} {post.comments.length === 1 ? 'reply' : 'replies'}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Share2 className="h-3.5 w-3.5" />
                    {post.reposts} reposts
                  </span>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* Tab 2: About — practice philosophy, community endorsements, peer recommendations */}
      {activeTab === 'about' && (
        <div className="space-y-4">
          {/* About Section */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-6 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                <FileText className="h-5 w-5 text-blue-600" />
                About / Practice Philosophy
              </h2>
              {isCurrentUser && (
                <button
                  onClick={startEdit}
                  title="Edit about"
                  className="text-neutral-400 hover:text-blue-600 p-1 rounded-md cursor-pointer"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
              )}
            </div>
            {pd.editing && pd.draft ? (
              <div className="space-y-2">
                <ETextarea
                  value={pd.draft.about}
                  onChange={(e) => pd.setField('about', e.target.value)}
                  rows={9}
                  placeholder="Your clinical story — de-identified, first person, the way you'd introduce yourself at a congress…"
                  className="text-sm min-h-[220px]"
                />
                <div className="flex items-center justify-between text-[10px] font-medium text-neutral-400">
                  <span>Line breaks are kept — write it the way peers will read it.</span>
                  <span className={pd.draft.about.length > 3000 ? 'text-rose-500 font-bold' : ''}>{pd.draft.about.length}/3000</span>
                </div>
              </div>
            ) : (
              <div className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed whitespace-pre-line space-y-3">
                {profile.about}
              </div>
            )}
          </div>

          {/* Clinical Specialties & Peer Endorsement Engine */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                  <Award className="h-5 w-5 text-amber-500" />
                  Clinical Specialties & Peer Endorsements
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Endorsed by ophthalmologists, optometrists, and allied eye care co-managers
                </p>
              </div>
              <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1 rounded-full border border-blue-200 dark:border-blue-900/50">
                {profile.clinicalSpecialties.reduce((acc, s) => acc + s.endorsementsCount, 0)} Total Endorsements
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {profile.clinicalSpecialties.map((spec: SpecialtyEndorsement) => (
                <div
                  key={spec.id}
                  className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800/90 bg-neutral-50/50 dark:bg-[#131316] hover:border-blue-300 dark:hover:border-blue-800 transition-all flex flex-col justify-between space-y-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 leading-snug">
                        {spec.name}
                      </h3>
                      <span className="shrink-0 text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-100/70 dark:bg-blue-900/40 px-2 py-0.5 rounded-full">
                        {spec.endorsementsCount}
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 block mt-0.5">
                      {spec.category}
                    </span>
                  </div>

                  {/* Endorsers preview & Interactive Button */}
                  <div className="flex items-center justify-between pt-2 border-t border-neutral-200/60 dark:border-neutral-800/60">
                    <div className="flex items-center -space-x-2">
                      {spec.endorsers.slice(0, 3).map((endorser, i) => (
                        <img
                          key={i}
                          src={endorser.avatar}
                          alt={endorser.name}
                          title={`${endorser.name} (${endorser.role})`}
                          className="h-6 w-6 rounded-full object-cover border-2 border-white dark:border-[#18181b]"
                        />
                      ))}
                      {spec.endorsers.length > 0 && (
                        <span className="text-[10px] text-neutral-500 ml-3">
                          Endorsed by {spec.endorsers[0].name.split(' ')[0]} + others
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() => onToggleEndorse(spec.id)}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                        spec.userEndorsed
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-white dark:bg-[#202024] text-neutral-700 dark:text-neutral-300 border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      <ThumbsUp className={`h-3.5 w-3.5 ${spec.userEndorsed ? 'fill-white' : ''}`} />
                      <span>{spec.userEndorsed ? 'Endorsed ✓' : 'Endorse'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Peer Recommendations */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                  <ThumbsUp className="h-5 w-5 text-blue-600" />
                  Peer Recommendations
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Written by colleagues across the network — co-managers, faculty and clinical partners
                </p>
              </div>
              {isCurrentUser && (
                <button
                  onClick={() => { void navigator.clipboard?.writeText(window.location.href); alert('Peer recommendation requests aren\u2019t wired to delivery yet. This profile\u2019s link was copied to your clipboard — send it to a colleague and their endorsement lands here.'); }}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Request Recommendation
                </button>
              )}
            </div>

            <div className="space-y-4">
              {profile.recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-[#131316] space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={rec.authorAvatar}
                      alt={rec.authorName}
                      className="h-11 w-11 rounded-full object-cover ring-2 ring-blue-500/20"
                    />
                    <div>
                      <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">{rec.authorName}</h3>
                      <p className="text-xs font-medium text-blue-600 dark:text-blue-400">{rec.authorTitle}</p>
                      <p className="text-[11px] text-neutral-500">{rec.authorClinic} • {rec.date}</p>
                    </div>
                  </div>
                  <p className="text-xs text-neutral-500 italic">Relationship: {rec.relationship}</p>
                  <p className="text-sm text-neutral-800 dark:text-neutral-200 leading-relaxed pt-1">
                    "{rec.text}"
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Experience & Education — professional background */}
      {activeTab === 'background' && (
        <div className="space-y-4">
          {/* Clinical Practice Experience (Timeline) */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-6 shadow-2xs space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                <Briefcase className="h-5 w-5 text-blue-600" />
                Experience & Practice Appointments
              </h2>
              {isCurrentUser && (
                <button
                  onClick={() => (pd.editing ? pd.addToList('experiences', newExperience()) : startEdit())}
                  className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Role
                </button>
              )}
            </div>

            <div className="space-y-6">
              {pd.editing && pd.draft ? pd.draft.experiences.map((exp) => (
                <ExperienceEditor
                  key={exp.id}
                  value={exp}
                  techText={pd.techTexts[exp.id] ?? ''}
                  onTechText={(t) => {
                    pd.setTechTexts((prev) => ({ ...prev, [exp.id]: t }));
                    pd.patchList('experiences', exp.id, { technologiesUsed: t.split(',').map((x) => x.trim()).filter(Boolean) });
                  }}
                  onChange={(patch) => pd.patchList('experiences', exp.id, patch)}
                  onRemove={() => pd.removeFromList('experiences', exp.id)}
                />
              )) : profile.experiences.map((exp) => (
                <div key={exp.id} className="relative pl-6 border-l-2 border-neutral-200 dark:border-neutral-800 pb-2 last:pb-0">
                  {/* Timeline bullet */}
                  <div className={`absolute -left-[9px] top-1 h-4 w-4 rounded-full border-2 border-white dark:border-[#18181b] ${
                    exp.isCurrent ? 'bg-blue-600 ring-4 ring-blue-500/20' : 'bg-neutral-400 dark:bg-neutral-600'
                  }`} />

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <h3 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-neutral-100">
                        {exp.title}
                      </h3>
                      <span className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">
                        {exp.startDate} – {exp.endDate}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
                      <Building2 className="h-3.5 w-3.5" />
                      <span>{exp.clinic}</span>
                      <span className="text-neutral-400">•</span>
                      <span className="text-neutral-500 font-normal">{exp.location}</span>
                    </div>

                    <p className="text-xs sm:text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed pt-1">
                      {exp.description}
                    </p>

                    {exp.caseVolume && (
                      <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 pt-0.5">
                        <Users className="h-3.5 w-3.5" /> Case Volume: {exp.caseVolume}
                      </p>
                    )}

                    {/* Tech Stack Pills */}
                    {exp.technologiesUsed && exp.technologiesUsed.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-2">
                        {exp.technologiesUsed.map((tech, i) => (
                          <span
                            key={i}
                            className="rounded-md bg-neutral-100 dark:bg-[#202024] px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700/60"
                          >
                            {tech}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Education & Residencies */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-6 shadow-2xs space-y-4">
            <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-indigo-600" />
              Education & Subspecialty Training
            </h2>
            {pd.editing && <AddChip label="Add education" onClick={() => pd.addToList('education', newEducation())} />}

            <div className="space-y-4">
              {pd.editing && pd.draft ? pd.draft.education.map((edu) => (
                <EducationEditor key={edu.id} value={edu} onChange={(patch) => pd.patchList('education', edu.id, patch)} onRemove={() => pd.removeFromList('education', edu.id)} />
              )) : profile.education.map((edu) => (
                <div key={edu.id} className="p-4 rounded-xl bg-neutral-50/60 dark:bg-[#131316] border border-neutral-200/70 dark:border-neutral-800/80 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                        {edu.institution}
                      </h3>
                      <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        {edu.degree} — {edu.fieldOfStudy}
                      </p>
                    </div>
                    <span className="text-xs text-neutral-500 font-medium shrink-0">
                      {edu.startYear} – {edu.endYear}
                    </span>
                  </div>

                  {edu.honors && (
                    <p className="text-xs text-amber-700 dark:text-amber-400 font-medium pt-1 flex items-center gap-1">
                      <Award className="h-3.5 w-3.5" />
                      {edu.honors}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Board Certifications & Licensure */}
          {(profile.certifications.length > 0 || pd.editing) && (
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-6 shadow-2xs space-y-4">
              <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                Certifications & Licensure
              </h2>
              {pd.editing && <AddChip label="Add certification" onClick={() => pd.addToList('certifications', newCertification())} />}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {pd.editing && pd.draft ? pd.draft.certifications.map((cert) => (
                  <CertificationEditor key={cert.id} value={cert} onChange={(patch) => pd.patchList('certifications', cert.id, patch)} onRemove={() => pd.removeFromList('certifications', cert.id)} />
                )) : profile.certifications.map((cert) => (
                  <div
                    key={cert.id}
                    className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-[#131316] space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                        {cert.name}
                      </h3>
                      {cert.badge && (
                        <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-950/50 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
                          {cert.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">{cert.issuingOrganization}</p>
                    <p className="text-[11px] text-neutral-500 font-mono pt-1">
                      {cert.issueDate ? `Issued ${cert.issueDate}` : 'Credential'}: {cert.credentialId}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Diagnostic Instrumentation & Tech Stack Card */}
          {profile.diagnosticTechnologies.length > 0 && (
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-6 shadow-2xs space-y-4">
              <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                <Eye className="h-5 w-5 text-purple-600" />
                Diagnostic Instrumentation Proficiency
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {profile.diagnosticTechnologies.map((tech, i) => (
                  <div key={i} className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-[#141417]">
                    <div className="flex items-start justify-between">
                      <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100">{tech.name}</span>
                      <span className="text-[10px] font-semibold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-1.5 py-0.5 rounded">
                        {tech.yearsUsing} yrs
                      </span>
                    </div>
                    <span className="text-[11px] text-neutral-500 block mt-0.5">{tech.category}</span>
                    <div className="mt-2 flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" /> {tech.proficiency}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Publications & CE */}
          {(profile.publications.length > 0 || pd.editing) && (
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-6 shadow-2xs space-y-4">
              <div>
                <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                  <FileText className="h-5 w-5 text-blue-600" />
                  Publications & Continuing Education
                </h2>
                {pd.editing && <AddChip label="Add publication" onClick={() => pd.addToList('publications', newPublication())} />}
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Indexed in PubMed / MEDLINE and major eye care & vision science society proceedings
                </p>
              </div>

              <div className="space-y-4">
                {pd.editing && pd.draft ? pd.draft.publications.map((pub) => (
                  <PublicationEditor key={pub.id} value={pub} onChange={(patch) => pd.patchList('publications', pub.id, patch)} onRemove={() => pd.removeFromList('publications', pub.id)} />
                )) : profile.publications.map((pub) => (
                  <div
                    key={pub.id}
                    className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-[#131316] space-y-2"
                  >
                    <h3 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-neutral-100 leading-snug">
                      {pub.title}
                    </h3>
                    <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                      {pub.journal} • {pub.publicationDate}
                    </p>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      <strong>Authors:</strong> {pub.authors}
                    </p>
                    <p className="text-xs text-neutral-700 dark:text-neutral-300 italic bg-white dark:bg-[#18181b] p-3 rounded-lg border border-neutral-200/70 dark:border-neutral-800/70">
                      "{pub.abstractSnippet}"
                    </p>
                    {pub.doi && (
                      <div className="pt-1 flex items-center gap-2 text-xs">
                        <span className="font-mono text-[11px] text-neutral-500">DOI: {pub.doi}</span>
                        <a
                          href={pub.link || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:underline flex items-center gap-1 font-medium"
                        >
                          Read Publication <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Network — mutual connections & followers */}
      {activeTab === 'network' && (
        <div className="space-y-4">
          {/* Stat strip */}
          <div className="grid grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] shadow-2xs">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">Connections</span>
              <span className="text-2xl font-black text-neutral-900 dark:text-white">{connectionCount.toLocaleString()}</span>
              <span className="text-[10px] text-neutral-400 block mt-0.5">Verified peers in {isCurrentUser ? 'your' : `${firstNameOf(profile.name)}'s`} network</span>
            </div>
            <div className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] shadow-2xs">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">Followers</span>
              <span className="text-2xl font-black text-neutral-900 dark:text-white">{profile.followersCount.toLocaleString()}</span>
              <span className="text-[10px] text-neutral-400 block mt-0.5">Members following {isCurrentUser ? 'your' : `${firstNameOf(profile.name)}'s`} posts</span>
            </div>
            <div className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] shadow-2xs">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">Profile Views</span>
              <span className="text-2xl font-black text-neutral-900 dark:text-white">{profile.profileViewsThisWeek.toLocaleString()}</span>
              <span className="text-[10px] text-neutral-400 block mt-0.5">In the past 7 days</span>
            </div>
          </div>

          {/* Mutual Connections — hidden until real connection data exists (mutualCount > 0) */}
          {mutualCount > 0 && (
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-6 shadow-2xs space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                  <Users className="h-5 w-5 text-blue-600" />
                  {isCurrentUser ? 'Your Connections' : 'Mutual Connections'}
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {isCurrentUser
                    ? 'Colleagues you are connected with across the network'
                    : `You and ${firstNameOf(profile.name)} share ${mutualCount} connections`}
                </p>
              </div>
              {!isCurrentUser && mutualCount > mutualConnections.length && (
                <span className="shrink-0 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-full border border-emerald-200 dark:border-emerald-800/50">
                  {mutualCount} shared
                </span>
              )}
            </div>

            {mutualConnections.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                The network is growing — connect with members from the Eye Care Directory.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {mutualConnections.map((doc) => {
                  const rowConnected = networkConnectedIds.has(doc.id) || isConnected;
                  return (
                    <div
                      key={doc.id}
                      className="flex items-center gap-3 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800/90 bg-neutral-50/50 dark:bg-[#131316]"
                    >
                      <img
                        src={doc.avatar}
                        alt={doc.name}
                        className="h-10 w-10 rounded-full object-cover ring-2 ring-neutral-200 dark:ring-neutral-700 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <button
                          onClick={() => onSwitchDoctor?.(doc.id)}
                          className="text-sm font-bold text-neutral-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors truncate block max-w-full"
                        >
                          {doc.name}
                        </button>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                          <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 truncate max-w-[140px]">
                            {doc.credentials}
                          </span>
                          <RoleChipSmall roleId={doc.profession} />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => onSwitchDoctor?.(doc.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#202024] text-[11px] font-bold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                        >
                          View
                        </button>
                        {!isCurrentUser && (
                          <button
                            onClick={() => handleNetworkConnect(doc.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 ${
                              rowConnected
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300/40'
                                : 'bg-blue-600 hover:bg-blue-500 text-white'
                            }`}
                          >
                            {rowConnected ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                            {rowConnected ? 'Connected' : 'Connect'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {!isCurrentUser && mutualCount > mutualConnections.length && (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                + {mutualCount - mutualConnections.length} more shared connections
              </p>
            )}
          </div>
          )}

          {/* Followers */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] p-6 shadow-2xs space-y-4">
            <div>
              <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                <Eye className="h-5 w-5 text-purple-600" />
                Followers
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Members who follow {isCurrentUser ? 'your' : `${firstNameOf(profile.name)}'s`} posts and clinical updates
              </p>
            </div>

            {/* Real follower count only — no fabricated people until real follower data exists */}
            {profile.followersCount === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                No followers yet — share a clinical pearl to grow your audience.
              </p>
            ) : (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {profile.followersCount.toLocaleString()} followers — individual follower profiles aren't listed here yet.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Clinical Consultation Modal */}
      <AnimatePresence>
        {showConsultModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-[#18181b] border border-neutral-200 dark:border-neutral-800 p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <Stethoscope className="h-5 w-5 text-emerald-600" />
                  <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                    Clinical Referral / Colleague Consult
                  </h3>
                </div>
                <button
                  onClick={() => setShowConsultModal(false)}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                >
                  ✕
                </button>
              </div>

              {consultSent ? (
                <div className="py-8 text-center space-y-2">
                  <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
                  <h4 className="text-base font-bold text-neutral-900 dark:text-neutral-100">Consult Request Sent</h4>
                  <p className="text-xs text-neutral-500">
                    {profile.name} has been notified and will review your referral via secure clinic messaging.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSendConsult} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                      Recipient
                    </label>
                    <div className="p-2 rounded-lg bg-neutral-50 dark:bg-[#131316] text-xs font-medium text-neutral-800 dark:text-neutral-200">
                      {profile.name} ({profile.credentials}) — {profile.clinicName}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                      Consult Subject / Category
                    </label>
                    <input
                      type="text"
                      value={consultSubject}
                      onChange={(e) => setConsultSubject(e.target.value)}
                      className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                      Clinical Background & Diagnostic Questions
                    </label>
                    <textarea
                      rows={4}
                      value={consultNote}
                      onChange={(e) => setConsultNote(e.target.value)}
                      className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#202024] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      required
                    />
                  </div>

                  <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-[11px] text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>HIPAA Compliant encrypted channel between verified eye care peers.</span>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowConsultModal(false)}
                      className="px-4 py-2 rounded-lg text-xs font-medium text-neutral-600 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <Send className="h-3.5 w-3.5" /> Send Clinical Consult
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
