import React, { useState } from 'react';
import {
  FolderOpen,
  Download,
  Check,
  Bookmark,
  FileText,
  FileSpreadsheet,
  File as FileIcon,
  Presentation,
  ArrowRight
} from 'lucide-react';
import {
  useCommunityResources,
  DbSkeleton,
  DbErrorNote,
  type ResourceCollectionCard,
} from './communityDb';
import type { ResourceCollection } from './communityData';

const FORMAT_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  PDF: FileText,
  DOCX: FileText,
  XLSX: FileSpreadsheet,
  PPTX: Presentation
};

const KIND_STYLES: Record<string, string> = {
  Checklist: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900/60',
  Template: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900/60',
  Guideline: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900/60',
  Handout: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60',
  Policy: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60',
  Toolkit: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-900/60'
};

const ResourcesView: React.FC = () => {
  const { resources, collections, loading, error } = useCommunityResources();
  const [collection, setCollection] = useState<ResourceCollection | 'All'>('All');
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set(['cr-deid']));

  const toggleSaved = (id: string) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filtered = resources.filter(
    (r) => collection === 'All' || r.collection === collection
  );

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
          <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-cyan-500 via-sky-500 to-blue-500 text-white flex items-center justify-center shadow-sm">
            <FolderOpen className="h-4 w-4" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            Community Resources
          </span>
        </div>
        <h2 className="text-xl sm:text-2xl font-black tracking-tight text-neutral-900 dark:text-white">
          The shared drawer of the profession
        </h2>
        <p className="mt-1.5 text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed max-w-2xl">
          Checklists, consent packs, handouts and templates the community maintains together — free to use,
          versioned by curators and reviewed against the moderation standard.
        </p>
      </div>

      {/* Collections */}
      <div className="grid gap-3 sm:grid-cols-3">
        {collections.map((col: ResourceCollectionCard) => {
          const count = resources.filter((r) => r.collection === col.id).length;
          return (
            <button
              key={col.id}
              onClick={() => setCollection(collection === col.id ? 'All' : col.id)}
              className={`text-left rounded-3xl border p-4 transition-all cursor-pointer group ${
                collection === col.id
                  ? 'border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20 shadow-sm'
                  : 'border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] hover:border-neutral-300 dark:hover:border-neutral-700'
              }`}
            >
              <div className={`h-9 w-9 rounded-xl bg-gradient-to-tr ${col.gradient} text-white flex items-center justify-center shadow-sm mb-2.5`}>
                <col.icon className="h-4 w-4" />
              </div>
              <p className="text-xs font-black text-neutral-900 dark:text-white flex items-center gap-1.5">
                {col.id}
                <ArrowRight className="h-3 w-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
              </p>
              <p className="mt-0.5 text-[10px] leading-relaxed text-neutral-500 dark:text-neutral-400">{col.blurb}</p>
              <p className="mt-1.5 text-[9px] font-black uppercase tracking-wider text-neutral-400">{count} items</p>
            </button>
          );
        })}
      </div>

      {/* List */}
      <div className="rounded-3xl border border-neutral-200/70 dark:border-neutral-800 bg-white dark:bg-[#14141e] overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-neutral-100 dark:border-neutral-800/60 flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
            {collection === 'All' ? 'All resources' : collection}
            <span className="ml-2 text-neutral-300 dark:text-neutral-600">{filtered.length}</span>
          </p>
          {collection !== 'All' && (
            <button
              onClick={() => setCollection('All')}
              className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Clear filter
            </button>
          )}
        </div>

        <ul className="divide-y divide-neutral-100 dark:divide-neutral-800/60">
          {filtered.map((res) => {
            const saved = savedIds.has(res.id);
            const Icon = FORMAT_ICON[res.format] ?? FileIcon;
            return (
              <li
                key={res.id}
                className="px-4 sm:px-5 py-4 hover:bg-neutral-50/70 dark:hover:bg-neutral-800/30 transition-colors"
              >
                <div className="flex items-start gap-3.5">
                  <div className="h-10 w-10 shrink-0 rounded-xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-500 dark:text-neutral-400">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-xs font-black text-neutral-900 dark:text-white">{res.title}</h4>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider border ${KIND_STYLES[res.kind]}`}>
                        {res.kind}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400">
                        {res.format}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                      {res.description}
                    </p>
                    <p className="mt-1.5 text-[9px] font-semibold text-neutral-400">
                      Curated by {res.curator} · Updated {res.updatedAt} · {res.size} ·{' '}
                      {res.downloads.toLocaleString()} downloads
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => toggleSaved(res.id)}
                      title={saved ? 'Saved to your shelf' : 'Save for later'}
                      className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                        saved
                          ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                          : 'text-neutral-300 hover:text-neutral-500 hover:bg-neutral-100 dark:text-neutral-600 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {saved ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                    </button>
                    <button
                      className="h-8 px-3 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-[10px] font-bold flex items-center gap-1.5 hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors cursor-pointer"
                      title="Download resource"
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};

export { ResourcesView };
