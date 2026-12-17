import React, { useState } from 'react'
import {
  Bookmark,
  Check,
  Edit2,
  Flag,
  Heart,
  MessageSquare,
  Reply,
  Send,
  ThumbsUp,
  Trash2,
  User,
} from 'lucide-react'
import { authService } from '../services/authService'
import { repositoryService } from '../services/repositoryService'
import { getAvatarFallback } from '../utils/visualFallbacks'
import type { Comment } from '../types/project'

interface ProjectCommunitySectionProps {
  projectId: string
  initialLikesCount: number
  initialIsLiked?: boolean
  initialIsBookmarked?: boolean
  initialBookmarksCount?: number
  initialComments: Comment[]
  onRequireAuth: () => void
  isAuthenticated?: boolean
  isDemoRecord?: boolean
}

function formatDisplayDate(raw: string): string {
  if (!raw || raw === 'Just now' || raw.includes('ago')) return raw || 'Recently'
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return raw
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function mapApiCommentsToUi(
  apiComments: NonNullable<Awaited<ReturnType<typeof repositoryService.addComment>>['comments']>
): Comment[] {
  return apiComments.map((c) => ({
    id: c.id,
    projectId: c.projectId,
    userId: c.userId,
    userName: c.userName,
    userRole: c.userRole,
    userAvatar: getAvatarFallback(c.userName),
    content: c.content,
    likesCount: c.likesCount ?? 0,
    isLiked: Boolean(c.isLiked),
    createdAt: formatDisplayDate(c.createdAt),
    updatedAt: c.updatedAt ? `Edited ${formatDisplayDate(c.updatedAt)}` : undefined,
    replies: (c.replies || []).map((r) => ({
      id: r.id,
      projectId: r.projectId,
      parentCommentId: c.id,
      userId: r.userId,
      userName: r.userName,
      userRole: r.userRole,
      userAvatar: getAvatarFallback(r.userName),
      content: r.content,
      likesCount: r.likesCount ?? 0,
      isLiked: Boolean(r.isLiked),
      createdAt: formatDisplayDate(r.createdAt),
      updatedAt: r.updatedAt ? `Edited ${formatDisplayDate(r.updatedAt)}` : undefined,
    })),
  }))
}

export const ProjectCommunitySection: React.FC<ProjectCommunitySectionProps> = ({
  projectId,
  initialLikesCount,
  initialIsLiked = false,
  initialIsBookmarked = false,
  initialBookmarksCount = 0,
  initialComments,
  onRequireAuth,
  isAuthenticated = false,
  isDemoRecord = false,
}) => {
  const currentUser = authService.getCurrentUser()
  const currentUserId = currentUser?.id
  const isAdmin = currentUser?.role === 'admin'

  // Likes & Bookmark state
  const [likesCount, setLikesCount] = useState(initialLikesCount)
  const [isLiked, setIsLiked] = useState(initialIsLiked)
  const [bookmarksCount, setBookmarksCount] = useState(initialBookmarksCount)
  const [isBookmarked, setIsBookmarked] = useState(initialIsBookmarked)

  // Comments state
  const [comments, setComments] = useState<Comment[]>(initialComments)
  const [sortBy, setSortBy] = useState<'newest' | 'mostLiked'>('newest')
  const [newCommentText, setNewCommentText] = useState('')
  const [replyingToId, setReplyingToId] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [reportedCommentIds, setReportedCommentIds] = useState<string[]>([])
  const [actionNotice, setActionNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState(false)

  const showTemporaryNotice = (msg: string) => {
    setActionError(null)
    setActionNotice(msg)
    setTimeout(() => setActionNotice(null), 3500)
  }

  const canModifyComment = (authorId: string) =>
    Boolean((currentUserId && authorId === currentUserId) || isAdmin || (isDemoRecord && authorId === 'current-user'))

  // Handle Like Project
  const handleToggleLike = async () => {
    if (!isAuthenticated) {
      onRequireAuth()
      return
    }
    if (isDemoRecord) {
      const next = !isLiked
      setIsLiked(next)
      setLikesCount((prev) => Math.max(0, prev + (next ? 1 : -1)))
      showTemporaryNotice(next ? 'Liked in sample catalog preview.' : 'Removed like in preview.')
      return
    }

    setBusyAction(true)
    setActionError(null)
    try {
      const summary = await repositoryService.toggleLike(projectId)
      setIsLiked(summary.isLiked)
      setLikesCount(summary.likesCount)
      setIsBookmarked(summary.isBookmarked)
      setBookmarksCount(summary.bookmarksCount)
      showTemporaryNotice(summary.isLiked ? 'Project liked and saved.' : 'Like removed.')
    } catch (err: any) {
      setActionError(err?.message || 'Unable to update project like.')
    } finally {
      setBusyAction(false)
    }
  }

  // Handle Bookmark Project
  const handleToggleBookmark = async () => {
    if (!isAuthenticated) {
      onRequireAuth()
      return
    }
    if (isDemoRecord) {
      const next = !isBookmarked
      setIsBookmarked(next)
      setBookmarksCount((prev) => Math.max(0, prev + (next ? 1 : -1)))
      showTemporaryNotice(next ? 'Bookmarked in sample preview.' : 'Bookmark removed in preview.')
      return
    }

    setBusyAction(true)
    setActionError(null)
    try {
      const summary = await repositoryService.toggleBookmark(projectId)
      setIsBookmarked(summary.isBookmarked)
      setBookmarksCount(summary.bookmarksCount)
      setIsLiked(summary.isLiked)
      setLikesCount(summary.likesCount)
      showTemporaryNotice(
        summary.isBookmarked ? 'Saved to your bookmarked projects.' : 'Removed from bookmarks.'
      )
    } catch (err: any) {
      setActionError(err?.message || 'Unable to update bookmark.')
    } finally {
      setBusyAction(false)
    }
  }

  // Handle Add Root Comment
  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAuthenticated) {
      onRequireAuth()
      return
    }
    const content = newCommentText.trim()
    if (!content) return

    if (isDemoRecord) {
      const newComment: Comment = {
        id: 'c-' + Date.now(),
        projectId,
        userId: 'current-user',
        userName: currentUser?.fullName || 'Current User',
        userAvatar: getAvatarFallback(currentUser?.fullName || 'Current User'),
        content,
        likesCount: 0,
        createdAt: 'Just now',
        replies: [],
      }
      setComments([newComment, ...comments])
      setNewCommentText('')
      showTemporaryNotice('Comment added to sample catalog preview.')
      return
    }

    setBusyAction(true)
    setActionError(null)
    try {
      const res = await repositoryService.addComment(projectId, content)
      setComments(mapApiCommentsToUi(res.comments))
      setNewCommentText('')
      showTemporaryNotice('Comment posted to repository discussion.')
    } catch (err: any) {
      setActionError(err?.message || 'Unable to post comment.')
    } finally {
      setBusyAction(false)
    }
  }

  // Handle Reply Submit
  const handleAddReply = async (parentId: string) => {
    if (!isAuthenticated) {
      onRequireAuth()
      return
    }
    const content = replyText.trim()
    if (!content) return

    if (isDemoRecord) {
      const newReply: Comment = {
        id: 'reply-' + Date.now(),
        projectId,
        userId: 'current-user',
        userName: currentUser?.fullName || 'Current User',
        userAvatar: getAvatarFallback(currentUser?.fullName || 'Current User'),
        content,
        parentCommentId: parentId,
        likesCount: 0,
        createdAt: 'Just now',
      }
      setComments((prev) =>
        prev.map((c) =>
          c.id === parentId ? { ...c, replies: [...(c.replies || []), newReply] } : c
        )
      )
      setReplyingToId(null)
      setReplyText('')
      showTemporaryNotice('Reply posted in sample preview.')
      return
    }

    setBusyAction(true)
    setActionError(null)
    try {
      const res = await repositoryService.addComment(projectId, content, parentId)
      setComments(mapApiCommentsToUi(res.comments))
      setReplyingToId(null)
      setReplyText('')
      showTemporaryNotice('Reply posted.')
    } catch (err: any) {
      setActionError(err?.message || 'Unable to post reply.')
    } finally {
      setBusyAction(false)
    }
  }

  // Handle Edit Submit
  const handleSaveEdit = async (commentId: string) => {
    const content = editText.trim()
    if (!content) return

    if (isDemoRecord) {
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? { ...c, content, updatedAt: 'Edited just now' }
            : {
                ...c,
                replies: c.replies?.map((r) =>
                  r.id === commentId ? { ...r, content, updatedAt: 'Edited just now' } : r
                ),
              }
        )
      )
      setEditingCommentId(null)
      setEditText('')
      showTemporaryNotice('Comment updated.')
      return
    }

    setBusyAction(true)
    setActionError(null)
    try {
      const res = await repositoryService.editComment(projectId, commentId, content)
      setComments(mapApiCommentsToUi(res.comments))
      setEditingCommentId(null)
      setEditText('')
      showTemporaryNotice('Comment updated.')
    } catch (err: any) {
      setActionError(err?.message || 'Unable to edit comment.')
    } finally {
      setBusyAction(false)
    }
  }

  // Handle Delete
  const handleDeleteComment = async (commentId: string) => {
    if (isDemoRecord) {
      setComments((prev) =>
        prev
          .filter((c) => c.id !== commentId)
          .map((c) => ({
            ...c,
            replies: c.replies?.filter((r) => r.id !== commentId) || [],
          }))
      )
      showTemporaryNotice('Comment removed.')
      return
    }

    setBusyAction(true)
    setActionError(null)
    try {
      const res = await repositoryService.deleteComment(projectId, commentId)
      setComments(mapApiCommentsToUi(res.comments))
      showTemporaryNotice('Comment deleted.')
    } catch (err: any) {
      setActionError(err?.message || 'Unable to delete comment.')
    } finally {
      setBusyAction(false)
    }
  }

  // Handle Like Comment
  const handleLikeComment = async (commentId: string) => {
    if (!isAuthenticated) {
      onRequireAuth()
      return
    }
    if (isDemoRecord) {
      setComments((prev) =>
        prev.map((c) => {
          if (c.id === commentId) {
            const liked = c.isLiked
            return {
              ...c,
              likesCount: liked ? Math.max(0, c.likesCount - 1) : c.likesCount + 1,
              isLiked: !liked,
            }
          }
          if (c.replies) {
            return {
              ...c,
              replies: c.replies.map((r) =>
                r.id === commentId
                  ? {
                      ...r,
                      likesCount: r.isLiked ? Math.max(0, r.likesCount - 1) : r.likesCount + 1,
                      isLiked: !r.isLiked,
                    }
                  : r
              ),
            }
          }
          return c
        })
      )
      return
    }

    try {
      const res = await repositoryService.toggleCommentLike(projectId, commentId)
      setComments(mapApiCommentsToUi(res.comments))
    } catch (err: any) {
      setActionError(err?.message || 'Unable to update comment like.')
    }
  }

  // Handle Report
  const handleReportComment = (commentId: string) => {
    if (reportedCommentIds.includes(commentId)) {
      showTemporaryNotice('Comment already flagged for moderation review.')
      return
    }
    setReportedCommentIds([...reportedCommentIds, commentId])
    showTemporaryNotice('Flagged for faculty moderation review.')
  }

  // Sort comments
  const sortedComments = [...comments].sort((a, b) => {
    if (sortBy === 'mostLiked') return b.likesCount - a.likesCount
    return 0
  })

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-[0_4px_20px_rgba(0,0,0,0.03)] space-y-8">
      {/* Action Notice Toast */}
      {actionNotice && (
        <div
          role="status"
          className="p-3 rounded-xl bg-[#6658FF]/10 text-[#6658FF] border border-[#6658FF]/20 text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-200"
        >
          <Check className="w-4 h-4 text-emerald-600" />
          <span>{actionNotice}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 text-rose-800 border border-rose-200 text-xs font-semibold"
        >
          {actionError}
        </div>
      )}

      {/* Like Bar, Bookmark & Community Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#6658FF]" />
            <h3 className="text-xl sm:text-2xl font-bold text-[#0B192C]">
              Community Discussion &amp; Feedback
            </h3>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Save reference projects, endorse academic work, and share constructive review feedback.
          </p>
        </div>

        {/* Dynamic Project Like & Bookmark Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void handleToggleBookmark()}
            aria-pressed={isBookmarked}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer disabled:opacity-60 ${
              isBookmarked
                ? 'bg-[#6658FF] text-white shadow-md shadow-[#6658FF]/25'
                : 'bg-slate-100 hover:bg-[#6658FF]/10 text-slate-700 hover:text-[#6658FF] border border-slate-200'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-white' : ''}`} />
            <span>{isBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
            <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[11px] bg-black/10 font-mono">
              {bookmarksCount}
            </span>
          </button>

          <button
            type="button"
            disabled={busyAction}
            onClick={() => void handleToggleLike()}
            aria-pressed={isLiked}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer disabled:opacity-60 ${
              isLiked
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25'
                : 'bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-600 border border-slate-200'
            }`}
          >
            <Heart className={`w-4 h-4 ${isLiked ? 'fill-white' : ''}`} />
            <span>{isLiked ? 'Liked' : 'Like Project'}</span>
            <span className="ml-1 px-1.5 py-0.5 rounded-full text-[11px] bg-black/10 font-mono">
              {likesCount}
            </span>
          </button>
        </div>
      </div>

      {/* New Comment Input Box */}
      <div className="space-y-3">
        <form onSubmit={(e) => void handleAddComment(e)} className="flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-[#6658FF]/10 border border-[#6658FF]/20 flex items-center justify-center text-[#6658FF] shrink-0 mt-1">
              <User className="w-4 h-4" />
            </div>
            <div className="flex-1 relative">
              <textarea
                value={newCommentText}
                onChange={(e) => setNewCommentText(e.target.value)}
                onFocus={() => {
                  if (!isAuthenticated) onRequireAuth()
                }}
                rows={3}
                placeholder={
                  isAuthenticated
                    ? 'Leave constructive technical feedback, ask a question, or praise the team...'
                    : 'Sign in to join the discussion and submit feedback...'
                }
                className="w-full p-3.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#6658FF]/40 focus:border-[#6658FF] placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pl-12">
            <span className="text-[11px] text-slate-400 font-medium">
              Academic etiquette: Keep discussions constructive and relevant.
            </span>

            <button
              type="submit"
              disabled={busyAction || (!newCommentText.trim() && isAuthenticated)}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-bold text-white bg-gradient-to-r from-[#2563EB] to-[#6658FF] hover:from-[#1D4ED8] hover:to-[#5546FF] transition-all cursor-pointer shadow-xs disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Comment</span>
            </button>
          </div>
        </form>
      </div>

      {/* Comments List & Sorting Bar */}
      <div className="space-y-5 pt-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#0B192C]">
            <MessageSquare className="w-4 h-4 text-[#6658FF]" />
            <span>{comments.length} Comments</span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Sort by:</span>
            <button
              type="button"
              onClick={() => setSortBy('newest')}
              className={`font-semibold cursor-pointer ${
                sortBy === 'newest' ? 'text-[#6658FF] underline' : 'text-slate-600'
              }`}
            >
              Newest
            </button>
            <span className="text-slate-300">•</span>
            <button
              type="button"
              onClick={() => setSortBy('mostLiked')}
              className={`font-semibold cursor-pointer ${
                sortBy === 'mostLiked' ? 'text-[#6658FF] underline' : 'text-slate-600'
              }`}
            >
              Most Liked
            </button>
          </div>
        </div>

        {/* Comment Cards */}
        {sortedComments.length > 0 ? (
          <div className="space-y-6">
            {sortedComments.map((comment) => (
              <div key={comment.id} className="space-y-3">
                <div className="flex items-start gap-3">
                  <img
                    src={comment.userAvatar}
                    alt={comment.userName}
                    className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-200 mt-0.5"
                  />

                  <div className="flex-1 min-w-0 bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80">
                    {/* User and timestamp */}
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-[#0B192C]">
                          {comment.userName}
                        </span>
                        {comment.userRole && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase bg-[#6658FF]/10 text-[#6658FF]">
                            {comment.userRole}
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400 font-mono">
                          {comment.createdAt}
                        </span>
                        {comment.updatedAt && (
                          <span className="text-[10px] text-slate-400 italic font-mono">
                            ({comment.updatedAt})
                          </span>
                        )}
                      </div>

                      {/* Comment Actions (Edit / Delete / Report) */}
                      <div className="flex items-center gap-1.5 text-slate-400">
                        {canModifyComment(comment.userId) ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCommentId(comment.id)
                                setEditText(comment.content)
                              }}
                              className="p-1 hover:text-[#6658FF] transition-colors cursor-pointer"
                              title="Edit comment"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => void handleDeleteComment(comment.id)}
                              className="p-1 hover:text-rose-500 transition-colors cursor-pointer"
                              title="Delete comment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleReportComment(comment.id)}
                            className={`p-1 transition-colors cursor-pointer ${
                              reportedCommentIds.includes(comment.id)
                                ? 'text-amber-500'
                                : 'hover:text-amber-500'
                            }`}
                            title="Report comment"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Content or Edit Box */}
                    {editingCommentId === comment.id ? (
                      <div className="space-y-2 mt-2">
                        <textarea
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          className="w-full p-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6658FF]/40"
                          rows={2}
                        />
                        <div className="flex items-center gap-2 justify-end">
                          <button
                            type="button"
                            onClick={() => setEditingCommentId(null)}
                            className="px-3 py-1 rounded-full text-xs text-slate-500 hover:bg-slate-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleSaveEdit(comment.id)}
                            className="px-4 py-1 rounded-full text-xs font-bold text-white bg-[#6658FF] hover:bg-[#5546FF] cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-normal">
                        {comment.content}
                      </p>
                    )}

                    {/* Interaction toolbar: Like + Reply */}
                    <div className="mt-3 flex items-center gap-4 text-xs font-semibold text-slate-500">
                      <button
                        type="button"
                        onClick={() => void handleLikeComment(comment.id)}
                        className={`flex items-center gap-1.5 transition-colors cursor-pointer ${
                          comment.isLiked ? 'text-[#6658FF]' : 'hover:text-slate-800'
                        }`}
                      >
                        <ThumbsUp className={`w-3.5 h-3.5 ${comment.isLiked ? 'fill-[#6658FF]' : ''}`} />
                        <span>{comment.likesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!isAuthenticated) {
                            onRequireAuth()
                            return
                          }
                          setReplyingToId(replyingToId === comment.id ? null : comment.id)
                        }}
                        className="flex items-center gap-1 hover:text-[#6658FF] transition-colors cursor-pointer"
                      >
                        <Reply className="w-3.5 h-3.5" />
                        <span>Reply</span>
                      </button>
                    </div>

                    {/* Inline Reply Form */}
                    {replyingToId === comment.id && (
                      <div className="mt-3 pt-3 border-t border-slate-200 space-y-2">
                        <textarea
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="Write a reply..."
                          rows={2}
                          className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6658FF]/40"
                        />
                        <div className="flex items-center gap-2 justify-end">
                          <button
                            type="button"
                            onClick={() => setReplyingToId(null)}
                            className="px-3 py-1 rounded-full text-xs text-slate-500 hover:bg-slate-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleAddReply(comment.id)}
                            className="px-4 py-1 rounded-full text-xs font-bold text-white bg-[#6658FF] cursor-pointer"
                          >
                            Post Reply
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Nested Replies */}
                {comment.replies && comment.replies.length > 0 && (
                  <div className="pl-11 space-y-3">
                    {comment.replies.map((reply) => (
                      <div key={reply.id} className="flex items-start gap-3">
                        <img
                          src={reply.userAvatar}
                          alt={reply.userName}
                          className="w-7 h-7 rounded-full object-cover ring-1 ring-slate-200 mt-0.5"
                        />
                        <div className="flex-1 bg-slate-50/60 p-3.5 rounded-2xl border border-slate-200/70">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-[#0B192C]">
                                {reply.userName}
                              </span>
                              {reply.userRole && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase bg-[#6658FF]/10 text-[#6658FF]">
                                  {reply.userRole}
                                </span>
                              )}
                              <span className="text-[10px] text-slate-400 font-mono">
                                {reply.createdAt}
                              </span>
                            </div>

                            {canModifyComment(reply.userId) && (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => void handleDeleteComment(reply.id)}
                                className="p-1 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                                title="Delete reply"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          <p className="text-xs text-slate-700 leading-relaxed font-normal">
                            {reply.content}
                          </p>
                          <div className="mt-2 flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                            <button
                              type="button"
                              onClick={() => void handleLikeComment(reply.id)}
                              className={`flex items-center gap-1 transition-colors cursor-pointer ${
                                reply.isLiked ? 'text-[#6658FF]' : 'hover:text-slate-800'
                              }`}
                            >
                              <ThumbsUp className={`w-3 h-3 ${reply.isLiked ? 'fill-[#6658FF]' : ''}`} />
                              <span>{reply.likesCount}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-slate-400 text-xs font-medium">
            No comments yet. Be the first to share your feedback on this project!
          </div>
        )}
      </div>
    </div>
  )
}

export default ProjectCommunitySection
