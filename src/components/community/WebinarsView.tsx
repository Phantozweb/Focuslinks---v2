import React, { useState } from 'react';
import {
  Radio,
  CalendarDays,
  Clock3,
  Award,
  Users,
  Check,
  PlayCircle,
  Eye,
  MicVocal,
  ArrowRight
} from 'lucide-react';
import { DoctorAvatar } from '../common/DoctorAvatar';
import { useWebinars, useMemberAvatarMap, DbSkeleton, DbErrorNote } from './communityDb';
import type { Webinar } from './communityData';

const SpeakerStrip: React.FC<{ webinar: Webinar; avatarFor: (name: string) => string | undefined }> = ({ webinar, avatarFor }) => (
  <div className="flex items-center gap-2 flex-wrap">
    {webinar.speakers.map((sp, i) => (
      <div key={sp.name} className="flex items-center gap-2">
        {i > 0 && <span className="text-neutral-300 dark:text-neutral-700 text-xs">·</span>}
        <DoctorAvatar
          src={avatarFor(sp.name)}
          alt={sp.name}
          profession={sp.profession}
          className="h-7 w-7 rounded-full"
          verified
          badgeSize="sm"
        />
        <div>
          <p className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200 leading-tight">{sp.name}</p>
          <p className="text-[9px] font-mono text-neutral-400 leading-tight">{sp.credentials}</p>
        </div>
      </div>
    ))}
  </div>
);

const WebinarsView: React.FC = () => {
  const { webinars, loading, error } = useWebinars();
  const { avatarFor } = useMemberAvatarMap();
  const [registeredIds, setRegisteredIds] = useState<Set<string>>(new Set(['wb-myopia26']));

  const toggleRegister = (id: string) => {
    setRegisteredIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const upcoming = webinars.filter((w) => w.status === 'upcoming');
  const past = webinars.filter((w) => w.status === 'past');

  if (loading) {
    return <DbSkeleton rows={4} />;
  }
  if (error) {
    return <DbErrorNote error={error} />;
  }

  return (
    <div className="space-y-6">
      {/* Header band */}
      <div className="rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-1.5">
          <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-rose-500 via-red-400 to-orange-400 text-white flex items-center justify-center shadow-sm">
            <Radio className="h-4 w-4" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            Community Webinars
          </span>
        </div>
        <h2 className="text-xl sm:text-2xl font-black tracking-tight text-neutral-900 dark:text-white">
          Live rooms where the network learns out loud
        </h2>
        <p className="mt-1.5 text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed max-w-2xl">
          Monthly grand rounds, evidence reviews and career panels hosted by verified members. Recordings land
          in the community archive with CE credit where accredited.
        </p>
      </div>

      {/* Upcoming */}
      <div>
        <h3 className="px-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-2">
          Upcoming · Save your seat
        </h3>
        <div className="space-y-3">
          {upcoming.map((w) => {
            const isRegistered = registeredIds.has(w.id);
            return (
              <article
                key={w.id}
                className={`rounded-3xl border p-4 sm:p-5 transition-all bg-white dark:bg-[#14141e] ${
                  isRegistered
                    ? 'border-rose-300 dark:border-rose-900/70 shadow-md shadow-rose-500/5'
                    : 'border-neutral-200/70 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                  {/* Date block */}
                  <div className="flex lg:flex-col items-center gap-1.5 lg:gap-0.5 shrink-0 lg:w-32 rounded-2xl bg-neutral-50 dark:bg-[#0c0c11] border border-neutral-200/70 dark:border-neutral-800 px-4 py-2.5 lg:py-3 text-center">
                    <MicVocal className="hidden lg:block h-4 w-4 text-rose-500 mb-1" aria-hidden="true" />
                    <p className="text-[10px] font-black uppercase tracking-wider text-neutral-400 leading-tight">
                      {w.schedule}
                    </p>
                  </div>

                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm sm:text-base font-black leading-snug text-neutral-900 dark:text-white">
                      {w.title}
                    </h4>
                    <p className="mt-1 text-[11px] sm:text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
                      {w.description}
                    </p>

                    <div className="mt-3">
                      <SpeakerStrip webinar={w} avatarFor={avatarFor} />
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[10px] font-semibold text-neutral-400">
                      <span className="flex items-center gap-1">
                        <Clock3 className="h-3 w-3" />
                        {w.duration}
                      </span>
                      {w.ce > 0 && (
                        <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                          <Award className="h-3 w-3" />
                          {w.ce} CE credit
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Users className="h-3 w-3" />
                        {w.registered.toLocaleString()} registered
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 lg:w-40">
                    <button
                      onClick={() => toggleRegister(w.id)}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-98 ${
                        isRegistered
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60'
                          : 'bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-500/20'
                      }`}
                    >
                      {isRegistered ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Seat reserved
                        </>
                      ) : (
                        <>
                          <CalendarDays className="h-3.5 w-3.5" />
                          Register free
                        </>
                      )}
                    </button>
                    <p className="mt-1.5 text-center text-[9px] font-semibold text-neutral-400">
                      {isRegistered
                        ? 'Calendar invite in Notifications'
                        : 'Free with your FocusLinks ID'}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Past recordings */}
      <div>
        <h3 className="px-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-2">
          From the archive · Recordings
        </h3>
        <div className="grid gap-3 md:grid-cols-3">
          {past.map((w) => (
            <article
              key={w.id}
              className="group rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] overflow-hidden hover:border-neutral-300 dark:hover:border-neutral-700 hover:shadow-lg hover:shadow-neutral-900/5 dark:hover:shadow-black/30 transition-all flex flex-col"
            >
              {/* Recording cover */}
              <div className="relative h-24 bg-gradient-to-br from-neutral-800 via-neutral-900 to-black dark:from-neutral-900 dark:to-black flex items-center justify-center overflow-hidden">
                <div className="absolute inset-0 opacity-25 bg-[radial-gradient(circle_at_30%_40%,rgba(244,63,94,0.5),transparent_55%),radial-gradient(circle_at_75%_65%,rgba(59,130,246,0.4),transparent_50%)]" />
                <PlayCircle className="relative h-10 w-10 text-white/90 group-hover:scale-110 transition-transform" />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-black/50 text-white/90 border border-white/10 backdrop-blur-sm">
                  {w.schedule}
                </span>
                {w.ce > 0 && (
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-emerald-500/90 text-white">
                    {w.ce} CE
                  </span>
                )}
                <span className="absolute bottom-2 right-2 flex items-center gap-1 text-[9px] font-bold text-white/70">
                  <Eye className="h-3 w-3" />
                  {w.views?.toLocaleString()}
                </span>
              </div>

              <div className="p-4 flex-1 flex flex-col gap-2.5">
                <h4 className="text-xs font-black leading-snug text-neutral-900 dark:text-white">
                  {w.title}
                </h4>
                <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400 line-clamp-2">
                  {w.description}
                </p>
                <div className="mt-auto">
                  <SpeakerStrip webinar={w} avatarFor={avatarFor} />
                </div>
                <button className="w-full py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-[11px] font-bold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer">
                  Watch recording
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};

export { WebinarsView };
