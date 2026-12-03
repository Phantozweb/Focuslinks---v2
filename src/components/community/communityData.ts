import type { LucideIcon } from 'lucide-react';
import type { EcosystemRoleId } from '../../data/ecosystem';

/**
 * FocusLinks Community — shared types for the community wing.
 *
 * Views no longer read seed content from this module: all data (Academy
 * courses, the Library notes & audiobooks, webinars, Labs programs,
 * community resources and stats) is loaded at runtime through the hooks in
 * communityDb.tsx, which query FocusLinks-DBv2. This file keeps only the
 * shapes those hooks return.
 */

export type CommunitySection =
  | 'home'
  | 'academy'
  | 'library'
  | 'webinars'
  | 'labs'
  | 'resources';

/* ---------------------------------- roster ---------------------------------- */

export interface CommunityMemberRef {
  name: string;
  credentials: string;
  profession: EcosystemRoleId;
}

/* --------------------------------- academy ---------------------------------- */

export interface AcademyCourse {
  id: string;
  title: string;
  blurb: string;
  category: AcademyCategory;
  level: 'Foundation' | 'Intermediate' | 'Advanced';
  icon: LucideIcon;
  /** Tailwind gradient stops for the course cover tile */
  gradient: string;
  lessons: number;
  duration: string;
  ceCredits: number;
  instructor: CommunityMemberRef;
  enrolled: number;
  rating: number;
  updated: string;
  moduleTitles: string[];
  isNew?: boolean;
  /** Current user's progress in percent (0 = not enrolled) */
  myProgress?: number;
}

export type AcademyCategory =
  | 'Cornea & Contact Lens'
  | 'Glaucoma & Imaging'
  | 'Retina'
  | 'Pediatrics & Orthoptics'
  | 'Surgical Care'
  | 'Research & Education';

/* --------------------------------- library ---------------------------------- */

export type NoteKind =
  | 'Cheat Sheet'
  | 'Wall Chart'
  | 'Pocket Guide'
  | 'Template'
  | 'Protocol'
  | 'Handout';

export interface LibraryNote {
  id: string;
  title: string;
  description: string;
  kind: NoteKind;
  author: CommunityMemberRef;
  pages: number;
  fileSize: string;
  downloads: number;
  updatedAt: string;
  tags: string[];
}

export interface LibraryAudiobook {
  id: string;
  title: string;
  description: string;
  narrator: CommunityMemberRef;
  category: string;
  durationMin: number;
  chapters: string[];
  listens: number;
  addedAgo: string;
  gradient: string;
  icon: LucideIcon;
}

/* --------------------------------- webinars --------------------------------- */

export interface Webinar {
  id: string;
  title: string;
  description: string;
  speakers: CommunityMemberRef[];
  /** Upcoming: "Wed, Nov 12 2026 · 19:00 GMT"; past: month/year */
  schedule: string;
  duration: string;
  registered: number;
  ce: number;
  tags: string[];
  status: 'upcoming' | 'past';
  views?: number;
}

/* ----------------------------------- labs ----------------------------------- */

export type LabStatus = 'Beta Recruiting' | 'Peer Review' | 'Live Pilot' | 'Research';

export interface LabProgram {
  id: string;
  name: string;
  summary: string;
  lead: CommunityMemberRef;
  organization: string;
  status: LabStatus;
  seeking: string[];
  participants: number;
  tags: string[];
}

/* --------------------------------- resources -------------------------------- */

export type ResourceKind =
  | 'Checklist'
  | 'Template'
  | 'Guideline'
  | 'Handout'
  | 'Policy'
  | 'Toolkit';

export interface CommunityResource {
  id: string;
  title: string;
  description: string;
  kind: ResourceKind;
  format: 'PDF' | 'DOCX' | 'XLSX' | 'PPTX';
  size: string;
  downloads: number;
  curator: string;
  updatedAt: string;
  collection?: ResourceCollection;
}

export type ResourceCollection =
  | 'New Grad Kit'
  | 'Practice Toolkit'
  | 'Outreach & Missions';
