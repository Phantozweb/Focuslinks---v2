import React from 'react';
import {
  ArrowRight,
  Compass,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  MessageSquare,
  ThumbsUp,
  Layers,
  Eye,
  Users,
  Activity,
  Award,
  Vote,
  ZoomIn,
  Share2,
  Bookmark,
  Stethoscope,
  Globe2,
  ChevronRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ECOSYSTEM_ROLES } from '../../data/ecosystem';
import { HeroLaunchBanner } from './HeroLaunchBanner';

interface HeroSectionProps {
  onEnterApp: (destination?: 'feed' | 'gallery' | 'groups' | 'doctors') => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ onEnterApp }) => {
  return (
    <section className="relative overflow-hidden pt-8 pb-16 sm:pt-14 sm:pb-24 lg:pt-16 lg:pb-28">
      {/* Dynamic Background Mesh & Drift Animations */}
      <div className="absolute inset-0 pointer-events-none -z-10 overflow-hidden">
        {/* Primary Ambient Glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[750px] h-[450px] bg-gradient-to-b from-blue-600/15 via-indigo-600/10 to-transparent rounded-full blur-3xl" />
        {/* Right Accent Glow (Drifting) */}
        <div className="absolute top-1/4 right-[-10%] w-[500px] h-[500px] bg-sky-500/12 dark:bg-sky-600/15 rounded-full blur-3xl animate-drift-slow" />
        {/* Left Accent Glow (Drifting Reverse) */}
        <div className="absolute bottom-10 left-[-5%] w-[450px] h-[450px] bg-indigo-500/10 dark:bg-indigo-600/15 rounded-full blur-3xl animate-drift-slow-reverse" />

        {/* Subtle Decorative Grid Matrix */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)]" />
      </div>

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-12">
        {/* Desktop Two-Column Layout (Left & Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          
          {/* ═══════════════════════════════════════════════
              LEFT COLUMN: High-Impact Typography & Conversion
              ═══════════════════════════════════════════════ */}
          <div className="lg:col-span-6 space-y-6 sm:space-y-8 text-left">
            
            {/* Standout White/Dark Backdrop Card Badge with Top Glow and Thin Glowing Border */}
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="inline-flex items-center gap-3 px-4.5 py-2.5 rounded-2xl bg-white/95 dark:bg-[#13131c]/95 border-2 border-neutral-200/70 dark:border-neutral-800 thin-glow-border shadow-xl shadow-neutral-900/5 dark:shadow-black/60 backdrop-blur-md relative"
            >
              {/* Subtle top brand light indicator */}
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1/3 h-[2px] bg-gradient-to-r from-transparent via-blue-500 to-transparent" />
              
              <div className="flex items-center justify-center h-6.5 w-6.5 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm shadow-blue-500/20">
                <Globe2 className="h-3.5 w-3.5" />
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs sm:text-sm font-extrabold text-neutral-900 dark:text-white tracking-tight">
                  One Network for the Entire Eye Care Ecosystem
                </span>
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500" />
                </span>
              </div>
            </motion.div>

            {/* Main Headline with Glossy Shine Gradient Sweep */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1 }}
              className="space-y-3.5"
            >
              <h1 className="text-display-lg xl:text-display-xl font-black tracking-tight text-neutral-900 dark:text-white leading-[1.12]">
                Where Eye Care{' '}
                <span className="glossy-shine-text-light dark:glossy-shine-text-dark font-black">
                  Connects
                </span>
              </h1>
              <p className="text-base sm:text-lg text-neutral-600 dark:text-neutral-300 leading-relaxed font-normal">
                Connect chairside with eye care professionals worldwide — across ophthalmology, optometry, opticianry, research & academia. Share de-identified scans, obtain peer case consults, join specialty Circles, and form an international network.
              </p>
            </motion.div>

            {/* Ecosystem Role Strip — quiet professional trust badges, full titles */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.12 }}
              className="flex flex-wrap items-center gap-1.5"
              aria-label="Open to all 12 eye care professional roles"
            >
              {ECOSYSTEM_ROLES.map((role) => (
                <span
                  key={role.id}
                  title={role.tagline}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-neutral-200/70 dark:border-neutral-800 bg-white/70 dark:bg-neutral-900/40 text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 shadow-3xs whitespace-nowrap cursor-default transition-all duration-200 hover:scale-105 hover:text-blue-600 dark:hover:text-blue-300"
                >
                  <role.icon className="h-3 w-3 text-blue-500/80" aria-hidden="true" />
                  <span>{role.label}</span>
                </span>
              ))}
            </motion.div>

            {/* Dynamic Infinite-Looping Sliding Marquee Ticker */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.15 }}
              className="w-full overflow-hidden py-1"
            >
              <div className="flex items-center gap-2 text-xs font-extrabold text-neutral-500 dark:text-neutral-400 mb-2.5 px-1 uppercase tracking-wider">
                <Sparkles className="h-3.5 w-3.5 text-blue-500 animate-pulse shrink-0" />
                <span>Clinical Focus Areas:</span>
              </div>
              
              <div className="relative w-full overflow-hidden bg-neutral-100/40 dark:bg-neutral-900/40 border border-neutral-200/50 dark:border-neutral-800/80 rounded-2xl py-3 px-3">
                {/* Fade overlays for soft edges */}
                <div className="absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-neutral-50 dark:from-[#0c0c10] to-transparent z-10 pointer-events-none" />
                <div className="absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-neutral-50 dark:from-[#0c0c10] to-transparent z-10 pointer-events-none" />
                
                <div className="animate-ticker flex gap-3 select-none">
                  {[
                    '#ScleralVault', '#MyopiaControl', '#AnteriorOCT', '#GlaucomaRx', '#CornealEctasia',
                    '#Orthokeratology', '#DiabeticRetinopathy', '#DryEyeProtocol', '#MacularDegeneration',
                    '#ScleralVault', '#MyopiaControl', '#AnteriorOCT', '#GlaucomaRx', '#CornealEctasia',
                    '#Orthokeratology', '#DiabeticRetinopathy', '#DryEyeProtocol', '#MacularDegeneration'
                  ].map((tag, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-200/90 dark:border-neutral-700/80 shadow-3xs hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </motion.div>

            {/* Primary & Secondary Conversion Buttons */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.2 }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-2"
            >
              <button
                onClick={() => onEnterApp('feed')}
                className="group relative px-7 py-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-lg shadow-blue-600/30 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer overflow-hidden"
              >
                <div className="absolute inset-0 w-1/2 h-full bg-white/20 skew-x-12 -translate-x-full group-hover:translate-x-[300%] transition-transform duration-1000" />
                <span>Enter FocusLinks</span>
                <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                onClick={() => onEnterApp('gallery')}
                className="px-6 py-4 rounded-2xl bg-white dark:bg-[#181820] hover:bg-neutral-50 dark:hover:bg-[#20202a] text-neutral-800 dark:text-neutral-200 font-bold text-sm sm:text-base flex items-center justify-center gap-2 border border-neutral-200 dark:border-neutral-700 shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <Compass className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>Browse Clinical Cases</span>
              </button>
            </motion.div>

            {/* Key Trust Highlights */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.25 }}
              className="grid grid-cols-3 gap-3 pt-4 border-t border-neutral-200/70 dark:border-neutral-800/80 text-left"
            >
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-bold text-xs sm:text-sm">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Verified</span>
                </div>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Eye Care Network
                </span>
              </div>

              <div className="flex flex-col">
                <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold text-xs sm:text-sm">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>De-Identified</span>
                </div>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Safe Clinical Imaging
                </span>
              </div>

              <div className="flex flex-col">
                <div className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 font-bold text-xs sm:text-sm">
                  <Activity className="h-4 w-4 shrink-0" />
                  <span>24/7 Peer</span>
                </div>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Case Consults
                </span>
              </div>
            </motion.div>
          </div>

          {/* ═══════════════════════════════════════════════
              RIGHT COLUMN: Polished Clinical App Interface
              ═══════════════════════════════════════════════ */}
          <div className="lg:col-span-6 relative">


            {/* THE one animated hero banner — coded frames (brag storyboard), theme-adaptive */}
            <HeroLaunchBanner onEnterApp={onEnterApp} />

          </div>
        </div>
      </div>
    </section>
  );
};
