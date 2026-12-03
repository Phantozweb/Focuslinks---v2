import React, { useEffect, useMemo, useState } from 'react';
import {
  Star,
  Users,
  Clock,
  Award,
  ChevronRight,
  Check,
  PlayCircle,
  GraduationCap
} from 'lucide-react';
import { DoctorAvatar } from '../common/DoctorAvatar';
import { useAcademyCourses, useMemberAvatarMap, DbSkeleton, DbErrorNote } from './communityDb';
import type { AcademyCategory } from './communityData';

const LEVEL_STYLES: Record<string, string> = {
  Foundation: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900/60',
  Intermediate: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900/60',
  Advanced: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60'
};

const AcademyView: React.FC = () => {
  const { courses, categories, loading, error } = useAcademyCourses();
  const { avatarFor } = useMemberAvatarMap();
  const [category, setCategory] = useState<AcademyCategory | 'All'>('All');
  const [level, setLevel] = useState<'All' | 'Foundation' | 'Intermediate' | 'Advanced'>('All');
  const [enrolledIds, setEnrolledIds] = useState<Set<string>>(new Set());

  // Seed the enrolled set from the DB-loaded courses once they arrive.
  useEffect(() => {
    if (courses.length > 0) {
      setEnrolledIds(new Set(courses.filter((c) => c.myProgress).map((c) => c.id)));
    }
  }, [courses]);

  const filtered = useMemo(
    () =>
      courses.filter(
        (c) => (category === 'All' || c.category === category) && (level === 'All' || c.level === level)
      ),
    [courses, category, level]
  );

  const inProgress = courses.filter((c) => (c.myProgress ?? 0) > 0);

  const toggleEnroll = (id: string) => {
    setEnrolledIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const facetCount = (cat: AcademyCategory | 'All') =>
    cat === 'All' ? courses.length : courses.filter((c) => c.category === cat).length;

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
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <div className="flex items-center gap-2 mb-1.5">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-cyan-500 text-white flex items-center justify-center shadow-sm">
                <GraduationCap className="h-4 w-4" />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                FocusLinks Academy
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-neutral-900 dark:text-white">
              Courses taught by verified members, for verified members
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Peer-reviewed clinical curricula with real CE credit. Every instructor carries a verified
              FocusLinks ID, and every lesson is moderated to the community's de-identification standard.
            </p>
          </div>
          <div className="flex gap-4 sm:gap-5">
            <div>
              <p className="text-lg font-black text-neutral-900 dark:text-white">{courses.length}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Courses</p>
            </div>
            <div>
              <p className="text-lg font-black text-neutral-900 dark:text-white">36</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">CE credits</p>
            </div>
            <div>
              <p className="text-lg font-black text-neutral-900 dark:text-white">{inProgress.length}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">In progress</p>
            </div>
          </div>
        </div>
      </div>

      {/* Continue learning */}
      {inProgress.length > 0 && (
        <div>
          <h3 className="px-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-2">
            Continue learning
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {inProgress.map((course) => (
              <div
                key={course.id}
                className="rounded-2xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] p-4 flex items-center gap-4"
              >
                <div
                  className={`h-11 w-11 shrink-0 rounded-xl bg-gradient-to-tr ${course.gradient} text-white flex items-center justify-center shadow-sm`}
                >
                  <course.icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-neutral-900 dark:text-white truncate">{course.title}</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${course.gradient}`}
                        style={{ width: `${course.myProgress}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-neutral-400 shrink-0">{course.myProgress}%</span>
                  </div>
                </div>
                <button className="shrink-0 h-8 w-8 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center transition-colors cursor-pointer" title="Resume course">
                  <PlayCircle className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters: category facets + level */}
      <div className="rounded-2xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] p-3 space-y-3">
        <div className="flex items-center gap-2.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 w-20 shrink-0">Field</span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['All', ...categories] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer border ${
                  category === cat
                    ? 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-900 dark:border-white'
                    : 'text-neutral-600 dark:text-neutral-400 border-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                {cat}
                <span className={`ml-1.5 ${category === cat ? 'opacity-60' : 'text-neutral-400'}`}>
                  {facetCount(cat)}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2.5 border-t border-neutral-100 dark:border-neutral-800/60 pt-3">
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 w-20 shrink-0">Level</span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['All', 'Foundation', 'Intermediate', 'Advanced'] as const).map((lv) => (
              <button
                key={lv}
                onClick={() => setLevel(lv)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer border ${
                  level === lv
                    ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900/60'
                    : 'text-neutral-500 dark:text-neutral-400 border-transparent hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                {lv}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Course grid */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((course) => {
          const isEnrolled = enrolledIds.has(course.id);
          return (
            <article
              key={course.id}
              className="group rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] overflow-hidden hover:shadow-lg hover:shadow-neutral-900/5 dark:hover:shadow-black/30 hover:border-neutral-300 dark:hover:border-neutral-700 transition-all flex flex-col"
            >
              {/* Cover tile */}
              <div className={`relative h-28 bg-gradient-to-br ${course.gradient} p-4 flex flex-col justify-between overflow-hidden`}>
                <div className="absolute -right-6 -bottom-8 opacity-20 pointer-events-none">
                  <course.icon className="h-32 w-32" />
                </div>
                <div className="flex items-center justify-between relative">
                  <span className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider backdrop-blur-sm bg-white/20 text-white border border-white/25`}>
                    {course.level}
                  </span>
                  {course.isNew && (
                    <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-white text-neutral-900 shadow-sm">
                      New
                    </span>
                  )}
                </div>
                <div className="relative text-white">
                  <course.icon className="h-5 w-5 mb-1.5" />
                  <p className="text-[10px] font-bold uppercase tracking-wider opacity-85">{course.category}</p>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col gap-3">
                <h4 className="text-sm font-black leading-snug text-neutral-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  {course.title}
                </h4>
                <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400 line-clamp-2">
                  {course.blurb}
                </p>

                {/* Modules preview */}
                <ul className="space-y-1">
                  {course.moduleTitles.slice(0, 2).map((m, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                      <PlayCircle className="h-3 w-3 mt-0.5 shrink-0 text-neutral-300 dark:text-neutral-600" />
                      <span className="truncate">{m}</span>
                    </li>
                  ))}
                  <li className="text-[10px] font-bold text-blue-600 dark:text-blue-400 pl-4.5">
                    +{course.lessons - 2} more lessons
                  </li>
                </ul>

                {/* Instructor */}
                <div className="flex items-center gap-2 pt-1">
                  <DoctorAvatar
                    src={avatarFor(course.instructor.name)}
                    alt={course.instructor.name}
                    profession={course.instructor.profession}
                    className="h-7 w-7 rounded-full"
                    verified
                    badgeSize="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-neutral-800 dark:text-neutral-200 truncate leading-tight">
                      {course.instructor.name}
                    </p>
                    <p className="text-[9px] font-mono text-neutral-400 truncate leading-tight">
                      {course.instructor.credentials}
                    </p>
                  </div>
                </div>

                {/* Meta row */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-semibold text-neutral-400 border-t border-neutral-100 dark:border-neutral-800/60 pt-2.5 mt-auto">
                  <span className="flex items-center gap-1">
                    <Star className="h-3 w-3 text-amber-400 fill-amber-400" />
                    {course.rating}
                  </span>
                  <span className="flex items-center gap-1">
                    <Users className="h-3 w-3" />
                    {course.enrolled.toLocaleString()}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {course.duration}
                  </span>
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <Award className="h-3 w-3" />
                    {course.ceCredits} CE
                  </span>
                </div>

                <button
                  onClick={() => toggleEnroll(course.id)}
                  className={`w-full py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-98 ${
                    isEnrolled
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60'
                      : 'bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200'
                  }`}
                >
                  {isEnrolled ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      {course.myProgress ? `Continue · ${course.myProgress}% complete` : 'Enrolled — start course'}
                    </>
                  ) : (
                    <>
                      Enroll in course
                      <ChevronRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-3xl border border-dashed border-neutral-300 dark:border-neutral-700 p-10 text-center">
          <GraduationCap className="h-8 w-8 mx-auto text-neutral-300 dark:text-neutral-600 mb-3" />
          <p className="text-sm font-bold text-neutral-500">No courses match this combination yet</p>
          <p className="text-xs text-neutral-400 mt-1">Try clearing the level filter — new curricula ship every quarter.</p>
        </div>
      )}
    </div>
  );
};

export { AcademyView };
