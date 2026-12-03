/**
 * Per-user profile records (Batch B contract).
 *
 * Every registered user has a WRITABLE profile record in FocusLinks-DBv2 at
 * `profiles/prof_<sha256(id).slice(0,8)>.json` (created at registration, updated
 * through the db-ingest workflow via dispatchProfileUpdate). This module maps
 * records onto the app's DoctorProfile shape.
 *
 * Privacy: records contain NO email and NO credential material — the validator
 * scans profiles/ for raw emails on every push.
 */

import { sha256Hex } from '../auth/keys';
import type { DoctorProfile } from '../../types';

export interface ProfileRecord {
  schema: 'focuslinks.profile/1';
  id: string;
  emailSha: string;
  membershipId: string | null;
  displayName: string;
  roleId: string | null;
  avatar: string | null;
  bannerImage: string | null;
  credentials: string;
  headline: string;
  about: string;
  currentRole: string;
  clinicName: string;
  location: string;
  cityState: string;
  licenseNumber: string;
  licenseState: string;
  npiNumber: string;
  openTo: {
    referrals: boolean;
    consulting: boolean;
    clinicalTrials: boolean;
    locumTenens: boolean;
  };
  clinicalSpecialties: DoctorProfile['clinicalSpecialties'];
  experiences: DoctorProfile['experiences'];
  education: DoctorProfile['education'];
  certifications: DoctorProfile['certifications'];
  diagnosticTechnologies: DoctorProfile['diagnosticTechnologies'];
  publications: DoctorProfile['publications'];
  createdAt: string;
  updatedAt: string;
}

export async function profileCollectionPath(id: string): Promise<string> {
  const sha = await sha256Hex(id);
  return `profiles/prof_${sha.slice(0, 8)}.json`;
}

/**
 * Fields the app may edit through the write bridge (whitelist — the ingest
 * tool enforces the same list; never include email/password/credential data).
 */
export const EDITABLE_PROFILE_FIELDS = [
  'displayName',
  'roleId',
  'membershipId',
  'avatar',
  'bannerImage',
  'credentials',
  'headline',
  'about',
  'currentRole',
  'clinicName',
  'location',
  'cityState',
  'licenseNumber',
  'licenseState',
  'npiNumber',
  'openTo',
  'clinicalSpecialties',
  'experiences',
  'education',
  'certifications',
  'diagnosticTechnologies',
  'publications',
] as const;

export type EditableProfileField = (typeof EDITABLE_PROFILE_FIELDS)[number];

/**
 * CI bounds (tools/ingest-profile.js): control characters — including the
 * newlines a textarea produces — and over-length strings fail the WHOLE
 * ingest, so every dispatched scalar is flattened, trimmed and clamped.
 */
const PATCH_SCALAR_MAX: Record<string, number> = {
  displayName: 60, credentials: 80, headline: 140, about: 3000,
  currentRole: 120, clinicName: 120, location: 120, cityState: 120,
  licenseNumber: 40, licenseState: 40, npiNumber: 20,
};

const ciSafeScalar = (field: string, v: string): string =>
  v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, PATCH_SCALAR_MAX[field] ?? 120);

/** about/headline keep newlines (the CI gate allows them there) but strip other control chars. */
const ciSafeMultiline = (v: string, max: number): string =>
  v.replace(/\r\n/g, '\n').replace(/[\u0000-\u001f\u007f]/g, (c) => (c === '\n' ? '\n' : ' ')).trim().slice(0, max);

/** Clamp list to the CI ≤30 bound and sanitize item string fields (≤400 chars). */
const ciSafeList = <T>(items: T[]): T[] =>
  items.slice(0, 30).map((item) =>
    Object.fromEntries(
      Object.entries(item as Record<string, unknown>).map(([k, v]) => [
        k,
        typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, 400) : v,
      ]),
    ),
  ) as T[];

/** Extract only whitelisted, DB-shaped fields from a DoctorProfile for dispatch. */
export function profilePatchFromDoctorProfile(profile: DoctorProfile): Partial<ProfileRecord> {
  const patch: Partial<ProfileRecord> = {
    displayName: ciSafeScalar('displayName', profile.name),
    roleId: profile.profession ?? null,
    membershipId: profile.membershipId ?? null,
    // The ingest tool requires an https URL or null — ''/data:/relative refs
    // would fail the CI run outright.
    avatar: profile.avatar && /^https:\/\//i.test(profile.avatar) ? profile.avatar : null,
    bannerImage: profile.bannerImage && /^https:\/\//i.test(profile.bannerImage) ? profile.bannerImage : null,
    credentials: ciSafeScalar('credentials', profile.credentials ?? ''),
    headline: ciSafeMultiline(profile.headline ?? '', 140),
    about: ciSafeMultiline(profile.about ?? '', 3000),
    currentRole: ciSafeScalar('currentRole', profile.currentRole ?? ''),
    clinicName: ciSafeScalar('clinicName', profile.clinicName ?? ''),
    location: ciSafeScalar('location', profile.location ?? ''),
    cityState: ciSafeScalar('cityState', profile.cityState ?? ''),
    licenseNumber: ciSafeScalar('licenseNumber', profile.licenseNumber ?? ''),
    licenseState: ciSafeScalar('licenseState', profile.licenseState ?? ''),
    npiNumber: ciSafeScalar('npiNumber', profile.npiNumber ?? ''),
    openTo: profile.openTo ?? { referrals: false, consulting: false, clinicalTrials: false, locumTenens: false },
    clinicalSpecialties: ciSafeList(profile.clinicalSpecialties ?? []),
    experiences: ciSafeList(profile.experiences ?? []),
    education: ciSafeList(profile.education ?? []),
    certifications: ciSafeList(profile.certifications ?? []),
    diagnosticTechnologies: ciSafeList(profile.diagnosticTechnologies ?? []),
    publications: ciSafeList(profile.publications ?? []),
  };
  // A membership id outside the FL-####-OD shape fails the whole ingest —
  // omit the key so the DB record keeps its existing value instead.
  if (patch.membershipId && !/^FL-\d{4,5}-OD$/.test(patch.membershipId)) {
    delete patch.membershipId;
  }
  return patch;
}

/**
 * Overlay a (possibly partial) profile record onto a base DoctorProfile
 * (transient profile, directory row, or previous state). Record values win
 * when present; missing record fields leave the base untouched.
 */
export function mergeProfileRecord(
  base: DoctorProfile,
  record: Partial<ProfileRecord> | null,
): DoctorProfile {
  if (!record) return base;
  const merged: DoctorProfile = { ...base };
  if (record.displayName !== undefined && record.displayName !== null) merged.name = record.displayName;
  if (record.roleId !== undefined) merged.profession = (record.roleId ?? undefined) as DoctorProfile['profession'];
  if (record.membershipId !== undefined) merged.membershipId = record.membershipId ?? undefined;
  if (record.avatar !== undefined) merged.avatar = record.avatar ?? '';
  if (record.bannerImage !== undefined) merged.bannerImage = record.bannerImage ?? '';
  if (record.credentials !== undefined) merged.credentials = record.credentials;
  if (record.headline !== undefined) merged.headline = record.headline;
  if (record.about !== undefined) merged.about = record.about;
  if (record.currentRole !== undefined) merged.currentRole = record.currentRole;
  if (record.clinicName !== undefined) merged.clinicName = record.clinicName;
  if (record.location !== undefined) merged.location = record.location;
  if (record.cityState !== undefined) merged.cityState = record.cityState;
  if (record.licenseNumber !== undefined) merged.licenseNumber = record.licenseNumber;
  if (record.licenseState !== undefined) merged.licenseState = record.licenseState;
  if (record.npiNumber !== undefined) merged.npiNumber = record.npiNumber;
  if (record.openTo !== undefined) merged.openTo = record.openTo;
  if (record.clinicalSpecialties !== undefined) merged.clinicalSpecialties = record.clinicalSpecialties;
  if (record.experiences !== undefined) merged.experiences = record.experiences;
  if (record.education !== undefined) merged.education = record.education;
  if (record.certifications !== undefined) merged.certifications = record.certifications;
  if (record.diagnosticTechnologies !== undefined) merged.diagnosticTechnologies = record.diagnosticTechnologies;
  if (record.publications !== undefined) merged.publications = record.publications;
  return merged;
}
