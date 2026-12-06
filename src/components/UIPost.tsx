import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Search,
  X,
  Sparkles,
  BookOpen,
  BarChart2,
  Stethoscope,
  Images,
  Camera,
  ShieldCheck,
  Upload,
  Plus,
  Trash2,
  Clock,
  Globe,
  Tag,
  ChevronDown,
  Check,
  AlertCircle,
  Type as TypeIcon,
  AlignLeft,
  ListOrdered,
  Calendar,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  History,
  Image as ImageIcon,
  Link2,
  Info,
  Eye,
  Microscope,
  ClipboardCheck,
  ListChecks,
  ChevronRight,
  Heart,
  MessageCircle,
  Repeat2,
  Bookmark,
  User as UserIcon,
} from 'lucide-react';
import { DoctorProfile, ClinicalPost, ClinicalArticleSection } from '../types';
import { ROLE_MAP, type EcosystemRoleId } from '../data/ecosystem';
import { PostMediaGrid } from './feed/PostMediaGrid';
import { DoctorAvatar } from './common/DoctorAvatar';

/* ================================================================== */
/*  TYPES & CONSTANTS                                                  */
/* ================================================================== */

export type UIPostType = 'pearl' | 'media' | 'case' | 'poll' | 'article';

/**
 * Optional DB sync status, owned by App and passed down for display only.
 * The composer never blocks closing on sync — App owns the lifecycle.
 */
export type UIPostSyncState = 'idle' | 'syncing' | 'synced' | 'queued' | 'failed';

export interface UIPostProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: DoctorProfile;
  onSubmitPost: (newPost: Partial<ClinicalPost>) => Promise<'dispatched' | 'unconfigured' | 'failed'> | void;
  initialMode?: UIPostType;
  /** Optional DB sync chip (App-owned). 'idle' renders nothing. */
  syncState?: UIPostSyncState;
}

interface ComposerImage {
  id: string;
  src: string;
  alt: string;
}

/* ---------------- case category chips ---------------- */
/* Derived strictly from the existing ClinicalPost cardCategory union —
   no invented taxonomy. These are the scan-style categories the case
   composer can target (labels reuse the feed filter vocabulary). */
type ClinicalCardCategory = NonNullable<ClinicalPost['cardCategory']>;
export type CaseScanCategory = Extract<
  ClinicalCardCategory,
  'oct' | 'slit-lamp' | 'topography' | 'grand-rounds' | 'fundus-photo' | 'octa'
  | 'visual-fields' | 'tonometry' | 'pachymetry' | 'keratometry' | 'biometry'
  | 'gonioscopy' | 'refraction' | 'external-photo' | 'ultrasound' | 'video-case'
  | 'case-discussion' | 'journal-club'
>;

/**
 * The full case taxonomy — 18 clinical categories, not four. Grouped so the
 * picker reads like the clinic, not a tag dump.
 */
const CASE_CATEGORY_GROUPS: { group: string; options: { value: CaseScanCategory; label: string }[] }[] = [
  {
    group: 'Imaging & Diagnostics',
    options: [
      { value: 'oct', label: 'AS-OCT & Scans' },
      { value: 'octa', label: 'OCT Angiography' },
      { value: 'fundus-photo', label: 'Fundus Photography' },
      { value: 'slit-lamp', label: 'Slit-Lamp Bio' },
      { value: 'topography', label: 'Corneal Topography' },
      { value: 'visual-fields', label: 'Visual Fields / Perimetry' },
      { value: 'tonometry', label: 'Tonometry & IOP' },
      { value: 'pachymetry', label: 'Pachymetry' },
      { value: 'keratometry', label: 'Keratometry' },
      { value: 'biometry', label: 'Biometry / IOL' },
      { value: 'gonioscopy', label: 'Gonioscopy' },
      { value: 'refraction', label: 'Refraction & RX' },
      { value: 'external-photo', label: 'External / Adnexal Photo' },
      { value: 'ultrasound', label: 'B-Scan Ultrasound' },
    ],
  },
  {
    group: 'Teaching & Discussion',
    options: [
      { value: 'grand-rounds', label: 'Grand Rounds' },
      { value: 'case-discussion', label: 'Open Case Discussion' },
      { value: 'journal-club', label: 'Journal Club' },
      { value: 'video-case', label: 'Video Case' },
    ],
  },
];
const CASE_CATEGORY_OPTIONS = CASE_CATEGORY_GROUPS.flatMap((g) => g.options);

/* ---------------- draft persistence ---------------- */
const DRAFT_STORAGE_KEY = 'focuslinks-draft-post-v1';
const DRAFT_VERSION = 1;
const DRAFT_SAVE_DEBOUNCE_MS = 400;
/** Soft (non-blocking) counter ceiling for long-form body textareas. */
const SOFT_BODY_MAX = 8000;

/** Shape persisted under `focuslinks-draft-post-v1`. All fields restored on open. */
interface UIPostDraft {
  version: number;
  savedAt: number;
  activeType: UIPostType;
  pearlHeadline: string;
  pearlBody: string;
  attachedImages: ComposerImage[];
  mediaCaption: string;
  caseComplaint: string;
  patientAgeSex: string;
  instrumentUsed: string;
  visualAcuity: string;
  intraocularPressure: string;
  diagnosisType: 'Definitive' | 'Differential / Peer Review' | 'Case Showcase';
  caseCategory: CaseScanCategory;
  caseBody: string;
  pollQuestion: string;
  pollOptions: string[];
  pollMultipleChoice: boolean;
  pollEndsIn: '1 day' | '3 days' | '1 week';
  pollContext: string;
  articleTitle: string;
  articleSubtitle: string;
  articleAbstract: string;
  articleSections: { id: string; heading: string; body: string }[];
  articleCitations: string;
  tags: string[];
}

const parseStoredDraft = (raw: string): UIPostDraft | null => {
  try {
    const parsed = JSON.parse(raw) as Partial<UIPostDraft> | null;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== DRAFT_VERSION) return null;
    return parsed as UIPostDraft;
  } catch {
    return null;
  }
};

const formatDraftTime = (ts: number) => {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  } catch {
    return '';
  }
};

interface PostFormatDef {
  id: UIPostType;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  /** selected tile border + tint */
  selected: string;
  /** icon tile colors */
  iconTile: string;
  /** publish button */
  publishBtn: string;
}

const POST_FORMATS: PostFormatDef[] = [
  {
    id: 'pearl',
    label: 'Clinical Pearl',
    hint: 'Short, high-yield insight',
    icon: Sparkles,
    selected:
      'border-amber-400 dark:border-amber-500/70 bg-amber-50/80 dark:bg-amber-950/30 ring-1 ring-amber-300 dark:ring-amber-500/40',
    iconTile: 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400',
    publishBtn:
      'bg-amber-500 hover:bg-amber-600 text-white shadow-amber-500/25 focus-visible:ring-amber-500',
  },
  {
    id: 'media',
    label: 'Photo / Media',
    hint: 'Share clinic photos & scans',
    icon: Images,
    selected:
      'border-blue-400 dark:border-blue-500/70 bg-blue-50/80 dark:bg-blue-950/30 ring-1 ring-blue-300 dark:ring-blue-500/40',
    iconTile: 'bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400',
    publishBtn:
      'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-blue-500/25 focus-visible:ring-blue-500',
  },
  {
    id: 'case',
    label: 'Case Report',
    hint: 'Structured clinical case',
    icon: Stethoscope,
    selected:
      'border-emerald-400 dark:border-emerald-500/70 bg-emerald-50/80 dark:bg-emerald-950/30 ring-1 ring-emerald-300 dark:ring-emerald-500/40',
    iconTile: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400',
    publishBtn:
      'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/25 focus-visible:ring-emerald-500',
  },
  {
    id: 'poll',
    label: 'Poll',
    hint: 'Peer consensus vote',
    icon: BarChart2,
    selected:
      'border-purple-400 dark:border-purple-500/70 bg-purple-50/80 dark:bg-purple-950/30 ring-1 ring-purple-300 dark:ring-purple-500/40',
    iconTile: 'bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400',
    publishBtn:
      'bg-purple-600 hover:bg-purple-700 text-white shadow-purple-500/25 focus-visible:ring-purple-500',
  },
  {
    id: 'article',
    label: 'Article',
    hint: 'Long-form, sections & refs',
    icon: BookOpen,
    selected:
      'border-indigo-400 dark:border-indigo-500/70 bg-indigo-50/80 dark:bg-indigo-950/30 ring-1 ring-indigo-300 dark:ring-indigo-500/40',
    iconTile: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400',
    publishBtn:
      'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-500/25 focus-visible:ring-indigo-500',
  },
];

const SUGGESTED_TAGS = [
  '#OptometryPearls',
  '#SlitLamp',
  '#Myopia',
  '#ScleralLens',
  '#Glaucoma',
  '#RetinaImaging',
  '#DryEye',
  '#OrthoK',
  '#CornealTopography',
  '#NeuroOptometry',
];

const MAX_MEDIA_IMAGES = 6;
const MAX_CASE_IMAGES = 4;
const MAX_TAGS = 8;

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]):not([tabindex="-1"]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/* ================================================================== */
/*  SMALL LOCAL UI HELPERS                                             */
/* ================================================================== */

const inputBase =
  'w-full rounded-xl border bg-neutral-50/50 dark:bg-[#18181b] px-3.5 py-2.5 text-xs sm:text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:border-blue-500 transition-colors';
const inputError =
  'border-rose-400 dark:border-rose-500/70 bg-rose-50/40 dark:bg-rose-950/20';
const inputOk = 'border-neutral-200 dark:border-neutral-800';

const FieldError: React.FC<{ id: string; message?: string }> = ({ id, message }) => {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
      <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
};

/** Tiny inline ecosystem role badge — renders only when the profile carries a `profession`. */
const AuthorRoleChip: React.FC<{ profession?: EcosystemRoleId }> = ({ profession }) => {
  if (!profession) return null;
  const role = ROLE_MAP[profession];
  if (!role) return null;
  return (
    <span
      title={role.label}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold leading-none ${role.badgeClasses}`}
    >
      {role.short}
    </span>
  );
};

const CharCount: React.FC<{ value: string; max: number }> = ({ value, max }) => {
  const len = value.length;
  const near = len > max * 0.9;
  return (
    <span
      className={`text-[10px] font-semibold tabular-nums ${
        near ? 'text-amber-600 dark:text-amber-400' : 'text-neutral-400 dark:text-neutral-500'
      }`}
    >
      {len} / {max}
    </span>
  );
};

/** Soft counter — advisory only, never blocks typing. Warns near the limit, flags over it. */
const SoftCharCount: React.FC<{ value: string; max: number }> = ({ value, max }) => {
  const len = value.length;
  const over = len > max;
  const near = !over && len > max * 0.9;
  return (
    <span
      className={`text-[10px] font-semibold tabular-nums ${
        over
          ? 'text-rose-600 dark:text-rose-400'
          : near
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-neutral-400 dark:text-neutral-500'
      }`}
    >
      {len} / {max}
      {over ? ' · over soft limit' : ''}
    </span>
  );
};

const FieldLabel: React.FC<{
  htmlFor: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
  accent?: string;
  requiredHint?: boolean;
  right?: React.ReactNode;
}> = ({ htmlFor, children, icon, accent = 'text-neutral-600 dark:text-neutral-300', requiredHint, right }) => (
  <div className="mb-1.5 flex items-center justify-between gap-2">
    <label htmlFor={htmlFor} className={`flex items-center gap-1.5 text-xs font-bold ${accent}`}>
      {icon}
      <span>{children}</span>
      {requiredHint && (
        <span className="font-medium text-neutral-400 dark:text-neutral-500">(required)</span>
      )}
    </label>
    {right}
  </div>
);

/**
 * Image with a graceful broken-URL fallback. Used for URL-sourced media so a
 * dead link never renders as a broken image icon in the editor or the preview.
 */
const SafeImg: React.FC<{
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  onBroken?: (src: string) => void;
}> = ({ src, alt, className = '', fallbackLabel = 'Image unavailable — check the URL', onBroken }) => {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [src]);

  if (broken) {
    return (
      <div
        role="img"
        aria-label={fallbackLabel}
        className={`flex flex-col items-center justify-center gap-1 bg-neutral-200 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 ${className}`}
      >
        <ImageIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="px-1.5 text-center text-[9px] font-semibold leading-tight">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => {
        setBroken(true);
        onBroken?.(src);
      }}
      className={className}
    />
  );
};

/** Compact attached-image row used by case / pearl / article (alt optional). */
const CompactImageList: React.FC<{
  images: ComposerImage[];
  label: string;
  onRemove: (id: string) => void;
  onAltChange: (id: string, alt: string) => void;
  onMarkBroken: (src: string) => void;
}> = ({ images, label, onRemove, onAltChange, onMarkBroken }) => (
  <ul className="space-y-2" aria-label={label}>
    {images.map((img, idx) => (
      <li
        key={img.id}
        className="flex items-center gap-3 p-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b]"
      >
        <div className="h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-neutral-200/70 dark:border-neutral-700/70">
          <SafeImg
            src={img.src}
            alt={img.alt.trim() || `Attached image ${idx + 1}`}
            className="h-12 w-16 object-cover"
            fallbackLabel="Unavailable"
            onBroken={onMarkBroken}
          />
        </div>
        <input
          type="text"
          value={img.alt}
          onChange={(e) => onAltChange(img.id, e.target.value)}
          maxLength={200}
          aria-label={`Describe image ${idx + 1} for screen readers`}
          placeholder="Describe this image for screen readers (optional but recommended)"
          className={`${inputBase} ${inputOk} flex-1 min-w-0`}
        />
        <button
          type="button"
          onClick={() => onRemove(img.id)}
          aria-label={`Remove image ${idx + 1}`}
          className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </li>
    ))}
  </ul>
);

/** Copy + tone for the App-owned sync status chip (rendered near the publish button). */
const SYNC_STATUS_COPY: Record<
  Exclude<UIPostSyncState, 'idle'>,
  { label: string; Icon: React.ComponentType<{ className?: string }>; tone: string; spin?: boolean }
> = {
  syncing: {
    label: 'Publishing…',
    Icon: Loader2,
    tone: 'text-blue-600 dark:text-blue-400',
    spin: true,
  },
  synced: {
    label: 'Published',
    Icon: CheckCircle2,
    tone: 'text-emerald-600 dark:text-emerald-400',
  },
  queued: {
    label: 'Saved offline — publishes automatically',
    Icon: Clock,
    tone: 'text-amber-600 dark:text-amber-400',
  },
  failed: {
    label: 'Couldn’t publish — draft kept, retry',
    Icon: AlertTriangle,
    tone: 'text-rose-600 dark:text-rose-400',
  },
};

/* ================================================================== */
/*  LIVE PREVIEW CARD — mirrors the production feed card 1:1           */
/*  (same structure/typography as FeedView's motion.article cards)     */
/* ================================================================== */

const DraftPreviewCard: React.FC<{
  post: ClinicalPost;
  onMarkBroken: (src: string) => void;
}> = ({ post, onMarkBroken }) => {
  const postImages = post.images ?? [];
  const isMedia = post.cardCategory === 'media' && postImages.length > 0;
  const isPoll = !!post.poll;
  const isPearl = post.cardCategory === 'pearl';
  const isArticle = post.cardCategory === 'article' || !!post.articleMetadata;
  const isCase = !isArticle && !isPearl && !isMedia && !isPoll;

  // Aspect ratio matching (single-image case cards) — same mapping as FeedView
  let imageRatioClass = 'aspect-[4/3]';
  if (post.aspectRatio === 'tall') imageRatioClass = 'aspect-[3/4]';
  if (post.aspectRatio === 'square') imageRatioClass = 'aspect-square';
  if (post.aspectRatio === 'wide') imageRatioClass = 'aspect-[16/9]';
  if (post.aspectRatio === 'panoramic') imageRatioClass = 'aspect-[2/1]';

  const hasBody = Boolean(
    post.content.trim() ||
      post.pearlHeadline ||
      post.articleMetadata?.title ||
      post.poll?.question ||
      post.clinicalMetadata?.chiefComplaint ||
      postImages.length > 0
  );

  return (
    <article
      aria-label="Live preview — your post as it will appear in the feed"
      className="rounded-2xl border border-neutral-200/70 dark:border-white/10 bg-white/90 dark:bg-[#141420]/90 backdrop-blur-xl overflow-hidden shadow-sm flex flex-col"
    >
      {/* ---------------- MEDIA: multi-image grid ---------------- */}
      {isMedia && (
        <div className="relative">
          <PostMediaGrid images={postImages} imageAlts={post.imageAlts} interactive={false} />
          <div className="absolute top-2.5 inset-x-2.5 z-10 pointer-events-none">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-neutral-900/80 backdrop-blur-md text-white border border-white/10 flex items-center gap-1 shadow-xs w-fit">
              <Camera className="h-3 w-3 text-sky-400" aria-hidden="true" />
              <span>
                {postImages.length} photo{postImages.length === 1 ? '' : 's'}
              </span>
            </span>
          </div>
        </div>
      )}

      {/* ---------------- SINGLE-IMAGE CASE / PEARL / ARTICLE SCAN ---------------- */}
      {!isMedia && postImages.length > 0 && (
        <div className="relative overflow-hidden bg-neutral-950">
          <div className={`w-full ${imageRatioClass}`}>
            <SafeImg
              src={postImages[0]}
              alt={post.imageAlts?.[0] || post.clinicalMetadata?.instrumentUsed || post.articleMetadata?.title || 'Clinical scan'}
              className="w-full h-full object-cover"
              onBroken={onMarkBroken}
              fallbackLabel="Image unavailable — check the URL"
            />
          </div>
          <div className="absolute top-2.5 inset-x-2.5 z-10">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-neutral-900/80 backdrop-blur-md text-white border border-white/10 flex items-center gap-1 shadow-xs w-fit">
              {isArticle ? (
                <>
                  <BookOpen className="h-3 w-3 text-indigo-400" aria-hidden="true" />
                  <span>Article • {post.articleMetadata?.readTimeMinutes || 4}m read</span>
                </>
              ) : (
                <>
                  <Eye className="h-3 w-3 text-blue-400" aria-hidden="true" />
                  <span>{post.clinicalMetadata?.instrumentUsed || 'Diagnostic'}</span>
                </>
              )}
            </span>
          </div>
          {post.clinicalMetadata?.patientAgeSex ? (
            <div className="absolute bottom-2.5 left-2.5 z-10">
              <span className="text-[9px] font-semibold px-2 py-0.5 rounded bg-black/75 text-neutral-200">
                {post.clinicalMetadata.patientAgeSex}
                {post.clinicalMetadata.acuity ? ` • ${post.clinicalMetadata.acuity}` : ''}
              </span>
            </div>
          ) : isArticle ? (
            <div className="absolute bottom-2.5 left-2.5 z-10">
              <span className="text-[9px] font-semibold px-2 py-0.5 rounded bg-indigo-950/80 border border-indigo-500/30 text-indigo-200">
                Peer Reviewed Review
              </span>
            </div>
          ) : null}
        </div>
      )}

      {/* CARD BODY */}
      <div className="p-3.5 sm:p-4 flex-1 flex flex-col space-y-3">
        {/* Author Info */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <DoctorAvatar
              src={post.author.avatar}
              alt={post.author.name}
              className="h-7 w-7 rounded-full ring-1 ring-blue-500/20"
            />
            <div className="min-w-0">
              <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 truncate block leading-tight">
                {post.author.name}
              </span>
              <span className="flex flex-wrap items-center gap-1.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                <span>{post.author.credentials}</span>
                <AuthorRoleChip profession={post.author.profession} />
              </span>
            </div>
          </div>
          <span className="text-[10px] text-neutral-400 shrink-0">{post.createdAt}</span>
        </div>

        {!hasBody ? (
          <p className="text-[11px] text-neutral-400 dark:text-neutral-500 italic text-center py-4 px-2">
            Your card preview will appear here as you type.
          </p>
        ) : (
          <>
            {/* ---------------- ARTICLE: editorial title block ---------------- */}
            {isArticle && post.articleMetadata && (
              <div className="space-y-2 p-3.5 rounded-xl bg-gradient-to-br from-indigo-50/80 via-white/40 to-neutral-50/60 dark:from-indigo-950/30 dark:via-[#18181b] dark:to-[#18181b] border border-indigo-100 dark:border-indigo-900/40">
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wide">
                  <BookOpen className="h-3 w-3" aria-hidden="true" />
                  <span>Clinical Article</span>
                  <span className="text-neutral-300 dark:text-neutral-600" aria-hidden="true">•</span>
                  <span className="inline-flex items-center gap-0.5 normal-case">
                    <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                    {post.articleMetadata.readTimeMinutes || 4}m read
                  </span>
                </div>
                <h4 className="font-serif text-sm sm:text-base font-bold tracking-tight text-neutral-900 dark:text-neutral-100 line-clamp-3 leading-snug">
                  {post.articleMetadata.title}
                </h4>
                {(post.articleMetadata.abstract || post.articleMetadata.subtitle) && (
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                    {post.articleMetadata.abstract || post.articleMetadata.subtitle}
                  </p>
                )}
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 pt-0.5">
                  Read Full Article <ChevronRight className="h-3 w-3" aria-hidden="true" />
                </span>
              </div>
            )}

            {/* ---------------- PEARL: strong headline hierarchy ---------------- */}
            {isPearl && (
              <div className="rounded-xl p-3 bg-gradient-to-br from-amber-50 via-rose-50 to-neutral-50 dark:from-amber-950/40 dark:via-rose-950/30 dark:to-neutral-900 border border-amber-200/70 dark:border-amber-900/50">
                <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 text-[10px] font-extrabold uppercase tracking-wider mb-1">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Clinical Pearl
                </div>
                <p className="font-serif text-sm sm:text-base font-bold tracking-tight text-neutral-900 dark:text-neutral-100 leading-snug">
                  {post.pearlHeadline || 'High-Yield Clinical Practice Pearl'}
                </p>
              </div>
            )}

            {/* ---------------- CASE: structured metadata chips ---------------- */}
            {isCase && post.clinicalMetadata && (
              <ul className="flex flex-wrap gap-1.5" aria-label="Case metadata">
                {post.clinicalMetadata.patientAgeSex && (
                  <li className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-200/70 dark:border-neutral-700/70">
                    <UserIcon className="h-3 w-3 text-blue-500" aria-hidden="true" />
                    {post.clinicalMetadata.patientAgeSex}
                  </li>
                )}
                {post.clinicalMetadata.acuity && (
                  <li className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-200/70 dark:border-neutral-700/70">
                    <Eye className="h-3 w-3 text-sky-500" aria-hidden="true" />
                    {post.clinicalMetadata.acuity}
                  </li>
                )}
                {post.clinicalMetadata.instrumentUsed && (
                  <li className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-200/70 dark:border-neutral-700/70">
                    <Microscope className="h-3 w-3 text-indigo-500" aria-hidden="true" />
                    {post.clinicalMetadata.instrumentUsed}
                  </li>
                )}
                {post.clinicalMetadata.diagnosisType && (
                  <li
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg border ${
                      post.clinicalMetadata.diagnosisType === 'Definitive'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-900/50'
                        : post.clinicalMetadata.diagnosisType === 'Differential / Peer Review'
                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200/70 dark:border-amber-900/50'
                        : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-200/70 dark:border-blue-900/50'
                    }`}
                  >
                    <ClipboardCheck className="h-3 w-3" aria-hidden="true" />
                    {post.clinicalMetadata.diagnosisType}
                  </li>
                )}
              </ul>
            )}

            {/* Content Excerpt */}
            {!isArticle && post.content.trim() && (
              <p
                className={`text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed ${
                  isPearl ? 'line-clamp-4' : 'line-clamp-3'
                }`}
              >
                {post.content}
              </p>
            )}

            {/* ---------------- POLL: voting card ---------------- */}
            {isPoll && post.poll && (
              <div className="rounded-xl border border-purple-200/70 dark:border-purple-900/40 bg-purple-50/50 dark:bg-purple-950/20 p-3 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] sm:text-xs font-bold text-neutral-800 dark:text-neutral-200 flex items-start gap-1.5 leading-snug">
                    <BarChart2 className="h-3.5 w-3.5 text-purple-500 shrink-0 mt-0.5" aria-hidden="true" />
                    {post.poll.question}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300">
                    <Check className="h-2.5 w-2.5" aria-hidden="true" />
                    {post.poll.totalVotes} votes
                  </span>
                  {post.poll.multipleChoice && (
                    <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300">
                      <ListChecks className="h-2.5 w-2.5" aria-hidden="true" />
                      Multi-select
                    </span>
                  )}
                  {post.poll.endsIn && (
                    <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400">
                      <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                      {post.poll.endsIn}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5" role="group" aria-label="Poll options preview">
                  {post.poll.options.map((opt) => {
                    const percentage =
                      post.poll!.totalVotes > 0
                        ? Math.round((opt.votes / post.poll!.totalVotes) * 100)
                        : 0;
                    return (
                      <div
                        key={opt.id}
                        className="w-full relative overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#18181b] p-1.5 text-left text-[11px] flex items-center justify-between"
                      >
                        <div
                          className="absolute inset-y-0 left-0 bg-neutral-100 dark:bg-neutral-800"
                          style={{ width: `${percentage}%` }}
                          aria-hidden="true"
                        />
                        <span className="relative z-10 truncate text-neutral-800 dark:text-neutral-200">
                          {opt.text}
                        </span>
                        <span className="relative z-10 text-[10px] font-bold text-neutral-500 shrink-0 ml-1">
                          {percentage}%
                        </span>
                      </div>
                    );
                  })}
                  {post.poll.options.length === 0 && (
                    <p className="text-[10px] text-neutral-400 dark:text-neutral-500 italic">
                      Add at least 2 answer options…
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Hashtags */}
            {post.tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {post.tags.slice(0, 3).map((tag) => (
                  <span key={tag} className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {/* Action Footer — placeholder stats, like the published card */}
            <div className="flex items-center justify-between pt-2 border-t border-neutral-100 dark:border-neutral-800/80 text-neutral-500 dark:text-neutral-400">
              <span className="flex items-center gap-1 text-xs px-1 py-0.5">
                <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{post.likes}</span>
              </span>
              <span className="flex items-center gap-1 text-xs px-1 py-0.5">
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{post.comments.length}</span>
              </span>
              <span className="flex items-center gap-1 text-xs px-1 py-0.5">
                <Repeat2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{post.reposts}</span>
              </span>
              <span className="p-1">
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
          </>
        )}
      </div>
    </article>
  );
};

/* ================================================================== */
/*  MAIN COMPOSER                                                      */
/* ================================================================== */

export const UIPost: React.FC<UIPostProps> = ({
  isOpen,
  onClose,
  currentUser,
  onSubmitPost,
  initialMode = 'pearl',
  syncState = 'idle',
}) => {
  const prefersReducedMotion = useReducedMotion() ?? false;

  // ---------- shared composer state ----------
  const [activeType, setActiveType] = useState<UIPostType>(initialMode);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
  /** srcs known to be dead — excluded from previews, flagged in editor thumbs */
  const [brokenSrcs, setBrokenSrcs] = useState<Set<string>>(() => new Set());
  const [draftRestoredLabel, setDraftRestoredLabel] = useState<string | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imageUrlError, setImageUrlError] = useState('');

  // ---------- pearl ----------
  const [pearlHeadline, setPearlHeadline] = useState('');
  const [pearlBody, setPearlBody] = useState('');

  // ---------- media / case shared images ----------
  const [attachedImages, setAttachedImages] = useState<ComposerImage[]>([]);
  const [mediaCaption, setMediaCaption] = useState('');

  // ---------- poll context ----------
  const [pollContext, setPollContext] = useState('');

  // ---------- case ----------
  const [caseComplaint, setCaseComplaint] = useState('');
  const [patientAgeSex, setPatientAgeSex] = useState('');
  const [instrumentUsed, setInstrumentUsed] = useState('');
  const [visualAcuity, setVisualAcuity] = useState('');
  const [intraocularPressure, setIntraocularPressure] = useState('');
  const [diagnosisType, setDiagnosisType] = useState<'Definitive' | 'Differential / Peer Review' | 'Case Showcase'>('Definitive');
  const [caseCategory, setCaseCategory] = useState<CaseScanCategory>('oct');
  const [categoryQuery, setCategoryQuery] = useState('');
  const [caseBody, setCaseBody] = useState('');

  // ---------- poll ----------
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollMultipleChoice, setPollMultipleChoice] = useState(false);
  const [pollEndsIn, setPollEndsIn] = useState<'1 day' | '3 days' | '1 week'>('1 week');

  // ---------- article ----------
  const [articleTitle, setArticleTitle] = useState('');
  const [articleSubtitle, setArticleSubtitle] = useState('');
  const [articleAbstract, setArticleAbstract] = useState('');
  const [articleSections, setArticleSections] = useState<{ id: string; heading: string; body: string }[]>([
    { id: 'sec-0', heading: '', body: '' },
  ]);
  const [articleCitations, setArticleCitations] = useState('');

  // ---------- refs ----------
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const mediaFileInputRef = useRef<HTMLInputElement>(null);
  const typeOptionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  /** Mirror of isDraftDirty so the close-flush effect can read it without re-subscribing. */
  const isDraftDirtyRef = useRef(false);
  /** Guards the close-flush effect so it never fires on initial mount (isOpen=false). */
  const wasOpenRef = useRef(false);

  // ================================================================
  //  DRAFT DIRTY / VALIDATION
  // ================================================================

  const isDraftDirty = useMemo(() => {
    return (
      pearlHeadline.trim() !== '' ||
      pearlBody.trim() !== '' ||
      mediaCaption.trim() !== '' ||
      attachedImages.length > 0 ||
      caseComplaint.trim() !== '' ||
      patientAgeSex.trim() !== '' ||
      instrumentUsed.trim() !== '' ||
      visualAcuity.trim() !== '' ||
      intraocularPressure.trim() !== '' ||
      caseCategory !== 'oct' ||
      caseBody.trim() !== '' ||
      diagnosisType !== 'Definitive' ||
      pollQuestion.trim() !== '' ||
      pollOptions.some((o) => o.trim() !== '') ||
      pollMultipleChoice ||
      pollEndsIn !== '1 week' ||
      pollContext.trim() !== '' ||
      articleTitle.trim() !== '' ||
      articleSubtitle.trim() !== '' ||
      articleAbstract.trim() !== '' ||
      articleSections.some((s) => s.heading.trim() !== '' || s.body.trim() !== '') ||
      articleCitations.trim() !== '' ||
      selectedTags.length > 0
    );
  }, [
    pearlHeadline, pearlBody, mediaCaption, attachedImages, caseComplaint,
    patientAgeSex, instrumentUsed, visualAcuity, intraocularPressure,
    caseCategory, caseBody, diagnosisType, pollQuestion, pollOptions,
    pollMultipleChoice, pollEndsIn, pollContext, articleTitle, articleSubtitle,
    articleAbstract, articleSections, articleCitations, selectedTags,
  ]);

  /** Field-level errors for the active format, keyed by field id. */
  const fieldErrors = useMemo(() => {
    const errors: Record<string, string> = {};
    if (activeType === 'pearl') {
      if (!pearlHeadline.trim()) errors['pearl-headline'] = 'Add a bold headline for your pearl.';
      if (!pearlBody.trim()) errors['pearl-body'] = 'Write your clinical pearl before publishing.';
    } else if (activeType === 'media') {
      if (attachedImages.length === 0) errors['media-images'] = 'Attach at least one photo.';
      attachedImages.forEach((img) => {
        if (!img.alt.trim()) {
          errors[`media-alt-${img.id}`] = 'Describe this photo so screen-reader colleagues can follow along.';
        }
      });
    } else if (activeType === 'case') {
      if (!caseComplaint.trim()) errors['case-complaint'] = 'Add the chief complaint or case title.';
      if (!caseBody.trim()) errors['case-body'] = 'Document findings, differential diagnosis and management.';
    } else if (activeType === 'poll') {
      if (!pollQuestion.trim()) errors['poll-question'] = 'Ask a question to run the poll.';
      const filled = pollOptions.filter((o) => o.trim()).length;
      if (filled < 2) errors['poll-options'] = 'Add at least 2 answer options.';
      pollOptions.forEach((opt, i) => {
        if (!opt.trim()) errors[`poll-option-${i}`] = 'Option text is empty.';
      });
    } else if (activeType === 'article') {
      if (!articleTitle.trim()) errors['article-title'] = 'Give your article a headline.';
      if (!articleAbstract.trim()) errors['article-abstract'] = 'Write a short abstract so peers can scan the takeaways.';
    }
    return errors;
  }, [activeType, pearlHeadline, pearlBody, attachedImages, caseComplaint, caseBody, pollQuestion, pollOptions, articleTitle, articleAbstract]);

  const errorCount = Object.keys(fieldErrors).length;
  const isFormValid = errorCount === 0;
  const activeFormat = POST_FORMATS.find((f) => f.id === activeType) ?? POST_FORMATS[0];
  const imageCap = activeType === 'media' ? MAX_MEDIA_IMAGES : MAX_CASE_IMAGES;
  const syncCfg = syncState !== 'idle' ? SYNC_STATUS_COPY[syncState] : null;
  isDraftDirtyRef.current = isDraftDirty;

  const showErrorFor = (fieldId: string) => (touched[fieldId] || submitAttempted) && !!fieldErrors[fieldId];

  const markTouched = (fieldId: string) => setTouched((prev) => ({ ...prev, [fieldId]: true }));

  /** Enter on a title/heading field publishes (falls back to showing validation). */
  const submitOnEnter = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !(e.nativeEvent as KeyboardEvent).isComposing) {
      e.preventDefault();
      handleSubmit();
    }
  };

  // ================================================================
  //  FOCUS MANAGEMENT (trap, escape, focus return)
  // ================================================================

  useEffect(() => {
    if (!isOpen) return;
    // remember trigger + move focus into the dialog
    triggerRef.current = (document.activeElement as HTMLElement) ?? null;
    const focusTimer = window.setTimeout(() => panelRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(focusTimer);
      // return focus to the trigger that opened the composer
      triggerRef.current?.focus?.();
      triggerRef.current = null;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
          return;
        }
        requestClose();
        return;
      }

      if (e.key === 'Tab') {
        const panel = panelRef.current;
        if (!panel) return;
        const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const activeEl = document.activeElement as HTMLElement | null;
        const inside = activeEl && panel.contains(activeEl);
        if (e.shiftKey && (activeEl === first || !inside)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (activeEl === last || !inside)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, showDiscardConfirm, isDraftDirty]);

  // ================================================================
  //  DRAFT AUTOSAVE (localStorage · focuslinks-draft-post-v1)
  // ================================================================

  const writeDraftNow = () => {
    if (!isDraftDirty) return;
    const draft: UIPostDraft = {
      version: DRAFT_VERSION,
      savedAt: Date.now(),
      activeType,
      pearlHeadline,
      pearlBody,
      attachedImages,
      mediaCaption,
      caseComplaint,
      patientAgeSex,
      instrumentUsed,
      visualAcuity,
      intraocularPressure,
      diagnosisType,
      caseCategory,
      caseBody,
      pollQuestion,
      pollOptions,
      pollMultipleChoice,
      pollEndsIn,
      pollContext,
      articleTitle,
      articleSubtitle,
      articleAbstract,
      articleSections,
      articleCitations,
      tags: selectedTags,
    };
    try {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      /* storage unavailable or over quota — autosave silently skipped */
    }
  };

  const clearStoredDraft = () => {
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setDraftRestoredLabel(null);
  };

  // Debounced write while editing (400ms after the last change).
  useEffect(() => {
    if (!isOpen || !isDraftDirty) return;
    const timer = window.setTimeout(writeDraftNow, DRAFT_SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOpen, isDraftDirty, activeType, pearlHeadline, pearlBody, attachedImages,
    mediaCaption, caseComplaint, patientAgeSex, instrumentUsed, visualAcuity,
    intraocularPressure, diagnosisType, caseCategory, caseBody, pollQuestion,
    pollOptions, pollMultipleChoice, pollEndsIn, pollContext, articleTitle,
    articleSubtitle, articleAbstract, articleSections, articleCitations, selectedTags,
  ]);

  // Flush on close: save pending edits, or clear the stored draft when everything is empty.
  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      return;
    }
    // Skip initial mount / never-opened — a stored draft must survive page reloads.
    if (!wasOpenRef.current) return;
    try {
      if (isDraftDirtyRef.current) {
        writeDraftNow();
      } else {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Restore on open (runs once per open — never re-hydrates mid-session).
  useEffect(() => {
    if (!isOpen) return;
    // Reset per-open transient state (SafeImg caches reset anyway on unmount).
    setImageUrlInput('');
    setImageUrlError('');
    setBrokenSrcs(new Set());
    setMobilePreviewOpen(false);
    let parsed: UIPostDraft | null = null;
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) parsed = parseStoredDraft(raw);
    } catch {
      parsed = null;
    }

    if (parsed) {
      const draft = parsed;
      setActiveType(POST_FORMATS.some((f) => f.id === draft.activeType) ? draft.activeType : initialMode);
      setPearlHeadline(typeof draft.pearlHeadline === 'string' ? draft.pearlHeadline : '');
      setPearlBody(typeof draft.pearlBody === 'string' ? draft.pearlBody : '');
      setAttachedImages(
        Array.isArray(draft.attachedImages)
          ? draft.attachedImages
              .filter((img) => !!img && typeof img === 'object' && typeof img.src === 'string' && img.src.length > 0)
              .slice(0, MAX_MEDIA_IMAGES)
              .map((img) => ({
                id: typeof img.id === 'string' && img.id ? img.id : `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                src: img.src,
                alt: typeof img.alt === 'string' ? img.alt : '',
              }))
          : []
      );
      setMediaCaption(typeof draft.mediaCaption === 'string' ? draft.mediaCaption : '');
      setCaseComplaint(typeof draft.caseComplaint === 'string' ? draft.caseComplaint : '');
      setPatientAgeSex(typeof draft.patientAgeSex === 'string' ? draft.patientAgeSex : '');
      setInstrumentUsed(typeof draft.instrumentUsed === 'string' ? draft.instrumentUsed : '');
      setVisualAcuity(typeof draft.visualAcuity === 'string' ? draft.visualAcuity : '');
      setIntraocularPressure(typeof draft.intraocularPressure === 'string' ? draft.intraocularPressure : '');
      setDiagnosisType(
        draft.diagnosisType === 'Definitive' || draft.diagnosisType === 'Differential / Peer Review' || draft.diagnosisType === 'Case Showcase'
          ? draft.diagnosisType
          : 'Definitive'
      );
      setCaseCategory(CASE_CATEGORY_OPTIONS.some((o) => o.value === draft.caseCategory) ? draft.caseCategory : 'oct');
      setCaseBody(typeof draft.caseBody === 'string' ? draft.caseBody : '');
      setPollQuestion(typeof draft.pollQuestion === 'string' ? draft.pollQuestion : '');
      const draftOptions = Array.isArray(draft.pollOptions)
        ? draft.pollOptions.filter((o) => typeof o === 'string').slice(0, 4)
        : [];
      while (draftOptions.length < 2) draftOptions.push('');
      setPollOptions(draftOptions);
      setPollMultipleChoice(draft.pollMultipleChoice === true);
      setPollEndsIn(draft.pollEndsIn === '1 day' || draft.pollEndsIn === '3 days' ? draft.pollEndsIn : '1 week');
      setPollContext(typeof draft.pollContext === 'string' ? draft.pollContext : '');
      setArticleTitle(typeof draft.articleTitle === 'string' ? draft.articleTitle : '');
      setArticleSubtitle(typeof draft.articleSubtitle === 'string' ? draft.articleSubtitle : '');
      setArticleAbstract(typeof draft.articleAbstract === 'string' ? draft.articleAbstract : '');
      const draftSections = Array.isArray(draft.articleSections)
        ? draft.articleSections
            .filter((s) => !!s && typeof s === 'object')
            .slice(0, 20)
            .map((s, i) => ({
              id: typeof s.id === 'string' && s.id ? s.id : `sec-restored-${i}`,
              heading: typeof s.heading === 'string' ? s.heading : '',
              body: typeof s.body === 'string' ? s.body : '',
            }))
        : [];
      setArticleSections(draftSections.length > 0 ? draftSections : [{ id: `sec-${Date.now()}`, heading: '', body: '' }]);
      setArticleCitations(typeof draft.articleCitations === 'string' ? draft.articleCitations : '');
      setSelectedTags(
        Array.isArray(draft.tags)
          ? draft.tags.filter((t) => typeof t === 'string' && t).slice(0, MAX_TAGS)
          : []
      );
      setTouched({});
      setSubmitAttempted(false);
      const label = draft.savedAt ? formatDraftTime(draft.savedAt) : '';
      setDraftRestoredLabel(label || null);
    } else {
      setActiveType(initialMode);
      setDraftRestoredLabel(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // ================================================================
  //  CLOSE / DISCARD FLOW
  // ================================================================

  const resetDraft = () => {
    setPearlHeadline('');
    setPearlBody('');
    setAttachedImages([]);
    setMediaCaption('');
    setCaseComplaint('');
    setPatientAgeSex('');
    setInstrumentUsed('');
    setVisualAcuity('');
    setIntraocularPressure('');
    setDiagnosisType('Definitive');
    setCaseCategory('oct');
    setCaseBody('');
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollMultipleChoice(false);
    setPollEndsIn('1 week');
    setPollContext('');
    setArticleTitle('');
    setArticleSubtitle('');
    setArticleAbstract('');
    setArticleSections([{ id: `sec-${Date.now()}`, heading: '', body: '' }]);
    setArticleCitations('');
    setSelectedTags([]);
    setCustomTagInput('');
    setImageUrlInput('');
    setImageUrlError('');
    setBrokenSrcs(new Set());
    setMobilePreviewOpen(false);
    setTouched({});
    setSubmitAttempted(false);
    setIsDragging(false);
    clearStoredDraft();
  };

  const requestClose = () => {
    if (isDraftDirty) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  };

  const handleConfirmDiscard = () => {
    resetDraft();
    setShowDiscardConfirm(false);
    onClose();
  };

  // ================================================================
  //  FORMAT SWITCHING + RADIOGROUP KEYBOARD NAV
  // ================================================================

  const handleTypeKeyDown = (e: React.KeyboardEvent) => {
    const idx = POST_FORMATS.findIndex((f) => f.id === activeType);
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % POST_FORMATS.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + POST_FORMATS.length) % POST_FORMATS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = POST_FORMATS.length - 1;
    if (next === -1) return;
    e.preventDefault();
    const nextFormat = POST_FORMATS[next];
    setActiveType(nextFormat.id);
    typeOptionRefs.current[next]?.focus();
  };

  // ================================================================
  //  MEDIA HANDLING (upload + drag & drop + URL entry)
  // ================================================================

  const handleFiles = (files: FileList | File[] | null, cap: number) => {
    if (!files) return;
    const room = cap - attachedImages.length;
    if (room <= 0) return;
    const imageFiles = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, room);

    imageFiles.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result;
        if (typeof result === 'string') {
          setAttachedImages((prev) =>
            prev.length >= cap
              ? prev
              : [
                  ...prev,
                  {
                    id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    src: result,
                    alt: '',
                  },
                ]
          );
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleRemoveImage = (id: string) => {
    setAttachedImages((prev) => prev.filter((img) => img.id !== id));
  };

  const handleUpdateImageAlt = (id: string, alt: string) => {
    setAttachedImages((prev) => prev.map((img) => (img.id === id ? { ...img, alt } : img)));
  };

  const handleMarkBroken = (src: string) => {
    setBrokenSrcs((prev) => {
      if (prev.has(src)) return prev;
      const next = new Set(prev);
      next.add(src);
      return next;
    });
  };

  // https-only: embedded data-URL images routinely exceed the write bridge's
  // dispatch cap and would fail at publish time with no visible reason.
  const isValidImageUrl = (url: string) => /^https:\/\/.+/i.test(url.trim());
  const isOverlongImageUrl = (url: string) => url.length > 2000;
  /** The ingest gate accepts ≤4 https image links per post — enforced here so a post never fails at sync time. */
  const HTTPS_LINK_CAP = 4;

  const handleAddImageUrl = () => {
    const url = imageUrlInput.trim();
    if (!isValidImageUrl(url)) {
      setImageUrlError('Enter an https image link — embedded file data (data:…) can’t publish. Need hosting? Upload the scan and paste its link.');
      return;
    }
    if (isOverlongImageUrl(url)) {
      setImageUrlError('That link is too long to publish. Use a shorter, direct image URL.');
      return;
    }
    if (attachedImages.length >= Math.min(imageCap, HTTPS_LINK_CAP)) {
      setImageUrlError(`Up to ${Math.min(imageCap, HTTPS_LINK_CAP)} image links sync to the network per post — remove one first.`);
      return;
    }
    setAttachedImages((prev) =>
      prev.length >= imageCap
        ? prev
        : [...prev, { id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, src: url, alt: '' }]
    );
    setImageUrlInput('');
    setImageUrlError('');
  };

  // ================================================================
  //  TAGS
  // ================================================================

  const normalizeTag = (raw: string) => {
    const trimmed = raw.trim().replace(/^#+/, '').replace(/\s+/g, '');
    return trimmed ? `#${trimmed}` : '';
  };

  const addTag = (raw: string) => {
    const tag = normalizeTag(raw);
    if (!tag) return;
    setSelectedTags((prev) =>
      prev.includes(tag) || prev.length >= MAX_TAGS ? prev : [...prev, tag]
    );
    setCustomTagInput('');
  };

  /** Enter/comma to add — comma input is split so pasted lists work too. */
  const handleTagInputChange = (raw: string) => {
    if (raw.includes(',')) {
      raw.split(',').forEach((part) => addTag(part));
    } else {
      setCustomTagInput(raw);
    }
  };

  const toggleSuggestedTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length >= MAX_TAGS ? prev : [...prev, tag]
    );
  };

  // ================================================================
  //  SUBMIT
  // ================================================================

  const articleReadTime = useMemo(() => {
    const body = [
      articleTitle,
      articleSubtitle,
      articleAbstract,
      ...articleSections.map((s) => `${s.heading} ${s.body}`),
    ].join(' ');
    const words = body.trim() ? body.trim().split(/\s+/).length : 0;
    return Math.max(1, Math.round(words / 200));
  }, [articleTitle, articleSubtitle, articleAbstract, articleSections]);

  const buildPayload = (): Partial<ClinicalPost> => {
    const images = attachedImages.map((img) => img.src);
    const imageAlts = attachedImages.map((img) => img.alt.trim());

    if (activeType === 'pearl') {
      return {
        content: pearlBody.trim(),
        pearlHeadline: pearlHeadline.trim() || undefined,
        tags: selectedTags,
        images: images.length > 0 ? images : undefined,
        imageAlts: images.length > 0 ? imageAlts : undefined,
        cardCategory: 'pearl',
      };
    }

    if (activeType === 'media') {
      return {
        content: mediaCaption.trim() || 'Photo update shared on FocusLinks.',
        images,
        imageAlts,
        tags: selectedTags,
        cardCategory: 'media',
      };
    }

    if (activeType === 'case') {
      return {
        content: caseBody.trim(),
        tags: selectedTags,
        images: images.length > 0 ? images : undefined,
        imageAlts: images.length > 0 ? imageAlts : undefined,
        aspectRatio: 'wide',
        cardCategory: caseCategory,
        clinicalMetadata: {
          patientAgeSex: patientAgeSex.trim() || undefined,
          chiefComplaint: caseComplaint.trim(),
          instrumentUsed: instrumentUsed.trim() || undefined,
          acuity: visualAcuity.trim() || undefined,
          intraocularPressure: intraocularPressure.trim() || undefined,
          diagnosisType,
        },
      };
    }

    if (activeType === 'poll') {
      const filledOptions = pollOptions.filter((o) => o.trim());
      return {
        content: pollContext.trim() || pollQuestion.trim(),
        tags: selectedTags,
        cardCategory: 'poll',
        poll: {
          question: pollQuestion.trim(),
          // context text travels as the post content alongside the poll
          options: filledOptions.map((text, i) => ({
            id: `opt-${Date.now()}-${i}`,
            text,
            votes: 1,
          })),
          totalVotes: filledOptions.length,
          multipleChoice: pollMultipleChoice || undefined,
          endsIn: `${pollEndsIn} left`,
        },
      };
    }

    // article
    const sections: ClinicalArticleSection[] = articleSections
      .filter((s) => s.heading.trim() || s.body.trim())
      .map((s) => ({ heading: s.heading.trim() || 'Clinical Discussion', body: s.body.trim() }));
    const citations = articleCitations
      .split('\n')
      .map((c) => c.trim())
      .filter(Boolean);

    return {
      content: articleAbstract.trim(),
      tags: selectedTags,
      images: images.length > 0 ? images : undefined,
      imageAlts: images.length > 0 ? imageAlts : undefined,
      cardCategory: 'article',
      articleMetadata: {
        title: articleTitle.trim(),
        subtitle: articleSubtitle.trim() || undefined,
        abstract: articleAbstract.trim(),
        readTimeMinutes: articleReadTime,
        sections: sections.length > 0 ? sections : undefined,
        citations: citations.length > 0 ? citations : undefined,
        peerReviewed: true,
      },
    };
  };

  // Live preview mock — the draft payload dressed as a real ClinicalPost.
  const visibleImagePairs = attachedImages
    .map((img) => ({ src: img.src, alt: img.alt.trim() }))
    .filter((pair) => !brokenSrcs.has(pair.src));
  const previewImages = visibleImagePairs.map((p) => p.src);
  const previewImageAlts = visibleImagePairs.map((p) => p.alt);
  const draftPayload = buildPayload();

  const previewPost: ClinicalPost = {
    id: 'uipost-preview',
    author: currentUser,
    createdAt: 'Just now',
    content: draftPayload.content ?? '',
    tags: selectedTags,
    images: previewImages.length > 0 ? previewImages : undefined,
    imageAlts: previewImages.length > 0 ? previewImageAlts : undefined,
    aspectRatio: draftPayload.aspectRatio,
    cardCategory: draftPayload.cardCategory,
    pearlHeadline: draftPayload.pearlHeadline,
    articleMetadata: draftPayload.articleMetadata,
    clinicalMetadata: draftPayload.clinicalMetadata,
    poll: draftPayload.poll,
    likes: 0,
    reposts: 0,
    comments: [],
    repliesThreadCount: 0,
  };

  const handleSubmit = async () => {
    if (!isFormValid || isSubmitting) {
      setSubmitAttempted(true);
      return;
    }
    setIsSubmitting(true);
    const payload = buildPayload();

    // brief publish state, then await the real dispatch result — a failed
    // publish keeps the draft (and the composer) so nothing is retyped
    await new Promise((resolve) => window.setTimeout(resolve, 450));
    const result = await onSubmitPost(payload);
    setIsSubmitting(false);
    if (result === 'failed') return;
    resetDraft();
    onClose();
  };

  // ================================================================
  //  RENDER
  // ================================================================

  const motionTransition = {
    duration: prefersReducedMotion ? 0 : 0.22,
    ease: [0.16, 1, 0.3, 1] as const,
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 bg-black/75 backdrop-blur-md overflow-hidden">
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="uipost-title"
            initial={{ opacity: 0, scale: 0.98, y: prefersReducedMotion ? 0 : 25 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: prefersReducedMotion ? 0 : 25 }}
            transition={motionTransition}
            className="relative w-full sm:max-w-3xl lg:max-w-6xl max-h-[92dvh] sm:max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white/95 dark:bg-[#141420]/95 backdrop-blur-xl border border-neutral-200/70 dark:border-white/10 shadow-2xl overflow-hidden focus:outline-none"
          >
            {/* Brand gradient signature bar */}
            <div className="h-1 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-500 shrink-0" aria-hidden="true" />

            {/* Mobile drag indicator */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1" aria-hidden="true">
              <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700" />
            </div>

            {/* ================================================================ */}
            {/* 1. TOP BAR — identity, audience, close                            */}
            {/* ================================================================ */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-neutral-200/70 dark:border-white/10 bg-white/60 dark:bg-white/[0.03] backdrop-blur-sm shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={currentUser.avatar}
                  alt={`${currentUser.name}, ${currentUser.credentials}`}
                  className="h-10 w-10 rounded-full object-cover ring-2 ring-blue-500/30"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span id="uipost-title" className="sr-only">
                      New clinical post composer
                    </span>
                    <span className="text-sm font-bold text-neutral-900 dark:text-neutral-100 truncate">
                      {currentUser.name}
                    </span>
                    <span className="hidden sm:inline px-1.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-[10px] font-extrabold border border-blue-200/60 dark:border-blue-900/50">
                      {currentUser.credentials}
                    </span>
                    <span className="hidden sm:inline-flex">
                      <AuthorRoleChip profession={currentUser.profession} />
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1e1e22] text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      <Globe className="h-3 w-3 text-blue-500" aria-hidden="true" />
                      <span>Anyone on FocusLinks</span>
                      <ChevronDown className="h-2.5 w-2.5 opacity-60" aria-hidden="true" />
                    </button>
                    <span className="hidden md:inline-flex items-center text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      <ShieldCheck className="h-3 w-3 inline mr-0.5" aria-hidden="true" />
                      HIPAA Protected
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={requestClose}
                aria-label="Close composer"
                className="p-2 rounded-full text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* ================================================================ */}
            {/* 2. FORMAT SELECTOR — accessible radiogroup                        */}
            {/* ================================================================ */}
            <div className="px-3 sm:px-6 pt-3 pb-2 border-b border-neutral-200/70 dark:border-white/10 bg-neutral-50/60 dark:bg-white/[0.02] shrink-0">
              {/* Guided flow: three steps, always visible so the composer never feels like a shape-shifting form */}
              <div className="flex items-center gap-1.5 sm:gap-2 pb-2.5 overflow-x-auto" aria-hidden="true">
                <span className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full bg-blue-600 text-white text-[10px] font-black uppercase tracking-wider shadow-xs">
                  <span className="h-4 w-4 rounded-full bg-white/25 flex items-center justify-center">1</span> Format
                </span>
                <span className="text-neutral-300 dark:text-neutral-700">→</span>
                <span className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${activeType ? 'bg-blue-600 text-white shadow-xs' : 'bg-neutral-200/70 dark:bg-neutral-800 text-neutral-400'}`}>
                  <span className={`h-4 w-4 rounded-full flex items-center justify-center ${activeType ? 'bg-white/25' : 'bg-neutral-300/60 dark:bg-neutral-700'}`}>2</span> Details
                </span>
                <span className="text-neutral-300 dark:text-neutral-700">→</span>
                <span className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${isFormValid ? 'bg-emerald-600 text-white shadow-xs' : 'bg-neutral-200/70 dark:bg-neutral-800 text-neutral-400'}`}>
                  <span className={`h-4 w-4 rounded-full flex items-center justify-center ${isFormValid ? 'bg-white/25' : 'bg-neutral-300/60 dark:bg-neutral-700'}`}>3</span> Review & publish
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="Post format"
                aria-describedby="uipost-format-hint"
                onKeyDown={handleTypeKeyDown}
                className="grid grid-cols-5 gap-1.5 sm:gap-2"
              >
                {/* screen-reader-only instruction */}
                <p id="uipost-format-hint" className="sr-only">
                  Choose the format of your post. Use arrow keys to move between formats.
                </p>

                {POST_FORMATS.map((format, idx) => {
                  const isSelected = activeType === format.id;
                  const Icon = format.icon;
                  return (
                    <button
                      key={format.id}
                      ref={(el) => {
                        typeOptionRefs.current[idx] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      tabIndex={isSelected ? 0 : -1}
                      onClick={() => setActiveType(format.id)}
                      className={`relative flex items-center gap-2.5 sm:flex-col sm:items-start sm:gap-1.5 text-left px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 motion-reduce:transition-none ${
                        isSelected
                          ? format.selected
                          : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] hover:border-neutral-300 dark:hover:border-neutral-700'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg shrink-0 ${format.iconTile}`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1 text-[11px] sm:text-xs font-bold text-neutral-900 dark:text-neutral-100">
                          {format.label}
                          {isSelected && <Check className="h-3 w-3 text-blue-600 dark:text-blue-400" aria-hidden="true" />}
                        </span>
                        <span className="hidden sm:block text-[10px] leading-tight text-neutral-500 dark:text-neutral-400">
                          {format.hint}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ================================================================ */}
            {/* 3. SCROLLABLE BODY — two-pane: editor | live preview              */}
            {/* ================================================================ */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 overscroll-contain">
              {/* aria-live error summary (announced politely) */}
              <div aria-live="polite" className="sr-only">
                {submitAttempted && errorCount > 0
                  ? `${errorCount} field${errorCount === 1 ? '' : 's'} need attention: ${Object.values(fieldErrors)[0]}`
                  : ''}
              </div>

              {/* Draft-restored banner */}
              {draftRestoredLabel && (
                <div
                  aria-live="polite"
                  className="mb-3 flex items-center gap-1.5 rounded-xl border border-emerald-200/60 dark:border-emerald-900/40 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400"
                >
                  <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Draft restored · saved {draftRestoredLabel}
                  </span>
                </div>
              )}

              <div className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(280px,320px)] lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] xl:grid-cols-[minmax(0,1fr)_400px] md:gap-5 lg:gap-6 md:items-start">
                {/* ==================== LEFT: EDITOR COLUMN ==================== */}
                <div className="min-w-0 space-y-4 lg:min-h-[520px]">
                  {/* -------------------------------------------------------------- */}
                  {/* 3a. PEARL                                                       */}
                  {/* -------------------------------------------------------------- */}
                  {activeType === 'pearl' && (
                    <div className="space-y-4">
                      <div>
                        <FieldLabel
                          htmlFor="pearl-headline"
                          icon={<TypeIcon className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />}
                          accent="text-amber-700 dark:text-amber-400"
                          requiredHint
                          right={<CharCount value={pearlHeadline} max={120} />}
                        >
                          Bold headline
                        </FieldLabel>
                        <input
                          id="pearl-headline"
                          type="text"
                          value={pearlHeadline}
                          onChange={(e) => setPearlHeadline(e.target.value)}
                          onBlur={() => markTouched('pearl-headline')}
                          onKeyDown={submitOnEnter}
                          maxLength={120}
                          aria-invalid={showErrorFor('pearl-headline')}
                          aria-describedby={showErrorFor('pearl-headline') ? 'err-pearl-headline' : 'pearl-headline-hint'}
                          placeholder="e.g. Scleral Lens Mid-Day Fogging: 3 Key Chairside Checks"
                          className={`${inputBase} ${showErrorFor('pearl-headline') ? inputError : inputOk} font-bold text-sm sm:text-base py-3`}
                        />
                        <p id="pearl-headline-hint" className="mt-1 text-[11px] text-neutral-400 dark:text-neutral-500">
                          A sharp takeaway banner rendered above your pearl in the feed. Press Enter to publish when ready.
                        </p>
                        <FieldError id="err-pearl-headline" message={showErrorFor('pearl-headline') ? fieldErrors['pearl-headline'] : undefined} />
                      </div>

                      <div>
                        <FieldLabel
                          htmlFor="pearl-body"
                          icon={<Sparkles className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />}
                          accent="text-amber-700 dark:text-amber-400"
                          requiredHint
                          right={<SoftCharCount value={pearlBody} max={SOFT_BODY_MAX} />}
                        >
                          Clinical pearl
                        </FieldLabel>
                        <textarea
                          id="pearl-body"
                          rows={7}
                          value={pearlBody}
                          onChange={(e) => setPearlBody(e.target.value)}
                          onBlur={() => markTouched('pearl-body')}
                          aria-invalid={showErrorFor('pearl-body')}
                          aria-describedby={showErrorFor('pearl-body') ? 'err-pearl-body' : 'pearl-body-hint'}
                          placeholder={`What's on your clinical mind today, Dr. ${currentUser.name.split(' ').slice(-1)[0]}? Share diagnostic insights, observations, or discussion...`}
                          className={`${inputBase} ${showErrorFor('pearl-body') ? inputError : inputOk} py-3 leading-relaxed resize-none`}
                        />
                        <p id="pearl-body-hint" className="mt-1 text-[11px] text-neutral-400 dark:text-neutral-500">
                          Soft limit {SOFT_BODY_MAX.toLocaleString()} characters — long pearls are fine, clarity wins.
                        </p>
                        <FieldError id="err-pearl-body" message={showErrorFor('pearl-body') ? fieldErrors['pearl-body'] : undefined} />
                      </div>
                    </div>
                  )}

                  {/* -------------------------------------------------------------- */}
                  {/* 3b. PHOTO / MEDIA                                               */}
                  {/* -------------------------------------------------------------- */}
                  {activeType === 'media' && (
                    <div className="space-y-4">
                      {/* Drop zone (also shown under existing images while more can be added) */}
                      {attachedImages.length < MAX_MEDIA_IMAGES && (
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsDragging(true);
                          }}
                          onDragLeave={() => setIsDragging(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setIsDragging(false);
                            handleFiles(e.dataTransfer.files, MAX_MEDIA_IMAGES);
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => mediaFileInputRef.current?.click()}
                            className={`w-full py-7 sm:py-9 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer text-center px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 motion-reduce:transition-none ${
                              showErrorFor('media-images')
                                ? 'border-rose-400 dark:border-rose-500/70 bg-rose-50/40 dark:bg-rose-950/20'
                                : isDragging
                                ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30'
                                : 'border-neutral-300 dark:border-neutral-700 hover:border-blue-500 dark:hover:border-blue-500 bg-neutral-50/60 dark:bg-[#18181b]/60'
                            }`}
                            aria-describedby={showErrorFor('media-images') ? 'err-media-images' : undefined}
                          >
                            <span className="p-2.5 rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-500/25">
                              <Camera className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                              {isDragging ? 'Drop photos to attach' : 'Drag & drop clinic photos, or click to browse'}
                            </span>
                            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              Up to {MAX_MEDIA_IMAGES} photos · JPG / PNG / WebP
                            </span>
                            <span className="text-[10.5px] text-amber-600 dark:text-amber-400 font-semibold">
                              Uploaded photos render on this device only — network publishing takes https image links (up to 4) until image hosting ships.
                            </span>
                          </button>
                          <FieldError id="err-media-images" message={showErrorFor('media-images') ? fieldErrors['media-images'] : undefined} />
                        </div>
                      )}

                      {/* Attached images with per-image alt text */}
                      {attachedImages.length > 0 && (
                        <ul className="space-y-3" aria-label="Attached photos">
                          {attachedImages.map((img, idx) => {
                            const altError = showErrorFor(`media-alt-${img.id}`);
                            return (
                              <li
                                key={img.id}
                                className="flex flex-col sm:flex-row gap-3 p-2.5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b]"
                              >
                                <div className="relative sm:w-36 shrink-0">
                                  <SafeImg
                                    src={img.src}
                                    alt={img.alt.trim() || `Attached photo ${idx + 1}, alt text pending`}
                                    onBroken={handleMarkBroken}
                                    fallbackLabel="Unavailable"
                                    className="w-full h-28 sm:h-24 object-cover rounded-xl border border-neutral-200/70 dark:border-neutral-700/70"
                                  />
                                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-white text-[9px] font-bold">
                                    {idx + 1}
                                  </span>
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <label
                                      htmlFor={`media-alt-${img.id}`}
                                      className="text-[11px] font-bold text-neutral-700 dark:text-neutral-300"
                                    >
                                      Image description (alt text){' '}
                                      <span className="text-rose-500 dark:text-rose-400" aria-hidden="true">
                                        *
                                      </span>
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveImage(img.id)}
                                      aria-label={`Remove photo ${idx + 1}`}
                                      className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  </div>
                                  <input
                                    id={`media-alt-${img.id}`}
                                    type="text"
                                    value={img.alt}
                                    onChange={(e) => handleUpdateImageAlt(img.id, e.target.value)}
                                    onBlur={() => markTouched(`media-alt-${img.id}`)}
                                    maxLength={200}
                                    aria-required="true"
                                    aria-invalid={altError}
                                    aria-describedby={`media-alt-hint-${img.id}${altError ? ` err-media-alt-${img.id}` : ''}`}
                                    placeholder={`Describe what colleagues can't see — e.g. "Slit-lamp photo of inferior corneal staining"`}
                                    className={`${inputBase} ${altError ? inputError : inputOk}`}
                                  />
                                  <p id={`media-alt-hint-${img.id}`} className="mt-1 text-[10px] text-neutral-400 dark:text-neutral-500">
                                    Required — screen readers announce this to visually impaired peers.
                                  </p>
                                  <FieldError
                                    id={`err-media-alt-${img.id}`}
                                    message={altError ? fieldErrors[`media-alt-${img.id}`] : undefined}
                                  />
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {/* Caption */}
                      <div>
                        <FieldLabel
                          htmlFor="media-caption"
                          icon={<AlignLeft className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />}
                          accent="text-blue-700 dark:text-blue-400"
                          right={<CharCount value={mediaCaption} max={800} />}
                        >
                          Caption
                        </FieldLabel>
                        <textarea
                          id="media-caption"
                          rows={4}
                          value={mediaCaption}
                          onChange={(e) => setMediaCaption(e.target.value)}
                          maxLength={800}
                          placeholder="Add context for your photos — device, findings, or why this caught your eye..."
                          className={`${inputBase} ${inputOk} resize-none leading-relaxed`}
                        />
                      </div>
                    </div>
                  )}

                  {/* -------------------------------------------------------------- */}
                  {/* 3c. CASE REPORT                                                 */}
                  {/* -------------------------------------------------------------- */}
                  {activeType === 'case' && (
                    <div className="space-y-4">
                      <div>
                        <FieldLabel
                          htmlFor="case-complaint"
                          icon={<Stethoscope className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />}
                          accent="text-emerald-700 dark:text-emerald-400"
                          requiredHint
                          right={<CharCount value={caseComplaint} max={140} />}
                        >
                          Chief complaint / case title
                        </FieldLabel>
                        <input
                          id="case-complaint"
                          type="text"
                          value={caseComplaint}
                          onChange={(e) => setCaseComplaint(e.target.value)}
                          onBlur={() => markTouched('case-complaint')}
                          maxLength={140}
                          aria-invalid={showErrorFor('case-complaint')}
                          aria-describedby={showErrorFor('case-complaint') ? 'err-case-complaint' : undefined}
                          placeholder="e.g. 46yo F with recurrent corneal erosion & severe awakening pain"
                          className={`${inputBase} ${showErrorFor('case-complaint') ? inputError : inputOk} font-bold py-3`}
                        />
                        <FieldError id="err-case-complaint" message={showErrorFor('case-complaint') ? fieldErrors['case-complaint'] : undefined} />
                      </div>

                      {/* Case category chips — values straight from ClinicalPost['cardCategory'] */}
                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            <Microscope className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                            <span>Case category</span>
                          </span>
                          <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
                            Sets the scan badge on your card
                          </span>
                        </div>
                        <div>
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
                            <input
                              type="text"
                              value={categoryQuery}
                              onChange={(e) => setCategoryQuery(e.target.value)}
                              placeholder={`Search ${CASE_CATEGORY_OPTIONS.length} clinical categories…`}
                              aria-label="Search case categories"
                              className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-white dark:bg-[#18181b] border border-neutral-200 dark:border-neutral-800 outline-none focus:ring-2 focus:ring-emerald-500/60 focus:border-emerald-500 transition-colors placeholder:text-neutral-400"
                            />
                          </div>
                          <div role="radiogroup" aria-label="Case category" className="mt-2 max-h-44 sm:max-h-48 overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-[#131316]/60 p-2.5 space-y-2.5">
                            {CASE_CATEGORY_GROUPS.map((group) => {
                              const opts = group.options.filter((o) => o.label.toLowerCase().includes(categoryQuery.trim().toLowerCase()));
                              if (opts.length === 0) return null;
                              return (
                                <div key={group.group}>
                                  <p className="px-0.5 pb-1 text-[10px] font-black uppercase tracking-wider text-neutral-400">{group.group}</p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {opts.map((opt) => {
                                      const isSelected = caseCategory === opt.value;
                                      return (
                                        <button
                                          key={opt.value}
                                          type="button"
                                          role="radio"
                                          aria-checked={isSelected}
                                          onClick={() => setCaseCategory(opt.value)}
                                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                                            isSelected
                                              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 shadow-xs'
                                              : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] text-neutral-600 dark:text-neutral-300 hover:border-emerald-400 dark:hover:border-emerald-700'
                                          }`}
                                        >
                                          {isSelected ? '✓ ' : ''}{opt.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                            {CASE_CATEGORY_GROUPS.every((g) => g.options.every((o) => !o.label.toLowerCase().includes(categoryQuery.trim().toLowerCase()))) && (
                              <p className="text-[11px] text-neutral-400 px-1 py-1.5">No category matches “{categoryQuery}” — pick the closest modality.</p>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Structured clinical metadata grid */}
                      <details className="mt-1 open:bg-neutral-50/40 open:rounded-2xl"><summary className="cursor-pointer select-none list-none px-3 py-2 rounded-xl text-[11px] font-bold text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800/60 transition-colors">▸ Measurements & classification — optional, adds structure for peers</summary><fieldset className="p-3.5 rounded-2xl bg-neutral-50/70 dark:bg-[#18181b]/70 border border-neutral-200 dark:border-neutral-800">
                        <legend className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                          Clinical metadata
                        </legend>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label htmlFor="case-age" className="block text-[11px] font-semibold text-neutral-500 mb-1">
                              Age / Sex
                            </label>
                            <input
                              id="case-age"
                              type="text"
                              value={patientAgeSex}
                              onChange={(e) => setPatientAgeSex(e.target.value)}
                              maxLength={40}
                              aria-label="Patient age and sex"
                              placeholder="e.g. 46yo F"
                              className={`${inputBase} ${inputOk} font-bold`}
                            />
                          </div>
                          <div>
                            <label htmlFor="case-instrument" className="block text-[11px] font-semibold text-neutral-500 mb-1">
                              Instrument
                            </label>
                            <input
                              id="case-instrument"
                              type="text"
                              value={instrumentUsed}
                              onChange={(e) => setInstrumentUsed(e.target.value)}
                              maxLength={80}
                              aria-label="Instrument used"
                              placeholder="e.g. AS-OCT & Slit Lamp"
                              className={`${inputBase} ${inputOk} font-bold`}
                            />
                          </div>
                          <div>
                            <label htmlFor="case-diagnosis-type" className="block text-[11px] font-semibold text-neutral-500 mb-1">
                              Diagnosis type
                            </label>
                            <select
                              id="case-diagnosis-type"
                              value={diagnosisType}
                              onChange={(e) => setDiagnosisType(e.target.value as typeof diagnosisType)}
                              className={`${inputBase} ${inputOk} font-bold cursor-pointer`}
                            >
                              <option value="Definitive">Definitive</option>
                              <option value="Differential / Peer Review">Differential / Peer Review</option>
                              <option value="Case Showcase">Case Showcase</option>
                            </select>
                          </div>
                          <div>
                            <label htmlFor="case-acuity" className="block text-[11px] font-semibold text-neutral-500 mb-1">
                              Visual acuity
                            </label>
                            <input
                              id="case-acuity"
                              type="text"
                              value={visualAcuity}
                              onChange={(e) => setVisualAcuity(e.target.value)}
                              maxLength={80}
                              aria-label="Visual acuity"
                              placeholder="e.g. 20/40 → 20/20 with BCL"
                              className={`${inputBase} ${inputOk} font-bold`}
                            />
                          </div>
                          <div>
                            <label htmlFor="case-iop" className="block text-[11px] font-semibold text-neutral-500 mb-1">
                              IOP
                            </label>
                            <input
                              id="case-iop"
                              type="text"
                              value={intraocularPressure}
                              onChange={(e) => setIntraocularPressure(e.target.value)}
                              maxLength={80}
                              aria-label="Intraocular pressure"
                              placeholder="e.g. 15 mmHg OD / 14 mmHg OS"
                              className={`${inputBase} ${inputOk} font-bold`}
                            />
                          </div>
                        </div>
                      </fieldset></details>

                      {/* Case images (optional) */}
                      {attachedImages.length < MAX_CASE_IMAGES && (
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsDragging(true);
                          }}
                          onDragLeave={() => setIsDragging(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setIsDragging(false);
                            handleFiles(e.dataTransfer.files, MAX_CASE_IMAGES);
                          }}
                          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => mediaFileInputRef.current?.click()}
                            className={`flex-1 py-4 rounded-2xl border-2 border-dashed flex items-center justify-center gap-2 transition-colors cursor-pointer text-xs font-bold text-neutral-600 dark:text-neutral-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                              isDragging
                                ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/30'
                                : 'border-neutral-300 dark:border-neutral-700 hover:border-emerald-500 dark:hover:border-emerald-500 bg-neutral-50/60 dark:bg-[#18181b]/60'
                            }`}
                          >
                            <Upload className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                            Attach diagnostic scans (drag & drop or browse)
                          </button>
                        </div>
                      )}

                      {attachedImages.length > 0 && (
                        <CompactImageList
                          images={attachedImages}
                          label="Attached case images"
                          onRemove={handleRemoveImage}
                          onAltChange={handleUpdateImageAlt}
                          onMarkBroken={handleMarkBroken}
                        />
                      )}

                      {/* Findings body */}
                      <div>
                        <FieldLabel
                          htmlFor="case-body"
                          icon={<ListOrdered className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />}
                          accent="text-emerald-700 dark:text-emerald-400"
                          requiredHint
                          right={<SoftCharCount value={caseBody} max={SOFT_BODY_MAX} />}
                        >
                          Findings, differential diagnosis & management
                        </FieldLabel>
                        <textarea
                          id="case-body"
                          rows={7}
                          value={caseBody}
                          onChange={(e) => setCaseBody(e.target.value)}
                          onBlur={() => markTouched('case-body')}
                          aria-invalid={showErrorFor('case-body')}
                          aria-describedby={showErrorFor('case-body') ? 'err-case-body' : 'case-body-hint'}
                          placeholder="Document slit-lamp findings, corneal staining, imaging interpretation, and therapeutic follow-up..."
                          className={`${inputBase} ${showErrorFor('case-body') ? inputError : inputOk} resize-none leading-relaxed`}
                        />
                        <p id="case-body-hint" className="mt-1 text-[11px] text-neutral-400 dark:text-neutral-500">
                          Soft limit {SOFT_BODY_MAX.toLocaleString()} characters — document as thoroughly as the case deserves.
                        </p>
                        <FieldError id="err-case-body" message={showErrorFor('case-body') ? fieldErrors['case-body'] : undefined} />
                      </div>
                    </div>
                  )}

                  {/* -------------------------------------------------------------- */}
                  {/* 3d. POLL                                                        */}
                  {/* -------------------------------------------------------------- */}
                  {activeType === 'poll' && (
                    <div className="space-y-4">
                      <div>
                        <FieldLabel
                          htmlFor="poll-question"
                          icon={<BarChart2 className="h-3.5 w-3.5 text-purple-500" aria-hidden="true" />}
                          accent="text-purple-700 dark:text-purple-400"
                          requiredHint
                          right={<CharCount value={pollQuestion} max={200} />}
                        >
                          Clinical question
                        </FieldLabel>
                        <input
                          id="poll-question"
                          type="text"
                          value={pollQuestion}
                          onChange={(e) => setPollQuestion(e.target.value)}
                          onBlur={() => markTouched('poll-question')}
                          maxLength={200}
                          aria-invalid={showErrorFor('poll-question')}
                          aria-describedby={showErrorFor('poll-question') ? 'err-poll-question' : undefined}
                          placeholder="e.g. What is your primary intervention for persistent scleral lens midday fogging?"
                          className={`${inputBase} ${showErrorFor('poll-question') ? inputError : inputOk} font-bold py-3`}
                        />
                        <FieldError id="err-poll-question" message={showErrorFor('poll-question') ? fieldErrors['poll-question'] : undefined} />
                      </div>

                      <div className="p-3.5 rounded-2xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200/70 dark:border-purple-900/40">
                        <div className="flex items-center justify-between mb-2.5">
                          <span id="poll-options-label" className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                            Options ({pollOptions.filter((o) => o.trim()).length}/{pollOptions.length} filled · max 4)
                          </span>
                          {pollOptions.length < 4 && (
                            <button
                              type="button"
                              onClick={() => setPollOptions((prev) => [...prev, ''])}
                              className="inline-flex items-center gap-1 text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              Add option
                            </button>
                          )}
                        </div>

                        <div className="space-y-2">
                          {pollOptions.map((option, idx) => {
                            const optError = showErrorFor(`poll-option-${idx}`);
                            return (
                              <div key={idx} className="flex items-center gap-2">
                                <span
                                  aria-hidden="true"
                                  className="h-7 w-7 rounded-lg bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 font-bold text-xs flex items-center justify-center shrink-0"
                                >
                                  {idx + 1}
                                </span>
                                <input
                                  type="text"
                                  value={option}
                                  onChange={(e) =>
                                    setPollOptions((prev) => prev.map((o, i) => (i === idx ? e.target.value : o)))
                                  }
                                  onBlur={() => markTouched(`poll-option-${idx}`)}
                                  maxLength={80}
                                  aria-label={`Option ${idx + 1} text`}
                                  aria-invalid={optError}
                                  aria-describedby={optError ? `err-poll-option-${idx}` : undefined}
                                  placeholder={`Option ${idx + 1}`}
                                  className={`flex-1 px-3.5 py-2 rounded-xl border bg-white dark:bg-[#1e1e22] text-xs sm:text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition-colors ${
                                    optError ? 'border-rose-400 dark:border-rose-500/70' : 'border-neutral-200 dark:border-neutral-800'
                                  }`}
                                />
                                {pollOptions.length > 2 && (
                                  <button
                                    type="button"
                                    onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                                    aria-label={`Remove option ${idx + 1}`}
                                    className="p-2 text-neutral-400 hover:text-rose-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <FieldError id="err-poll-options" message={showErrorFor('poll-options') ? fieldErrors['poll-options'] : undefined} />
                        {pollOptions.map((_, idx) => (
                          <FieldError
                            key={idx}
                            id={`err-poll-option-${idx}`}
                            message={showErrorFor(`poll-option-${idx}`) ? fieldErrors[`poll-option-${idx}`] : undefined}
                          />
                        ))}

                        {/* Poll settings: duration + multiple choice */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 mt-3 border-t border-purple-200/50 dark:border-purple-900/40">
                          <div className="flex items-center gap-2">
                            <Calendar className="h-3.5 w-3.5 text-purple-500" aria-hidden="true" />
                            <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300" id="poll-ends-label">
                              Ends in
                            </span>
                            <div role="group" aria-labelledby="poll-ends-label" className="flex items-center gap-1.5">
                              {(['1 day', '3 days', '1 week'] as const).map((dur) => (
                                <button
                                  key={dur}
                                  type="button"
                                  onClick={() => setPollEndsIn(dur)}
                                  aria-pressed={pollEndsIn === dur}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                                    pollEndsIn === dur
                                      ? 'bg-purple-600 text-white'
                                      : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-700'
                                  }`}
                                >
                                  {dur}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <input
                              id="poll-multiple"
                              type="checkbox"
                              checked={pollMultipleChoice}
                              onChange={(e) => setPollMultipleChoice(e.target.checked)}
                              className="h-4 w-4 rounded accent-purple-600 cursor-pointer focus-visible:ring-2 focus-visible:ring-blue-500"
                            />
                            <label htmlFor="poll-multiple" className="text-xs font-semibold text-neutral-600 dark:text-neutral-300 cursor-pointer">
                              Allow multiple choice
                            </label>
                          </div>
                        </div>
                      </div>

                      {/* Optional context */}
                      <div>
                        <FieldLabel htmlFor="poll-context" accent="text-neutral-500 dark:text-neutral-400">
                          Clinical background & context (optional)
                        </FieldLabel>
                        <textarea
                          id="poll-context"
                          rows={4}
                          value={pollContext}
                          onChange={(e) => setPollContext(e.target.value)}
                          maxLength={800}
                          placeholder="Provide relevant history, symptoms, or findings to help colleagues vote informedly..."
                          className={`${inputBase} ${inputOk} resize-none leading-relaxed`}
                        />
                      </div>
                    </div>
                  )}

                  {/* -------------------------------------------------------------- */}
                  {/* 3e. ARTICLE                                                     */}
                  {/* -------------------------------------------------------------- */}
                  {activeType === 'article' && (
                    <div className="space-y-4">
                      <div>
                        <FieldLabel
                          htmlFor="article-title"
                          icon={<BookOpen className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />}
                          accent="text-indigo-700 dark:text-indigo-400"
                          requiredHint
                          right={<CharCount value={articleTitle} max={160} />}
                        >
                          Headline
                        </FieldLabel>
                        <input
                          id="article-title"
                          type="text"
                          value={articleTitle}
                          onChange={(e) => setArticleTitle(e.target.value)}
                          onBlur={() => markTouched('article-title')}
                          maxLength={160}
                          aria-invalid={showErrorFor('article-title')}
                          aria-describedby={showErrorFor('article-title') ? 'err-article-title' : 'article-title-hint'}
                          placeholder="e.g. Efficacy of 0.05% Atropine Combined with Orthokeratology in Rapid Axial Elongation"
                          className="w-full px-1 py-2 text-lg sm:text-2xl font-black tracking-tight text-neutral-900 dark:text-white placeholder:text-neutral-300 dark:placeholder:text-neutral-600 bg-transparent border-b border-neutral-200 dark:border-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:border-blue-500 transition-colors"
                        />
                        <p id="article-title-hint" className="mt-1 text-[11px] text-neutral-400 dark:text-neutral-500">
                          The headline is the first thing peers see — keep it specific and searchable.
                        </p>
                        <FieldError id="err-article-title" message={showErrorFor('article-title') ? fieldErrors['article-title'] : undefined} />
                      </div>

                      <div>
                        <FieldLabel htmlFor="article-subtitle" accent="text-neutral-500 dark:text-neutral-400" right={<CharCount value={articleSubtitle} max={240} />}>
                          Subtitle (optional)
                        </FieldLabel>
                        <input
                          id="article-subtitle"
                          type="text"
                          value={articleSubtitle}
                          onChange={(e) => setArticleSubtitle(e.target.value)}
                          maxLength={240}
                          aria-label="Article subtitle"
                          placeholder="One-line study design or value proposition..."
                          className={`${inputBase} ${inputOk}`}
                        />
                      </div>

                      <div>
                        <FieldLabel
                          htmlFor="article-abstract"
                          icon={<AlignLeft className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />}
                          accent="text-indigo-700 dark:text-indigo-400"
                          requiredHint
                          right={<CharCount value={articleAbstract} max={1200} />}
                        >
                          Abstract
                        </FieldLabel>
                        <textarea
                          id="article-abstract"
                          rows={4}
                          value={articleAbstract}
                          onChange={(e) => setArticleAbstract(e.target.value)}
                          onBlur={() => markTouched('article-abstract')}
                          maxLength={1200}
                          aria-invalid={showErrorFor('article-abstract')}
                          aria-describedby={showErrorFor('article-abstract') ? 'err-article-abstract' : undefined}
                          placeholder="Summarise the clinical objective, method and key outcome in a few sentences..."
                          className={`${inputBase} ${showErrorFor('article-abstract') ? inputError : inputOk} resize-none leading-relaxed`}
                        />
                        <FieldError id="err-article-abstract" message={showErrorFor('article-abstract') ? fieldErrors['article-abstract'] : undefined} />
                      </div>

                      {/* Repeatable sections */}
                      <fieldset className="p-3.5 rounded-2xl bg-neutral-50/70 dark:bg-[#18181b]/70 border border-neutral-200 dark:border-neutral-800">
                        <legend className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                          Sections
                        </legend>
                        <div className="space-y-4">
                          {articleSections.map((section, idx) => (
                            <div key={section.id} className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300">
                                  Section {idx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setArticleSections((prev) =>
                                      prev.length > 1 ? prev.filter((s) => s.id !== section.id) : prev
                                    )
                                  }
                                  disabled={articleSections.length === 1}
                                  aria-label={`Remove section ${idx + 1}`}
                                  className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                              <input
                                type="text"
                                value={section.heading}
                                onChange={(e) =>
                                  setArticleSections((prev) =>
                                    prev.map((s) => (s.id === section.id ? { ...s, heading: e.target.value } : s))
                                  )
                                }
                                maxLength={120}
                                aria-label={`Section ${idx + 1} heading`}
                                placeholder="Heading (e.g. Diagnostic Biometry & Methodology)"
                                className={`${inputBase} ${inputOk} font-bold`}
                              />
                              <textarea
                                rows={3}
                                value={section.body}
                                onChange={(e) =>
                                  setArticleSections((prev) =>
                                    prev.map((s) => (s.id === section.id ? { ...s, body: e.target.value } : s))
                                  )
                                }
                                maxLength={2000}
                                aria-label={`Section ${idx + 1} body text`}
                                placeholder="Section body..."
                                className={`${inputBase} ${inputOk} resize-none leading-relaxed`}
                              />
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setArticleSections((prev) => [
                              ...prev,
                              { id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, heading: '', body: '' },
                            ])
                          }
                          className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Add section
                        </button>
                      </fieldset>

                      {/* Citations */}
                      <div>
                        <FieldLabel htmlFor="article-citations" accent="text-neutral-500 dark:text-neutral-400">
                          Literature citations (optional, one per line)
                        </FieldLabel>
                        <textarea
                          id="article-citations"
                          rows={2}
                          value={articleCitations}
                          onChange={(e) => setArticleCitations(e.target.value)}
                          aria-label="Literature citations"
                          placeholder={'Kinoshita N, et al. Ophthalmology 2020;127(9):1143-1154.\nYam JC, et al. LAMP Study. Ophthalmology 2022;129(3):308-321.'}
                          className={`${inputBase} ${inputOk} resize-none font-mono text-[11px]`}
                        />
                      </div>

                      {/* Read time */}
                      <div
                        className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 px-1"
                        aria-label={`Estimated read time: about ${articleReadTime} minute${articleReadTime === 1 ? '' : 's'}`}
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Estimated read time: ~{articleReadTime} min</span>
                      </div>
                    </div>
                  )}

                  {/* -------------------------------------------------------------- */}
                  {/* 3f. SHARED IMAGE-BY-URL (all formats except poll)               */}
                  {/* -------------------------------------------------------------- */}
                  {activeType !== 'poll' && (
                    <div className="space-y-2.5 pt-4 mt-2 border-t border-neutral-100 dark:border-neutral-800/80">
                      <FieldLabel
                        htmlFor="uipost-image-url"
                        icon={<Link2 className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />}
                        accent="text-neutral-600 dark:text-neutral-300"
                        right={
                          <span className="text-[10px] font-semibold text-neutral-400 tabular-nums">
                            {attachedImages.length}/{imageCap} images
                          </span>
                        }
                      >
                        {activeType === 'pearl' || activeType === 'article' ? 'Images (optional)' : 'Add image by URL (optional)'}
                      </FieldLabel>

                      <div className="flex items-center gap-2">
                        <input
                          id="uipost-image-url"
                          type="url"
                          inputMode="url"
                          value={imageUrlInput}
                          onChange={(e) => {
                            setImageUrlInput(e.target.value);
                            if (imageUrlError) setImageUrlError('');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddImageUrl();
                            }
                          }}
                          maxLength={2048}
                          disabled={attachedImages.length >= imageCap}
                          aria-label="Image URL"
                          aria-invalid={!!imageUrlError}
                          aria-describedby={imageUrlError ? 'err-image-url' : 'uipost-image-url-hint'}
                          placeholder={attachedImages.length >= imageCap ? 'Image limit reached' : 'Paste an https image link (uploaded scan, journal figure…)'}
                          className={`${inputBase} ${imageUrlError ? inputError : inputOk} flex-1 min-w-0`}
                        />
                        <button
                          type="button"
                          onClick={handleAddImageUrl}
                          disabled={!imageUrlInput.trim() || attachedImages.length >= imageCap}
                          className="px-3 py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 shrink-0"
                        >
                          Add
                        </button>
                      </div>
                      <FieldError id="err-image-url" message={imageUrlError} />
                      <p id="uipost-image-url-hint" className="text-[10px] text-neutral-400 dark:text-neutral-500">
                        {activeType === 'pearl' || activeType === 'article'
                          ? 'Optionally attach scans or figures — they render in the card media slot.'
                          : 'No scanner handy? Paste a hosted image URL instead of uploading.'}
                      </p>

                      {(activeType === 'pearl' || activeType === 'article') && attachedImages.length > 0 && (
                        <CompactImageList
                          images={attachedImages}
                          label="Attached images"
                          onRemove={handleRemoveImage}
                          onAltChange={handleUpdateImageAlt}
                          onMarkBroken={handleMarkBroken}
                        />
                      )}
                    </div>
                  )}

                  {/* -------------------------------------------------------------- */}
                  {/* 3g. SHARED TAG PICKER (all formats)                             */}
                  {/* -------------------------------------------------------------- */}
                  <div className="space-y-2.5 pt-4 mt-2 border-t border-neutral-100 dark:border-neutral-800/80">
                    <FieldLabel
                      htmlFor="uipost-tag-input"
                      icon={<Tag className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />}
                      accent="text-neutral-600 dark:text-neutral-300"
                      right={
                        <span className="text-[10px] font-semibold text-neutral-400 tabular-nums">
                          {selectedTags.length}/{MAX_TAGS} tags
                        </span>
                      }
                    >
                      Topic hashtags
                    </FieldLabel>

                    {/* Selected tags */}
                    {selectedTags.length > 0 && (
                      <ul className="flex flex-wrap gap-1.5" aria-label="Selected tags">
                        {selectedTags.map((tag) => (
                          <li key={tag}>
                            <button
                              type="button"
                              onClick={() => setSelectedTags((prev) => prev.filter((t) => t !== tag))}
                              aria-label={`Remove tag ${tag}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-600 text-white text-xs font-semibold shadow-xs cursor-pointer hover:bg-blue-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            >
                              {tag}
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Custom tag entry — Enter or comma adds */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        addTag(customTagInput);
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        id="uipost-tag-input"
                        type="text"
                        value={customTagInput}
                        onChange={(e) => handleTagInputChange(e.target.value)}
                        maxLength={30}
                        disabled={selectedTags.length >= MAX_TAGS}
                        aria-label="Add a custom tag"
                        aria-describedby="uipost-tag-hint"
                        placeholder={selectedTags.length >= MAX_TAGS ? 'Tag limit reached' : 'Add a tag — Enter or comma to add'}
                        className={`${inputBase} ${inputOk} flex-1 min-w-0`}
                      />
                      <button
                        type="submit"
                        disabled={selectedTags.length >= MAX_TAGS || !normalizeTag(customTagInput)}
                        className="px-3 py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 shrink-0"
                      >
                        Add
                      </button>
                    </form>
                    <p id="uipost-tag-hint" className="text-[10px] text-neutral-400 dark:text-neutral-500">
                      Up to {MAX_TAGS} tags per post.
                    </p>

                    {/* Suggestions */}
                    <div className="flex flex-wrap gap-1.5" aria-label="Suggested tags">
                      {SUGGESTED_TAGS.filter((t) => !selectedTags.includes(t)).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleSuggestedTag(tag)}
                          aria-pressed={false}
                          disabled={selectedTags.length >= MAX_TAGS}
                          className="px-3 py-1 rounded-full text-xs font-semibold bg-neutral-100 dark:bg-neutral-800/80 text-neutral-600 dark:text-neutral-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* ==================== RIGHT: LIVE PREVIEW PANE (desktop) ==================== */}
                <aside
                  aria-label="Live preview pane"
                  className="hidden md:block md:sticky md:top-0"
                >
                  <div className="flex items-center gap-2 mb-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 shrink-0">
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                        Live preview
                      </h2>
                      <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                        Exactly how your card renders in the feed
                      </p>
                    </div>
                  </div>
                  <div className="rounded-3xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-100/60 dark:bg-white/[0.02] p-3">
                    <DraftPreviewCard post={previewPost} onMarkBroken={handleMarkBroken} />
                  </div>
                  <p className="mt-2 flex items-start gap-1 text-[10px] leading-relaxed text-neutral-400 dark:text-neutral-500">
                    <Info className="h-3 w-3 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Likes, comments and votes show placeholder stats until your post is published.</span>
                  </p>
                </aside>
              </div>

              {/* ---------------- MOBILE PREVIEW TOGGLE ---------------- */}
              <div className="md:hidden mt-2">
                <button
                  type="button"
                  onClick={() => setMobilePreviewOpen((v) => !v)}
                  aria-expanded={mobilePreviewOpen}
                  aria-controls="uipost-mobile-preview"
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#18181b] text-xs font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Eye className="h-4 w-4 text-blue-500 shrink-0" aria-hidden="true" />
                    <span className="truncate">Preview — how your card renders in the feed</span>
                  </span>
                  <motion.span
                    animate={{ rotate: mobilePreviewOpen ? 180 : 0 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
                    className="shrink-0"
                  >
                    <ChevronDown className="h-4 w-4 text-neutral-400" aria-hidden="true" />
                  </motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {mobilePreviewOpen && (
                    <motion.div
                      id="uipost-mobile-preview"
                      key="uipost-mobile-preview"
                      initial={{ height: prefersReducedMotion ? 'auto' : 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: prefersReducedMotion ? 'auto' : 0, opacity: 0 }}
                      transition={{ duration: prefersReducedMotion ? 0 : 0.25, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="mt-3 rounded-3xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-100/60 dark:bg-white/[0.02] p-3">
                        <DraftPreviewCard post={previewPost} onMarkBroken={handleMarkBroken} />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* ================================================================ */}
            {/* 4. FOOTER — discard · sync status · publish                       */}
            {/* ================================================================ */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3.5 border-t border-neutral-200/70 dark:border-white/10 bg-white/70 dark:bg-[#141420]/90 backdrop-blur-sm shrink-0">
              <button
                type="button"
                onClick={requestClose}
                className="px-4 py-2 text-xs font-bold text-neutral-500 hover:text-neutral-900 dark:hover:text-white transition-colors cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Discard
              </button>

              <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3 min-w-0">
                {submitAttempted && errorCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const first = document.querySelector('#uipost-composer [aria-invalid="true"]') as HTMLElement | null;
                      if (first) {
                        first.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        first.focus({ preventScroll: true });
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 underline underline-offset-2 cursor-pointer"
                  >
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {errorCount} field{errorCount === 1 ? '' : 's'} need attention — jump
                  </button>
                )}

                {/* App-owned DB sync status chip ('idle' renders nothing) */}
                {syncCfg && (
                  <span
                    aria-live="polite"
                    className={`flex items-center gap-1.5 text-[11px] font-semibold ${syncCfg.tone}`}
                  >
                    <syncCfg.Icon
                      className={`h-3.5 w-3.5 shrink-0 ${syncCfg.spin ? 'animate-spin motion-reduce:animate-none' : ''}`}
                      aria-hidden="true"
                    />
                    <span className="max-w-[220px] lg:max-w-none truncate">{syncCfg.label}</span>
                  </span>
                )}

                <button
                  type="button"
                  disabled={!isFormValid || isSubmitting}
                  onClick={handleSubmit}
                  title={!isFormValid && !isSubmitting ? 'Complete the required fields — the rose chip shows exactly what needs attention' : undefined}
                  aria-label={
                    isSubmitting
                      ? 'Publishing, please wait'
                      : `Publish ${activeFormat.label} post`
                  }
                  className={`px-5 sm:px-6 py-2.5 rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 motion-reduce:transition-none ${
                    isFormValid && !isSubmitting
                      ? activeFormat.publishBtn
                      : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-400 cursor-not-allowed shadow-none'
                  }`}
                >
                  {isSubmitting
                    ? 'Publishing…'
                    : activeType === 'pearl'
                    ? 'Post Pearl'
                    : activeType === 'media'
                    ? 'Share Photos'
                    : activeType === 'case'
                    ? 'Share Case'
                    : activeType === 'poll'
                    ? 'Launch Poll'
                    : 'Publish Article'}
                </button>
              </div>
            </div>

            {/* ================================================================ */}
            {/* 5. CONFIRM-DISCARD OVERLAY (nested alert dialog)                 */}
            {/* ================================================================ */}
            <AnimatePresence>
              {showDiscardConfirm && (
                <motion.div
                  initial={{ opacity: prefersReducedMotion ? 1 : 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: prefersReducedMotion ? 1 : 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.15 }}
                  className="absolute inset-0 z-20 flex items-center justify-center p-6 bg-black/60 backdrop-blur-sm"
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="uipost-discard-title"
                  aria-describedby="uipost-discard-desc"
                >
                  <motion.div
                    initial={{ scale: prefersReducedMotion ? 1 : 0.95, y: prefersReducedMotion ? 0 : 8 }}
                    animate={{ scale: 1, y: 0 }}
                    exit={{ scale: prefersReducedMotion ? 1 : 0.95, y: prefersReducedMotion ? 0 : 8 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#1c1c22] border border-neutral-200/70 dark:border-white/10 shadow-2xl p-5"
                  >
                    <h2 id="uipost-discard-title" className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                      Discard this draft?
                    </h2>
                    <p id="uipost-discard-desc" className="mt-1.5 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                      You've started a {activeFormat.label.toLowerCase()} post. Discarding now permanently erases your text, images and tags — including the saved draft.
                    </p>
                    <div className="mt-4 flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        autoFocus
                        onClick={() => setShowDiscardConfirm(false)}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/20 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        Keep editing
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmDiscard}
                        className="px-4 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        Discard draft
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Hidden multi-file inputs */}
            <input
              ref={mediaFileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                handleFiles(e.target.files, imageCap);
                e.target.value = '';
              }}
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
            />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

