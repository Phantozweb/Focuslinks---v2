import React, { useState } from 'react';
import {
  Globe2,
  GraduationCap,
  BookOpen,
  Radio,
  FlaskConical,
  FolderOpen,
  Home,
  ChevronRight
} from 'lucide-react';
import { CommunityHome } from './CommunityHome';
import { AcademyView } from './AcademyView';
import { LibraryView } from './LibraryView';
import { WebinarsView } from './WebinarsView';
import { LabsView } from './LabsView';
import { ResourcesView } from './ResourcesView';
import type { CommunitySection } from './communityData';

/**
 * CommunityView — the FocusLinks community wing.
 *
 * A self-contained hub reached from the sidebar's Community item. It carries its
 * own sticky sub-navigation (Home / Academy / Library / Webinars / Labs /
 * Resources) so the clinical workspace stays untouched.
 */

const SUB_NAV: { id: CommunitySection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Overview', icon: Home },
  { id: 'academy', label: 'Academy', icon: GraduationCap },
  { id: 'library', label: 'Library', icon: BookOpen },
  { id: 'webinars', label: 'Webinars', icon: Radio },
  { id: 'labs', label: 'Labs', icon: FlaskConical },
  { id: 'resources', label: 'Resources', icon: FolderOpen }
];

const SECTION_TITLES: Record<CommunitySection, { title: string; sub: string }> = {
  home: { title: 'Community', sub: 'The whole FocusLinks community, beyond the clinical feed' },
  academy: { title: 'Academy', sub: 'Peer-taught courses with real CE credit' },
  library: { title: 'Library', sub: 'Notes, charts & audiobooks by verified members' },
  webinars: { title: 'Webinars', sub: 'Live rooms where the network learns out loud' },
  labs: { title: 'Labs', sub: 'Products & studies built inside the community' },
  resources: { title: 'Resources', sub: 'The shared drawer of the profession' }
};

export const CommunityView: React.FC = () => {
  const [section, setSection] = useState<CommunitySection>('home');
  const info = SECTION_TITLES[section];

  return (
    <div className="space-y-5">
      {/* Sticky sub-navigation rail */}
      <div className="sticky top-16 z-10 -mx-3 sm:-mx-6 lg:-mx-8 xl:-mx-12 2xl:-mx-16 px-3 sm:px-6 lg:px-8 xl:px-12 2xl:px-16 py-2.5 bg-neutral-50/90 dark:bg-[#0c0c11]/90 backdrop-blur-xl border-b border-neutral-200/60 dark:border-neutral-800/60">
        <nav className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {/* Identity chip */}
          <div className="hidden xl:flex items-center gap-1.5 pr-3 mr-1 border-r border-neutral-200/70 dark:border-neutral-800/70 shrink-0">
            <Globe2 className="h-3.5 w-3.5 text-violet-500" />
            <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
              Community
            </span>
          </div>
          {SUB_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setSection(item.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
                  isActive
                    ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-900 dark:border-white shadow-sm'
                    : 'text-neutral-500 dark:text-neutral-400 border-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Breadcrumb-style section head */}
      <div className="flex items-center gap-1.5 px-1">
        <span className="text-[11px] font-bold text-neutral-400">Community</span>
        {section !== 'home' && (
          <>
            <ChevronRight className="h-3 w-3 text-neutral-300 dark:text-neutral-600" />
            <span className="text-[11px] font-bold text-neutral-900 dark:text-white">{info.title}</span>
          </>
        )}
      </div>

      {/* Section body */}
      {section === 'home' && <CommunityHome onNavigate={setSection} />}
      {section === 'academy' && <AcademyView />}
      {section === 'library' && <LibraryView />}
      {section === 'webinars' && <WebinarsView />}
      {section === 'labs' && <LabsView />}
      {section === 'resources' && <ResourcesView />}
    </div>
  );
};
