/**
 * DB-backed data access for the community wing.
 *
 * ./communityData.ts remains the TYPE contract only; at runtime every view now
 * loads its collection from the file database (bundled mirror + remote), maps
 * serialized icon NAMES back to lucide components and member NAMES to roster
 * avatars resolved from the live directory.
 */
import React, { useMemo } from 'react';
import type { LucideIcon } from 'lucide-react';
import { useCollection } from '../../lib/db/useCollection';
import { clearDbCache, resolveMedia } from '../../lib/db/client';
import { resolveIcon } from '../../lib/db/icons';
import type {
  AcademyCategory,
  AcademyCourse,
  CommunityResource,
  LabProgram,
  LibraryAudiobook,
  LibraryNote,
  ResourceCollection,
  Webinar,
} from './communityData';

/* --------------------------- icon name mapping ---------------------------- */

/** DB rows serialize icon components as names: {"render": "ScanEye"} or "ScanEye". */
type DbIconRef = string | { render?: string } | null | undefined;

const iconNameOf = (icon: DbIconRef): string | undefined =>
  typeof icon === 'string' ? icon : (icon?.render ?? undefined);

const iconOf = (icon: DbIconRef): LucideIcon => resolveIcon(iconNameOf(icon));

/** DB row identical to T except icon components arrive as names. */
type RawRow<T> = { [K in keyof T]: K extends 'icon' ? DbIconRef : T[K] };

/* ------------------------------- loading UX ------------------------------- */

/** Retry a failed collection fetch: drop every cache layer and remount. */
export function retryDbCollection(): void {
  clearDbCache();
  window.location.reload();
}

export const DbSkeleton: React.FC<{ rows?: number; className?: string }> = ({ rows = 3, className = '' }) => (
  <div className={`space-y-3 ${className}`} aria-busy="true">
    {Array.from({ length: rows }, (_, i) => (
      <div
        key={i}
        className="h-24 rounded-2xl bg-neutral-100 dark:bg-neutral-800/60 animate-pulse"
        style={{ animationDelay: `${i * 80}ms` }}
      />
    ))}
  </div>
);

export const DbErrorNote: React.FC<{ error: Error | null }> = ({ error }) => (
  <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/20 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
    <span>Could not load this collection{error?.message ? ` (${error.message})` : ''}.</span>
    <button
      type="button"
      onClick={retryDbCollection}
      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold transition-colors cursor-pointer shrink-0"
    >
      Retry
    </button>
  </div>
);

/* ------------------------------- avatar map ------------------------------- */

interface DirectoryFile {
  members: { name: string; avatar?: string | null }[];
}

export interface MemberAvatarLookup {
  /** Resolve a roster avatar URL by exact member name; undefined renders initials. */
  avatarFor: (name: string) => string | undefined;
  loading: boolean;
  error: Error | null;
}

/** name → media-resolved avatar URL, built from the real directory roster. */
export function useMemberAvatarMap(): MemberAvatarLookup {
  const { data, loading, error } = useCollection<DirectoryFile>('directory/members.json');
  return useMemo(() => {
    const map = new Map<string, string>();
    for (const m of data?.members ?? []) {
      const url = resolveMedia(m.avatar);
      if (url) map.set(m.name, url);
    }
    return { avatarFor: (name: string) => map.get(name), loading, error };
  }, [data, loading, error]);
}

/* ------------------------------- collections ------------------------------ */

interface CoursesFile {
  courses: RawRow<AcademyCourse>[];
  categories?: string[];
}

export interface AcademyCollection {
  courses: AcademyCourse[];
  categories: AcademyCategory[];
  loading: boolean;
  error: Error | null;
}

export function useAcademyCourses(): AcademyCollection {
  const { data, loading, error } = useCollection<CoursesFile>('community/courses.json');
  return useMemo(
    () => ({
      courses: (data?.courses ?? []).map((row) => ({ ...row, icon: iconOf(row.icon) })),
      // categories mirror the static AcademyCategory union in communityData
      categories: (data?.categories ?? []) as AcademyCategory[],
      loading,
      error,
    }),
    [data, loading, error]
  );
}

interface WebinarsFile {
  webinars: RawRow<Webinar>[];
}

export function useWebinars(): { webinars: Webinar[]; loading: boolean; error: Error | null } {
  const { data, loading, error } = useCollection<WebinarsFile>('community/webinars.json');
  return useMemo(() => ({ webinars: data?.webinars ?? [], loading, error }), [data, loading, error]);
}

interface NotesFile {
  notes: RawRow<LibraryNote>[];
}

export function useLibraryNotes(): { notes: LibraryNote[]; loading: boolean; error: Error | null } {
  const { data, loading, error } = useCollection<NotesFile>('community/notes.json');
  return useMemo(() => ({ notes: data?.notes ?? [], loading, error }), [data, loading, error]);
}

interface AudiobooksFile {
  audiobooks: RawRow<LibraryAudiobook>[];
}

export function useLibraryAudiobooks(): { audiobooks: LibraryAudiobook[]; loading: boolean; error: Error | null } {
  const { data, loading, error } = useCollection<AudiobooksFile>('community/audiobooks.json');
  return useMemo(
    () => ({
      audiobooks: (data?.audiobooks ?? []).map((row) => ({ ...row, icon: iconOf(row.icon) })),
      loading,
      error,
    }),
    [data, loading, error]
  );
}

interface LabsFile {
  labs: RawRow<LabProgram>[];
}

export function useLabPrograms(): { labs: LabProgram[]; loading: boolean; error: Error | null } {
  const { data, loading, error } = useCollection<LabsFile>('community/labs.json');
  return useMemo(() => ({ labs: data?.labs ?? [], loading, error }), [data, loading, error]);
}

export type ResourceCollectionCard = {
  id: ResourceCollection;
  blurb: string;
  gradient: string;
  icon: LucideIcon;
};

interface ResourcesFile {
  resources: RawRow<CommunityResource>[];
  collections: RawRow<ResourceCollectionCard>[];
}

export interface ResourcesSlice {
  resources: CommunityResource[];
  collections: ResourceCollectionCard[];
  loading: boolean;
  error: Error | null;
}

export function useCommunityResources(): ResourcesSlice {
  const { data, loading, error } = useCollection<ResourcesFile>('community/resources.json');
  return useMemo(
    () => ({
      resources: data?.resources ?? [],
      collections: (data?.collections ?? []).map((row) => ({ ...row, icon: iconOf(row.icon) })),
      loading,
      error,
    }),
    [data, loading, error]
  );
}

interface StatsFile {
  stats: { value: string; label: string }[];
}

export function useCommunityStats(): { stats: { value: string; label: string }[]; loading: boolean; error: Error | null } {
  const { data, loading, error } = useCollection<StatsFile>('community/stats.json');
  return useMemo(() => ({ stats: data?.stats ?? [], loading, error }), [data, loading, error]);
}
