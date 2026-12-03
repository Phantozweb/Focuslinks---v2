import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Sparkles,
  ShieldCheck,
  UserPlus,
  MessageSquare,
  Check,
  Eye,
  Send,
  X,
  Compass,
  ArrowUpRight,
  Users,
  ChevronDown,
  Award
} from 'lucide-react';
import { DoctorProfile } from '../types';
import { trackSearchAppearance } from '../lib/analytics/service';
import {
  DIRECTORY_FILTERS,
  ROLE_MAP,
  matchesDirectoryFilter,
  type EcosystemRoleId
} from '../data/ecosystem';

/**
 * `profession?: EcosystemRoleId` is landing on DoctorProfile via a parallel agent
 * (eco-02). Read it through this defensive accessor so the view behaves correctly
 * whether or not a member carries the field yet: members without a profession
 * show under the 'All Professionals' filter only and render no role badge.
 */
type DoctorWithProfession = DoctorProfile & { profession?: EcosystemRoleId };
const professionOf = (doc: DoctorProfile): EcosystemRoleId | undefined =>
  (doc as DoctorWithProfession).profession;

/** Resolved ecosystem role for a member, or null when absent/unknown. */
const roleFor = (doc: DoctorProfile) => {
  const id = professionOf(doc);
  return (id && ROLE_MAP[id]) || null;
};

/** Small role badge chip shown on every member card (MD, OD, Dispensing, Nurse, ...). */
const RoleBadge: React.FC<{ profession?: EcosystemRoleId }> = ({ profession }) => {
  if (!profession) return null;
  const role = ROLE_MAP[profession];
  if (!role) return null; // defensive: unknown/stale role id
  const Icon = role.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${role.badgeClasses}`}
      title={role.label}
    >
      <Icon className="h-2.5 w-2.5" aria-hidden="true" />
      {role.short}
    </span>
  );
};

interface DoctorsDirectoryViewProps {
  currentUser: DoctorProfile;
  allDoctors: DoctorProfile[];
  onViewDoctorProfile: (doctorId: string) => void;
  onEditProfile?: () => void;
}

/**
 * Per-user persisted connection store: { [userId]: connectedMemberId[] }.
 * Connections start empty for every member; toggling Connect reads and
 * writes this store, so connections survive reloads per acting user.
 */
const CONNECTIONS_STORE_KEY = 'focuslinks-connections-v1';

const readConnectionsStore = (): Record<string, string[]> => {
  try {
    const raw = localStorage.getItem(CONNECTIONS_STORE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
  } catch {
    return {};
  }
};

const writeConnectionsStore = (store: Record<string, string[]>): void => {
  try {
    localStorage.setItem(CONNECTIONS_STORE_KEY, JSON.stringify(store));
  } catch {
    /* storage unavailable / private mode — best effort */
  }
};

const loadConnectionsFor = (userId: string): Set<string> => {
  const store = readConnectionsStore();
  return new Set(store[userId] ?? []);
};

export const DoctorsDirectoryView: React.FC<DoctorsDirectoryViewProps> = ({
  currentUser,
  allDoctors,
  onViewDoctorProfile,
  onEditProfile,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProfessionFilter, setSelectedProfessionFilter] = useState<string>('all');
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('all');
  const [onlyNewMembers, setOnlyNewMembers] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'connections' | 'pearls' | 'name'>('connections');
  const [viewMode, setViewMode] = useState<'grid' | 'compact'>('grid');

  const [connectedDoctorIds, setConnectedDoctorIds] = useState<Set<string>>(
    () => loadConnectionsFor(currentUser.id)
  );
  const [consultModalDoctor, setConsultModalDoctor] = useState<DoctorProfile | null>(null);
  const [consultSent, setConsultSent] = useState(false);
  const [consultMessage, setConsultMessage] = useState('');

  // Re-seed when the acting user changes (shared device, different member login).
  useEffect(() => {
    setConnectedDoctorIds(loadConnectionsFor(currentUser.id));
  }, [currentUser.id]);

  // Toggle connection state (persisted per user through the store)
  const handleToggleConnect = (doctorId: string) => {
    const next = new Set(connectedDoctorIds);
    if (next.has(doctorId)) {
      next.delete(doctorId);
    } else {
      next.add(doctorId);
    }
    setConnectedDoctorIds(next);
    const store = readConnectionsStore();
    store[currentUser.id] = [...next];
    writeConnectionsStore(store);
  };

  // Send quick clinical consult
  const handleSendConsult = (e: React.FormEvent) => {
    e.preventDefault();
    setConsultSent(true);
    setTimeout(() => {
      setConsultSent(false);
      setConsultModalDoctor(null);
      setConsultMessage('');
    }, 1800);
  };

  // Spotlight colleagues — community-first curation: the most connected verified
  // voices on the network (no opaque scoring, no synthetic ranking metrics).
  const spotlightDoctors = useMemo(() => {
    return [...allDoctors]
      .filter((doc) => doc.id !== currentUser.id && doc.verified)
      .sort((a, b) => (b.connectionsCount ?? 0) - (a.connectionsCount ?? 0))
      .slice(0, 4);
  }, [allDoctors, currentUser]);

  // Search + specialty + quick-toggle predicate, shared by the result list and the
  // profession chip counts (faceted counts ignore the profession chip itself).
  const matchesBaseFilters = useCallback(
    (doc: DoctorProfile) => {
      // Search matching — name, credentials, clinic, city, tech, and profession label
      const q = searchQuery.toLowerCase().trim();
      const role = roleFor(doc);
      const matchesSearch =
        !q ||
        doc.name.toLowerCase().includes(q) ||
        doc.credentials.toLowerCase().includes(q) ||
        doc.clinicName.toLowerCase().includes(q) ||
        doc.location.toLowerCase().includes(q) ||
        doc.subspecialtyCategory?.toLowerCase().includes(q) ||
        (!!role && (role.label.toLowerCase().includes(q) || role.plural.toLowerCase().includes(q))) ||
        doc.diagnosticTechnologies.some((t) =>
          t.name.toLowerCase().includes(q)
        );

      // Specialty filter
      const matchesSpecialty =
        selectedSpecialty === 'all' || doc.subspecialtyCategory === selectedSpecialty;

      // Community quick filter
      const matchesNewMembers = !onlyNewMembers || !!doc.isNew;

      return matchesSearch && matchesSpecialty && matchesNewMembers;
    },
    [searchQuery, selectedSpecialty, onlyNewMembers]
  );

  // Unified filtered and sorted doctors (NO TABS!) — base filters × profession chip
  const filteredAndSortedDoctors = useMemo(() => {
    const list = allDoctors.filter(
      (doc) =>
        matchesBaseFilters(doc) &&
        matchesDirectoryFilter(professionOf(doc), selectedProfessionFilter)
    );

    // Sorting — community signals only (network size, cited pearls, name)
    return list.sort((a, b) => {
      if (sortBy === 'pearls') {
        return (b.pearlsCited ?? 0) - (a.pearlsCited ?? 0);
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      // default: largest professional network
      return (b.connectionsCount ?? 0) - (a.connectionsCount ?? 0);
    });
  }, [allDoctors, matchesBaseFilters, selectedProfessionFilter, sortBy]);

  // Search appearance analytics: whenever the filtered result list is recomputed,
  // report the member ids surfaced to the viewer (current result page, capped at
  // 20). The analytics service dedupes per member within a 10-minute window, so
  // re-renders and filter tweaks don't double count.
  useEffect(() => {
    trackSearchAppearance(
      filteredAndSortedDoctors.slice(0, 20).map((doc) => doc.id),
      currentUser.id
    );
  }, [filteredAndSortedDoctors, currentUser.id]);

  // Faceted counts per profession chip: members matching the other active filters
  // (search / specialty / toggles). Members without a profession only count toward
  // 'All Professionals', mirroring matchesDirectoryFilter's defensive behavior.
  const professionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const filter of DIRECTORY_FILTERS) counts[filter.id] = 0;
    for (const doc of allDoctors) {
      if (!matchesBaseFilters(doc)) continue;
      const p = professionOf(doc);
      for (const filter of DIRECTORY_FILTERS) {
        if (matchesDirectoryFilter(p, filter.id)) counts[filter.id] += 1;
      }
    }
    return counts;
  }, [allDoctors, matchesBaseFilters]);

  const specialtiesList = [
    { id: 'all', label: 'All Specialties' },
    { id: 'Cornea & Sclerals', label: 'Cornea & Sclerals' },
    { id: 'Pediatric Myopia', label: 'Pediatric Myopia' },
    { id: 'Glaucoma & Neuro', label: 'Glaucoma & Neuro' },
    { id: 'Dry Eye & Aesthetics', label: 'Dry Eye & Aesthetics' },
    { id: 'Retina & Surgical', label: 'Retina & Surgical' },
  ];

  // Active filter summary — rendered as removable chips in the results bar
  const activeProfessionFilter = 
    selectedProfessionFilter !== 'all'
      ? DIRECTORY_FILTERS.find((f) => f.id === selectedProfessionFilter)
      : null;
  const activeSpecialtyFilter =
    selectedSpecialty !== 'all'
      ? specialtiesList.find((s) => s.id === selectedSpecialty)
      : null;
  const activeFilterChips: { key: string; label: string; onRemove: () => void }[] = [];
  if (searchQuery.trim()) {
    activeFilterChips.push({
      key: 'search',
      label: `“${searchQuery.trim()}”`,
      onRemove: () => setSearchQuery(''),
    });
  }
  if (activeProfessionFilter) {
    activeFilterChips.push({
      key: 'profession',
      label: activeProfessionFilter.label,
      onRemove: () => setSelectedProfessionFilter('all'),
    });
  }
  if (activeSpecialtyFilter) {
    activeFilterChips.push({
      key: 'specialty',
      label: activeSpecialtyFilter.label,
      onRemove: () => setSelectedSpecialty('all'),
    });
  }
  if (onlyNewMembers) {
    activeFilterChips.push({
      key: 'new',
      label: 'New members',
      onRemove: () => setOnlyNewMembers(false),
    });
  }

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedProfessionFilter('all');
    setSelectedSpecialty('all');
    setOnlyNewMembers(false);
    setSortBy('connections');
  };

  return (
    <div className="w-full space-y-6">
      {/* Top Banner: Member Profiles & Global Referral Network */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-900 via-indigo-950 to-neutral-900 p-6 sm:p-7 text-white shadow-sm border border-neutral-800">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-xs font-semibold border border-blue-400/30">
                <ShieldCheck className="h-3 w-3 text-blue-400" />
                Verified Eye Care Network
              </span>
              <span className="text-xs text-neutral-400">
                {allDoctors.length} Eye Care Professionals On-Call
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white font-['Plus_Jakarta_Sans',sans-serif]">
              Eye Care Directory
            </h1>
            <p className="text-xs sm:text-sm text-neutral-300 max-w-2xl leading-relaxed">
              Meet the people behind the profession — ophthalmologists, optometrists, opticians, orthoptists, nurses, technicians, scientists, educators and trainees. Follow their work, read their posts, and grow your network.
            </p>
          </div>

          {/* User's own profile preview card */}
          <div className="flex items-center gap-3 bg-white/10 backdrop-blur-md p-3 rounded-xl border border-white/15 shrink-0">
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              className="h-11 w-11 rounded-full object-cover ring-2 ring-blue-400/40"
            />
            <div className="text-left">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold text-white">{currentUser.name}</span>
                <ShieldCheck className="h-3 w-3 text-blue-400" />
              </div>
              <p className="text-[10px] text-neutral-300 truncate max-w-[140px]">
                {currentUser.credentials}
              </p>
              <div className="flex items-center gap-2 mt-1">
                <button
                  onClick={() => onViewDoctorProfile(currentUser.id)}
                  className="text-[11px] font-bold text-blue-300 hover:text-white transition-colors"
                >
                  My Profile →
                </button>
                {onEditProfile && (
                  <button
                    onClick={onEditProfile}
                    className="text-[10px] font-medium text-neutral-400 hover:text-white underline transition-colors"
                  >
                    Edit Profile
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Spotlight Colleagues (Modern Showcase - Zero Tabs Needed) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <div className="p-1 rounded-md bg-amber-500/10 text-amber-500 dark:text-amber-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-neutral-900 dark:text-white">
                Spotlight & Suggested Colleagues
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                The most connected verified voices across the community
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-neutral-400 hidden sm:inline">
            Scroll for more →
          </span>
        </div>

        {/* Horizontal Scrollable Cards */}
        <div className="flex items-stretch gap-4 overflow-x-auto pb-2 pt-1 no-scrollbar -mx-2 px-2 sm:mx-0 sm:px-0">
          {spotlightDoctors.map((doc) => {
            const isConnected = connectedDoctorIds.has(doc.id);
            return (
              <div
                key={doc.id}
                className="w-[280px] sm:w-[310px] shrink-0 rounded-2xl bg-white dark:bg-[#18181c] border border-neutral-200 dark:border-neutral-800 p-4 shadow-xs flex flex-col justify-between hover:shadow-md hover:border-blue-500/40 transition-all group"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="relative">
                      <img
                        src={doc.avatar}
                        alt={doc.name}
                        className="h-12 w-12 rounded-full object-cover ring-2 ring-neutral-200 dark:ring-neutral-700 group-hover:ring-blue-500 transition-all"
                      />
                      <span className="absolute bottom-0 right-0 p-0.5 rounded-full bg-blue-600 text-white">
                        <ShieldCheck className="h-2.5 w-2.5" />
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/50 dark:border-blue-800/50">
                      <Users className="h-2.5 w-2.5" />
                      {doc.connectionsCount.toLocaleString()} connections
                    </span>
                  </div>

                  <h3 className="font-bold text-sm text-neutral-900 dark:text-white line-clamp-1 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    {doc.name}
                  </h3>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      {doc.credentials}
                    </p>
                    <RoleBadge profession={professionOf(doc)} />
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 line-clamp-1">
                    {doc.clinicName} • {doc.location}
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-2 line-clamp-2 leading-relaxed">
                    {doc.about}
                  </p>
                </div>

                <div className="pt-3 mt-3 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center gap-2">
                  <button
                    onClick={() => onViewDoctorProfile(doc.id)}
                    className="flex-1 py-1.5 px-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-900 dark:text-white text-xs font-bold transition-all text-center"
                  >
                    View Profile
                  </button>

                  <button
                    onClick={() => handleToggleConnect(doc.id)}
                    className={`py-1.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 ${
                      isConnected
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300/40'
                        : 'bg-blue-600 hover:bg-blue-500 text-white'
                    }`}
                  >
                    {isConnected ? (
                      <>
                        <Check className="h-3 w-3" /> Connected
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3 w-3" /> Connect
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Unified Members Directory Toolbar (Single-Page, Frictionless UX - NO TABS) */}
      <div className="rounded-2xl bg-white dark:bg-[#18181c] border border-neutral-200 dark:border-neutral-800 shadow-2xs overflow-hidden">
        {/* Row 1 — Search + Sort + View mode */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 p-3.5">
          {/* Search Omnibox */}
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search members — name, clinic, specialty, city, or technology…"
              className="w-full h-10 pl-10 pr-9 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white dark:focus:bg-neutral-900 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Sort */}
            <div className="relative flex-1 lg:flex-none">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                aria-label="Sort members"
                className="appearance-none h-10 w-full lg:w-auto bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 text-xs font-semibold rounded-xl pl-3.5 pr-9 cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              >
                <option value="connections">Most Connected</option>
                <option value="pearls">Most Pearls Cited</option>
                <option value="name">Name (A–Z)</option>
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400 pointer-events-none" />
            </div>

            {/* View Mode Toggle */}
            <div className="flex items-center bg-neutral-50 dark:bg-neutral-900 p-0.5 rounded-xl border border-neutral-200 dark:border-neutral-800">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-2 rounded-lg transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-2xs'
                    : 'text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
                title="Grid View"
              >
                <div className="grid grid-cols-2 gap-0.5 h-3.5 w-3.5">
                  <div className="bg-current rounded-xs" />
                  <div className="bg-current rounded-xs" />
                  <div className="bg-current rounded-xs" />
                  <div className="bg-current rounded-xs" />
                </div>
              </button>
              <button
                onClick={() => setViewMode('compact')}
                className={`p-2 rounded-lg transition-colors ${
                  viewMode === 'compact'
                    ? 'bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-2xs'
                    : 'text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
                title="List View"
              >
                <div className="flex flex-col gap-0.5 h-3.5 w-3.5 justify-center">
                  <div className="h-0.5 bg-current rounded-xs" />
                  <div className="h-0.5 bg-current rounded-xs" />
                  <div className="h-0.5 bg-current rounded-xs" />
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Row 2 — Profession chips (whole-ecosystem roles, faceted counts) */}
        <div className="px-3.5 pb-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-2">
            Profession
          </p>
          <div className="flex flex-wrap gap-1.5">
            {DIRECTORY_FILTERS.map((filter) => {
              const isActive = selectedProfessionFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  onClick={() => setSelectedProfessionFilter(filter.id)}
                  title={isActive ? `Showing all: ${filter.label}` : `Filter by ${filter.label}`}
                  className={`flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs whitespace-nowrap transition-all border ${
                    isActive
                      ? 'bg-neutral-900 dark:bg-white border-neutral-900 dark:border-white text-white dark:text-neutral-900 font-semibold shadow-2xs'
                      : 'bg-transparent border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:border-neutral-400 dark:hover:border-neutral-600 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {filter.label}
                  <span className={`text-[10px] font-bold tabular-nums ${isActive ? 'opacity-70' : 'text-neutral-400'}`}>
                    {professionCounts[filter.id] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 3 — Specialty chips + community quick filter */}
        <div className="px-3.5 pb-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-2">
            Specialty
          </p>
          <div className="flex flex-wrap gap-1.5">
            {specialtiesList.map((item) => {
              const isActive = selectedSpecialty === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setSelectedSpecialty(item.id)}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-all border ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-semibold'
                      : 'bg-transparent border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 hover:border-blue-300 dark:hover:border-blue-800 hover:text-blue-700 dark:hover:text-blue-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            <span className="w-px h-6 self-center bg-neutral-200 dark:bg-neutral-800 mx-1" aria-hidden="true" />

            <button
              onClick={() => setOnlyNewMembers(!onlyNewMembers)}
              title="Recently joined verified members"
              className={`flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-all border ${
                onlyNewMembers
                  ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 font-semibold'
                  : 'bg-transparent border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 hover:border-amber-300 dark:hover:border-amber-800 hover:text-amber-700 dark:hover:text-amber-300'
              }`}
            >
              <Award className="h-3 w-3" />
              New members
            </button>
          </div>
        </div>

        {/* Row 4 — Results summary + removable active filter chips */}
        <div className="px-3.5 py-2.5 border-t border-neutral-100 dark:border-neutral-800/80 bg-neutral-50/60 dark:bg-neutral-900/40 flex flex-wrap items-center gap-2">
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            Showing <strong className="text-neutral-900 dark:text-white font-bold">{filteredAndSortedDoctors.length}</strong>{' '}
            {filteredAndSortedDoctors.length === 1 ? 'member' : 'members'}
          </span>

          {activeFilterChips.length > 0 && (
            <>
              <span className="w-px h-4 bg-neutral-200 dark:bg-neutral-700" aria-hidden="true" />
              {activeFilterChips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center gap-1 h-6 pl-2 pr-1 rounded-md bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 shadow-2xs"
                >
                  {chip.label}
                  <button
                    onClick={chip.onRemove}
                    className="p-0.5 rounded-full text-neutral-400 hover:text-neutral-700 dark:hover:text-white transition-colors"
                    title="Remove filter"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <button
                onClick={handleResetFilters}
                className="ml-auto text-xs text-blue-600 dark:text-blue-400 hover:underline font-semibold"
              >
                Clear all
              </button>
            </>
          )}
        </div>
      </div>

      {/* Doctor Cards Directory (Grid or Compact List) */}
      {filteredAndSortedDoctors.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-[#18181c] border border-neutral-200 dark:border-neutral-800 space-y-3">
          <div className="h-12 w-12 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mx-auto text-neutral-400">
            <Compass className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-neutral-900 dark:text-white">
            No members match your current filters
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
            Try broadening your search or clearing a filter — new colleagues join the network every week.
          </p>
          <button
            onClick={handleResetFilters}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-500 transition-colors shadow-xs"
          >
            Reset All Filters
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
          {filteredAndSortedDoctors.map((doc) => {
            const isConnected = connectedDoctorIds.has(doc.id);
            const role = roleFor(doc);
            return (
              <div
                key={doc.id}
                className="rounded-2xl bg-white dark:bg-[#18181c] border border-neutral-200 dark:border-neutral-800 overflow-hidden shadow-xs hover:shadow-md hover:border-neutral-300 dark:hover:border-neutral-700 transition-all flex flex-col justify-between group"
              >
                <div>
                  {/* Card Banner Header — role gradient identifies the profession */}
                  <div
                    className={`h-14 bg-gradient-to-r ${
                      role?.gradient ?? 'from-blue-600/15 via-indigo-600/15 to-purple-600/15'
                    } p-3 relative flex items-start justify-between opacity-90`}
                  >
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/90 dark:bg-black/80 backdrop-blur-xs text-neutral-700 dark:text-neutral-300 shadow-2xs">
                      {doc.subspecialtyCategory || 'Eye Care Specialist'}
                    </span>

                    {doc.isNew && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/90 dark:bg-black/80 backdrop-blur-xs text-amber-600 dark:text-amber-400 shadow-2xs">
                        <Award className="h-2.5 w-2.5" />
                        New
                      </span>
                    )}
                  </div>

                  {/* Profile Info */}
                  <div className="px-4 pb-3 -mt-8 relative">
                    <div className="flex items-end justify-between mb-2">
                      <div className="relative">
                        <img
                          src={doc.avatar}
                          alt={doc.name}
                          className="h-16 w-16 rounded-full object-cover ring-4 ring-white dark:ring-[#18181c] shadow-sm"
                        />
                        <span className="absolute bottom-0 right-0 p-1 rounded-full bg-blue-600 text-white shadow-2xs">
                          <ShieldCheck className="h-3 w-3" />
                        </span>
                      </div>

                      {doc.connectionsCount > 0 && (
                        <div className="text-right">
                          <span className="text-[10px] text-neutral-400 font-medium block">
                            Connections
                          </span>
                          <span className="text-xs font-black text-neutral-900 dark:text-white">
                            {doc.connectionsCount.toLocaleString()}
                          </span>
                        </div>
                      )}
                    </div>

                    <h3 className="font-bold text-sm sm:text-base text-neutral-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      {doc.name}
                    </h3>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        {doc.credentials}
                      </p>
                      <RoleBadge profession={professionOf(doc)} />
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1 line-clamp-1">
                      {doc.clinicName} • {doc.location}
                    </p>

                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2 line-clamp-2 leading-relaxed">
                      {doc.about}
                    </p>

                    {/* Diagnostic Technology Badges */}
                    {doc.diagnosticTechnologies && doc.diagnosticTechnologies.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-3">
                        {doc.diagnosticTechnologies.slice(0, 3).map((tech) => (
                          <span
                            key={tech.name}
                            className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400"
                          >
                            {tech.name}
                          </span>
                        ))}
                        {doc.diagnosticTechnologies.length > 3 && (
                          <span className="text-[10px] text-neutral-400 px-1 py-0.5">
                            +{doc.diagnosticTechnologies.length - 3} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Action Buttons */}
                <div className="p-3 bg-neutral-50 dark:bg-[#141418] border-t border-neutral-100 dark:border-neutral-800/80 flex items-center gap-2">
                  <button
                    onClick={() => onViewDoctorProfile(doc.id)}
                    className="flex-1 py-2 px-3 rounded-xl bg-white dark:bg-[#202026] hover:bg-neutral-100 dark:hover:bg-[#26262e] text-neutral-900 dark:text-white text-xs font-bold border border-neutral-200 dark:border-neutral-700/80 transition-all flex items-center justify-center gap-1.5 shadow-2xs"
                  >
                    <Eye className="h-3.5 w-3.5 text-neutral-400" />
                    <span>View Profile</span>
                  </button>

                  <button
                    onClick={() => handleToggleConnect(doc.id)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 shrink-0 ${
                      isConnected
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300/40'
                        : 'bg-blue-600 hover:bg-blue-500 text-white shadow-xs'
                    }`}
                  >
                    {isConnected ? (
                      <>
                        <Check className="h-3 w-3" /> Connected
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3 w-3" /> Connect
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => setConsultModalDoctor(doc)}
                    className="p-2 rounded-xl text-neutral-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white dark:hover:bg-[#202026] border border-transparent hover:border-neutral-200 dark:hover:border-neutral-700 transition-all"
                    title="Send Quick Clinical Inquiry"
                  >
                    <MessageSquare className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Compact List View */
        <div className="space-y-2.5">
          {filteredAndSortedDoctors.map((doc) => {
            const isConnected = connectedDoctorIds.has(doc.id);
            return (
              <div
                key={doc.id}
                className="p-4 rounded-2xl bg-white dark:bg-[#18181c] border border-neutral-200 dark:border-neutral-800 shadow-2xs hover:shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="relative shrink-0">
                    <img
                      src={doc.avatar}
                      alt={doc.name}
                      className="h-12 w-12 rounded-full object-cover ring-2 ring-neutral-200 dark:ring-neutral-700"
                    />
                    <span className="absolute bottom-0 right-0 p-0.5 rounded-full bg-blue-600 text-white">
                      <ShieldCheck className="h-2.5 w-2.5" />
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3
                        onClick={() => onViewDoctorProfile(doc.id)}
                        className="font-bold text-sm text-neutral-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer transition-colors"
                      >
                        {doc.name}
                      </h3>
                      <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        {doc.credentials}
                      </span>
                      <RoleBadge profession={professionOf(doc)} />
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400">
                        {doc.subspecialtyCategory}
                      </span>
                    </div>

                    <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                      {doc.clinicName} • {doc.location}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  {doc.connectionsCount > 0 && (
                    <span className="text-xs font-bold text-neutral-600 dark:text-neutral-300 hidden md:inline mr-2 flex items-center gap-1">
                      <Users className="h-3 w-3 text-neutral-400" />
                      {doc.connectionsCount.toLocaleString()}
                    </span>
                  )}

                  <button
                    onClick={() => onViewDoctorProfile(doc.id)}
                    className="py-1.5 px-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-900 dark:text-white text-xs font-bold transition-all"
                  >
                    View Profile
                  </button>

                  <button
                    onClick={() => handleToggleConnect(doc.id)}
                    className={`py-1.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center gap-1 ${
                      isConnected
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300/40'
                        : 'bg-blue-600 hover:bg-blue-500 text-white'
                    }`}
                  >
                    {isConnected ? (
                      <>
                        <Check className="h-3 w-3" /> Connected
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3 w-3" /> Connect
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => setConsultModalDoctor(doc)}
                    className="p-2 rounded-xl text-neutral-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-all"
                    title="Send Quick Consult"
                  >
                    <MessageSquare className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Clinical Consult Inquiry Modal */}
      <AnimatePresence>
        {consultModalDoctor && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#1c1c22] border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden p-6 space-y-4"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <img
                    src={consultModalDoctor.avatar}
                    alt={consultModalDoctor.name}
                    className="h-10 w-10 rounded-full object-cover ring-2 ring-blue-500/30"
                  />
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                      Consult with {consultModalDoctor.name}
                    </h3>
                    <p className="text-xs text-blue-600 dark:text-blue-400 font-semibold">
                      {consultModalDoctor.credentials} • {consultModalDoctor.subspecialtyCategory}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setConsultModalDoctor(null)}
                  className="p-1 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {consultSent ? (
                <div className="py-8 text-center space-y-2">
                  <div className="h-10 w-10 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto">
                    <Check className="h-5 w-5" />
                  </div>
                  <h4 className="text-sm font-bold text-neutral-900 dark:text-white">
                    Clinical Inquiry Dispatched
                  </h4>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {consultModalDoctor.name} has received your direct triage request.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSendConsult} className="space-y-3">
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block mb-1">
                      Clinical Case Subject / Referral Reason
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={consultMessage}
                      onChange={(e) => setConsultMessage(e.target.value)}
                      placeholder="e.g. Scleral lens limbal clearance dilemma or urgent neuro consult query regarding pupil asymmetry..."
                      className="w-full p-3 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs sm:text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-neutral-400">
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3 text-emerald-500" />
                      HIPAA / Peer-to-Peer Encrypted
                    </span>
                    <span>Direct Peer Channel</span>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setConsultModalDoctor(null)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-xs flex items-center gap-1.5"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Send Direct Consult</span>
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
