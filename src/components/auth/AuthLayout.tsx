import React from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import BrandLogo from '../BrandLogo'
import { ThemeSwitcher } from '../ui/ThemeSwitcher'
import { ArrowLeft, ShieldCheck, Sparkles } from 'lucide-react'

interface AuthLayoutProps {
  children: React.ReactNode
  title: string
  subtitle: string
  badgeText?: string
  footerPrompt: {
    text: string
    linkText: string
    linkHref: string
  }
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  children,
  title,
  subtitle,
  badgeText = 'Academic Platform',
  footerPrompt,
}) => {
  return (
    <div className="min-h-screen bg-[var(--cph-canvas)] text-[var(--cph-text)] antialiased flex flex-col justify-between selection:bg-[#6658FF]/20 selection:text-[#6658FF] relative overflow-x-hidden">
      {/* Subtle architectural top radial wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-indigo-500/[0.06] via-transparent to-transparent dark:from-indigo-500/[0.08]"
      />

      {/* Top Header / Return Bar */}
      <header className="relative z-20 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex items-center justify-between gap-3">
        <Link to="/" className="cursor-pointer rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/40">
          <BrandLogo />
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeSwitcher compact />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white transition-colors px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back to Home</span>
            <span className="sm:hidden">Home</span>
          </Link>
        </div>
      </header>

      {/* Main Authentication Card Area */}
      <main className="relative z-20 w-full max-w-lg mx-auto px-4 sm:px-6 py-4 sm:py-8 my-auto">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="cph-card rounded-2xl p-6 sm:p-8 text-center relative overflow-hidden"
        >
          {/* Top Pill Badge */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/30 text-[#5B4DF5] dark:text-indigo-300 text-[11px] font-semibold mb-4">
            <Sparkles className="w-3 h-3" />
            <span>{badgeText}</span>
          </div>

          {/* Heading */}
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-50">
            {title}
          </h1>

          {/* Subtitle */}
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed max-w-md mx-auto">
            {subtitle}
          </p>

          {/* Form Content */}
          <div className="mt-6 text-left">{children}</div>

          {/* Footer Navigation Link */}
          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-zinc-800 text-center text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
            <span>{footerPrompt.text} </span>
            <Link
              to={footerPrompt.linkHref}
              className="font-semibold text-[#5B4DF5] dark:text-[#9D95FF] hover:underline transition-colors"
            >
              {footerPrompt.linkText}
            </Link>
          </div>
        </motion.div>

        {/* Security / Privacy Trust Pill */}
        <div className="mt-5 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
          <ShieldCheck className="w-4 h-4 text-[#6658FF] dark:text-[#8E83FF]" />
          <span>Encrypted Academic Workspace · CampusProjectHub</span>
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-20 w-full py-4 text-center text-xs text-slate-500 dark:text-zinc-500">
        <p>&copy; 2026 CampusProjectHub. All rights reserved.</p>
      </footer>
    </div>
  )
}

export default AuthLayout
