import React, { useRef } from 'react'
import { Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import BackgroundMarquee from '../components/BackgroundMarquee'
import InteractiveStickerField from '../components/InteractiveStickerField'
import { Sparkles, ArrowDown, Compass, ArrowRight } from 'lucide-react'

interface HeroSectionProps {
  onSignInClick?: () => void
  onSignUpClick?: () => void
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onSignInClick,
  onSignUpClick,
}) => {
  const containerRef = useRef<HTMLDivElement>(null)

  // Smooth scroll down to next section
  const scrollToNext = () => {
    const nextSection = document.getElementById('why-choose')
    if (nextSection) {
      nextSection.scrollIntoView({ behavior: 'smooth' })
    }
  }

  return (
    <section
      ref={containerRef}
      className="relative w-full bg-[#F8FAFC] md:bg-[#DFE6EF] dark:bg-[#0B0D17] md:min-h-[680px] md:h-screen md:max-h-[1080px] overflow-x-clip flex flex-col md:justify-between border-b border-slate-200/70 md:border-b-0 dark:border-white/[0.06] selection:bg-[#6658FF]/20 cursor-default"
    >
      {/* Background decorative layers isolated inside clip wrapper so header dropdowns & drawer are never clipped */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {/* Subtle dot-grid texture (~4-6% opacity on mobile, masked behind focal area) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none opacity-[0.35] md:opacity-45 dark:opacity-[0.55] md:dark:opacity-100"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(99, 102, 241, 0.13) 1px, transparent 0)',
            backgroundSize: '26px 26px',
            maskImage:
              'radial-gradient(ellipse 85% 70% at 45% 32%, black 15%, transparent 78%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 85% 70% at 45% 32%, black 15%, transparent 78%)',
          }}
        />

        {/* Mobile light-mode soft lavender/indigo ambient glow near upper hero */}
        <div
          aria-hidden="true"
          className="md:hidden dark:hidden absolute -top-20 left-1/2 -translate-x-1/2 w-[420px] h-[340px] rounded-full blur-3xl pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(129, 140, 248, 0.18) 0%, rgba(199, 210, 254, 0.14) 45%, rgba(248, 250, 252, 0) 75%)',
          }}
        />

        {/* Subtle radial purple/indigo glow behind the upper hero / main heading in dark mode */}
        <div
          aria-hidden="true"
          className="hidden dark:block absolute -top-24 -left-16 md:-top-28 md:-left-8 w-[440px] md:w-[900px] h-[380px] md:h-[720px] rounded-full blur-3xl pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(99, 102, 241, 0.16) 0%, rgba(147, 51, 234, 0.07) 42%, rgba(11, 13, 23, 0) 72%)',
          }}
        />

        {/* Desktop-only animated watermark typography & interactive cursor sticker trail (hidden below 768px) */}
        <BackgroundMarquee />

        <div className="hidden md:block">
          <InteractiveStickerField containerRef={containerRef} />
        </div>
      </div>

      {/* 3. Top Navigation Bar */}
      <Navbar
        transparent={true}
        onSignInClick={onSignInClick}
        onSignUpClick={onSignUpClick}
      />

      {/* 4. Hero Main Content Area */}
      <div className="relative z-20 w-full max-w-7xl mx-auto pt-10 pb-12 px-5 md:py-12 md:px-8 lg:px-14 md:my-auto flex flex-col justify-center pointer-events-auto">
        {/* Hero Left Editorial Headline Block */}
        <div className="max-w-4xl lg:max-w-5xl">
          {/* Subtle single-line status tag */}
          <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 min-[360px]:px-3 py-1 mb-5 md:mb-6 rounded-full bg-white/85 dark:bg-white/[0.06] backdrop-blur-md border border-slate-200 md:border-slate-300/70 dark:border-white/[0.12] shadow-2xs dark:shadow-none text-[10.5px] min-[360px]:text-xs font-medium text-[#4F46E5] md:text-slate-700 dark:text-indigo-200 whitespace-nowrap max-w-full">
            <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#6658FF] dark:bg-indigo-400 animate-pulse motion-reduce:animate-none shrink-0" />
            <span>AI-Powered Academic Project Hub</span>
            <span className="text-slate-300 dark:text-slate-500">|</span>
            <span className="text-[#4F46E5] md:text-[#6658FF] dark:text-indigo-300 font-medium inline-flex items-center gap-1 shrink-0">
              <Sparkles className="w-3 h-3 shrink-0" /> 2026 Ready
            </span>
          </div>

          {/* Main editorial serif heading */}
          <h1 className="font-serif font-bold md:font-black tracking-tight leading-[1.15] md:leading-[0.94] text-[#0F172A] md:text-[#0B192C] dark:text-[#FFFFFF]">
            <span className="block text-[2rem] min-[360px]:text-[2.25rem] md:text-7xl lg:text-[84px] md:drop-shadow-xs dark:drop-shadow-none">
              Manage Projects
            </span>
            <span className="block text-[2rem] min-[360px]:text-[2.25rem] md:text-7xl lg:text-[84px] md:drop-shadow-xs dark:drop-shadow-none">
              Build Together
            </span>
            <span className="block text-[2rem] min-[360px]:text-[2.25rem] md:text-7xl lg:text-[84px]">
              <span className="bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] bg-clip-text text-transparent md:bg-none md:text-[#6658FF] dark:bg-gradient-to-r dark:from-[#A855F7] dark:to-[#6366F1] dark:bg-clip-text dark:text-transparent md:dark:from-[#9333EA] md:dark:via-[#6366F1] md:dark:to-[#818CF8]">
                Learn Smarter
              </span>{' '}
              <span className="font-mono text-[1.625rem] min-[360px]:text-[1.75rem] md:text-5xl lg:text-6xl font-bold align-baseline text-[#4F46E5] md:text-[#6658FF] dark:text-[#818CF8]">
                &lt;&gt;
              </span>
            </span>
          </h1>

          {/* Supporting text */}
          <p className="mt-4 md:mt-8 text-base md:text-[17px] font-normal md:font-semibold text-[#475569] md:text-slate-700 dark:text-[#94A3B8] max-w-md md:max-w-xl leading-relaxed">
            Plan academic projects, collaborate with your team and learn smarter with AI-powered guidance.
          </p>

          {/* Primary & Secondary Action Buttons */}
          <div className="w-full md:w-auto flex flex-col md:flex-row md:flex-wrap items-stretch md:items-center gap-3 md:gap-4 mt-8">
            <Link
              to="/explore-projects"
              aria-label="Explore verified academic projects"
              className="w-full md:w-auto h-12 md:h-auto justify-center inline-flex items-center gap-2 px-6 md:px-7 md:py-3.5 rounded-xl md:rounded-full font-semibold md:font-bold text-sm text-white shadow-[0_10px_24px_-6px_rgba(99,102,241,0.45)] hover:shadow-[0_14px_30px_-6px_rgba(99,102,241,0.6)] bg-gradient-to-r from-[#6D28D9] via-[#5B4DF5] to-[#4F46E5] md:from-[#2563EB] md:via-[#4F46E5] md:to-[#7C3AED] hover:brightness-105 active:scale-[0.99] transition-all motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/60"
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span>Explore Projects</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </Link>

            <button
              type="button"
              onClick={scrollToNext}
              aria-label="Scroll to Platform Overview"
              className="w-full md:w-auto h-12 md:h-auto justify-center inline-flex items-center gap-2 px-5 md:px-6 md:py-3.5 rounded-xl md:rounded-full font-semibold text-sm text-slate-800 dark:text-white bg-white dark:bg-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/[0.11] border border-slate-200 dark:border-white/15 backdrop-blur-sm shadow-2xs hover:shadow-md active:scale-[0.99] transition-all motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/50"
            >
              <span>Platform Overview</span>
              <ArrowDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300 shrink-0" />
            </button>
          </div>
        </div>
      </div>

      {/* 5. Desktop/Tablet Bottom Bar / Scroll Cue */}
      <div className="hidden md:flex relative z-20 w-full px-8 lg:px-14 pb-5 items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500/70 dark:bg-indigo-400/70"></span>
          <span className="tracking-wide">CAMPUSPROJECTHUB.ORG</span>
        </div>

        <button
          type="button"
          onClick={scrollToNext}
          className="group inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/70 dark:bg-white/[0.05] border border-slate-300/60 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:text-[#6658FF] dark:hover:text-indigo-300 backdrop-blur-xs transition-colors cursor-pointer"
        >
          <span>Explore platform</span>
          <ArrowDown className="w-3.5 h-3.5 transition-transform group-hover:translate-y-0.5" />
        </button>
      </div>
    </section>
  )
}

export default HeroSection
