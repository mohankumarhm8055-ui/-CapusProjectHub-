import React, { useState, useRef, useEffect } from 'react'
import {
  Send,
  Mic,
  MicOff,
  Headphones,
  X,
  AlertCircle,
  Globe,
  Square,
} from 'lucide-react'
import { voiceService } from '../../services/voiceService'
import type { SpokenLanguage } from '../../types/aiMentor'

const MAX_MESSAGE_CHARS = 4000

interface MessageComposerProps {
  onSendMessage: (text: string) => Promise<boolean> | boolean | void
  isGenerating: boolean
  onStopGeneration?: () => void
  onOpenVoiceMode: () => void
  variant?: 'welcome' | 'docked'
  activeProjectTitle?: string | null
  disabled?: boolean
}

export const MessageComposer: React.FC<MessageComposerProps> = ({
  onSendMessage,
  isGenerating,
  onStopGeneration,
  onOpenVoiceMode,
  variant = 'docked',
  activeProjectTitle,
  disabled = false,
}) => {
  const [text, setText] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isListeningMic, setIsListeningMic] = useState(false)
  const [micAudioLevel, setMicAudioLevel] = useState(0)
  const [micLanguage, setMicLanguage] = useState<SpokenLanguage>('auto')
  const [micError, setMicError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const baseTextRef = useRef<string>('')

  const trimmedLength = text.trim().length
  const overLimit = trimmedLength > MAX_MESSAGE_CHARS
  const nearLimit = text.length >= 3200
  const canSend = trimmedLength > 0 && !overLimit && !isGenerating && !isSubmitting && !disabled

  // Auto-resize textarea height cleanly as content expands
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      const maxHeight = variant === 'welcome' ? 180 : 160
      textareaRef.current.style.height = `${Math.min(
        textareaRef.current.scrollHeight,
        maxHeight
      )}px`
    }
  }, [text, variant])

  // Stop microphone on unmount
  useEffect(() => {
    return () => {
      voiceService.stopListening()
    }
  }, [])

  const handleSend = async () => {
    if (!canSend) return
    if (isListeningMic) {
      voiceService.stopListening()
      setIsListeningMic(false)
    }

    const payloadText = text.trim()
    setIsSubmitting(true)
    try {
      const outcome = await onSendMessage(payloadText)
      // Preserve draft automatically if send returned explicit false (auth/validation/network error)
      if (outcome !== false) {
        setText('')
        setMicError(null)
        baseTextRef.current = ''
        if (textareaRef.current) {
          textareaRef.current.style.height = 'auto'
        }
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSend()
    }
  }

  // Real Speech-to-Text Toggle
  const handleToggleMic = () => {
    setMicError(null)

    if (isListeningMic) {
      voiceService.stopListening()
      setIsListeningMic(false)
      setMicAudioLevel(0)
      return
    }

    baseTextRef.current = text.trim() ? text.trim() + ' ' : ''

    const started = voiceService.startListening({
      language: micLanguage,
      onResult: (transcript) => {
        setText(baseTextRef.current + transcript)
      },
      onError: (errMsg) => {
        setMicError(errMsg)
        setIsListeningMic(false)
        setMicAudioLevel(0)
      },
      onAudioLevel: (level) => {
        setMicAudioLevel(level)
      },
    })

    if (started) {
      setIsListeningMic(true)
    }
  }

  const wrapperClass =
    variant === 'welcome'
      ? 'w-full'
      : 'border-t border-slate-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8 py-3.5 max-w-4xl mx-auto w-full'

  return (
    <div className={wrapperClass}>
      {/* Microphone Error Alert */}
      {micError && (
        <div
          role="alert"
          className="mb-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 text-xs flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{micError}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss microphone alert"
            onClick={() => setMicError(null)}
            className="text-amber-600 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-200 p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Live Recording Banner */}
      {isListeningMic && (
        <div className="mb-2 px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-600" />
            </span>
            <span className="font-semibold truncate">Listening...</span>
            <span className="hidden sm:inline text-[11px] text-rose-600/80 dark:text-rose-300/80 truncate">
              Transcript is editable before sending
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-0.5 h-3" aria-hidden="true">
              {[40, 70, 100, 60, 80].map((h, i) => (
                <div
                  key={i}
                  className="w-1 bg-rose-500 rounded-full transition-all duration-75"
                  style={{
                    height: `${Math.max(4, Math.min(14, (micAudioLevel / 100) * h))}px`,
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={handleToggleMic}
              className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
            >
              Stop Mic
            </button>
          </div>
        </div>
      )}

      {/* Main Composer Box */}
      <div
        className={`relative flex flex-col rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 focus-within:border-[#6658FF] focus-within:ring-2 focus-within:ring-[#6658FF]/15 transition-all ${
          variant === 'welcome' ? 'shadow-sm' : ''
        }`}
      >
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          aria-label="Message AI Project Mentor"
          placeholder={
            isListeningMic
              ? 'Listening to speech... speak your question cleanly.'
              : activeProjectTitle
              ? `Ask about ${activeProjectTitle}, debug an issue, or plan next milestones...`
              : 'Ask AI Mentor about project architecture, code debugging, milestones, or reviews...'
          }
          rows={variant === 'welcome' ? 2 : 1}
          disabled={disabled}
          className="w-full px-4 pt-3.5 pb-2 text-xs sm:text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 resize-none focus:outline-none bg-transparent leading-relaxed"
        />

        {/* Bottom Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5 pt-1">
          {/* Left tools: Speech Mic, Language, Voice Mode */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              aria-label={isListeningMic ? 'Stop speech recording' : 'Start speech to text microphone'}
              onClick={handleToggleMic}
              className={`p-2 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF] ${
                isListeningMic
                  ? 'text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 ring-1 ring-rose-400'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-[#6658FF] dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
              title={isListeningMic ? 'Stop recording speech' : 'Speak your question (Speech-to-Text)'}
            >
              {isListeningMic ? (
                <Mic className="w-4 h-4 text-rose-600 dark:text-rose-400 animate-pulse" />
              ) : (
                <MicOff className="w-4 h-4" />
              )}
            </button>

            {/* Speech Language Selector */}
            <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-zinc-950 rounded-lg p-0.5 text-[11px] border border-slate-200 dark:border-zinc-800">
              <Globe className="w-3 h-3 text-slate-400 dark:text-zinc-500 mx-1" aria-hidden="true" />
              {(['auto', 'en', 'kn', 'hi'] as SpokenLanguage[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => {
                    setMicLanguage(lang)
                    if (isListeningMic) {
                      voiceService.stopListening()
                      setIsListeningMic(false)
                    }
                  }}
                  className={`px-1.5 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                    micLanguage === lang
                      ? 'bg-white dark:bg-zinc-800 text-[#6658FF] dark:text-indigo-300 shadow-2xs'
                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                  }`}
                  title={`Speech language: ${
                    lang === 'auto' ? 'Auto' : lang === 'en' ? 'English' : lang === 'kn' ? 'Kannada' : 'Hindi'
                  }`}
                >
                  {lang === 'auto' ? 'Auto' : lang === 'en' ? 'EN' : lang === 'kn' ? 'ಕನ್ನಡ' : 'हिंदी'}
                </button>
              ))}
            </div>

            {/* Voice Mode Launch */}
            <button
              type="button"
              aria-label="Open Voice Mode"
              onClick={onOpenVoiceMode}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#6658FF] dark:text-indigo-300 bg-[#6658FF]/10 hover:bg-[#6658FF]/15 border border-[#6658FF]/20 dark:border-indigo-500/30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]"
              title="Open Voice Mode"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Voice Mode</span>
            </button>
          </div>

          {/* Right tools: Counter, Shortcut hint, Send / Stop */}
          <div className="flex items-center gap-2 ml-auto">
            {nearLimit && (
              <span
                className={`text-[11px] font-mono ${
                  overLimit ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                {text.length}/{MAX_MESSAGE_CHARS}
              </span>
            )}
            <span className="hidden md:inline text-[11px] text-slate-400 dark:text-zinc-500">
              Enter to send · Shift+Enter for newline
            </span>

            {isGenerating && onStopGeneration ? (
              <button
                type="button"
                aria-label="Stop generating response"
                onClick={onStopGeneration}
                className="flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold text-xs text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-950 border border-rose-200 dark:border-rose-800/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                aria-label="Send message to AI Mentor"
                onClick={() => void handleSend()}
                disabled={!canSend}
                className={`flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold text-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF] ${
                  !canSend
                    ? 'bg-slate-200 dark:bg-zinc-800 text-slate-500 dark:text-zinc-500 cursor-not-allowed'
                    : 'bg-[#6658FF] hover:bg-[#5546ef] text-white cursor-pointer'
                }`}
              >
                <span>{isSubmitting ? 'Sending...' : 'Send'}</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Honest Disclaimer */}
      <div className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 text-center">
        <AlertCircle className="w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0" aria-hidden="true" />
        <span>
          AI guidance can make mistakes. Verify technical citations and project decisions with your faculty guide.
        </span>
      </div>
    </div>
  )
}

export default MessageComposer
