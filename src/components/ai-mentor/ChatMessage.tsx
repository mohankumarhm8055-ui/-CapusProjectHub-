import React, { useState, useEffect } from 'react'
import {
  Sparkles,
  User,
  Copy,
  Check,
  ThumbsUp,
  ThumbsDown,
  CornerDownRight,
  Code2,
  AlertTriangle,
  RotateCcw,
  Play,
  Pause,
  Volume2,
  Square,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import type { ChatMessage as ChatMessageType, AudioPlaybackSpeed } from '../../types/aiMentor'
import { voiceService } from '../../services/voiceService'

export type FeedbackCategory =
  | 'HELPFUL_RESPONSE'
  | 'INCORRECT_INFORMATION'
  | 'IRRELEVANT_RESPONSE'
  | 'CONFUSING_EXPLANATION'
  | 'MISSING_PROJECT_INFO'

export interface MessageFeedbackPayload {
  rating: 'helpful' | 'needs_improvement'
  category: FeedbackCategory
  comment?: string
}

export interface StoredFeedbackState {
  rating: 'helpful' | 'needs_improvement'
  category: FeedbackCategory
  comment?: string
}

interface ChatMessageProps {
  message: ChatMessageType
  onSelectFollowUp?: (prompt: string) => void
  onRetry?: (message: ChatMessageType) => void
  onRegenerate?: (message: ChatMessageType) => void
  isStreaming?: boolean
  isOfflineDemo?: boolean
  savedFeedback?: StoredFeedbackState
  onSubmitFeedback?: (messageId: string, payload: MessageFeedbackPayload) => Promise<void> | void
}

// Simple custom markdown renderer tailored for clean academic responses
const renderMarkdownContent = (content: string) => {
  const lines = content.split('\n')
  const elements: React.ReactNode[] = []
  let inCodeBlock = false
  let codeBlockLang = ''
  let codeBlockLines: string[] = []
  let tableRows: string[][] = []
  let inTable = false

  const flushTable = (keyPrefix: string) => {
    if (tableRows.length === 0) return null
    const header = tableRows[0]
    const body = tableRows.slice(1).filter((row) => !row.every((cell) => cell.includes('---')))

    const tableNode = (
      <div
        key={`${keyPrefix}-table`}
        className="my-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-zinc-800"
      >
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-slate-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 font-semibold border-b border-slate-200 dark:border-zinc-800">
            <tr>
              {header.map((cell, cIdx) => (
                <th key={cIdx} className="px-3.5 py-2">
                  {renderInlineFormatting(cell.trim())}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-slate-700 dark:text-zinc-300 bg-white dark:bg-zinc-950">
            {body.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/50 transition-colors">
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-3.5 py-2">
                    {renderInlineFormatting(cell.trim())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
    tableRows = []
    inTable = false
    return tableNode
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    // Code block start / end
    if (line.trim().startsWith('```')) {
      if (!inCodeBlock) {
        if (inTable) {
          const tNode = flushTable(`table-${i}`)
          if (tNode) elements.push(tNode)
        }
        inCodeBlock = true
        codeBlockLang = line.trim().replace(/^```/, '') || 'code'
        codeBlockLines = []
      } else {
        inCodeBlock = false
        const codeText = codeBlockLines.join('\n')
        elements.push(
          <CodeBlockView
            key={`code-${i}`}
            code={codeText}
            language={codeBlockLang}
          />
        )
      }
      continue
    }

    if (inCodeBlock) {
      codeBlockLines.push(line)
      continue
    }

    // Markdown Table handling
    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      inTable = true
      const cells = line
        .trim()
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim())
      tableRows.push(cells)
      continue
    } else if (inTable) {
      const tNode = flushTable(`table-${i}`)
      if (tNode) elements.push(tNode)
    }

    // Headings
    if (line.startsWith('### ')) {
      elements.push(
        <h3
          key={`h3-${i}`}
          className="text-base sm:text-lg font-semibold text-slate-900 dark:text-zinc-100 mt-4 mb-2 tracking-tight"
        >
          {renderInlineFormatting(line.replace('### ', ''))}
        </h3>
      )
      continue
    }
    if (line.startsWith('#### ')) {
      elements.push(
        <h4
          key={`h4-${i}`}
          className="text-sm sm:text-[15px] font-semibold text-slate-800 dark:text-zinc-200 mt-3 mb-1.5"
        >
          {renderInlineFormatting(line.replace('#### ', ''))}
        </h4>
      )
      continue
    }

    // Horizontal Rule
    if (line.trim() === '---') {
      elements.push(<hr key={`hr-${i}`} className="my-4 border-slate-200 dark:border-zinc-800" />)
      continue
    }

    // Callout / Blockquote lines
    if (line.trim().startsWith('> ')) {
      const quoteBody = line.trim().substring(2)
      const isWarningCallout = /\b(warning|unavailable|no active|risk|note:|caution)\b/i.test(quoteBody)
      elements.push(
        <blockquote
          key={`bq-${i}`}
          className={`my-2.5 pl-3.5 py-2 pr-3 border-l-2 rounded-r-lg text-xs sm:text-sm leading-relaxed ${
            isWarningCallout
              ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200'
              : 'border-[#6658FF] bg-slate-50 dark:bg-zinc-900/80 text-slate-700 dark:text-zinc-300'
          }`}
        >
          {renderInlineFormatting(quoteBody)}
        </blockquote>
      )
      continue
    }

    // Bullet list items
    if (line.trim().startsWith('* ') || line.trim().startsWith('- ')) {
      elements.push(
        <li
          key={`li-${i}`}
          className="ml-4 list-disc text-xs sm:text-sm text-slate-700 dark:text-zinc-300 my-1 leading-relaxed"
        >
          {renderInlineFormatting(line.trim().substring(2))}
        </li>
      )
      continue
    }

    // Numbered list items
    const numMatch = line.trim().match(/^(\d+)\.\s+(.*)/)
    if (numMatch) {
      elements.push(
        <div
          key={`num-${i}`}
          className="flex items-start gap-2 text-xs sm:text-sm text-slate-700 dark:text-zinc-300 my-1.5 leading-relaxed"
        >
          <span className="font-semibold text-[#6658FF] dark:text-indigo-400 min-w-[1.2rem]">
            {numMatch[1]}.
          </span>
          <div className="flex-1">{renderInlineFormatting(numMatch[2])}</div>
        </div>
      )
      continue
    }

    // Empty line
    if (!line.trim()) {
      elements.push(<div key={`sp-${i}`} className="h-2" />)
      continue
    }

    // Regular paragraph
    elements.push(
      <p key={`p-${i}`} className="text-xs sm:text-sm text-slate-700 dark:text-zinc-300 leading-relaxed my-1">
        {renderInlineFormatting(line)}
      </p>
    )
  }

  // Flush trailing table if any
  if (inTable) {
    const tNode = flushTable(`table-end`)
    if (tNode) elements.push(tNode)
  }

  return elements
}

// Inline formatting parser for [links](url), **bold**, *italic*, and `code`
const renderInlineFormatting = (text: string) => {
  const parts: React.ReactNode[] = []
  let cursor = 0
  const regex = /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g
  let match: RegExpExecArray | null

  while ((match = regex.exec(text)) !== null) {
    if (match.index > cursor) {
      parts.push(text.substring(cursor, match.index))
    }
    const token = match[0]
    if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
      if (linkMatch) {
        const [, label, href] = linkMatch
        const isSafeInternal = href.startsWith('/')
        const isSafeExternal = href.startsWith('https://') || href.startsWith('http://')
        if (isSafeInternal || isSafeExternal) {
          parts.push(
            <a
              key={match.index}
              href={href}
              {...(isSafeExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              className="text-[#6658FF] hover:text-[#4F46E5] underline underline-offset-2 font-semibold"
            >
              {label}
            </a>
          )
        } else {
          parts.push(label)
        }
      } else {
        parts.push(token)
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={match.index} className="font-semibold text-slate-900 dark:text-zinc-100">
          {token.slice(2, -2)}
        </strong>
      )
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={match.index}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-[#5546ef] dark:text-indigo-300 font-mono text-[11px] sm:text-xs border border-slate-200 dark:border-zinc-700"
        >
          {token.slice(1, -1)}
        </code>
      )
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={match.index} className="italic text-slate-800 dark:text-zinc-200">
          {token.slice(1, -1)}
        </em>
      )
    }
    cursor = regex.lastIndex
  }

  if (cursor < text.length) {
    parts.push(text.substring(cursor))
  }

  return parts.length > 0 ? parts : text
}

// Lightweight XSS-safe syntax highlighter for code blocks (no innerHTML)
const highlightCodeLine = (line: string, lineIndex: number): React.ReactNode => {
  const tokenRegex =
    /(\/\/.*$|#.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:import|export|from|const|let|var|function|async|await|return|if|else|try|catch|throw|new|class|interface|type|extends|implements|def|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|JOIN|ORDER|BY|LIMIT|true|false|null|undefined)\b|\b\d+(?:\.\d+)?\b)/gm

  const nodes: React.ReactNode[] = []
  let cursor = 0
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > cursor) {
      nodes.push(line.slice(cursor, match.index))
    }
    const token = match[0]
    let cls = 'text-zinc-100'
    if (token.startsWith('//') || token.startsWith('#')) {
      cls = 'text-zinc-500 italic'
    } else if (token.startsWith('"') || token.startsWith("'") || token.startsWith('`')) {
      cls = 'text-emerald-300'
    } else if (/^\d/.test(token)) {
      cls = 'text-amber-300'
    } else {
      cls = 'text-indigo-300 font-medium'
    }
    nodes.push(
      <span key={`${lineIndex}-${match.index}`} className={cls}>
        {token}
      </span>
    )
    cursor = tokenRegex.lastIndex
  }

  if (cursor < line.length) {
    nodes.push(line.slice(cursor))
  }

  return nodes.length > 0 ? nodes : ' '
}

const copyTextToClipboard = async (value: string): Promise<boolean> => {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // Fall back cleanly when browser permissions restrict Async Clipboard API
  }
  try {
    const el = document.createElement('textarea')
    el.value = value
    el.setAttribute('readonly', '')
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    const copied = document.execCommand('copy')
    document.body.removeChild(el)
    return copied
  } catch {
    return false
  }
}

// Dedicated Code Block component with Syntax Highlighting & Copy button
const CodeBlockView: React.FC<{ code: string; language: string }> = ({ code, language }) => {
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    void copyTextToClipboard(code).then((ok) => {
      if (ok) {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    })
  }

  const codeLines = code.split('\n')

  return (
    <div className="my-3 rounded-lg overflow-hidden border border-slate-800 dark:border-zinc-800 bg-zinc-950 text-zinc-100">
      <div className="flex items-center justify-between px-3.5 py-2 bg-zinc-900 border-b border-zinc-800 text-[11px] text-zinc-400">
        <div className="flex items-center gap-1.5 font-mono">
          <Code2 className="w-3.5 h-3.5 text-indigo-400" />
          <span>{language || 'code'}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
          title="Copy code to clipboard"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-400 font-semibold">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">
        <code>
          {codeLines.map((ln, idx) => (
            <span key={idx} className="block">
              {highlightCodeLine(ln, idx)}
            </span>
          ))}
        </code>
      </pre>
    </div>
  )
}

export const ChatMessage: React.FC<ChatMessageProps> = ({
  message,
  onSelectFollowUp,
  onRetry,
  onRegenerate,
  isStreaming = false,
  isOfflineDemo = false,
  savedFeedback,
  onSubmitFeedback,
}) => {
  const [copiedResponse, setCopiedResponse] = useState(false)
  const [localFeedback, setLocalFeedback] = useState<'liked' | 'disliked' | null>(null)
  const [showFeedbackForm, setShowFeedbackForm] = useState(false)
  const [feedbackCategory, setFeedbackCategory] = useState<FeedbackCategory>(
    savedFeedback?.category && savedFeedback.category !== 'HELPFUL_RESPONSE'
      ? savedFeedback.category
      : 'CONFUSING_EXPLANATION'
  )
  const [feedbackComment, setFeedbackComment] = useState(savedFeedback?.comment || '')
  const [feedbackSavedNotice, setFeedbackSavedNotice] = useState(false)
  const [isPlayingAudio, setIsPlayingAudio] = useState(false)
  const [isPausedAudio, setIsPausedAudio] = useState(false)
  const [isLoadingAudio, setIsLoadingAudio] = useState(false)
  const [audioError, setAudioError] = useState<string | null>(null)
  const [playbackSpeed, setPlaybackSpeed] = useState<AudioPlaybackSpeed>(1)

  const feedback: 'liked' | 'disliked' | null =
    localFeedback ??
    (savedFeedback?.rating === 'helpful'
      ? 'liked'
      : savedFeedback?.rating === 'needs_improvement'
      ? 'disliked'
      : null)

  const isAssistant = message.role === 'assistant'

  const handleHelpfulClick = async () => {
    setLocalFeedback('liked')
    setShowFeedbackForm(false)
    if (onSubmitFeedback) {
      await onSubmitFeedback(message.id, {
        rating: 'helpful',
        category: 'HELPFUL_RESPONSE',
      })
      setFeedbackSavedNotice(true)
      setTimeout(() => setFeedbackSavedNotice(false), 2000)
    }
  }

  const handleNeedsImprovementClick = async () => {
    setLocalFeedback('disliked')
    setShowFeedbackForm((prev) => !prev)
  }

  const handleSubmitNegativeFeedback = async (e: React.FormEvent) => {
    e.preventDefault()
    if (onSubmitFeedback) {
      await onSubmitFeedback(message.id, {
        rating: 'needs_improvement',
        category: feedbackCategory,
        comment: feedbackComment.trim() || undefined,
      })
    }
    setShowFeedbackForm(false)
    setFeedbackSavedNotice(true)
    setTimeout(() => setFeedbackSavedNotice(false), 2500)
  }

  // Clean audio resources if this message unmounts
  useEffect(() => {
    return () => {
      if (voiceService.getPlayingMessageId() === message.id) {
        voiceService.stopSpeech()
      }
    }
  }, [message.id])

  const handleTogglePlayAudio = () => {
    setAudioError(null)

    if (isPlayingAudio) {
      if (isPausedAudio) {
        voiceService.resumeSpeech()
        setIsPausedAudio(false)
      } else {
        voiceService.pauseSpeech()
        setIsPausedAudio(true)
      }
      return
    }

    setIsLoadingAudio(true)

    voiceService.speak(message.id, message.content, {
      speed: playbackSpeed,
      onStart: () => {
        setIsLoadingAudio(false)
        setIsPlayingAudio(true)
        setIsPausedAudio(false)
      },
      onEnd: () => {
        setIsLoadingAudio(false)
        setIsPlayingAudio(false)
        setIsPausedAudio(false)
      },
      onError: (err) => {
        setIsLoadingAudio(false)
        setIsPlayingAudio(false)
        setIsPausedAudio(false)
        setAudioError(err || 'Failed to play voice audio')
      },
    })
  }

  const handleStopAudio = () => {
    voiceService.stopSpeech()
    setIsLoadingAudio(false)
    setIsPlayingAudio(false)
    setIsPausedAudio(false)
  }

  const handleReplayAudio = () => {
    handleStopAudio()
    setTimeout(() => {
      handleTogglePlayAudio()
    }, 100)
  }

  const handleChangeSpeed = (newSpeed: AudioPlaybackSpeed) => {
    setPlaybackSpeed(newSpeed)
    if (isPlayingAudio && !isPausedAudio) {
      voiceService.speak(message.id, message.content, {
        speed: newSpeed,
        onStart: () => setIsPlayingAudio(true),
        onEnd: () => setIsPlayingAudio(false),
      })
    }
  }

  const handleCopyResponse = () => {
    void copyTextToClipboard(message.content).then((ok) => {
      if (ok) {
        setCopiedResponse(true)
        setTimeout(() => setCopiedResponse(false), 2000)
      }
    })
  }

  if (!isAssistant) {
    // User / Student Message
    return (
      <div className="flex justify-end my-4">
        <div className="flex items-start gap-2.5 max-w-2xl">
          <div className="bg-[#5B4EE6] text-white rounded-2xl rounded-tr-sm px-4 py-3 border border-[#4E41D6]">
            <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap font-normal">
              {message.content}
            </p>
            <div className="mt-1 text-right">
              <span className="text-[10px] text-white/75">{message.timestamp}</span>
            </div>
          </div>
          <div className="w-8 h-8 rounded-full bg-slate-900 dark:bg-zinc-800 text-white flex items-center justify-center shrink-0 border border-slate-200 dark:border-zinc-700">
            <User className="w-4 h-4" />
          </div>
        </div>
      </div>
    )
  }

  // AI Assistant / Mentor Message
  return (
    <div className="flex justify-start my-5">
      <div className="flex items-start gap-3 max-w-3xl w-full">
        {/* Mentor Avatar */}
        <div className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-white flex items-center justify-center shrink-0 mt-0.5">
          <Sparkles className="w-4 h-4 text-[#8B80FF]" />
        </div>

        {/* Message Content Container */}
        <div className="flex-1 min-w-0 bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5">
          {/* Header Bar */}
          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-100 dark:border-zinc-800/80 gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                AI Mentor
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 border border-slate-200 dark:border-zinc-800">
                Academic Guide
              </span>
              {message.providerMetadata?.providerMode === 'LIVE' && (
                <span
                  title={
                    message.providerMetadata.isFallback
                      ? `Live secondary failover: ${message.providerMetadata.fallbackReason || 'primary unavailable'}`
                      : `Generated live by ${message.providerMetadata.provider || 'LLM'}${
                          message.providerMetadata.model ? ` (${message.providerMetadata.model})` : ''
                        }`
                  }
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${
                    message.providerMetadata.isFallback
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                  }`}
                >
                  {message.providerMetadata.isFallback
                    ? `Live Failover · ${message.providerMetadata.provider || 'LLM'}`
                    : `Live AI · ${message.providerMetadata.provider || 'LLM'}`}
                </span>
              )}
              {message.providerMetadata?.providerMode === 'DETERMINISTIC_FALLBACK' && (
                <span
                  title={
                    message.providerMetadata.fallbackReason ||
                    'Deterministic local fallback engine (mock mode)'
                  }
                  className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700"
                >
                  {message.providerMetadata.fallbackReason ? 'Fallback Mode · Failover' : 'Fallback Mode'}
                </span>
              )}
              {message.status === 'interrupted' && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70">
                  Stopped early
                </span>
              )}
              {isOfflineDemo && (
                <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded text-[10px] font-mono bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70">
                  Offline Preview
                </span>
              )}
            </div>
            <span className="text-[10px] text-slate-400 dark:text-zinc-500 shrink-0">{message.timestamp}</span>
          </div>

          {/* Formatted Markdown Body */}
          {message.status === 'failed' ? (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
                <span>
                  {message.content?.trim() ||
                    'Failed to complete generation. Connection or provider timeout occurred.'}
                </span>
              </div>
              {onRetry && (
                <button
                  type="button"
                  onClick={() => onRetry(message)}
                  aria-label="Retry failed mentor response"
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[11px] transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          ) : (
            <div className="max-w-none">
              {renderMarkdownContent(message.content)}
              {isStreaming && (
                <span
                  aria-label="Streaming response"
                  className="inline-block w-1.5 h-4 ml-1 align-middle bg-[#6658FF] animate-pulse rounded-[1px]"
                />
              )}
            </div>
          )}

          {/* Action Bar (Copy, Regenerate, Feedback, Audio) */}
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleCopyResponse}
                aria-label="Copy entire mentor response"
                className="flex items-center gap-1 px-2.5 py-1 rounded-md text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]"
                title="Copy entire response"
              >
                {copiedResponse ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>

              {onRegenerate && !isStreaming && message.status !== 'failed' && (
                <button
                  type="button"
                  onClick={() => onRegenerate(message)}
                  aria-label="Regenerate response"
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]"
                  title="Regenerate response"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Regenerate</span>
                </button>
              )}

              <div className="h-3 w-px bg-slate-200 dark:bg-zinc-800 mx-1" aria-hidden="true" />

              <button
                type="button"
                onClick={handleHelpfulClick}
                aria-label="Mark response as helpful"
                aria-pressed={feedback === 'liked'}
                className={`p-1.5 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  feedback === 'liked'
                    ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-900'
                }`}
                title="Helpful response"
              >
                <ThumbsUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleNeedsImprovementClick}
                aria-label="Report issue with response (optional feedback)"
                aria-pressed={feedback === 'disliked'}
                aria-expanded={showFeedbackForm}
                className={`p-1.5 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                  feedback === 'disliked'
                    ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-900'
                }`}
                title="Report response issue (optional)"
              >
                <ThumbsDown className="w-3.5 h-3.5" />
              </button>
              {feedbackSavedNotice && (
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 ml-1" role="status">
                  Feedback saved
                </span>
              )}

              <div className="h-3 w-px bg-slate-200 dark:bg-zinc-800 mx-1" aria-hidden="true" />

              {/* Feature B: AI Response Audio Controls */}
              <div className="flex items-center gap-1 bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md p-0.5">
                <button
                  type="button"
                  onClick={handleTogglePlayAudio}
                  disabled={isLoadingAudio}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded font-medium text-[11px] transition-all cursor-pointer ${
                    isLoadingAudio
                      ? 'bg-slate-200 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-wait'
                      : isPlayingAudio && !isPausedAudio
                      ? 'bg-[#6658FF] text-white'
                      : isPausedAudio
                      ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                      : audioError
                      ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                      : 'text-slate-700 dark:text-zinc-300 hover:text-[#6658FF] dark:hover:text-indigo-400 hover:bg-slate-200/60 dark:hover:bg-zinc-800'
                  }`}
                  title={
                    isLoadingAudio
                      ? 'Synthesizing voice audio...'
                      : audioError
                      ? `Voice error: ${audioError}. Click to retry.`
                      : isPlayingAudio
                      ? isPausedAudio
                        ? 'Resume voice audio'
                        : 'Pause voice audio'
                      : 'Play AI response audio'
                  }
                >
                  {isLoadingAudio ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin text-[#6658FF]" />
                      <span>Loading...</span>
                    </>
                  ) : isPlayingAudio && !isPausedAudio ? (
                    <>
                      <Pause className="w-3 h-3" />
                      <span>Pause</span>
                    </>
                  ) : isPausedAudio ? (
                    <>
                      <Play className="w-3 h-3 fill-current" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3 h-3" />
                      <span>Listen</span>
                    </>
                  )}
                </button>

                {isPlayingAudio && (
                  <>
                    <button
                      type="button"
                      onClick={handleStopAudio}
                      aria-label="Stop audio playback"
                      className="p-1 rounded text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-100 hover:bg-slate-200 dark:hover:bg-zinc-800 cursor-pointer"
                      title="Stop audio playback"
                    >
                      <Square className="w-2.5 h-2.5 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={handleReplayAudio}
                      aria-label="Replay audio from start"
                      className="p-1 rounded text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-100 hover:bg-slate-200 dark:hover:bg-zinc-800 cursor-pointer"
                      title="Replay from start"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                    </button>
                  </>
                )}

                {/* Playback Speed selector */}
                <select
                  value={playbackSpeed}
                  onChange={(e) => handleChangeSpeed(parseFloat(e.target.value) as AudioPlaybackSpeed)}
                  aria-label="Audio playback speed"
                  className="text-[10px] font-semibold text-slate-600 dark:text-zinc-300 bg-transparent py-0.5 px-1 rounded hover:bg-slate-200 dark:hover:bg-zinc-800 cursor-pointer focus:outline-none"
                  title="Playback speed"
                >
                  <option value={0.75} className="bg-white dark:bg-zinc-900">0.75x</option>
                  <option value={1} className="bg-white dark:bg-zinc-900">1.0x</option>
                  <option value={1.25} className="bg-white dark:bg-zinc-900">1.25x</option>
                  <option value={1.5} className="bg-white dark:bg-zinc-900">1.5x</option>
                </select>
              </div>
            </div>

            <span className="text-[11px] text-slate-400 dark:text-zinc-500">
              {isOfflineDemo
                ? 'Offline preview • Verify project records online'
                : 'Verify decisions and links with your faculty guide'}
            </span>
          </div>

          {/* Optional Lightweight Student Feedback Drawer */}
          {showFeedbackForm && (
            <form
              onSubmit={handleSubmitNegativeFeedback}
              aria-label="Optional response feedback form"
              className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-zinc-200">
                  What could be improved? (Optional)
                </span>
                <button
                  type="button"
                  onClick={() => setShowFeedbackForm(false)}
                  className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 cursor-pointer"
                >
                  Skip
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Issue category">
                {(
                  [
                    ['INCORRECT_INFORMATION', 'Incorrect information'],
                    ['IRRELEVANT_RESPONSE', 'Irrelevant response'],
                    ['CONFUSING_EXPLANATION', 'Confusing explanation'],
                    ['MISSING_PROJECT_INFO', 'Missing project information'],
                  ] as const
                ).map(([cat, label]) => (
                  <button
                    key={cat}
                    type="button"
                    role="radio"
                    aria-checked={feedbackCategory === cat}
                    onClick={() => setFeedbackCategory(cat)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                      feedbackCategory === cat
                        ? 'bg-[#6658FF] text-white border-[#6658FF]'
                        : 'bg-white dark:bg-zinc-950 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:border-[#6658FF]/40'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  maxLength={300}
                  value={feedbackComment}
                  onChange={(e) => setFeedbackComment(e.target.value)}
                  placeholder="Optional note (no personal info needed)..."
                  aria-label="Optional feedback note"
                  className="flex-1 px-2.5 py-1.5 rounded-md bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs text-slate-800 dark:text-zinc-200 focus:outline-none focus:border-[#6658FF]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-md bg-[#6658FF] hover:bg-[#5546ef] text-white font-semibold text-[11px] cursor-pointer shrink-0"
                >
                  Submit Feedback
                </button>
              </div>
            </form>
          )}

          {/* Suggested Follow-Up Prompts */}
          {message.suggestedFollowUps && message.suggestedFollowUps.length > 0 && (
            <div className="mt-4 pt-3 border-t border-dashed border-slate-200 dark:border-zinc-800">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                <CornerDownRight className="w-3 h-3 text-[#6658FF] dark:text-indigo-400" />
                Suggested Follow-ups
              </p>
              <div className="flex flex-wrap gap-1.5">
                {message.suggestedFollowUps.map((followUp, fIdx) => (
                  <button
                    key={fIdx}
                    type="button"
                    onClick={() => onSelectFollowUp?.(followUp)}
                    className="text-left text-xs px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-zinc-900 hover:bg-[#6658FF]/10 text-slate-700 dark:text-zinc-300 hover:text-[#6658FF] dark:hover:text-indigo-300 border border-slate-200 dark:border-zinc-800 hover:border-[#6658FF]/40 transition-colors cursor-pointer font-medium"
                  >
                    {followUp}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default ChatMessage
