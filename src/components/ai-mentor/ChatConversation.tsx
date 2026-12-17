import React, { useEffect, useRef } from 'react'
import { Sparkles, Square, ArrowDown } from 'lucide-react'
import type { ChatMessage as ChatMessageType } from '../../types/aiMentor'
import ChatMessage, { type MessageFeedbackPayload, type StoredFeedbackState } from './ChatMessage'

interface ChatConversationProps {
  messages: ChatMessageType[]
  isGenerating: boolean
  onStopGeneration: () => void
  onSelectFollowUp: (prompt: string) => void
  onRetry?: (message: ChatMessageType) => void
  onRegenerate?: (message: ChatMessageType) => void
  isOfflineDemo?: boolean
  feedbackByMessageId?: Record<string, StoredFeedbackState>
  onSubmitFeedback?: (messageId: string, payload: MessageFeedbackPayload) => Promise<void> | void
}

export const ChatConversation: React.FC<ChatConversationProps> = ({
  messages,
  isGenerating,
  onStopGeneration,
  onSelectFollowUp,
  onRetry,
  onRegenerate,
  isOfflineDemo = false,
  feedbackByMessageId,
  onSubmitFeedback,
}) => {
  const bottomRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [showScrollBottom, setShowScrollBottom] = React.useState(false)

  // Auto-scroll to bottom whenever messages or isGenerating changes
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isGenerating])

  const handleScroll = () => {
    if (!containerRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current
    const isUp = scrollHeight - scrollTop - clientHeight > 150
    setShowScrollBottom(isUp)
  }

  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const lastMessage = messages[messages.length - 1]
  const hasStartedStreamingAssistantText =
    isGenerating && lastMessage?.role === 'assistant' && Boolean(lastMessage.content?.trim())

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-5 max-w-4xl mx-auto w-full relative"
    >
      {/* Messages Stream */}
      {messages.map((message, idx) => (
        <ChatMessage
          key={message.id}
          message={message}
          onSelectFollowUp={onSelectFollowUp}
          onRetry={onRetry}
          onRegenerate={onRegenerate}
          isStreaming={isGenerating && idx === messages.length - 1 && message.role === 'assistant'}
          isOfflineDemo={isOfflineDemo}
          savedFeedback={feedbackByMessageId?.[message.id]}
          onSubmitFeedback={onSubmitFeedback}
        />
      ))}

      {/* Mentor Thinking / Waiting for first token */}
      {isGenerating && !hasStartedStreamingAssistantText && (
        <div className="flex items-start gap-3 my-5 max-w-3xl">
          <div className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#8B80FF] animate-pulse" />
          </div>

          <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl px-4 py-3 flex items-center gap-3">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="w-1.5 h-1.5 rounded-full bg-[#6658FF] animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#6658FF]/75 animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#6658FF]/50 animate-bounce" />
            </div>
            <span className="text-xs font-medium text-slate-600 dark:text-zinc-300">
              Reviewing context and preparing response...
            </span>

            <button
              type="button"
              onClick={onStopGeneration}
              className="ml-2 flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 border border-rose-200 dark:border-rose-800/70 transition-colors cursor-pointer"
              title="Stop generating response"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              <span>Stop</span>
            </button>
          </div>
        </div>
      )}

      {/* Anchor for auto scroll */}
      <div ref={bottomRef} className="h-4" />

      {/* Floating Scroll to Bottom Button */}
      {showScrollBottom && (
        <button
          type="button"
          onClick={scrollToBottom}
          className="sticky bottom-4 mx-auto w-fit z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/95 dark:bg-zinc-100/95 backdrop-blur-sm text-white dark:text-zinc-900 text-xs font-semibold border border-slate-700 dark:border-zinc-300 shadow-lg hover:opacity-95 transition-all cursor-pointer"
        >
          <ArrowDown className="w-3.5 h-3.5" />
          <span>Scroll to latest</span>
        </button>
      )}
    </div>
  )
}

export default ChatConversation
