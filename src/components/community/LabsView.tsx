import React, { useState } from 'react';
import {
  FlaskConical,
  Check,
  Users,
  ArrowUpRight,
  ShieldCheck,
  Microscope,
  Lightbulb,
  HeartHandshake
} from 'lucide-react';
import { DoctorAvatar } from '../common/DoctorAvatar';
import { useLabPrograms, useMemberAvatarMap, DbSkeleton, DbErrorNote } from './communityDb';
import type { LabStatus } from './communityData';

const STATUS_STYLES: Record<LabStatus, string> = {
  'Beta Recruiting': 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900/60',
  'Peer Review': 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900/60',
  'Live Pilot': 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60',
  'Research': 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900/60'
};

const LabsView: React.FC = () => {
  const { labs, loading, error } = useLabPrograms();
  const { avatarFor } = useMemberAvatarMap();
  const [joinedIds, setJoinedIds] = useState<Set<string>>(new Set());

  const toggleJoin = (id: string) => {
    setJoinedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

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
          <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-amber-500 via-orange-500 to-rose-400 text-white flex items-center justify-center shadow-sm">
            <FlaskConical className="h-4 w-4" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            FocusLinks Labs
          </span>
        </div>
        <h2 className="text-xl sm:text-2xl font-black tracking-tight text-neutral-900 dark:text-white">
          Products & studies built inside the community
        </h2>
        <p className="mt-1.5 text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed max-w-2xl">
          Industry professionals, scientists and clinicians run their beta programs, validation studies and
          pilots here — open to verified members first. Every program lists exactly who leads it and who it
          needs next.
        </p>
      </div>

      {/* Program grid */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {labs.map((lab) => {
          const joined = joinedIds.has(lab.id);
          return (
            <article
              key={lab.id}
              className="group rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] p-4 sm:p-5 flex flex-col gap-3 hover:border-neutral-300 dark:hover:border-neutral-700 hover:shadow-lg hover:shadow-neutral-900/5 dark:hover:shadow-black/30 transition-all"
            >
              <div className="flex items-start justify-between gap-2">
                <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border ${STATUS_STYLES[lab.status]}`}>
                  {lab.status}
                </span>
                <span className="flex items-center gap-1 text-[10px] font-bold text-neutral-400">
                  <Users className="h-3 w-3" />
                  {lab.participants}
                </span>
              </div>

              <div>
                <h4 className="text-sm font-black leading-snug text-neutral-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                  {lab.name}
                </h4>
                <p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                  {lab.summary}
                </p>
              </div>

              {/* Lead */}
              <div className="flex items-center gap-2">
                <DoctorAvatar
                  src={avatarFor(lab.lead.name)}
                  alt={lab.lead.name}
                  profession={lab.lead.profession}
                  className="h-8 w-8 rounded-full"
                  verified
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200 truncate leading-tight">
                    {lab.lead.name}
                    <span className="ml-1.5 font-mono text-[9px] text-neutral-400">{lab.lead.credentials}</span>
                  </p>
                  <p className="text-[9px] font-semibold text-neutral-400 truncate leading-tight">
                    {lab.organization}
                  </p>
                </div>
              </div>

              {/* Seeking */}
              <div className="rounded-xl bg-neutral-50 dark:bg-[#0c0c11] border border-neutral-200/60 dark:border-neutral-800 p-2.5">
                <p className="text-[9px] font-black uppercase tracking-wider text-neutral-400 mb-1">This study needs</p>
                <ul className="space-y-0.5">
                  {lab.seeking.map((s) => (
                    <li key={s} className="flex items-center gap-1.5 text-[10px] font-semibold text-neutral-600 dark:text-neutral-300">
                      <ArrowUpRight className="h-3 w-3 text-amber-500 shrink-0" />
                      {s}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-1 mt-auto">
                {lab.tags.map((t) => (
                  <span key={t} className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-[9px] font-bold text-neutral-500 dark:text-neutral-400">
                    {t}
                  </span>
                ))}
              </div>

              <button
                onClick={() => toggleJoin(lab.id)}
                className={`w-full py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-98 ${
                  joined
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60'
                    : 'bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200'
                }`}
              >
                {joined ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Request sent — lead notified
                  </>
                ) : (
                  <>
                    <FlaskConical className="h-3.5 w-3.5" />
                    Request access
                  </>
                )}
              </button>
            </article>
          );
        })}
      </div>

      {/* About Labs band */}
      <div className="rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-gradient-to-br from-amber-50/80 via-white to-white dark:from-[#14141e] dark:via-[#14141e] dark:to-[#101018] p-5 sm:p-6">
        <h3 className="text-sm font-black text-neutral-900 dark:text-white mb-3 flex items-center gap-2">
          <Lightbulb className="h-4 w-4 text-amber-500" />
          How Labs works
        </h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex items-start gap-2.5">
            <Microscope className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              <strong className="text-neutral-800 dark:text-neutral-200">Evidence stays in the room.</strong>{' '}
              Studies on Labs publish their methods openly and recruit graders from the verified roster only.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              <strong className="text-neutral-800 dark:text-neutral-200">Members test first.</strong>{' '}
              Beta seats open to FocusLinks IDs before anywhere else, with feedback loops moderated by the team.
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <HeartHandshake className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              <strong className="text-neutral-800 dark:text-neutral-200">Industry is a member, not an ad.</strong>{' '}
              Sponsors get a Labs page like everyone else — no promoted posts in the clinical feed, ever.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export { LabsView };
