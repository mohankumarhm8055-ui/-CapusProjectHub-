import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Plus,
  Search,
  MessageSquare,
  Settings,
  LogOut,
  MoreVertical,
  Edit2,
  Trash2,
  X,
  ChevronLeft,
  GraduationCap,
  AlertTriangle,
  FolderOpen,
} from 'lucide-react'
import type { Conversation, ConversationGroup } from '../../types/aiMentor'
import BrandLogo from '../BrandLogo'
import { authService } from '../../services/authService'

interface AIMentorSidebarProps {
  conversations: Conversation[]
  activeConversationId: string | null
  onSelectConversation: (id: string) => void
  onNewConversation: () => void
  onRenameConversation: (id: string, newTitle: string) => void
  onDeleteConversation: (id: string) => void
  onOpenSettings: () => void
  isOpenMobile: boolean
  onCloseMobile: () => void
  isCollapsedDesktop: boolean
  onToggleCollapseDesktop: () => void
}

export const AIMentorSidebar: React.FC<AIMentorSidebarProps> = ({
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onRenameConversation,
  onDeleteConversation,
  onOpenSettings,
  isOpenMobile,
  onCloseMobile,
  isCollapsedDesktop,
  onToggleCollapseDesktop,
}) => {
  const navigate = useNavigate()
  const currentUser = authService.getCurrentUser()
  const [searchQuery, setSearchQuery] = useState('')
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null)

  // Modals for rename and delete
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const trimmedSearch = searchQuery.toLowerCase().trim()
  const filteredConversations = conversations.filter((c) => {
    if (!trimmedSearch) return true
    if (c.title.toLowerCase().includes(trimmedSearch)) return true
    return c.messages.some((m) => m.content.toLowerCase().includes(trimmedSearch))
  })

  const groups: ConversationGroup[] = ['Today', 'Yesterday', 'Previous 7 Days']

  const handleStartRename = (conv: Conversation, e: React.MouseEvent) => {
    e.stopPropagation()
    setActiveMenuId(null)
    setRenamingId(conv.id)
    setRenameValue(conv.title)
  }

  const handleConfirmRename = () => {
    if (renamingId && renameValue.trim()) {
      onRenameConversation(renamingId, renameValue.trim())
    }
    setRenamingId(null)
  }

  const handleStartDelete = (conv: Conversation, e: React.MouseEvent) => {
    e.stopPropagation()
    setActiveMenuId(null)
    setDeletingId(conv.id)
  }

  const handleConfirmDelete = () => {
    if (deletingId) {
      onDeleteConversation(deletingId)
      setDeletingId(null)
    }
  }

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] md:hidden"
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container (Theme-aware Light & Dark) */}
      <aside
        aria-label="Conversation History Sidebar"
        className={`fixed md:static inset-y-0 left-0 z-50 flex flex-col bg-slate-50 dark:bg-zinc-950 text-slate-800 dark:text-zinc-200 border-r border-slate-200 dark:border-zinc-800 transition-all duration-200 ease-out shrink-0 ${
          isOpenMobile
            ? 'translate-x-0 w-72 shadow-2xl'
            : '-translate-x-full md:translate-x-0'
        } ${isCollapsedDesktop ? 'md:w-16' : 'md:w-72'}`}
      >
        {/* Top Header / Branding */}
        <div className="h-14 px-3.5 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
          {!isCollapsedDesktop ? (
            <Link to="/" className="flex items-center min-w-0">
              <BrandLogo iconSize="sm" />
            </Link>
          ) : (
            <div className="mx-auto">
              <div className="w-8 h-8 rounded-lg border border-[#6658FF]/35 bg-[#6658FF]/10 flex items-center justify-center font-mono font-semibold text-xs text-[#5B4DF5] dark:text-[#9D95FF]">
                AI
              </div>
            </div>
          )}

          {/* Desktop Collapse Toggle */}
          <button
            type="button"
            onClick={onToggleCollapseDesktop}
            className="hidden md:flex p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
            title={isCollapsedDesktop ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsedDesktop ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <ChevronLeft
              className={`w-4 h-4 transition-transform duration-200 ${
                isCollapsedDesktop ? 'rotate-180' : ''
              }`}
            />
          </button>

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={onCloseMobile}
            className="md:hidden p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Primary Action: New Conversation */}
        <div className="p-3">
          <button
            type="button"
            onClick={() => {
              onNewConversation()
              onCloseMobile()
            }}
            className={`w-full flex items-center justify-center gap-2 rounded-lg font-semibold text-xs text-white bg-[#6658FF] hover:bg-[#5546ef] transition-colors cursor-pointer ${
              isCollapsedDesktop ? 'p-2.5' : 'px-3.5 py-2.5'
            }`}
            title="Start New Conversation"
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!isCollapsedDesktop && <span>New Consultation</span>}
          </button>
        </div>

        {/* Search Bar */}
        {!isCollapsedDesktop && (
          <div className="px-3 pb-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
              <input
                type="text"
                aria-label="Search conversations or previous loaded replies"
                placeholder="Search history..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && searchQuery) setSearchQuery('')
                }}
                className="w-full pl-8 pr-7 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-[#6658FF] focus:ring-1 focus:ring-[#6658FF] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search query"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-200 rounded cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Categorized Conversation History List */}
        <div className="flex-1 overflow-y-auto px-2 space-y-4 py-2">
          {groups.map((group) => {
            const groupConvs = filteredConversations.filter((c) => c.group === group)
            if (groupConvs.length === 0) return null

            return (
              <div key={group} className="space-y-0.5">
                {!isCollapsedDesktop && (
                  <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider uppercase text-slate-400 dark:text-zinc-500">
                    {group}
                  </div>
                )}

                {groupConvs.map((conv) => {
                  const isActive = conv.id === activeConversationId
                  const isMenuOpen = activeMenuId === conv.id

                  return (
                    <div
                      key={conv.id}
                      role="button"
                      tabIndex={0}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => {
                        onSelectConversation(conv.id)
                        onCloseMobile()
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onSelectConversation(conv.id)
                          onCloseMobile()
                        } else if (e.key === 'Escape' && isMenuOpen) {
                          setActiveMenuId(null)
                        }
                      }}
                      className={`group relative flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF] ${
                        isActive
                          ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-white border border-slate-200 dark:border-zinc-700 shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-200/60 dark:hover:bg-zinc-900/70'
                      }`}
                      title={conv.title}
                    >
                      <MessageSquare
                        className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                          isActive
                            ? 'text-[#6658FF] dark:text-indigo-400'
                            : 'text-slate-400 dark:text-zinc-500 group-hover:text-slate-600 dark:group-hover:text-zinc-300'
                        }`}
                      />

                      {!isCollapsedDesktop && (
                        <>
                          <div className="flex-1 min-w-0">
                            <p className="truncate text-xs font-medium leading-snug">
                              {conv.title}
                            </p>
                            <span className="text-[10px] text-slate-400 dark:text-zinc-500 block truncate">
                              {conv.updatedAt}
                            </span>
                          </div>

                          {/* Action Menu Trigger */}
                          <div className="relative">
                            <button
                              type="button"
                              aria-label={`Options for conversation ${conv.title}`}
                              aria-expanded={isMenuOpen}
                              aria-haspopup="menu"
                              onClick={(e) => {
                                e.stopPropagation()
                                setActiveMenuId(isMenuOpen ? null : conv.id)
                              }}
                              className={`p-1 rounded-md text-slate-400 dark:text-zinc-500 hover:text-slate-800 dark:hover:text-zinc-100 hover:bg-slate-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF] ${
                                isMenuOpen
                                  ? 'opacity-100 bg-slate-200/70 dark:bg-zinc-800'
                                  : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                              }`}
                              title="Conversation options"
                            >
                              <MoreVertical className="w-3.5 h-3.5" />
                            </button>

                            {/* Dropdown Menu */}
                            {isMenuOpen && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 mt-1 w-36 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 shadow-lg py-1 z-30 text-xs"
                              >
                                <button
                                  type="button"
                                  onClick={(e) => handleStartRename(conv, e)}
                                  className="w-full flex items-center gap-2 px-3 py-1.5 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 text-left transition-colors cursor-pointer"
                                >
                                  <Edit2 className="w-3 h-3 text-slate-400 dark:text-zinc-400" />
                                  <span>Rename</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleStartDelete(conv, e)}
                                  className="w-full flex items-center gap-2 px-3 py-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-left transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Delete</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}

          {filteredConversations.length === 0 && (
            <div className="px-3 py-6 text-center text-slate-400 dark:text-zinc-500 text-xs">
              <FolderOpen className="w-6 h-6 mx-auto mb-2 opacity-70" />
              {!isCollapsedDesktop && <p>No conversations found</p>}
            </div>
          )}
        </div>

        {/* Bottom User Profile & Settings */}
        <div className="p-3 border-t border-slate-200 dark:border-zinc-800 bg-slate-100/70 dark:bg-zinc-950 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                <div className="w-8 h-8 rounded-full bg-slate-900 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 flex items-center justify-center text-white text-xs font-semibold">
                  <GraduationCap className="w-4 h-4 text-[#8B80FF]" />
                </div>
                <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-slate-100 dark:ring-zinc-950" />
              </div>

              {!isCollapsedDesktop && (
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                    {currentUser?.fullName || 'Guest Preview'}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-zinc-400 truncate uppercase">
                    {currentUser?.role || 'public preview'}
                    {currentUser?.department ? ` • ${currentUser.department}` : ''}
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onOpenSettings}
                className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="AI Mentor Settings"
                aria-label="AI Mentor Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
              {currentUser && (
                <button
                  type="button"
                  onClick={async () => {
                    await authService.signOut()
                    try {
                      localStorage.removeItem('campusprojecthub_ai_mentor_conversations')
                      sessionStorage.removeItem('cph_active_mentor_conv')
                    } catch {
                      // ignore storage cleanup errors
                    }
                    navigate('/signin')
                  }}
                  className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Rename Dialog Modal */}
      {renamingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[1px]">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 max-w-sm w-full shadow-xl">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1.5 flex items-center gap-2">
              <Edit2 className="w-4 h-4 text-[#6658FF]" />
              Rename Conversation
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mb-3">
              Give this mentoring session a clear topic name for future reference.
            </p>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirmRename()
                if (e.key === 'Escape') setRenamingId(null)
              }}
              autoFocus
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#6658FF] focus:ring-1 focus:ring-[#6658FF] mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingId(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRename}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#6658FF] hover:bg-[#5546ef] transition-colors cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[1px]">
          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 max-w-sm w-full shadow-xl">
            <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-3">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              Delete Conversation?
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mb-4">
              All messages and follow-up evaluations in this thread will be removed.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingId(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 transition-colors cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default AIMentorSidebar
