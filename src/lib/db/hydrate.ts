/**
 * Hydration helpers — join DB reference ids back to full member profiles.
 *
 * Collections are stored normalized (posts carry `authorId`, questions carry
 * `authorId`, webinars carry `speakerIds` …); these helpers re-attach profile
 * objects for rendering without duplicating profiles across files.
 */
import { getCollection } from './client';
import { resolveMedia } from './client';
import { profileCollectionPath, type ProfileRecord } from './profiles';
import type { DoctorProfile } from '../../types';

export interface DirectoryMembers {
  schema: string;
  updated: string;
  count: number;
  members: DoctorProfile[];
}

export interface PostsFile {
  schema: string;
  updated: string;
  count: number;
  posts: ClinicalPostDb[];
}

export interface ClinicalPostDb {
  id: string;
  authorId: string | null;
  [key: string]: unknown;
}

/** Fetch the directory and index members by id. */
export async function getMembersMap(): Promise<Map<string, DoctorProfile>> {
  const file = await getCollection<DirectoryMembers>('directory/members.json');
  return new Map(file.members.map((m) => [m.id, m]));
}

/**
 * Load members and resolve their DB-hosted media (avatar/bannerImage stored
 * as `media/…` becomes an app-resolvable URL).
 */
export async function getResolvedMembers(): Promise<DoctorProfile[]> {
  const file = await getCollection<DirectoryMembers>('directory/members.json');
  return file.members.map((m) => ({
    ...m,
    avatar: resolveMedia(m.avatar) ?? m.avatar,
    bannerImage: resolveMedia(m.bannerImage) ?? m.bannerImage,
  }));
}

/** Build the CURRENT_USER-shaped profile for a member id. */
export async function getMemberById(id: string): Promise<DoctorProfile | undefined> {
  const map = await getMembersMap();
  const member = map.get(id);
  if (!member) return undefined;
  return {
    ...member,
    avatar: resolveMedia(member.avatar) ?? member.avatar,
    bannerImage: resolveMedia(member.bannerImage) ?? member.bannerImage,
  };
}

export { resolveMedia };

/* ----------------------------- profile records ----------------------------- */

/**
 * Fetch one member's writable profile record
 * (`profiles/prof_<sha8>.json`, see profiles.ts). Returns null on ANY
 * failure — the record does not exist until the member's first edit
 * commits, so a missing file is an expected outcome, not an error.
 */
export async function fetchProfileRecord(id: string): Promise<Partial<ProfileRecord> | null> {
  try {
    return await getCollection<Partial<ProfileRecord>>(await profileCollectionPath(id));
  } catch {
    return null;
  }
}

/* ------------------------- transient profile helper ------------------------- */

/**
 * Neutral identity used before a real DB profile is available (anonymous
 * visitors, pending registrations, unresolved author refs). Real identity
 * fields come from the session; everything else stays intentionally blank.
 */
export function createTransientProfile(
  opts: { id?: string; name?: string; membershipId?: string; roleId?: string; avatar?: string } = {},
): DoctorProfile {
  return {
    id: opts.id ?? 'fl-anonymous',
    name: opts.name ?? '',
    credentials: '',
    headline: '',
    currentRole: '',
    clinicName: '',
    location: '',
    avatar: opts.avatar ?? '',
    bannerImage: '',
    verified: false,
    profession: (opts.roleId as DoctorProfile['profession']) ?? undefined,
    membershipId: opts.membershipId,
    licenseNumber: '',
    licenseState: '',
    npiNumber: '',
    deActive: false,
    connectionsCount: 0,
    followersCount: 0,
    profileViewsThisWeek: 0,
    searchAppearances: 0,
    openTo: { referrals: false, locumTenens: false, clinicalTrials: false, consulting: false },
    about: '',
    clinicalSpecialties: [],
    experiences: [],
    education: [],
    certifications: [],
    publications: [],
    diagnosticTechnologies: [],
    recommendations: [],
    featuredPostsIds: [],
  };
}
