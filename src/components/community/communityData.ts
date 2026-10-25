import type { LucideIcon } from 'lucide-react';
import {
  ScanEye,
  Eye,
  Stethoscope,
  Scan,
  Baby,
  Syringe,
  Camera,
  Microscope,
  GraduationCap,
  HeartPulse,
  BookOpen,
  FlaskConical,
  Sparkles
} from 'lucide-react';
import { CURRENT_USER, OTHER_DOCTORS } from '../../data/mockData';
import type { EcosystemRoleId } from '../../data/ecosystem';

/**
 * FocusLinks Community — data layer for the community wing.
 *
 * The Community hub is the non-clinical side of the network: Academy courses,
 * the Library (notes + audiobooks), webinars, Labs innovation programs and
 * downloadable community resources. Every instructor, speaker and lab lead is
 * a real verified roster member (resolved from mockData by name) — no invented
 * people, in keeping with the platform's real-data rule.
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

const AVATAR_MAP: Record<string, string | undefined> = Object.fromEntries(
  [CURRENT_USER, ...OTHER_DOCTORS].map((doc) => [doc.name, doc.avatar])
);

/** Resolve a roster avatar by exact member name; undefined → initials tile. */
export function memberAvatar(name: string): string | undefined {
  return AVATAR_MAP[name];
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

export const ACADEMY_CATEGORIES: AcademyCategory[] = [
  'Cornea & Contact Lens',
  'Glaucoma & Imaging',
  'Retina',
  'Pediatrics & Orthoptics',
  'Surgical Care',
  'Research & Education'
];

export const ACADEMY_COURSES: AcademyCourse[] = [
  {
    id: 'ac-scleral',
    title: 'Scleral Lens Fit Optimization: Profile to Landing Zone',
    blurb:
      'A case-driven masterclass on spherical and torus haptics, sagittal depth maths and landing-zone anatomy — finishing with twelve fully worked fits.',
    category: 'Cornea & Contact Lens',
    level: 'Advanced',
    icon: ScanEye,
    gradient: 'from-blue-600 via-indigo-600 to-sky-500',
    lessons: 6,
    duration: '3h 40m',
    ceCredits: 4.5,
    instructor: { name: 'Dr. Marcus Chen', credentials: 'OD, FAAO, FSLS', profession: 'optometrist' },
    enrolled: 1842,
    rating: 4.9,
    updated: 'Oct 2026',
    moduleTitles: [
      'Sag & haptic geometry: reading the profile',
      'Landing zones, blanching and torus haptics',
      'Twelve worked fits, from first trial to dispense'
    ],
    myProgress: 60
  },
  {
    id: 'ac-glauc-img',
    title: 'Glaucoma Imaging Masterclass: OCT-A Meets Visual Fields',
    blurb:
      'Structure–function correlation in practice: pairing OCT-A angiocharts with HFA3 SITA trends to catch progression two visits earlier.',
    category: 'Glaucoma & Imaging',
    level: 'Intermediate',
    icon: Scan,
    gradient: 'from-rose-500 via-red-400 to-orange-400',
    lessons: 8,
    duration: '5h 05m',
    ceCredits: 6,
    instructor: { name: 'Dr. Amara Thorne', credentials: 'OD, MS', profession: 'optometrist' },
    enrolled: 1264,
    rating: 4.8,
    updated: 'Sep 2026',
    moduleTitles: [
      'RNFL & GCC floors: what is actually normal',
      'Hemifield asymmetry and angiocharts',
      'Progression analysis beyond the event plot'
    ],
    myProgress: 25
  },
  {
    id: 'ac-cataract',
    title: 'Cataract Co-Management Blueprint',
    blurb:
      'The full co-management loop — biometry review, IOL conversations, post-op protocols and red-flag triage — written for optometric surgical partners.',
    category: 'Surgical Care',
    level: 'Intermediate',
    icon: Stethoscope,
    gradient: 'from-emerald-500 via-teal-500 to-cyan-500',
    lessons: 7,
    duration: '4h 15m',
    ceCredits: 5,
    instructor: { name: 'Dr. Hannah Weiss', credentials: 'MD', profession: 'ophthalmologist' },
    enrolled: 2087,
    rating: 4.9,
    updated: 'Oct 2026',
    moduleTitles: [
      'Biometry & IOL planning for the co-manager',
      'Day-1, week-1, month-1: protocols that scale',
      'Red flags: cystoid macular edema and beyond'
    ],
    isNew: true
  },
  {
    id: 'ac-strab',
    title: 'Pediatric Strabismus: The Orthoptic Assessment Pathway',
    blurb:
      'Sensorimotor examination from cover test to synoptophore, structured as a repeatable clinic pathway with age-specific interpretation tables.',
    category: 'Pediatrics & Orthoptics',
    level: 'Intermediate',
    icon: Baby,
    gradient: 'from-violet-500 via-purple-500 to-fuchsia-500',
    lessons: 6,
    duration: '3h 20m',
    ceCredits: 4,
    instructor: { name: 'Sofia Marchetti', credentials: 'DOrth, CO', profession: 'orthoptist' },
    enrolled: 734,
    rating: 4.8,
    updated: 'Aug 2026',
    moduleTitles: [
      'Cover test & prism under three minutes',
      'AC/A ratios and the near-distance puzzle',
      'Synoptophore numbers, decoded'
    ]
  },
  {
    id: 'ac-inj',
    title: 'Intravitreal Clinic: Nursing Protocols & Safety',
    blurb:
      'Setting up and running a high-volume intravitreal service: consent, pre-injection checklists, aseptic technique and adverse-event drills.',
    category: 'Surgical Care',
    level: 'Foundation',
    icon: Syringe,
    gradient: 'from-pink-500 via-rose-500 to-red-400',
    lessons: 5,
    duration: '2h 30m',
    ceCredits: 3,
    instructor: { name: 'Grace Adeyemi', credentials: 'RN, OND', profession: 'ophthalmic-nurse' },
    enrolled: 512,
    rating: 4.9,
    updated: 'Oct 2026',
    moduleTitles: [
      'The injection room: layout, stock, flow',
      'Aseptic technique & the 60-second checklist',
      'Endophthalmitis drill: first 60 minutes'
    ],
    isNew: true
  },
  {
    id: 'ac-ret-img',
    title: 'Retinal Imaging Fundamentals: OCT, FAF & Fundus Photography',
    blurb:
      'A technicians-first course on capturing images ophthalmologists can trust: alignment, exposure, artifact recognition and DICOM hygiene.',
    category: 'Retina',
    level: 'Foundation',
    icon: Camera,
    gradient: 'from-cyan-500 via-sky-500 to-blue-500',
    lessons: 6,
    duration: '2h 55m',
    ceCredits: 3.5,
    instructor: { name: 'Derek Santos', credentials: 'COT, ROUB', profession: 'ophthalmic-technician' },
    enrolled: 921,
    rating: 4.7,
    updated: 'Jul 2026',
    moduleTitles: [
      'The perfect line scan and how to get it',
      'Artifact gallery: 25 scans that fool',
      'Grading-quality fundus photography'
    ]
  },
  {
    id: 'ac-research',
    title: 'Research Methods for Clinicians: Question to Publication',
    blurb:
      'From a chairside "why do we do it this way?" to a peer-reviewed paper — study design, IRB basics, statistics without fear and journal selection.',
    category: 'Research & Education',
    level: 'Advanced',
    icon: Microscope,
    gradient: 'from-indigo-500 via-blue-500 to-cyan-400',
    lessons: 9,
    duration: '6h 10m',
    ceCredits: 7,
    instructor: { name: 'Dr. Leila Haddad', credentials: 'PhD, FARVO', profession: 'vision-scientist' },
    enrolled: 388,
    rating: 4.8,
    updated: 'Sep 2026',
    moduleTitles: [
      'Framing the question: PICO for busy clinicians',
      'Designs & stats: what reviewers will ask',
      'The submission game: journals, reviews, resubmits'
    ]
  },
  {
    id: 'ac-precept',
    title: 'Teaching in the Clinic: Precepting the Next Generation',
    blurb:
      'For every supervisor of students, residents and apprentices: feedback models, the one-minute preceptor and assessment that actually develops people.',
    category: 'Research & Education',
    level: 'Intermediate',
    icon: GraduationCap,
    gradient: 'from-emerald-500 via-green-500 to-lime-400',
    lessons: 5,
    duration: '2h 20m',
    ceCredits: 3,
    instructor: { name: 'Dr. Alison Hartley', credentials: 'PhD, MEd, FAAO', profession: 'educator' },
    enrolled: 466,
    rating: 4.9,
    updated: 'Jun 2026',
    moduleTitles: [
      'The one-minute preceptor, practised',
      'Feedback that lands: SBI for the clinic',
      'Entrustable supervision in ten patients'
    ]
  }
];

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

export const LIBRARY_NOTES: LibraryNote[] = [
  {
    id: 'ln-scleral',
    title: 'Scleral Lens Fitting Cheat Sheet',
    description:
      'One-glance reference for the fitting chair: sag formulas, vault targets, torus haptic rules and the fogging troubleshooting ladder.',
    kind: 'Cheat Sheet',
    author: { name: 'Dr. Marcus Chen', credentials: 'OD, FAAO, FSLS', profession: 'optometrist' },
    pages: 12,
    fileSize: '2.4 MB',
    downloads: 4210,
    updatedAt: 'Oct 2026',
    tags: ['Scleral', 'Contact Lens', 'Cornea']
  },
  {
    id: 'ln-glauc-chart',
    title: 'Glaucoma Drop Timetable & Mechanisms Wall Chart',
    description:
      'Printable A3 wall chart of every drop class with mechanism, dosing times, contraindications and preservation notes — colour-coded for the exam lane.',
    kind: 'Wall Chart',
    author: { name: 'Dr. Amara Thorne', credentials: 'OD, MS', profession: 'optometrist' },
    pages: 2,
    fileSize: '5.1 MB',
    downloads: 3877,
    updatedAt: 'Sep 2026',
    tags: ['Glaucoma', 'Pharmacology']
  },
  {
    id: 'ln-oct-pocket',
    title: 'OCT Interpretation Pocket Guide: 50 Scans That Teach',
    description:
      'Fifty annotated line scans — normal floors, subtle wedge defects, artifact mimics — each with a two-line takeaway and follow-up rule.',
    kind: 'Pocket Guide',
    author: { name: 'Derek Santos', credentials: 'COT, ROUB', profession: 'ophthalmic-technician' },
    pages: 58,
    fileSize: '18.9 MB',
    downloads: 2954,
    updatedAt: 'Oct 2026',
    tags: ['OCT', 'Imaging', 'Glaucoma']
  },
  {
    id: 'ln-rounds-tmpl',
    title: 'Grand Rounds Case Presentation Framework',
    description:
      'The slide-by-slide scaffold used in FocusLinks grand rounds: history, differentiation, evidence hunt, teaching points — with worked example.',
    kind: 'Template',
    author: { name: 'Dr. Alison Hartley', credentials: 'PhD, MEd, FAAO', profession: 'educator' },
    pages: 9,
    fileSize: '1.2 MB',
    downloads: 2418,
    updatedAt: 'Aug 2026',
    tags: ['Education', 'Presentations']
  },
  {
    id: 'ln-myopia-ref',
    title: 'Myopia Management Dosing Reference',
    description:
      'Atropine concentrations side-by-side (LAMP, ATOM1/2, CHAMP), ortho-k targets and axial-length monitoring intervals on a single card.',
    kind: 'Cheat Sheet',
    author: { name: 'Dr. Elena Vance', credentials: 'OD, FAAO, FSLS', profession: 'optometrist' },
    pages: 6,
    fileSize: '1.8 MB',
    downloads: 3602,
    updatedAt: 'Oct 2026',
    tags: ['Myopia', 'Pediatrics', 'Atropine']
  },
  {
    id: 'ln-periop',
    title: 'Peri-Operative Cataract Checklist for Ophthalmic Nursing',
    description:
      'Pre-admission through discharge: confirmation calls, biometry verification, dilating protocol, post-op drops script and escalation criteria.',
    kind: 'Protocol',
    author: { name: 'Grace Adeyemi', credentials: 'RN, OND', profession: 'ophthalmic-nurse' },
    pages: 14,
    fileSize: '2.9 MB',
    downloads: 1744,
    updatedAt: 'Jul 2026',
    tags: ['Nursing', 'Cataract', 'Surgical']
  },
  {
    id: 'ln-lowvision',
    title: 'Low Vision Device Trial Script & Comparison Grid',
    description:
      'How to run a structured device demonstration — hand magnifiers to electronic — with the comparison grid used in community rehab clinics.',
    kind: 'Handout',
    author: { name: 'Dr. Rafael Dominguez', credentials: 'MD, MPH', profession: 'public-health' },
    pages: 11,
    fileSize: '3.3 MB',
    downloads: 987,
    updatedAt: 'May 2026',
    tags: ['Low Vision', 'Rehabilitation']
  },
  {
    id: 'ln-dispense',
    title: 'Progressive Lens Dispensing Card: Fitting & Trouble Calls',
    description:
      'Frame measurements, monocular PD fitting heights, the four most common non-adapt calls and the recheck script that saves the dispense.',
    kind: 'Cheat Sheet',
    author: { name: 'James Whitfield', credentials: 'ABOM, NCLEC', profession: 'optician' },
    pages: 8,
    fileSize: '1.6 MB',
    downloads: 2033,
    updatedAt: 'Sep 2026',
    tags: ['Dispensing', 'Optical', 'Lenses']
  }
];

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

export const LIBRARY_AUDIOBOOKS: LibraryAudiobook[] = [
  {
    id: 'ab-slitlamp',
    title: 'The Art of the Slit Lamp: Twelve Bedside Pearls',
    description:
      'Twelve short chapters of examination craft — illumination angles, the van Herick rhythm, and how to never miss a subtle Krukenberg spindle.',
    narrator: { name: 'Dr. Tariq Al-Mansoor', credentials: 'MD', profession: 'ophthalmologist' },
    category: 'Clinical Craft',
    durationMin: 54,
    chapters: [
      'Setup secrets & the neutral sweep',
      'Van Herick at speed',
      'Corneal storytelling: maps, rings, lines',
      'Anterior chamber in twelve seconds',
      'The lens tapestry',
      'Closing the exam, opening the case'
    ],
    listens: 8412,
    addedAgo: 'Added Oct 2026',
    gradient: 'from-blue-600 via-indigo-600 to-violet-500',
    icon: Eye
  },
  {
    id: 'ab-retina-rounds',
    title: 'Retina Rounds: A Hundred Cases in Your Ears',
    description:
      'A commute-length grand rounds: one hundred posterior segment cases narrated with the exact differential and the one clue that cracked each.',
    narrator: { name: 'Dr. Hannah Weiss', credentials: 'MD', profession: 'ophthalmologist' },
    category: 'Case Listening',
    durationMin: 192,
    chapters: [
      'How to listen to a case',
      'Macula: the first forty',
      'Vessels, veins and the vascular forty',
      'Periphery & the final twenty',
      'The pattern-review chapter'
    ],
    listens: 6208,
    addedAgo: 'Added Sep 2026',
    gradient: 'from-rose-500 via-red-400 to-orange-400',
    icon: Stethoscope
  },
  {
    id: 'ab-sleepers',
    title: 'Vision Science Sleepers: Papers That Changed Practice',
    description:
      'The studies behind your every clinical reflex — OHTS, CATT, LAMP and the trials that quietly rewrote the guidelines, told as stories.',
    narrator: { name: 'Dr. Leila Haddad', credentials: 'PhD, FARVO', profession: 'vision-scientist' },
    category: 'Research Stories',
    durationMin: 165,
    chapters: [
      'OHTS: treating the pre-glaucoma',
      'CATT & the equivalent-drug era',
      'LAMP: low-dose atropine logic',
      'PEDIG: patching vs atropine',
      'What we still get wrong'
    ],
    listens: 4106,
    addedAgo: 'Added Aug 2026',
    gradient: 'from-indigo-500 via-blue-500 to-cyan-400',
    icon: Microscope
  },
  {
    id: 'ab-refractionist',
    title: 'The Compassionate Refractionist',
    description:
      'Patient-centred dispensing and prescribing: honest uncertainty, juddery duochrome moments and the words that keep patients returning.',
    narrator: { name: 'Dr. Priya Sharma', credentials: 'OD', profession: 'optometrist' },
    category: 'Patient Communication',
    durationMin: 68,
    chapters: [
      'The prescription is a conversation',
      'Explaining without frightening',
      'When "neither is better" is the truth',
      'The dispensing follow-up call'
    ],
    listens: 5341,
    addedAgo: 'Added Jul 2026',
    gradient: 'from-emerald-500 via-teal-500 to-cyan-500',
    icon: HeartPulse
  },
  {
    id: 'ab-surgassist',
    title: 'Surgical Assist Field Notes',
    description:
      'Fifteen years of theatre nursing distilled: instrument economics, the sterile dance and speaking up when something looks wrong.',
    narrator: { name: 'Grace Adeyemi', credentials: 'RN, OND', profession: 'ophthalmic-nurse' },
    category: 'Surgical Care',
    durationMin: 48,
    chapters: [
      'The trolley tells a story',
      'Sterility is choreography',
      'Seeing what the surgeon cannot',
      'After the last case'
    ],
    listens: 2190,
    addedAgo: 'Added Jun 2026',
    gradient: 'from-pink-500 via-rose-500 to-red-400',
    icon: Syringe
  },
  {
    id: 'ab-educator',
    title: 'From Clinician to Educator',
    description:
      'A listening guide for the teaching transition: lecture craft, bedside teaching, curriculum politics and staying a clinician while you do it.',
    narrator: { name: 'Dr. Alison Hartley', credentials: 'PhD, MEd, FAAO', profession: 'educator' },
    category: 'Education',
    durationMin: 92,
    chapters: [
      'Why good clinicians doubt teaching',
      'The lecture is a clinical instrument',
      'Bedside teaching without an audience effect',
      'Portfolios, promotion & staying sane'
    ],
    listens: 1833,
    addedAgo: 'Added May 2026',
    gradient: 'from-emerald-500 via-green-500 to-lime-400',
    icon: GraduationCap
  }
];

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

export const WEBINARS: Webinar[] = [
  {
    id: 'wb-myopia26',
    title: 'The Myopia Management Landscape in 2026',
    description:
      'Where low-dose atropine, ortho-k and defocus lenses actually stand after this years trials — with prescribing flow-charts you can adopt Monday.',
    speakers: [
      { name: 'Dr. Marcus Chen', credentials: 'OD, FAAO, FSLS', profession: 'optometrist' },
      { name: 'Dr. Elena Vance', credentials: 'OD, FAAO, FSLS', profession: 'optometrist' }
    ],
    schedule: 'Wed, Nov 12 2026 · 19:00 GMT',
    duration: '45 min + Q&A',
    registered: 1204,
    ce: 1,
    tags: ['Myopia', 'Pediatrics'],
    status: 'upcoming'
  },
  {
    id: 'wb-caps-vid',
    title: 'Surgical Video Grand Rounds: The Challenging Capsulorrhexis',
    description:
      'A live narrated teardown of eight difficult capsulorrhexis videos — floppy iris, white cataracts, small pupils — with audience polls between cases.',
    speakers: [{ name: 'Dr. Hannah Weiss', credentials: 'MD', profession: 'ophthalmologist' }],
    schedule: 'Thu, Nov 20 2026 · 18:30 GMT',
    duration: '60 min + Q&A',
    registered: 867,
    ce: 1,
    tags: ['Cataract', 'Surgery'],
    status: 'upcoming'
  },
  {
    id: 'wb-allied-panel',
    title: 'Allied Eye Care Career Panel: Orthoptics, Nursing & Imaging',
    description:
      'Three career paths, three live stories — training routes, day-in-the-life and where each profession is heading, hosted with the student Circle.',
    speakers: [
      { name: 'Sofia Marchetti', credentials: 'DOrth, CO', profession: 'orthoptist' },
      { name: 'Grace Adeyemi', credentials: 'RN, OND', profession: 'ophthalmic-nurse' },
      { name: 'Derek Santos', credentials: 'COT, ROUB', profession: 'ophthalmic-technician' }
    ],
    schedule: 'Fri, Nov 28 2026 · 17:00 GMT',
    duration: '50 min + Q&A',
    registered: 1543,
    ce: 0,
    tags: ['Careers', 'Allied Health'],
    status: 'upcoming'
  },
  {
    id: 'wb-dryeye',
    title: 'Dry Eye Devices: IPL, RF & Beyond — The Evidence Review',
    description:
      'Device-by-device evidence audit for the dry eye chair, including patient-selection rules and the Numbers Needed to Treat nobody advertises.',
    speakers: [{ name: 'Dr. Sarah Jenkins', credentials: 'OD', profession: 'optometrist' }],
    schedule: 'Oct 2026',
    duration: '48 min',
    registered: 0,
    views: 8412,
    ce: 1,
    tags: ['Dry Eye', 'Devices'],
    status: 'past'
  },
  {
    id: 'wb-rp-gene',
    title: 'Retinitis Pigmentosa: The Gene Therapy Horizon',
    description:
      'Trial landscape and counselling language for inherited retinal disease — what to promise, what to monitor and how to refer into trials.',
    speakers: [{ name: 'Dr. Mateo Rivas', credentials: 'PhD', profession: 'vision-scientist' }],
    schedule: 'Sep 2026',
    duration: '52 min',
    registered: 0,
    views: 6208,
    ce: 1,
    tags: ['Retina', 'Genetics'],
    status: 'past'
  },
  {
    id: 'wb-optical',
    title: 'Optical Retail Meets Clinical Care: A Dispensing Roundtable',
    description:
      'Opticians, practice owners and lab reps on the new dispensing economics: free-form labs, AR coatings worth selling and warranty policy that retains.',
    speakers: [
      { name: 'James Whitfield', credentials: 'ABOM, NCLEC', profession: 'optician' },
      { name: 'Dr. Jonathan Reyes', credentials: 'OD', profession: 'optometrist' }
    ],
    schedule: 'Aug 2026',
    duration: '44 min',
    registered: 0,
    views: 3891,
    ce: 0,
    tags: ['Optical', 'Dispensing'],
    status: 'past'
  }
];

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

export const LAB_PROGRAMS: LabProgram[] = [
  {
    id: 'lp-smap',
    name: 'sMap3D Scleral Profiler — Beta Program',
    summary:
      'Chairside 3D scleral profilometry that exports directly to free-form lens labs. Sites receive loan hardware and priority shape-library access.',
    lead: { name: 'Michael Tran', credentials: 'Director, Clinical Innovation', profession: 'industry' },
    organization: 'Tran Ocular Devices',
    status: 'Beta Recruiting',
    seeking: ['OD / MD beta sites', 'Contact lens fellows'],
    participants: 34,
    tags: ['Devices', 'Contact Lens']
  },
  {
    id: 'lp-retinagrid',
    name: 'RetinaGrid AI — Screening Assistant',
    summary:
      'Fundus triage model for diabetic eye pathways, trained on de-identified community cases. Now in blinded peer review by roster ophthalmologists.',
    lead: { name: 'Dr. Mateo Rivas', credentials: 'PhD', profession: 'vision-scientist' },
    organization: 'FocusLinks Labs Resident Project',
    status: 'Peer Review',
    seeking: ['Blinded graders (MD/OD)'],
    participants: 61,
    tags: ['AI', 'Retina', 'Screening']
  },
  {
    id: 'lp-homevep',
    name: 'HomeVEP — Portable Visual Evoked Potential',
    summary:
      'Sensor headset for pediatric VEP at home, streaming structured results to the clinic. Pilot live across three pediatric ophthalmology services.',
    lead: { name: 'Dr. Marcus Chen', credentials: 'OD, FAAO, FSLS', profession: 'optometrist' },
    organization: 'HomeVEP Consortium',
    status: 'Live Pilot',
    seeking: ['Pediatric ODs', 'Orthoptists'],
    participants: 12,
    tags: ['Pediatrics', 'Diagnostics']
  },
  {
    id: 'lp-lenslink',
    name: 'LensLink Optic — Dispensing Workflow Suite',
    summary:
      'Job-tracking, remake analytics and patient pickup notifications built with opticians, for opticians. Integrates with the major free-form labs.',
    lead: { name: 'James Whitfield', credentials: 'ABOM, NCLEC', profession: 'optician' },
    organization: 'Whitfield Optical Systems',
    status: 'Live Pilot',
    seeking: ['Dispensing labs', 'Multi-store practices'],
    participants: 27,
    tags: ['Optical', 'Software']
  },
  {
    id: 'lp-orthotrack',
    name: 'OrthoTrack — Strabismus Measurement App',
    summary:
      'Tablet-based prism alternate cover test logging with synoptophore correlation charts, built to standardise orthoptic records between clinics.',
    lead: { name: 'Sofia Marchetti', credentials: 'DOrth, CO', profession: 'orthoptist' },
    organization: 'Marchetti Clinical Tools',
    status: 'Research',
    seeking: ['Orthoptists', 'Pediatric ophthalmology'],
    participants: 19,
    tags: ['Orthoptics', 'Software']
  },
  {
    id: 'lp-fieldmate',
    name: 'FieldMate — Low-Cost Perimetry for Outreach',
    summary:
      'Solar-ready tablet perimetry for vision screening in low-resource settings, with offline sync and community-health-worker training mode.',
    lead: { name: 'Dr. Rafael Dominguez', credentials: 'MD, MPH', profession: 'public-health' },
    organization: 'SightFirst Outreach Alliance',
    status: 'Beta Recruiting',
    seeking: ['Outreach programs', 'Public-health volunteers'],
    participants: 48,
    tags: ['Public Health', 'Screening']
  }
];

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

export const RESOURCE_COLLECTIONS: { id: ResourceCollection; blurb: string; gradient: string; icon: LucideIcon }[] = [
  {
    id: 'New Grad Kit',
    blurb: 'Contracts, credentialing and first-year survival, curated with the student Circle.',
    gradient: 'from-teal-500 via-emerald-500 to-green-400',
    icon: Sparkles
  },
  {
    id: 'Practice Toolkit',
    blurb: 'Consent forms, SOPs and staffing templates for running the clinical week.',
    gradient: 'from-blue-600 via-indigo-600 to-sky-500',
    icon: BookOpen
  },
  {
    id: 'Outreach & Missions',
    blurb: 'Screening kits, logistics checklists and handouts for vision outreach programs.',
    gradient: 'from-amber-500 via-orange-500 to-rose-400',
    icon: FlaskConical
  }
];

export const COMMUNITY_RESOURCES: CommunityResource[] = [
  {
    id: 'cr-deid',
    title: 'De-identification Checklist for Case Imaging',
    description:
      'The exact pre-post checklist the moderation team uses: metadata strips, iris/peri-orbital crop rules and consent flags before any case goes public.',
    kind: 'Checklist',
    format: 'PDF',
    size: '0.8 MB',
    downloads: 5310,
    curator: 'FocusLinks Moderation Team',
    updatedAt: 'Oct 2026',
    collection: 'Practice Toolkit'
  },
  {
    id: 'cr-consent',
    title: 'Consent Form Pack: Photography & Video in Clinic',
    description:
      'Editable consent pack for clinical imaging and teaching video, with patient-friendly summaries in plain language and a minor-guardian variant.',
    kind: 'Template',
    format: 'DOCX',
    size: '1.1 MB',
    downloads: 3988,
    curator: 'Dr. Hannah Weiss',
    updatedAt: 'Sep 2026',
    collection: 'Practice Toolkit'
  },
  {
    id: 'cr-rounds-slides',
    title: 'Grand Rounds Slide Template (16:9)',
    description:
      'Brand-clean deck scaffold for presenting de-identified cases: history, imaging, differential, evidence and teaching points, with image-credit slides.',
    kind: 'Template',
    format: 'PPTX',
    size: '4.6 MB',
    downloads: 2751,
    curator: 'Dr. Alison Hartley',
    updatedAt: 'Aug 2026',
    collection: 'Practice Toolkit'
  },
  {
    id: 'cr-dryeye',
    title: 'Patient Handout: Living Well with Dry Eye',
    description:
      'Two-sided A4 handout in plain language — heat, hygiene, drops schedule and what to expect from IPL — written at a grade-6 reading level.',
    kind: 'Handout',
    format: 'PDF',
    size: '1.9 MB',
    downloads: 4406,
    curator: 'Dr. Sarah Jenkins',
    updatedAt: 'Oct 2026'
  },
  {
    id: 'cr-conduct',
    title: 'FocusLinks Community Code of Conduct',
    description:
      'The rules that keep this network peer-only and clinically safe: scope of advice, case de-identification, commercial conduct and appeals.',
    kind: 'Policy',
    format: 'PDF',
    size: '0.4 MB',
    downloads: 9120,
    curator: 'FocusLinks Team',
    updatedAt: 'Oct 2026'
  },
  {
    id: 'cr-ce-tracker',
    title: 'CE Tracking Workbook for Multi-State Licensure',
    description:
      'Spreadsheet with per-state CE rules for ODs and nursing CE hours — auto-flags what is still owed before renewal season.',
    kind: 'Toolkit',
    format: 'XLSX',
    size: '0.6 MB',
    downloads: 3677,
    curator: 'Dr. Chloe Bennett',
    updatedAt: 'Jul 2026'
  },
  {
    id: 'cr-screening',
    title: 'School Vision Screening Kit Checklist',
    description:
      'Everything an outreach day needs: acuity kits, referral thresholds by age, volunteer rosters and the parent-notification letter template.',
    kind: 'Checklist',
    format: 'PDF',
    size: '1.3 MB',
    downloads: 2864,
    curator: 'Dr. Rafael Dominguez',
    updatedAt: 'Sep 2026',
    collection: 'Outreach & Missions'
  },
  {
    id: 'cr-newgrad',
    title: 'First-Year Contract Review Checklist',
    description:
      'What new graduates should check before signing: production formulas, non-competes, CE allowances and the questions worth asking in the interview.',
    kind: 'Checklist',
    format: 'PDF',
    size: '0.7 MB',
    downloads: 5121,
    curator: 'FocusLinks Student Circle',
    updatedAt: 'Oct 2026',
    collection: 'New Grad Kit'
  }
];

/* ---------------------------------- copy ------------------------------------ */

export const COMMUNITY_STATS = [
  { value: '8', label: 'Academy courses' },
  { value: '14', label: 'Library notes & audiobooks' },
  { value: '26k+', label: 'Webinar attendees' },
  { value: '200+', label: 'Labs beta participants' }
];
