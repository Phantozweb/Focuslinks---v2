import React from 'react';
import { ShieldCheck, Radio, BookOpen, FlaskConical, type LucideIcon } from 'lucide-react';

/**
 * Platform capability cards — what the FocusLinks community wing offers.
 * Platform-voice only: no attributed quotes, no invented people, no avatars,
 * no fake stats.
 */
export const CommunityPreview: React.FC = () => {
  const capabilities: {
    icon: LucideIcon;
    title: string;
    description: string;
    iconClasses: string;
  }[] = [
    {
      icon: Radio,
      title: 'Webinars with live Q&A',
      description:
        'Grand rounds, evidence reviews and career panels hosted by verified professionals — bring your questions and get them answered live.',
      iconClasses: 'from-rose-500 via-red-400 to-orange-400',
    },
    {
      icon: BookOpen,
      title: 'Peer-reviewed case vaults',
      description:
        'De-identified clinical cases, study notes and practice templates curated and reviewed by the community’s own specialists.',
      iconClasses: 'from-violet-500 via-purple-500 to-fuchsia-500',
    },
    {
      icon: FlaskConical,
      title: 'Labs connecting clinics and research',
      description:
        'Beta devices, validation studies and pilot programs that pair practicing clinics with the people building the next generation of tools.',
      iconClasses: 'from-amber-500 via-orange-500 to-rose-400',
    },
  ];

  return (
    <section className="py-16 sm:py-24 bg-neutral-100/50 dark:bg-[#0c0c10]/50 border-t border-neutral-200/80 dark:border-neutral-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-12">
        <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
          <span className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-widest bg-blue-50 dark:bg-blue-950/60 px-3 py-1 rounded-full border border-blue-200/60 dark:border-blue-800/60">
            The FocusLinks Platform
          </span>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-neutral-900 dark:text-white tracking-tight mt-3">
            Trusted by Eye Care Professionals Across the Globe
          </h2>
          <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-400 mt-3">
            One platform for clinical collaboration — education, evidence and
            innovation built with the eye care community, for the eye care community.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {capabilities.map((cap) => (
            <div
              key={cap.title}
              className="p-6 sm:p-7 rounded-3xl bg-white dark:bg-[#15151b] border border-neutral-200/80 dark:border-neutral-800 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div
                    className={`h-10 w-10 rounded-2xl bg-gradient-to-tr ${cap.iconClasses} text-white flex items-center justify-center shadow-sm`}
                  >
                    <cap.icon className="h-4.5 w-4.5" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-300 dark:text-neutral-700">
                    FocusLinks
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-white leading-snug">
                  {cap.title}
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {cap.description}
                </p>
              </div>

              <div className="flex items-center gap-2 pt-4 mt-6 border-t border-neutral-100 dark:border-neutral-800/80">
                <ShieldCheck className="h-4 w-4 text-blue-500 shrink-0" />
                <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                  Included with every verified membership
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
