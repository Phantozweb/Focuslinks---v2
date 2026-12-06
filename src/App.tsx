import React, { useState, useEffect, useRef } from 'react';
import { Header } from './components/Header';
import { AppSidebar } from './components/layout/AppSidebar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { FeedView } from './components/FeedView';
import { LinkedInProfileView } from './components/LinkedInProfileView';
import { ExploreView } from './components/ExploreView';
import { CirclesView } from './components/CirclesView';
import { DoctorsDirectoryView } from './components/DoctorsDirectoryView';
import { StoryModal } from './components/StoryModal';
import { UIPost } from './components/UIPost';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { LandingPage } from './components/landing';
import { AnalyticsView } from './components/AnalyticsView';
import { SettingsView } from './components/SettingsView';
import { MobileNavDrawer } from './components/layout/MobileNavDrawer';
import { OnboardingPage } from './components/onboarding/OnboardingPage';
import { PopupLoginModal } from './components/auth/PopupLoginModal';
import { DeviceActivationModal } from './components/auth/DeviceActivationModal';
import { fetchRecordWritePubKey, needsActivation } from './lib/auth/writeKey';
import { uploadDataUrl } from './lib/db/mediaUpload';
import { ConsultsView } from './components/consults';
import { CommunityView } from './components/community';
import { useAuth } from './lib/auth';
import type { AuthSessionUser } from './lib/auth';
import { getCollection } from './lib/db/client';
import { getResolvedMembers, createTransientProfile, fetchProfileRecord } from './lib/db/hydrate';
import { profilePatchFromDoctorProfile, mergeProfileRecord } from './lib/db/profiles';
import { useCollection } from './lib/db/useCollection';
import {
  dispatchProfileUpdate,
  dispatchPostCreate,
  dispatchPostDelete,
  dispatchCircleJoin,
  dispatchCircleLeave,
  dispatchCircleCreate,
  dispatchThreadPost,
  dispatchCircleMessage,
  dispatchPostComment,
  dispatchPostEngagement,
  dispatchConsultQuestion,
  dispatchConsultAnswer,
  type DispatchResult,
  type PostDispatch,
} from './lib/db/writeBridge';
import { startAnalyticsFlushLoop, trackProfileView, trackEngagement } from './lib/analytics/service';
import { Eye, RefreshCw, AlertTriangle } from 'lucide-react';
import { DoctorProfile, ClinicalPost, ClinicalStory, OdGroup, CircleThread, CircleChatMessage, NotificationItem, QuestionTopic, ClinicalQuestion, QuestionAnswer } from './types';

/* FocusLinks-DBv2 file shapes (author objects are stored as authorId refs). */
/** posts/items.json row (tools/ingest-post.js shape) — mapped into ClinicalPost on load. */
interface DbPostRow {
  id: string;
  authorId: string | null;
  kind?: 'pearl' | 'media' | 'case' | 'poll' | 'article';
  cardCategory?: string | null;
  pearlHeadline?: string | null;
  title?: string | null;
  content: string;
  images?: string[];
  tags?: string[];
  clinicalData?: ClinicalPost['clinicalMetadata'] | null;
  poll?: { options: { id: string; text: string }[]; multipleChoice?: boolean; votes?: Record<string, number> } | null;
  article?: {
    subtitle?: string | null;
    abstract?: string | null;
    readTimeMinutes?: number | null;
    sections?: { heading: string; body: string }[] | null;
    citations?: string[] | null;
    peerReviewed?: boolean;
  } | null;
  createdAt: string;
  likes?: number;
  isLiked?: boolean;
  reposts?: number;
  comments?: { id: string; authorId: string | null; content: string; createdAt: string; likes?: number }[];
}
interface DbPostsFile {
  posts: DbPostRow[];
}
interface DbStoriesFile {
  stories: Array<Omit<ClinicalStory, 'author'> & { authorId: string | null }>;
}
type DbAnswer = Omit<QuestionAnswer, 'author'> & { authorId: string | null };
type DbQuestionRow = Omit<ClinicalQuestion, 'author' | 'answers'> & { authorId: string | null; answers: DbAnswer[] };
interface DbQuestionsFile {
  questions: DbQuestionRow[];
}

/* FocusLinks-DBv2 circle file shapes (author objects are stored as authorId refs). */
type DbCircleThreadRow = Omit<CircleThread, 'author'> & { authorId: string | null };
type DbCircleMessageRow = Omit<CircleChatMessage, 'author'> & { authorId: string | null };

/** localStorage mirror of locally-joined circle ids (kept until CI merges memberships). */
const LOCAL_CIRCLES_KEY = 'focuslinks-local-circles-v1';
/** localStorage vault: post ids bookmarked on this device. */
const LOCAL_BOOKMARKS_KEY = 'focuslinks-bookmarked-posts-v1';
/** localStorage outbox: posts published while the sync channel is unavailable — restored on the next visit. */
const LOCAL_PENDING_POSTS_KEY = 'focuslinks-pending-posts-v1';

/** ISO timestamp → the same friendly labels the composer uses ('Just now', '12m ago', …). */
function relativeTime(iso: string): string {
  const diff = Date.now() - Date.parse(iso);
  if (!Number.isFinite(diff)) return '';
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** DB row → ClinicalPost: maps kind/cardCategory, poll votes, article payload and timestamps. */
function dbRowToPost(
  row: DbPostRow,
  author: DoctorProfile,
  bookmarkedIds: string[],
  resolveMember: (id: string | null) => DoctorProfile | undefined,
): ClinicalPost {
  const category = (row.cardCategory as ClinicalPost['cardCategory'])
    ?? (row.kind === 'media' ? 'media' : row.kind === 'case' ? 'oct' : row.kind === 'poll' ? 'poll' : row.kind === 'article' ? 'article' : 'pearl');
  let poll: ClinicalPost['poll'];
  if (row.poll) {
    const votes = row.poll.votes ?? {};
    const options = row.poll.options.map((o) => ({ id: o.id, text: o.text, votes: votes[o.id] ?? 0 }));
    poll = {
      question: row.title ?? row.pearlHeadline ?? row.content.slice(0, 140),
      options,
      totalVotes: options.reduce((acc, o) => acc + o.votes, 0),
      multipleChoice: row.poll.multipleChoice,
    };
  }
  const article: ClinicalPost['articleMetadata'] = row.article
    ? {
        title: row.title ?? row.content.slice(0, 80),
        subtitle: row.article.subtitle ?? undefined,
        abstract: row.article.abstract ?? undefined,
        readTimeMinutes: row.article.readTimeMinutes ?? undefined,
        sections: row.article.sections ?? undefined,
        citations: row.article.citations ?? undefined,
        peerReviewed: row.article.peerReviewed,
      }
    : undefined;
  return {
    id: row.id,
    author,
    createdAt: relativeTime(row.createdAt),
    content: row.content,
    tags: row.tags ?? [],
    images: row.images?.length ? row.images : undefined,
    clinicalMetadata: row.clinicalData ?? undefined,
    poll,
    cardCategory: category,
    pearlHeadline: row.pearlHeadline ?? undefined,
    articleMetadata: article,
    aspectRatio: 'wide',
    likes: row.likes ?? 0,
    isLiked: row.isLiked ?? false,
    reposts: row.reposts ?? 0,
    isReposted: false,
    bookmarked: bookmarkedIds.includes(row.id),
    comments: (row.comments ?? []).map((c) => {
      const commenter = resolveMember(c.authorId);
      return {
        id: c.id,
        authorId: c.authorId ?? '',
        authorName: commenter?.name ?? 'Verified member',
        authorCredentials: commenter?.credentials ?? '',
        authorAvatar: commenter?.avatar ?? '',
        createdAt: relativeTime(c.createdAt),
        content: c.content,
        likes: c.likes ?? 0,
      };
    }),
    repliesThreadCount: row.comments?.length ?? 0,
  };
}

/** Read the locally-bookmarked post ids (vault persistence across reloads). */
function readBookmarkedIds(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(LOCAL_BOOKMARKS_KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as string[]).filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Read posts published while the sync channel was unavailable (device outbox). */
function readPendingPosts(): DbPostRow[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(LOCAL_PENDING_POSTS_KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as DbPostRow[]) : [];
  } catch {
    return [];
  }
}

/** localStorage outbox: consult questions asked on this device — restored until network delivery ships. */
const LOCAL_PENDING_QUESTIONS_KEY = 'focuslinks-pending-questions-v1';

/** Read the device outbox of asked consults (no network event exists yet for consults). */
function readPendingQuestions(): ClinicalQuestion[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(LOCAL_PENDING_QUESTIONS_KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as ClinicalQuestion[]) : [];
  } catch {
    return [];
  }
}

/** 12-hex id suffix from CSPRNG bytes — the established client-id pattern (post-<12hex>). */
function clientIdHex(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

/* ClinicalPost cardCategory → write-bridge post kind ('oct' cards are case posts). */
function dispatchKindForCard(card: ClinicalPost['cardCategory']): PostDispatch['kind'] {
  if (card === 'media') return 'media';
  if (card === 'oct') return 'case';
  if (card === 'poll') return 'poll';
  if (card === 'article') return 'article';
  return 'pearl';
}

export type ActiveTabType = 'feed' | 'consults' | 'qa' | 'gallery' | 'groups' | 'doctors' | 'analytics' | 'profile' | 'settings' | 'community';

export default function App() {
  const [isNewUserLanding, setIsNewUserLanding] = useState<boolean>(true);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);
  const [isPopupLoginOpen, setIsPopupLoginOpen] = useState<boolean>(false);
  const [pendingTab, setPendingTab] = useState<ActiveTabType | null>(null);

  const [currentTab, setCurrentTab] = useState<ActiveTabType>('feed');
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [currentUser, setCurrentUser] = useState<DoctorProfile>(() => createTransientProfile());
  const [viewingDoctor, setViewingDoctor] = useState<DoctorProfile>(() => createTransientProfile());
  const [allDoctors, setAllDoctors] = useState<DoctorProfile[]>([]);
  const [posts, setPosts] = useState<ClinicalPost[]>([]);
  const [stories, setStories] = useState<ClinicalStory[]>([]);
  const [groups, setGroups] = useState<OdGroup[]>([]);
  // Circle memberships: DB rows merge with locally-joined ids — the localStorage
  // mirror keeps joins alive across refreshes until the CI ingest commits them.
  const membershipsFile = useCollection<{ byUser: Record<string, string[]> }>('circles/memberships.json');
  const [localJoinedCircleIds, setLocalJoinedCircleIds] = useState<string[]>(() => {
    try {
      const parsed: unknown = JSON.parse(window.localStorage.getItem(LOCAL_CIRCLES_KEY) ?? '[]');
      return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
      return [];
    }
  });
  // Optimistic mirrors of the thread/message rows being dispatched — the DB
  // lists (rendered by CirclesView) lag behind until the ingest commits.
  const [circleThreads, setCircleThreads] = useState<DbCircleThreadRow[]>([]);
  const [circleMessages, setCircleMessages] = useState<DbCircleMessageRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [topics, setTopics] = useState<QuestionTopic[]>([]);
  const [questions, setQuestions] = useState<ClinicalQuestion[]>([]);
  const [dbState, setDbState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [identityReady, setIdentityReady] = useState(false);

  // Last locally-saved profile per session — rehydration must never wipe it
  // (the DB record lags behind the save until the ingest workflow commits).
  const savedProfileRef = useRef<DoctorProfile | null>(null);
  // The "bridge not configured" warning is shown once per page, not per save.
  const writeBridgeWarnedRef = useRef(false);
  // Post publish sync state surfaced on the composer chip: 'syncing' while the
  // write-bridge dispatch is in flight, then 'synced' | 'queued' (bridge
  // unconfigured — the optimistic post stands) | 'failed', resetting to
  // 'idle' a few seconds later. The latest submission wins.
  const [postSyncState, setPostSyncState] = useState<'idle' | 'syncing' | 'synced' | 'queued' | 'failed'>('idle');
  const postSyncSeqRef = useRef(0);
  const postSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const postSyncStateRef = useRef(postSyncState);
  postSyncStateRef.current = postSyncState;

  useEffect(() => () => {
    if (postSyncTimerRef.current) clearTimeout(postSyncTimerRef.current);
  }, []);

  // Real session identity — the single source of truth for login state.
  const { status: authStatus, user: authUser, logout: authLogout } = useAuth();
  const isLoggedIn = authStatus === 'authenticated';

  const [activeStory, setActiveStory] = useState<ClinicalStory | null>(null);
  const [isCreatePostOpen, setIsCreatePostOpen] = useState<boolean>(false);
  const [createPostMode, setCreatePostMode] = useState<'pearl' | 'media' | 'article' | 'case' | 'poll'>('pearl');
  const [isEditProfileOpen, setIsEditProfileOpen] = useState<boolean>(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState<boolean>(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [activeFilter, setActiveFilter] = useState<string>('All Threads');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const handleOpenCreatePost = (mode: 'pearl' | 'media' | 'article' | 'case' | 'poll' = 'pearl') => {
    setCreatePostMode(mode);
    setIsCreatePostOpen(true);
  };

  // Handle dark mode classes
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  // Load the workspace seed from FocusLinks-DBv2 (remote manifest first,
  // bundled-mirror fallback, localStorage cache between manifest versions).
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const members = await getResolvedMembers();
        const memberById = new Map(members.map((m) => [m.id, m]));
        const fallbackAuthor = createTransientProfile({ name: 'FocusLinks Member' });

        const [postsFile, storiesFile, circlesFile, notificationsFile, topicsFile, questionsFile] = await Promise.all([
          getCollection<DbPostsFile>('posts/items.json'),
          getCollection<DbStoriesFile>('stories/stories.json'),
          getCollection<{ circles: OdGroup[] }>('circles/circles.json'),
          getCollection<{ notifications: NotificationItem[] }>('notifications/notifications.json'),
          getCollection<{ topics: QuestionTopic[] }>('consults/topics.json'),
          getCollection<DbQuestionsFile>('consults/questions.json'),
        ]);
        if (!alive) return;

        const withAuthor = <T extends { authorId: string | null }>(
          row: T,
        ): Omit<T, 'authorId'> & { author: DoctorProfile } => {
          const { authorId, ...rest } = row;
          return { ...rest, author: (authorId ? memberById.get(authorId) : undefined) ?? fallbackAuthor };
        };

        setAllDoctors(members);
        // DB rows are mapped through dbRowToPost — kind/cardCategory, poll
        // votes, article payloads and ISO timestamps become feed-ready cards.
        const bookmarkedIds = readBookmarkedIds();
        // Posts from the device outbox (published while sync was unavailable)
        // stand in until their DB twin commits — the DB row wins on conflict.
        const dbIds = new Set(postsFile.posts.map((p) => p.id));
        const pendingRows = readPendingPosts().filter((p) => !dbIds.has(p.id));
        setPosts([
          ...pendingRows.map((p) => ({
            ...dbRowToPost(p, (p.authorId ? memberById.get(p.authorId) : undefined) ?? fallbackAuthor, bookmarkedIds, (id) => (id ? memberById.get(id) : undefined)),
            pendingSync: true,
          })),
          ...postsFile.posts.map((p) =>
            dbRowToPost(p, (p.authorId ? memberById.get(p.authorId) : undefined) ?? fallbackAuthor, bookmarkedIds, (id) => (id ? memberById.get(id) : undefined)),
          ),
        ]);
        setStories(storiesFile.stories.map((s) => withAuthor(s)));
        setGroups(circlesFile.circles);
        setNotifications(
          notificationsFile.notifications.map((n) => ({
            ...n,
            timeAgo: n.timeAgo || relativeTime((n as { createdAt?: string }).createdAt ?? ''),
          })),
        );
        setTopics(topicsFile.topics);
        // Asked consults from this device stand in front of the DB list —
        // network delivery for consults isn't wired yet, so the outbox is
        // the only way a question survives a reload.
        const dbQuestionIds = new Set(questionsFile.questions.map((q) => q.id));
        const pendingQuestions = readPendingQuestions().filter((q) => !dbQuestionIds.has(q.id));
        setQuestions([
          ...pendingQuestions,
          ...questionsFile.questions.map((q) => {
            const { authorId, answers, ...rest } = q;
            return {
              ...rest,
              author: (authorId ? memberById.get(authorId) : undefined) ?? fallbackAuthor,
              answers: answers.map((a) => {
                const { authorId: aId, ...aRest } = a;
                return { ...aRest, author: (aId ? memberById.get(aId) : undefined) ?? fallbackAuthor };
              }),
            };
          }),
        ]);
        setDbState('ready');
      } catch (e) {
        console.error('FocusLinks-DBv2 load failed:', e);
        if (alive) setDbState('error');
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Rehydrate the logged-in identity from the DB directory. Pending members
  // keep their session fields until a maintainer merges their registration.
  // The writable profile record (if any) is merged on top of the base so
  // synced profile edits survive; a NOT-yet-synced local save (savedProfileRef)
  // wins outright — the DB record lags the save, so merging it would revert.
  useEffect(() => {
    if (authStatus === 'loading') return;
    // Analytics flush loop — registered once per page, on first authentication.
    if (authStatus === 'authenticated') startAnalyticsFlushLoop();
    if (!authUser) {
      savedProfileRef.current = null;
      setCurrentUser(createTransientProfile());
      setIdentityReady(true);
      return;
    }
    // A locally-saved edit is newer than anything the directory row can
    // offer — keep it as the base so unrelated allDoctors reloads never
    // wipe pending users' edits.
    const saved = savedProfileRef.current?.id === authUser.id ? savedProfileRef.current : null;
    const base =
      saved ??
      allDoctors.find((d) => d.id === authUser.id) ??
      createTransientProfile({
        id: authUser.id,
        name: authUser.displayName,
        membershipId: authUser.membershipId ?? undefined,
        roleId: authUser.roleId ?? undefined,
        avatar: authUser.avatar ?? undefined,
      });
    setCurrentUser(base);
    // The workspace paints only with the real identity — the transient frame
    // would render empty avatar sources and ''-keyed identity lists.
    setIdentityReady(true);
    if (!saved) {
      let alive = true;
      // Missing records are normal (404s until the member's first edit
      // commits); any failure just leaves the base standing.
      fetchProfileRecord(authUser.id)
        .then((record) => {
          if (!alive || !record) return;
          // A save landing while the record was in flight is newer — skip.
          if (savedProfileRef.current?.id === authUser.id) return;
          setCurrentUser(mergeProfileRecord(base, record));
        })
        .catch(() => {
          /* record unavailable — the base stands */
        });
      return () => {
        alive = false;
      };
    }
  }, [authStatus, authUser, allDoctors]);

  // Circles the current user belongs to: DB memberships merged with the local
  // joined-ids mirror (the local rows win until the ingest workflow commits).
  const dbMyCircleIds = membershipsFile.data?.byUser[currentUser.id] ?? [];
  const myCircleIds = Array.from(new Set([...localJoinedCircleIds, ...dbMyCircleIds]));

  const toggleDarkMode = () => {
    setDarkMode(!darkMode);
  };

  // Centralized tab selection: guarantees "My Profile" strictly displays the user's own profile
  const handleSelectTab = (tab: ActiveTabType) => {
    if (tab === 'profile') {
      setViewingDoctor(currentUser);
    }
    setCurrentTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Switch to viewing a doctor's LinkedIn profile
  const handleViewDoctorProfile = (doctorId: string) => {
    // Analytics: every open counts; the service drops self-views itself.
    trackProfileView(doctorId, doctorId === currentUser.id);
    if (doctorId === currentUser.id) {
      setViewingDoctor(currentUser);
      setCurrentTab('profile');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const found = allDoctors.find((d) => d.id === doctorId);
    if (found) {
      setViewingDoctor(found);
      setCurrentTab('profile');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Endorse specialty on LinkedIn profile
  const handleToggleEndorse = (specialtyId: string) => {
    setViewingDoctor((prevDoc) => {
      const updatedSpecs = prevDoc.clinicalSpecialties.map((spec) => {
        if (spec.id === specialtyId) {
          const isEndorsed = spec.userEndorsed;
          return {
            ...spec,
            userEndorsed: !isEndorsed,
            endorsementsCount: isEndorsed ? spec.endorsementsCount - 1 : spec.endorsementsCount + 1,
            endorsers: isEndorsed
              ? spec.endorsers.filter((e) => e.name !== currentUser.name)
              : [
                  {
                    name: currentUser.name,
                    role: currentUser.credentials,
                    avatar: currentUser.avatar,
                  },
                  ...spec.endorsers,
                ],
          };
        }
        return spec;
      });
      return { ...prevDoc, clinicalSpecialties: updatedSpecs };
    });

    if (viewingDoctor.id === currentUser.id) {
      setCurrentUser((prev) => ({
        ...prev,
        clinicalSpecialties: prev.clinicalSpecialties.map((spec) => {
          if (spec.id === specialtyId) {
            const isEndorsed = spec.userEndorsed;
            return {
              ...spec,
              userEndorsed: !isEndorsed,
              endorsementsCount: isEndorsed ? spec.endorsementsCount - 1 : spec.endorsementsCount + 1,
            };
          }
          return spec;
        }),
      }));
    }
  };

  // Device activation gate: identity-bearing writes are signature-protected
  // server-side, so a device without the account's write key must activate
  // (one recovery-code paste) before its first signed write. Never blocks on
  // a failed pre-check — the ingest tool is the real enforcer.
  const [activation, setActivation] = useState<{ userId: string; resolve: (ok: boolean) => void } | null>(null);
  const ensureDeviceActivated = React.useCallback(async (userId: string): Promise<boolean> => {
    try {
      const recordKey = await fetchRecordWritePubKey(userId);
      if (!needsActivation(recordKey)) return true;
    } catch {
      return true; // check unreachable → let the dispatch attempt (tool enforces)
    }
    return new Promise<boolean>((resolve) => setActivation({ userId, resolve }));
  }, []);

  // Save edited profile — optimistic local update, then a fire-and-forget
  // write-bridge dispatch (the ingest workflow commits the DB record).
  const handleSaveProfile = async (updatedProfile: DoctorProfile) => {
    if (!(await ensureDeviceActivated(updatedProfile.id))) {
      console.warn('Profile save cancelled — device activation dismissed');
      return;
    }
    setCurrentUser(updatedProfile);
    if (viewingDoctor.id === updatedProfile.id) {
      setViewingDoctor(updatedProfile);
    }
    setAllDoctors((prev) =>
      prev.map((d) => (d.id === updatedProfile.id ? updatedProfile : d))
    );
    savedProfileRef.current = updatedProfile;
    void dispatchProfileUpdate(updatedProfile.id, profilePatchFromDoctorProfile(updatedProfile)).then((result) => {
      if (result === 'failed') {
        console.warn('Profile sync failed — will retry on next save');
      } else if (result === 'unconfigured' && !writeBridgeWarnedRef.current) {
        writeBridgeWarnedRef.current = true;
        console.warn('DB write bridge not configured — edit kept locally');
      }
    });
  };

  // Circle write-bridge dispatches share the profile-save policy: warn once per
  // page when no PAT is configured, console.warn on hard failures. The
  // optimistic local state always stands — dispatches never block the UI.
  const noteCircleDispatch = (what: string) => (result: DispatchResult) => {
    if (result === 'failed') {
      console.warn(`Circle ${what} sync failed — kept locally`);
    } else if (result === 'unconfigured' && !writeBridgeWarnedRef.current) {
      writeBridgeWarnedRef.current = true;
      console.warn('DB write bridge not configured — kept locally');
    }
  };

  // Like a post — optimistic toggle, then the aggregate delta dispatches to
  // the DB (server clamps ≥0) and the author's engagement metric ticks.
  const handleLikePost = (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          const isLiked = p.isLiked;
          return {
            ...p,
            isLiked: !isLiked,
            likes: isLiked ? p.likes - 1 : p.likes + 1,
          };
        }
        return p;
      })
    );
    if (target) {
      void dispatchPostEngagement(postId, currentUser.id, target.isLiked ? 'unlike' : 'like');
      if (!target.isLiked) trackEngagement(target.author.id);
    }
  };

  // Repost a post — optimistic + aggregate dispatch
  const handleRepostPost = (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    void dispatchPostEngagement(postId, currentUser.id, target?.isReposted ? 'unrepost' : 'repost');
    if (target && !target.isReposted) trackEngagement(target.author.id);
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          const isReposted = p.isReposted;
          return {
            ...p,
            isReposted: !isReposted,
            reposts: isReposted ? p.reposts - 1 : p.reposts + 1,
          };
        }
        return p;
      })
    );
  };

  // Bookmark a post — in-memory plus the device vault mirror so the vault
  // survives reloads (the bookmark is a device-side reading list).
  const handleBookmarkPost = (postId: string) => {
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          return { ...p, bookmarked: !p.bookmarked };
        }
        return p;
      })
    );
    try {
      const current = new Set(readBookmarkedIds());
      const isBookmarkedNow = current.has(postId);
      if (isBookmarkedNow) current.delete(postId);
      else current.add(postId);
      window.localStorage.setItem(LOCAL_BOOKMARKS_KEY, JSON.stringify([...current]));
    } catch {
      /* storage unavailable — the session state still stands */
    }
  };

  // Vote in Diagnostic Poll — single-choice polls move the vote; multi-choice
  // polls toggle the tapped option independently.
  const handleVotePoll = (postId: string, optionId: string) => {
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId && p.poll) {
          if (p.poll.multipleChoice) {
            const votedIds = new Set(p.poll.userVotedOptionIds ?? []);
            const wasVoted = votedIds.has(optionId);
            if (wasVoted) votedIds.delete(optionId);
            else votedIds.add(optionId);
            const updatedOptions = p.poll.options.map((opt) => {
              if (opt.id === optionId) {
                return { ...opt, votes: Math.max(0, opt.votes + (wasVoted ? -1 : 1)) };
              }
              return opt;
            });
            return {
              ...p,
              poll: {
                ...p.poll,
                options: updatedOptions,
                totalVotes: updatedOptions.reduce((acc, o) => acc + o.votes, 0),
                userVotedOptionIds: [...votedIds],
              },
            };
          }
          if (p.poll.userVotedOptionId === optionId) return p;

          const updatedOptions = p.poll.options.map((opt) => {
            if (opt.id === optionId) {
              return { ...opt, votes: opt.votes + 1 };
            }
            if (p.poll?.userVotedOptionId === opt.id) {
              return { ...opt, votes: Math.max(0, opt.votes - 1) };
            }
            return opt;
          });

          const totalVotes = updatedOptions.reduce((acc, o) => acc + o.votes, 0);

          return {
            ...p,
            poll: {
              ...p.poll,
              options: updatedOptions,
              totalVotes,
              userVotedOptionId: optionId,
            },
          };
        }
        return p;
      })
    );
  };

  // Add Comment to Post
  const handleAddComment = (postId: string, commentText: string) => {
    const newComment = {
      id: `c-${Date.now()}`,
      authorId: currentUser.id,
      authorName: currentUser.name,
      authorCredentials: currentUser.credentials,
      authorAvatar: currentUser.avatar,
      createdAt: 'Just now',
      content: commentText,
      likes: 0,
    };

    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          return {
            ...p,
            comments: [newComment, ...p.comments],
            repliesThreadCount: p.repliesThreadCount + 1,
          };
        }
        return p;
      })
    );
    void dispatchPostComment(postId, currentUser.id, {
      id: newComment.id,
      content: commentText,
      createdAt: new Date().toISOString(),
    });
    trackEngagement(currentUser.id);
  };

  // Publish New Post / Case / Poll / Article / Pearl. Returns the dispatch
  // result so the composer can decide its own fate (failed keeps the draft).
  const handleCreatePost = async (postData: Partial<ClinicalPost>): Promise<DispatchResult> => {
    // Client-side id (post-<12 hex>, accepted by the ingest gate) keeps the
    // optimistic row and the DB row identical so deletes target the right id.
    if (!(await ensureDeviceActivated(currentUser.id))) {
      console.warn('Post cancelled — device activation dismissed');
      return 'failed';
    }
    const newPostId = `post-${clientIdHex()}`;
    const newPost: ClinicalPost = {
      id: newPostId,
      author: currentUser,
      createdAt: 'Just now',
      content: postData.content || '',
      tags: postData.tags || ['#OptometryPearls'],
      images: postData.images,
      imageAlts: postData.imageAlts,
      clinicalMetadata: postData.clinicalMetadata,
      poll: postData.poll,
      cardCategory: postData.cardCategory || 'pearl',
      pearlHeadline: postData.pearlHeadline,
      articleMetadata: postData.articleMetadata,
      aspectRatio: postData.aspectRatio || 'wide',
      likes: 1,
      isLiked: true,
      reposts: 0,
      isReposted: false,
      bookmarked: false,
      comments: [],
      repliesThreadCount: 0,
    };

    setPosts((prev) => [newPost, ...prev]);
    // Image DB: local data: URLs (file uploads) go through the chunked
    // media_upload pipeline FIRST, and the dispatch carries their committed
    // raw.githubusercontent URLs. Upload failures degrade gracefully — the
    // post ships without those images (still visible locally).
    setPostSyncState('syncing');
    let committedImages: string[] = [];
    try {
      const dataUrls = (newPost.images ?? []).filter((u) => /^data:image\//i.test(u)).slice(0, 4);
      if (dataUrls.length > 0) {
        const urls: string[] = [];
        for (const du of dataUrls) {
          urls.push(await uploadDataUrl(du, 'post', currentUser.id));
        }
        committedImages = urls;
      }
    } catch (err) {
      console.warn('Image upload failed — posting without the uploaded copies', err);
    }
    // Write-bridge dispatch — the ingest workflow commits. The ingest tool only
    // accepts ≤4 https image URLs and ≤8 tags of ≤30 chars, so local-only
    // data: URLs and oversized tags are stripped from the payload.
    // The composer chip tracks the dispatch outcome; a later submission
    // supersedes this one's result (latest wins).
    setPostSyncState('syncing');
    const syncSeq = ++postSyncSeqRef.current;
    const dispatchPayload: PostDispatch = {
      id: newPostId,
      authorId: currentUser.id,
      kind: dispatchKindForCard(newPost.cardCategory),
      pearlHeadline: newPost.pearlHeadline ?? null,
      title: newPost.articleMetadata?.title ?? newPost.poll?.question ?? null,
      content: newPost.content,
      images: [
        ...(newPost.images ?? []).filter((u) => /^https:\/\//i.test(u)),
        ...committedImages,
      ].slice(0, 4),
      tags: (newPost.tags ?? []).filter((t) => t.length <= 30).slice(0, 8),
      clinicalData: newPost.clinicalMetadata ?? null,
      cardCategory: newPost.cardCategory ?? null,
      poll: newPost.poll
        ? {
            options: newPost.poll.options.map((o) => ({ id: o.id, text: o.text })),
            multipleChoice: Boolean(newPost.poll.multipleChoice),
          }
        : null,
      article: newPost.articleMetadata
        ? {
            subtitle: newPost.articleMetadata.subtitle ?? null,
            abstract: newPost.articleMetadata.abstract ?? null,
            readTimeMinutes: newPost.articleMetadata.readTimeMinutes ?? null,
            sections: newPost.articleMetadata.sections ?? null,
            citations: newPost.articleMetadata.citations ?? null,
            peerReviewed: Boolean(newPost.articleMetadata.peerReviewed),
          }
        : null,
      createdAt: new Date().toISOString(),
    };
    setCurrentTab('feed');
    return dispatchPostCreate(dispatchPayload).then((result) => {
      if (syncSeq !== postSyncSeqRef.current) return result; // a newer submission won
      if (result === 'dispatched') {
        setPostSyncState('synced');
      } else if (result === 'unconfigured') {
        // Sync channel not available — keep the post in the device outbox so
        // it survives reloads and is only dropped once its DB twin commits.
        setPostSyncState('queued');
        try {
          const outbox = readPendingPosts().filter((p) => p.id !== newPostId);
          const { author: _author, createdAt: _display, ...payload } = newPost;
          void _author;
          void _display;
          outbox.unshift({
            ...payload,
            authorId: currentUser.id,
            createdAt: dispatchPayload.createdAt as string,
            poll: newPost.poll
              ? {
                  options: newPost.poll.options.map((o) => ({ id: o.id, text: o.text })),
                  multipleChoice: Boolean(newPost.poll.multipleChoice),
                  votes: Object.fromEntries(newPost.poll.options.map((o) => [o.id, 0])),
                }
              : null,
          });
          window.localStorage.setItem(LOCAL_PENDING_POSTS_KEY, JSON.stringify(outbox.slice(0, 50)));
        } catch {
          /* storage unavailable — the session post still stands */
        }
        if (!writeBridgeWarnedRef.current) {
          writeBridgeWarnedRef.current = true;
          console.warn('DB write bridge not configured — post kept in the device outbox');
        }
      } else {
        setPostSyncState('failed');
        console.warn('Post sync failed — the composer keeps the draft for retry');
      }
      if (postSyncTimerRef.current) clearTimeout(postSyncTimerRef.current);
      postSyncTimerRef.current = setTimeout(() => {
        postSyncTimerRef.current = null;
        // 'failed' is sticky — the composer holds the draft until the next try
        if (syncSeq === postSyncSeqRef.current && postSyncStateRef.current !== 'failed') setPostSyncState('idle');
      }, 4000);
      return result;
    });
  };

  // Delete a post — optimistic local removal + write-bridge dispatch.
  const handleDeletePost = (postId: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    void dispatchPostDelete(postId, currentUser.id);
  };

  // Join/leave a circle — optimistic (groups state + local joined-ids mirror),
  // then a fire-and-forget write-bridge dispatch the ingest workflow commits.
  const handleJoinToggle = (circleId: string, join: boolean) => {
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id === circleId) {
          return {
            ...g,
            isJoined: join,
            membersCount: join ? g.membersCount + 1 : Math.max(0, g.membersCount - 1),
          };
        }
        return g;
      })
    );
    setLocalJoinedCircleIds((prev) => {
      const next = join
        ? Array.from(new Set([...prev, circleId]))
        : prev.filter((id) => id !== circleId);
      try {
        window.localStorage.setItem(LOCAL_CIRCLES_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable — the session state still stands */
      }
      return next;
    });
    void (join ? dispatchCircleJoin(currentUser.id, circleId) : dispatchCircleLeave(currentUser.id, circleId)).then(
      noteCircleDispatch(join ? 'join' : 'leave'),
    );
  };

  // Propose a circle — optimistic local OdGroup (temporary cir-local- id; the
  // server assigns the real id when the ingest workflow commits), then dispatch.
  const handleProposeCircle = (draft: { name: string; description: string; specialtyTag?: string }) => {
    const localId = `cir-local-${clientIdHex()}`;
    const newGroup: OdGroup = {
      id: localId,
      name: draft.name,
      description: draft.description,
      membersCount: 1,
      category: draft.specialtyTag ?? 'General',
      coverImage:
        'https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=800&auto=format&fit=crop&q=80',
      isJoined: true,
      recentTopic: 'Welcoming founding members to this subspecialty community',
      activeDiscussions: 0,
      activeOnline: 0,
      tags: draft.specialtyTag ? [draft.specialtyTag] : undefined,
      channels: [
        { id: `ch-${localId}-1`, name: 'general', description: 'General circle discussion', category: 'text' },
        { id: `ch-${localId}-2`, name: 'clinical-polls', description: 'Community consensus polls', category: 'polls' },
        { id: `ch-${localId}-3`, name: 'pinned-protocols', description: 'Pinned protocols and reference material', category: 'protocols' },
      ],
    };
    setGroups((prev) => [newGroup, ...prev]);
    // The proposer is the circle's founding member — mirror the join so the
    // "My Joined Circles" filter and the card state reflect it immediately.
    setLocalJoinedCircleIds((prev) => {
      if (prev.includes(localId)) return prev;
      const next = [...prev, localId];
      try {
        window.localStorage.setItem(LOCAL_CIRCLES_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable — the session state still stands */
      }
      return next;
    });
    void dispatchCircleCreate(currentUser.id, {
      name: draft.name,
      description: draft.description,
      specialtyTag: draft.specialtyTag,
    }).then(noteCircleDispatch('create'));
  };

  // Post a circle thread — optimistic row (the client th- id matches the DB row
  // the ingest commits, so later reads merge cleanly), then dispatch.
  const handlePostThread = (circleId: string, thread: { title: string; body: string; tags?: string[] }) => {
    const threadId = `th-${clientIdHex()}`;
    setCircleThreads((prev) => [
      ...prev,
      {
        id: threadId,
        circleId,
        authorId: currentUser.id,
        createdAt: new Date().toISOString(),
        title: thread.title,
        content: thread.body,
        flair: 'Discussion',
        flairColor: 'blue',
        upvotes: 1,
        userVote: 'up',
        commentsCount: 0,
      },
    ]);
    void dispatchThreadPost(currentUser.id, circleId, {
      id: threadId,
      title: thread.title,
      body: thread.body,
      tags: thread.tags,
    }).then(noteCircleDispatch('thread'));
  };

  // Post a thread message — optimistic row + fire-and-forget dispatch.
  const handlePostMessage = (threadId: string, body: string) => {
    const messageId = `msg-${clientIdHex()}`;
    setCircleMessages((prev) => [
      ...prev,
      {
        id: messageId,
        circleId: circleThreads.find((t) => t.id === threadId)?.circleId ?? '',
        authorId: currentUser.id,
        timestamp: 'Just now',
        text: body,
        reactions: [],
      },
    ]);
    void dispatchCircleMessage(currentUser.id, threadId, { id: messageId, body }).then(
      noteCircleDispatch('message'),
    );
  };

  // Mark notifications read
  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  // Mark one notification read (row tap) — session-level truth.
  const handleMarkNotificationRead = (notificationId: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === notificationId ? { ...n, unread: false } : n)));
  };

  // Search filtering
  const displayPosts = posts.filter((post) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      post.content.toLowerCase().includes(q) ||
      post.author.name.toLowerCase().includes(q) ||
      post.tags.some((t) => t.toLowerCase().includes(q)) ||
      post.clinicalMetadata?.instrumentUsed?.toLowerCase().includes(q)
    );
  });

  const unreadNotificationsCount = notifications.filter((n) => n.unread).length;

  const handleGetFreeId = () => {
    // Account creation lives on its own immersive page, not a popup.
    setIsPopupLoginOpen(false);
    setIsOnboardingOpen(true);
  };

  // Single identity convergence point. AuthContext has already stored the
  // session; the identity effect above rehydrates the profile from the DB.
  const handleLoginSuccess = (sessionUser: AuthSessionUser) => {
    setIsNewUserLanding(false);
    setIsPopupLoginOpen(false);
    setIsOnboardingOpen(false);
    if (pendingTab) {
      setCurrentTab(pendingTab);
      setPendingTab(null);
    } else {
      setCurrentTab('feed');
    }
  };

  // Q&A Handlers (Quora-inspired Consult Library)
  const handleVoteQuestion = (questionId: string, direction: 'up' | 'down') => {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id === questionId) {
          const currentVote = q.userVote;
          let upvotes = q.upvotes;
          let downvotes = q.downvotes;
          let newVote: 'up' | 'down' | undefined = direction;

          if (currentVote === direction) {
            newVote = undefined;
            if (direction === 'up') upvotes--;
            else downvotes--;
          } else {
            if (direction === 'up') {
              upvotes++;
              if (currentVote === 'down') downvotes--;
            } else {
              downvotes++;
              if (currentVote === 'up') upvotes--;
            }
          }

          return {
            ...q,
            upvotes: Math.max(0, upvotes),
            downvotes: Math.max(0, downvotes),
            userVote: newVote,
          };
        }
        return q;
      })
    );
  };

  const handleVoteAnswer = (questionId: string, answerId: string, direction: 'up' | 'down') => {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id === questionId) {
          return {
            ...q,
            answers: q.answers.map((a) => {
              if (a.id === answerId) {
                const currentVote = a.userVote;
                let upvotes = a.upvotes;
                let downvotes = a.downvotes;
                let newVote: 'up' | 'down' | undefined = direction;

                if (currentVote === direction) {
                  newVote = undefined;
                  if (direction === 'up') upvotes--;
                  else downvotes--;
                } else {
                  if (direction === 'up') {
                    upvotes++;
                    if (currentVote === 'down') downvotes--;
                  } else {
                    downvotes++;
                    if (currentVote === 'up') upvotes--;
                  }
                }

                return {
                  ...a,
                  upvotes: Math.max(0, upvotes),
                  downvotes: Math.max(0, downvotes),
                  userVote: newVote,
                };
              }
              return a;
            }),
          };
        }
        return q;
      })
    );
  };

  const handleToggleBookmarkQuestion = (questionId: string) => {
    setQuestions((prev) =>
      prev.map((q) => (q.id === questionId ? { ...q, isBookmarked: !q.isBookmarked } : q))
    );
  };

  const handleToggleFollowQuestion = (questionId: string) => {
    setQuestions((prev) =>
      prev.map((q) => (q.id === questionId ? { ...q, isFollowed: !q.isFollowed } : q))
    );
  };

  const handleToggleFollowTopic = (topicId: string) => {
    setTopics((prev) =>
      prev.map((t) => {
        if (t.id === topicId) {
          const isFollowed = !t.isFollowed;
          return {
            ...t,
            isFollowed,
            followersCount: isFollowed ? t.followersCount + 1 : Math.max(0, t.followersCount - 1),
          };
        }
        return t;
      })
    );
  };

  const handleCreateQuestion = (newQuestionData: any) => {
    const newQuestion: ClinicalQuestion = {
      ...newQuestionData,
      id: `q-${Date.now()}`,
      createdAt: 'Just now',
      upvotes: 1,
      downvotes: 0,
      userVote: 'up',
      answersCount: 0,
      viewsCount: 1,
      isFollowed: true,
      isBookmarked: false,
      answers: [],
    };

    setQuestions((prev) => [newQuestion, ...prev]);

    setTopics((prev) =>
      prev.map((t) => (t.id === newQuestionData.topicId ? { ...t, questionsCount: t.questionsCount + 1 } : t))
    );

    // Persist to the device outbox first (covers the unconfigured bridge and
    // the CI commit latency), then dispatch for network delivery.
    try {
      const outbox = readPendingQuestions().filter((q) => q.id !== newQuestion.id);
      outbox.unshift(newQuestion);
      window.localStorage.setItem(LOCAL_PENDING_QUESTIONS_KEY, JSON.stringify(outbox.slice(0, 50)));
    } catch {
      /* storage unavailable — the session question still stands */
    }
    void dispatchConsultQuestion(currentUser.id, {
      id: newQuestion.id,
      topicId: String(newQuestionData.topicId ?? ''),
      topicName: String(newQuestionData.topicName ?? ''),
      title: String(newQuestionData.title ?? ''),
      content: String(newQuestionData.content ?? ''),
      tags: Array.isArray(newQuestionData.tags) ? newQuestionData.tags.map(String).slice(0, 8) : [],
      createdAt: new Date().toISOString(),
    });
  };

  const handleAddAnswer = (questionId: string, answerText: string, pearls?: string[]) => {
    const newAnswer = {
      id: `ans-${Date.now()}`,
      questionId,
      author: currentUser,
      createdAt: 'Just now',
      content: answerText,
      upvotes: 1,
      downvotes: 0,
      userVote: 'up' as const,
      isAcceptedAnswer: false,
      clinicalPearlsCited: pearls,
      comments: [],
    };

    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id === questionId) {
          return {
            ...q,
            answers: [newAnswer, ...q.answers],
            answersCount: q.answersCount + 1,
          };
        }
        return q;
      })
    );
    void dispatchConsultAnswer(questionId, currentUser.id, {
      id: newAnswer.id,
      content: answerText,
      pearls,
      createdAt: new Date().toISOString(),
    });
    trackEngagement(currentUser.id);
  };

  const handleAddCommentToAnswer = (questionId: string, answerId: string, commentText: string) => {
    const newComment = {
      id: `c-ans-${Date.now()}`,
      author: currentUser,
      content: commentText,
      createdAt: 'Just now',
      likes: 0,
    };

    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id === questionId) {
          return {
            ...q,
            answers: q.answers.map((a) => {
              if (a.id === answerId) {
                return {
                  ...a,
                  comments: [...(a.comments || []), newComment],
                };
              }
              return a;
            }),
          };
        }
        return q;
      })
    );
  };

  const handleLikeAnswerComment = (questionId: string, answerId: string, commentId: string) => {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id === questionId) {
          return {
            ...q,
            answers: q.answers.map((a) => {
              if (a.id === answerId) {
                return {
                  ...a,
                  comments: a.comments.map((c) => {
                    if (c.id === commentId) {
                      const isLiked = c.isLiked;
                      return {
                        ...c,
                        isLiked: !isLiked,
                        likes: isLiked ? c.likes - 1 : c.likes + 1,
                      };
                    }
                    return c;
                  }),
                };
              }
              return a;
            }),
          };
        }
        return q;
      })
    );
  };

  // Dedicated account-creation journey — a full page, not a popup.
  if (isOnboardingOpen) {
    return (
      <OnboardingPage
        onClose={() => setIsOnboardingOpen(false)}
        onSuccess={handleLoginSuccess}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
      />
    );
  }

  if (isNewUserLanding) {
    return (
      <>
        <LandingPage
          darkMode={darkMode}
          onToggleDarkMode={toggleDarkMode}
          currentUser={currentUser}
          isLoggedIn={isLoggedIn}
          onGetFreeId={handleGetFreeId}
          onOpenLogin={() => setIsPopupLoginOpen(true)}
          onEnterApp={(destination) => {
            if (authStatus === 'authenticated') {
              setCurrentTab(destination || 'feed');
              setIsNewUserLanding(false);
            } else {
              // Anonymous visitors sign in first — identity is never invented.
              setPendingTab(destination || 'feed');
              setIsPopupLoginOpen(true);
            }
          }}
        />

        {/* Sign-in — real credential check against FocusLinks-DBv2 */}
        <PopupLoginModal
          isOpen={isPopupLoginOpen}
          onClose={() => setIsPopupLoginOpen(false)}
          onSuccess={handleLoginSuccess}
          onSwitchToRegister={() => {
            setIsPopupLoginOpen(false);
            handleGetFreeId();
          }}
        />
      </>
    );
  }

  // The workspace needs the DB seed AND the hydrated identity; keep the
  // splash until both land so no transient frame ever paints.
  if (dbState !== 'ready' || !identityReady) {
    return (
      <div className="min-h-dvh bg-neutral-50 dark:bg-[#0c0c11] text-neutral-900 dark:text-neutral-100 flex items-center justify-center">
        {dbState === 'loading' ? (
          <div className="flex flex-col items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-sky-500 flex items-center justify-center shadow-lg shadow-blue-500/20">
              <Eye className="h-6 w-6 text-white animate-pulse" />
            </div>
            <p className="text-xs font-bold tracking-wide text-neutral-500 dark:text-neutral-400">
              Loading your workspace…
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 max-w-sm text-center px-6">
            <div className="h-12 w-12 rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-bold">Couldn’t load FocusLinks</p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed">
                Check your connection and try again.
              </p>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Retry
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-neutral-50 dark:bg-[#0c0c11] text-neutral-900 dark:text-neutral-100 transition-colors selection:bg-blue-500 selection:text-white flex">
      {/* 1. Desktop Left Sidebar Navigation Rail */}
      <AppSidebar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        currentUser={currentUser}
        isLoggedIn={isLoggedIn}
        onOpenLogin={() => setIsPopupLoginOpen(true)}
        onOpenCreatePost={() => {
          if (!isLoggedIn) {
            setIsPopupLoginOpen(true);
          } else {
            handleOpenCreatePost('pearl');
          }
        }}
        onOpenLandingPage={() => setIsNewUserLanding(true)}
        onLogOut={() => {
          authLogout();
          setIsNewUserLanding(true);
        }}
        unreadCount={unreadNotificationsCount}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
      />

      {/* 2. Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <Header
          currentTab={currentTab}
          onSelectTab={handleSelectTab}
          currentUser={currentUser}
          darkMode={darkMode}
          onToggleDarkMode={toggleDarkMode}
          onOpenCreatePost={() => {
            if (!isLoggedIn) {
              setIsPopupLoginOpen(true);
            } else {
              handleOpenCreatePost('pearl');
            }
          }}
          onOpenNotifications={() => setIsNotificationsOpen(true)}
          unreadCount={unreadNotificationsCount}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenLandingPage={() => setIsNewUserLanding(true)}
          onLogOut={() => {
            authLogout();
            setIsNewUserLanding(true);
          }}
          isLoggedIn={isLoggedIn}
          onOpenLogin={() => setIsPopupLoginOpen(true)}
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
        />

        {/* Main Content Area — the single width/gutter owner for every view.
            Fluid up to 1600px with scaling gutters; views render w-full inside. */}
        <main className="flex-1 w-full max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-12 2xl:px-16 pt-4 sm:pt-6 pb-28 lg:pb-12">
          {currentTab === 'feed' && (
            <FeedView
              posts={displayPosts}
              stories={stories}
              currentUser={currentUser}
              onOpenNewPost={(mode) => {
                if (!isLoggedIn) {
                  setIsPopupLoginOpen(true);
                } else {
                  handleOpenCreatePost(mode);
                }
              }}
              onSelectStory={(story) => setActiveStory(story)}
              onViewDoctorProfile={handleViewDoctorProfile}
              onLikePost={(postId) => {
                if (!isLoggedIn) {
                  setIsPopupLoginOpen(true);
                } else {
                  handleLikePost(postId);
                }
              }}
              onRepostPost={(postId) => {
                if (!isLoggedIn) {
                  setIsPopupLoginOpen(true);
                } else {
                  handleRepostPost(postId);
                }
              }}
              onBookmarkPost={handleBookmarkPost}
              onVotePoll={(postId, optionId) => {
                if (!isLoggedIn) {
                  setIsPopupLoginOpen(true);
                } else {
                  handleVotePoll(postId, optionId);
                }
              }}
              onAddComment={(postId, commentText) => {
                if (!isLoggedIn) {
                  setIsPopupLoginOpen(true);
                } else {
                  handleAddComment(postId, commentText);
                }
              }}
              activeFilter={activeFilter}
              onSelectFilter={setActiveFilter}
              onDeletePost={handleDeletePost}
            />
          )}

          {(currentTab === 'consults' || currentTab === 'qa') && (
            <ConsultsView
              questions={questions}
              topics={topics}
              currentUser={currentUser}
              onVoteQuestion={handleVoteQuestion}
              onVoteAnswer={handleVoteAnswer}
              onToggleBookmark={handleToggleBookmarkQuestion}
              onToggleFollowQuestion={handleToggleFollowQuestion}
              onToggleFollowTopic={handleToggleFollowTopic}
              onCreateQuestion={handleCreateQuestion}
              onAddAnswer={handleAddAnswer}
              onAddCommentToAnswer={handleAddCommentToAnswer}
              onLikeAnswerComment={handleLikeAnswerComment}
              onViewDoctorProfile={handleViewDoctorProfile}
            />
          )}

          {currentTab === 'gallery' && (
            <ExploreView
              posts={posts}
              currentUser={currentUser}
              onViewDoctorProfile={handleViewDoctorProfile}
              onOpenNewPost={() => {
                if (!isLoggedIn) {
                  setIsPopupLoginOpen(true);
                } else {
                  handleOpenCreatePost('pearl');
                }
              }}
              onBookmarkPost={handleBookmarkPost}
            />
          )}

          {currentTab === 'groups' && (
            <CirclesView
              groups={groups}
              currentUser={currentUser}
              memberships={myCircleIds}
          incomingThreads={circleThreads}
          incomingMessages={circleMessages}
          onProposeCircle={handleProposeCircle}
              onJoinToggle={(circleId, join) => {
                if (!isLoggedIn) {
                  setIsPopupLoginOpen(true);
                } else {
                  handleJoinToggle(circleId, join);
                }
              }}
              onPostThread={handlePostThread}
              onPostMessage={handlePostMessage}
              onViewDoctorProfile={handleViewDoctorProfile}
            />
          )}

          {currentTab === 'doctors' && (
            <DoctorsDirectoryView
              currentUser={currentUser}
              allDoctors={allDoctors}
              onViewDoctorProfile={handleViewDoctorProfile}
              onEditProfile={() => {
                if (!isLoggedIn) {
                  setIsPopupLoginOpen(true);
                } else {
                  setCurrentTab('profile');
                }
              }}
            />
          )}

          {currentTab === 'analytics' && (
            <AnalyticsView
              currentUser={currentUser}
              onOpenNewCase={() => {
                if (!isLoggedIn) {
                  setIsPopupLoginOpen(true);
                } else {
                  handleOpenCreatePost('pearl');
                }
              }}
            />
          )}

          {currentTab === 'profile' && (
            <LinkedInProfileView
              profile={viewingDoctor.id === currentUser.id ? currentUser : viewingDoctor}
              isCurrentUser={viewingDoctor.id === currentUser.id}
              onSaveProfile={handleSaveProfile}
              onToggleEndorse={(skill) => {
                if (!isLoggedIn) {
                  setIsPopupLoginOpen(true);
                } else {
                  handleToggleEndorse(skill);
                }
              }}
              posts={posts}
              onOpenNewPost={() => {
                if (!isLoggedIn) {
                  setIsPopupLoginOpen(true);
                } else {
                  handleOpenCreatePost('pearl');
                }
              }}
              onSwitchDoctor={(docId) => handleViewDoctorProfile(docId)}
              allDoctors={allDoctors}
              onBackToDirectory={() => setCurrentTab('doctors')}
              onDeletePost={handleDeletePost}
            />
          )}

          {currentTab === 'settings' && (
            <SettingsView
              currentUser={currentUser}
              darkMode={darkMode}
              onToggleDarkMode={toggleDarkMode}
              onUpdateProfile={(updated) => {
                // SettingsView emits a FULL DoctorProfile — route it through
                // the same DB-backed save path as the profile editor so the
                // openTo toggles actually persist, not just repaint.
                handleSaveProfile(updated);
              }}
            />
          )}

          {currentTab === 'community' && <CommunityView />}
        </main>
      </div>

      {/* Mobile Floating Bottom Bar for Advanced Mobile UX */}
      <MobileBottomNav
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        currentUser={currentUser}
        onOpenCreatePost={() => {
          if (!isLoggedIn) {
            setIsPopupLoginOpen(true);
          } else {
            handleOpenCreatePost('pearl');
          }
        }}
      />

      {/* Modals and Drawers */}
      <StoryModal
        story={activeStory}
        onClose={() => setActiveStory(null)}
        onViewDoctorProfile={handleViewDoctorProfile}
      />

      <UIPost
        isOpen={isCreatePostOpen}
        onClose={() => setIsCreatePostOpen(false)}
        currentUser={currentUser}
        onSubmitPost={handleCreatePost}
        syncState={postSyncState}
        initialMode={createPostMode}
      />

      <NotificationsDrawer
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        notifications={notifications}
        onMarkAllAsRead={handleMarkAllNotificationsRead}
        onMarkRead={handleMarkNotificationRead}
        onViewDoctorProfile={handleViewDoctorProfile}
      />

      <PopupLoginModal
        isOpen={isPopupLoginOpen}
        onClose={() => setIsPopupLoginOpen(false)}
        onSuccess={handleLoginSuccess}
        onSwitchToRegister={() => {
          setIsPopupLoginOpen(false);
          handleGetFreeId();
        }}
      />
      <DeviceActivationModal
        isOpen={activation !== null}
        userId={activation?.userId ?? ''}
        onClose={() => { activation?.resolve(false); setActivation(null); }}
        onActivated={() => { activation?.resolve(true); setActivation(null); }}
      />
      <MobileNavDrawer
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        currentUser={currentUser}
        isLoggedIn={isLoggedIn}
        onOpenLogin={() => setIsPopupLoginOpen(true)}
        onOpenCreatePost={() => {
          if (!isLoggedIn) {
            setIsPopupLoginOpen(true);
          } else {
            handleOpenCreatePost('pearl');
          }
        }}
        onOpenLandingPage={() => setIsNewUserLanding(true)}
        onLogOut={() => {
          authLogout();
          setIsNewUserLanding(true);
        }}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
      />
    </div>
  );
}
