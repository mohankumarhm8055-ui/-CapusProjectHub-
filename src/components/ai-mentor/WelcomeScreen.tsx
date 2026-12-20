import React from 'react'
import {
  Compass,
  Sparkles,
  CheckSquare,
  BookOpen,
  ShieldAlert,
  Code2,
  Activity,
  ArrowRight,
  Layers,
  GraduationCap,
} from 'lucide-react'
import type { SuggestionCard } from '../../types/aiMentor'
import { DEFAULT_SUGGESTION_CARDS } from '../../services/aiMentorService'
import { MessageComposer } from './MessageComposer'

interface WelcomeScreenProps {
  userName?: string
  activeProjectTitle?: string | null
  hasLinkedProject?: boolean
  recentConversations?: Array<{ id: string; title: string }>
  onResumeConversation?: (id: string) => void
  onOpenContextPanel?: () => void
  onSelectSuggestion: (prompt: string, title: string) => void
  onSendMessage: (text: string) => Promise<boolean> | boolean | void
  isGenerating: boolean
  onStopGeneration: () => void
  onOpenVoiceMode: () => void
}

const getCardIcon = (name: SuggestionCard['iconName']) => {
  switch (name) {
    case 'Compass':
      return <Compass className="w-4 h-4 text-[#6658FF] dark:text-indigo-400" />
    case 'BookOpen':
      return <BookOpen className="w-4 h-4 text-sky-600 dark:text-sky-400" />
    case 'Activity':
      return <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
    case 'ShieldAlert':
      return <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
    case 'ArrowRight':
      return <ArrowRight className="w-4 h-4 text-violet-600 dark:text-violet-400" />
    case 'Code2':
      return <Code2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
    case 'CheckSquare':
      return <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
    default:
      return <Sparkles className="w-4 h-4 text-[#6658FF] dark:text-indigo-400" />
  }
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  userName,
  activeProjectTitle,
  hasLinkedProject = false,
  recentConversations = [],
  onResumeConversation,
  onOpenContextPanel,
  onSelectSuggestion,
  onSendMessage,
  isGenerating,
  onStopGeneration,
  onOpenVoiceMode,
}) => {
  const firstName = userName?.trim().split(/\s+/)[0]

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      <div className="max-w-3xl mx-auto w-full flex flex-col items-center">
        {/* Identity & Active Project Status Pill */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-800">
            <GraduationCap className="w-3.5 h-3.5 text-[#6658FF] dark:text-indigo-400" />
            <span>CampusProjectHub AI Workspace</span>
          </span>

          {onOpenContextPanel && (
            <button
              type="button"
              onClick={onOpenContextPanel}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-white dark:bg-zinc-950 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-800 hover:border-[#6658FF]/50 transition-colors cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-[#6658FF] dark:text-indigo-400" />
              <span className="max-w-[220px] truncate">
                {hasLinkedProject && activeProjectTitle
                  ? `Project: ${activeProjectTitle}`
                  : 'Link Project Context'}
              </span>
            </button>
          )}
        </div>

        {/* Personalized Minimal Heading */}
        <div className="text-center max-w-2xl mb-6 sm:mb-8">
          <h1 className="text-2xl sm:text-4xl font-semibold text-slate-900 dark:text-zinc-100 tracking-tight leading-tight">
            {firstName ? `Ready to build, ${firstName}?` : 'Build with clarity today'}
          </h1>
          <p className="mt-2.5 text-sm sm:text-[15px] text-slate-600 dark:text-zinc-400 leading-relaxed">
            Plan milestones, evaluate software architecture, review workspace progress, or debug engineering blockers grounded in your actual project.
          </p>
        </div>

        {/* Integrated Primary Composer */}
        <div className="w-full mb-7 sm:mb-8">
          <MessageComposer
            variant="welcome"
            onSendMessage={onSendMessage}
            isGenerating={isGenerating}
            onStopGeneration={onStopGeneration}
            onOpenVoiceMode={onOpenVoiceMode}
            activeProjectTitle={activeProjectTitle}
          />
          {onResumeConversation && recentConversations.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
              <span className="text-slate-400 dark:text-zinc-500 mr-1">Resume saved:</span>
              {recentConversations.slice(0, 3).map((rc) => (
                <button
                  key={rc.id}
                  type="button"
                  onClick={() => onResumeConversation(rc.id)}
                  className="max-w-[200px] truncate px-2.5 py-1 rounded-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:border-[#6658FF]/60 text-slate-600 dark:text-zinc-300 transition-colors cursor-pointer"
                >
                  {rc.title}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 6 Focused Starter Prompts */}
        <div className="w-full">
          <div className="flex items-center justify-between mb-2.5 px-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Suggested Starting Prompts
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 w-full">
            {DEFAULT_SUGGESTION_CARDS.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectSuggestion(card.prompt, card.title)}
                className="group text-left p-3.5 rounded-xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 hover:border-[#6658FF]/60 dark:hover:border-indigo-500/60 hover:bg-slate-50/70 dark:hover:bg-zinc-900/70 transition-all cursor-pointer flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="w-8 h-8 rounded-lg bg-slate-50 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 flex items-center justify-center shrink-0">
                    {getCardIcon(card.iconName)}
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-zinc-100 group-hover:text-[#6658FF] dark:group-hover:text-indigo-400 transition-colors leading-snug">
                    {card.title}
                  </h3>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed line-clamp-2">
                    {card.description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default WelcomeScreen
