import React, { useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import {
  Menu,
  Headphones,
  Settings,
  Home,
  Wifi,
  WifiOff,
  Layers,
  FileText,
  AlertCircle,
  ExternalLink,
  UserCheck,
  Sparkles,
  CheckCircle2,
  Plus,
  LayoutDashboard,
  PanelRight,
} from 'lucide-react'
import type { Conversation, ChatMessage as ChatMessageType, MentorSettings } from '../types/aiMentor'
import {
  loadConversations,
  saveConversations,
  loadSettings,
  saveSettings,
  generateAcademicResponse,
} from '../services/aiMentorService'
import { aiMentorApiService, type ConversationContextData } from '../services/aiMentorApiService'
import { aiEvaluationApiService } from '../services/aiEvaluationApiService'
import { aiProposalApiService } from '../services/aiProposalApiService'
import { authService } from '../services/authService'
import {
  workspaceApiService,
  type WorkspaceBundle,
  type WorkspaceSummaryCard,
} from '../services/workspaceApiService'
import { repositoryService } from '../services/repositoryService'
import { RequestGuidanceModal } from '../components/connections/RequestGuidanceModal'
import type { MessageFeedbackPayload, StoredFeedbackState } from '../components/ai-mentor/ChatMessage'
import type {
  EvaluationRecord,
  DecisionStatus,
  ProjectConstraints,
  FinalScope,
} from '../services/aiEvaluationApiService'
import AIMentorSidebar from '../components/ai-mentor/AIMentorSidebar'
import WelcomeScreen from '../components/ai-mentor/WelcomeScreen'
import ChatConversation from '../components/ai-mentor/ChatConversation'
import MessageComposer from '../components/ai-mentor/MessageComposer'
import VoiceModePreview from '../components/ai-mentor/VoiceModePreview'
import AIMentorSettingsModal from '../components/ai-mentor/AIMentorSettingsModal'
import { ProjectContextPanel } from '../components/ai-mentor/ProjectContextPanel'
import { FeatureEvaluationCards } from '../components/ai-mentor/FeatureEvaluationCards'
import { FinalScopeModal } from '../components/ai-mentor/FinalScopeModal'
import { ThemeSwitcher } from '../components/ui/ThemeSwitcher'
import { ProjectAssessmentModal } from '../components/ai-mentor/ProjectAssessmentModal'

export const AIMentorPage: React.FC = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations())
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [conversationContext, setConversationContext] = useState<ConversationContextData | null>(null)
  const [settings, setSettings] = useState<MentorSettings>(() => loadSettings())

  // Backend connection status
  const [backendStatus, setBackendStatus] = useState<{
    isConnected: boolean
    providerName?: string
    providerMode?: 'LIVE' | 'DETERMINISTIC_FALLBACK'
    activeModel?: string
    fallbackProvider?: string
    liveProviderConfigured?: boolean
    dailyLiveLimitPerUser?: number
    quotaRemaining?: number
    quotaLimit?: number
    databasePersistent?: boolean
    databaseMode?: string
  }>({ isConnected: false })

  // Feature Evaluation Engine states
  const [currentEvaluation, setCurrentEvaluation] = useState<EvaluationRecord | null>(null)
  const [isScopeModalOpen, setIsScopeModalOpen] = useState(false)
  const [isAssessmentModalOpen, setIsAssessmentModalOpen] = useState(false)
  const [isEvaluating, setIsEvaluating] = useState(false)
  const [isGeneratingProposal, setIsGeneratingProposal] = useState(false)
  const [workspaceError, setWorkspaceError] = useState<string | null>(null)
  const [feedbackByMessageId, setFeedbackByMessageId] = useState<Record<string, StoredFeedbackState>>({})
  const [guidanceTarget, setGuidanceTarget] = useState<{
    projectId: string
    projectTitle: string
    seniorId: string
    seniorName: string
  } | null>(null)

  // UI state
  const currentUser = authService.getCurrentUser()
  const [isOpenMobile, setIsOpenMobile] = useState(false)
  const [isCollapsedDesktop, setIsCollapsedDesktop] = useState(false)
  const [isVoiceOpen, setIsVoiceOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)

  // Authorized Project Workspace Context state
  const [contextPanelOpen, setContextPanelOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : false
  )
  const urlProjectId = new URLSearchParams(location.search).get('projectId') || ''
  const [workspaces, setWorkspaces] = useState<WorkspaceSummaryCard[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>(urlProjectId)
  const [projectBundle, setProjectBundle] = useState<WorkspaceBundle | null>(null)
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState(false)
  const [workspaceContextError, setWorkspaceContextError] = useState<string | null>(null)

  const stopGenerationRef = useRef(false)
  const abortControllerRef = useRef<AbortController | null>(null)
  const initialPromptHandledRef = useRef(false)
  const restoredProjectIdRef = useRef<string | null>(urlProjectId || null)
  const workspacesRef = useRef<WorkspaceSummaryCard[]>([])

  useEffect(() => {
    const paramId = new URLSearchParams(location.search).get('projectId') || ''
    if (paramId && paramId !== restoredProjectIdRef.current) {
      restoredProjectIdRef.current = paramId
      setSelectedProjectId(paramId)
      setContextPanelOpen(true)
    }
  }, [location.search])

  const loadAuthorizedWorkspaces = async () => {
    if (!authService.getCurrentUser()) return
    setIsLoadingWorkspace(true)
    setWorkspaceContextError(null)
    try {
      const list = await workspaceApiService.listMyWorkspaces()
      workspacesRef.current = list
      setWorkspaces(list)
      const explicitId = restoredProjectIdRef.current || new URLSearchParams(location.search).get('projectId')
      if (explicitId) {
        setSelectedProjectId(explicitId)
      } else if (list.length > 0) {
        setSelectedProjectId((prev) =>
          prev && list.some((w) => w.projectId === prev) ? prev : list[0].projectId
        )
      } else {
        setSelectedProjectId('')
        setProjectBundle(null)
      }
    } catch (err: any) {
      setWorkspaceContextError(err?.message || 'Unable to load authorized project workspaces.')
    } finally {
      setIsLoadingWorkspace(false)
    }
  }

  const currentUserId = currentUser?.id || ''
  useEffect(() => {
    if (currentUserId) {
      void loadAuthorizedWorkspaces()
    }
  }, [currentUserId])

  useEffect(() => {
    let active = true
    if (!selectedProjectId || !authService.getCurrentUser()) {
      return
    }
    const fetchBundle = async () => {
      setIsLoadingWorkspace(true)
      setWorkspaceContextError(null)
      try {
        const bundle = await workspaceApiService.getWorkspace(selectedProjectId)
        if (active) setProjectBundle(bundle)
      } catch (err: any) {
        try {
          const repoProj = await repositoryService.getProjectById(selectedProjectId)
          if (active && repoProj) {
            const techItems = Array.isArray(repoProj.technologyStack)
              ? repoProj.technologyStack
              : (repoProj.technologies || []).map((name) => ({ name }))
            const dossierBundle: WorkspaceBundle = {
              project: {
                id: repoProj.id,
                title: repoProj.title,
                abstract: repoProj.abstract || '',
                problemStatement: repoProj.problemStatement || repoProj.abstract || '',
                objectives: repoProj.objectives || [],
                scope: undefined,
                features: repoProj.features || [],
                technologyStack: techItems,
                expectedOutcomes: undefined,
                projectType: 'REPOSITORY_DOSSIER',
                academicYear: repoProj.academicYear,
                semester: repoProj.semester,
                department: repoProj.department,
                academicStatus: repoProj.publicationStatus || 'PUBLISHED',
                publicationStatus: repoProj.publicationStatus || 'PUBLISHED',
                githubUrl: repoProj.githubUrl,
                demoUrl: repoProj.demoUrl,
                backendDeploymentUrl: repoProj.backendDeploymentUrl,
                documentationUrl: repoProj.documentationUrl,
                facultyGuide: repoProj.facultyGuide,
              },
              proposal: null,
              team: null,
              schedule: null,
              tasks: [],
              discussions: [],
              auditHistory: [],
              learningConcepts: [],
              progress: {
                taskCompletionPercent: 0,
                milestoneCompletionPercent: 0,
                overallProgressPercent: 0,
                academicStatus: repoProj.publicationStatus || 'PUBLISHED',
                totalTasks: 0,
                completedTasks: 0,
                inProgressTasks: 0,
                inReviewTasks: 0,
                todoTasks: 0,
                backlogTasks: 0,
                blockedTasks: 0,
                overdueTasks: 0,
                upcomingDeadlines: [],
                completedMilestones: 0,
                totalMilestones: 0,
                pendingReviews: 0,
                health: 'ON_TRACK',
                healthReasons: [],
                recommendedNextAction: 'Ask architecture, database, setup, or viva questions about this published dossier.',
              },
            }
            setProjectBundle(dossierBundle)
            setWorkspaces((prev) => {
              if (prev.some((w) => w.projectId === repoProj.id)) return prev
              return [
                ...prev,
                {
                  projectId: repoProj.id,
                  title: `${repoProj.title} (Published)`,
                  projectType: 'REPOSITORY_DOSSIER',
                  academicStatus: repoProj.publicationStatus || 'PUBLISHED',
                  publicationStatus: repoProj.publicationStatus || 'PUBLISHED',
                  facultyGuideName: repoProj.facultyGuide?.name || 'Recorded Mentor',
                  scheduleId: null,
                  progress: dossierBundle.progress,
                },
              ]
            })
            return
          }
        } catch {
          // Fall through to original workspace error if project is not publicly readable
        }
        if (active) {
          setProjectBundle(null)
          setWorkspaceContextError(err?.message || 'Failed to load workspace details.')
        }
      } finally {
        if (active) setIsLoadingWorkspace(false)
      }
    }
    void fetchBundle()
    return () => {
      active = false
    }
  }, [selectedProjectId])

  const syncConversationWorkspace = async (convId: string) => {
    try {
      const [ctx, fbMap] = await Promise.all([
        aiMentorApiService.getConversationContext(convId).catch(() => null),
        aiMentorApiService.getConversationFeedback(convId).catch(() => ({})),
      ])
      setConversationContext(ctx)
      setFeedbackByMessageId(fbMap || {})

      if (ctx?.activeProjectId) {
        restoredProjectIdRef.current = ctx.activeProjectId
        setSelectedProjectId(ctx.activeProjectId)
      }

      if (ctx?.activeEvaluationId) {
        const evalRec = await aiEvaluationApiService.getLatestByConversation(convId).catch(() => null)
        setCurrentEvaluation(evalRec)
      } else {
        setCurrentEvaluation(null)
      }
    } catch {
      // Keep existing state on transient error
    }
  }

  const isOfflineDraftId = (id: string) =>
    id.startsWith('local-conv-') ||
    id === 'conv-today-1' ||
    id === 'conv-today-2' ||
    id === 'conv-yesterday-1' ||
    id === 'conv-week-1'

  const handleSubmitFeedback = async (messageId: string, payload: MessageFeedbackPayload) => {
    setFeedbackByMessageId((prev) => ({ ...prev, [messageId]: payload }))
    if (backendStatus.isConnected && activeConversationId && !isOfflineDraftId(activeConversationId)) {
      await aiMentorApiService.submitMessageFeedback(activeConversationId, messageId, payload)
    }
  }

  // Probe backend status on mount and sync remote conversations if available
  useEffect(() => {
    let isMounted = true

    aiMentorApiService.checkStatus().then(async (status) => {
      if (!isMounted) return
      if (status.connected) {
        setBackendStatus({
          isConnected: true,
          providerName: status.activeProvider,
          providerMode: status.providerMode,
          activeModel: status.activeModel,
          fallbackProvider: status.fallbackProvider,
          liveProviderConfigured: status.liveProviderConfigured,
          dailyLiveLimitPerUser: status.dailyLiveLimitPerUser,
          databasePersistent: status.database?.persistent,
          databaseMode: status.database?.mode,
        })
        aiMentorApiService.getQuota().then((q) => {
          if (isMounted && q) {
            setBackendStatus((prev) => ({
              ...prev,
              quotaRemaining: q.remaining,
              quotaLimit: q.limit,
            }))
          }
        })
        if (status.database && !status.database.persistent) {
          setWorkspaceError(
            status.database.mode === 'in-memory-dev-fallback'
              ? 'Running in temporary development fallback mode (MongoDB disconnected). Changes will not survive server restart.'
              : 'Persistent database storage (MongoDB) is unavailable. Saving conversations and proposals is blocked.'
          )
        }
        try {
          const [remoteConvs, remoteProfile] = await Promise.all([
            aiMentorApiService.listConversations(),
            aiMentorApiService.getLearningProfile(),
          ])
          if (isMounted) {
            setConversations(remoteConvs)
            const savedId = sessionStorage.getItem('cph_active_mentor_conv')
            if (savedId && remoteConvs.some((rc) => rc.id === savedId)) {
              setActiveConversationId(savedId)
              try {
                const { messages } = await aiMentorApiService.getConversation(savedId)
                if (isMounted) {
                  setConversations((prev) =>
                    prev.map((c) => (c.id === savedId ? { ...c, messages } : c))
                  )
                  syncConversationWorkspace(savedId)
                }
              } catch {
                // Allow manual selection if restore fetch fails
              }
            }
          }
          if (isMounted && remoteProfile) {
            setSettings((prev) => ({
              ...prev,
              explanationLevel: remoteProfile.explanationLevel || prev.explanationLevel,
              explanationStyle: remoteProfile.explanationStyle || prev.explanationStyle,
              voiceLanguage: remoteProfile.preferredLanguage || prev.voiceLanguage,
              teamSize: remoteProfile.defaultConstraints?.teamSize ?? prev.teamSize,
              durationWeeks: remoteProfile.defaultConstraints?.durationWeeks ?? prev.durationWeeks,
            }))
          }
        } catch (err: any) {
          if (isMounted && err?.message) {
            setWorkspaceError(err.message)
          }
        }
      } else {
        setBackendStatus({ isConnected: false })
      }
    })

    return () => {
      isMounted = false
    }
  }, [])

  // Sync conversations to localStorage for offline reliability
  useEffect(() => {
    saveConversations(conversations)
  }, [conversations])

  // Get active conversation
  const activeConversation = conversations.find((c) => c.id === activeConversationId)

  // Handle switching or starting new conversation
  const handleNewConversation = async () => {
    setWorkspaceError(null)
    setCurrentEvaluation(null)
    setConversationContext(null)

    if (backendStatus.isConnected) {
      try {
        const remote = await aiMentorApiService.createConversation(
          'New Academic Consultation',
          selectedProjectId || undefined
        )
        setConversations((prev) => [remote, ...prev])
        setActiveConversationId(remote.id)
        try {
          sessionStorage.setItem('cph_active_mentor_conv', remote.id)
        } catch {
          // ignore storage failure
        }
        setIsGenerating(false)
        return
      } catch (err) {
        console.warn('Backend create conversation failed, falling back locally', err)
      }
    }

    const newConv: Conversation = {
      id: `local-conv-${Date.now()}`,
      title: 'New Academic Consultation',
      createdAt: 'Today',
      updatedAt: 'Just now',
      group: 'Today',
      messages: [],
    }
    setConversations((prev) => [newConv, ...prev])
    setActiveConversationId(newConv.id)
    setIsGenerating(false)
  }

  // Handle selecting an existing conversation and fetching messages + context + evaluation
  const handleSelectConversation = async (id: string) => {
    setActiveConversationId(id)
    try {
      sessionStorage.setItem('cph_active_mentor_conv', id)
    } catch {
      // ignore storage failure
    }
    setIsGenerating(false)
    setWorkspaceError(null)
    setCurrentEvaluation(null)
    setConversationContext(null)

    if (backendStatus.isConnected) {
      try {
        const { messages } = await aiMentorApiService.getConversation(id)
        setConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, messages } : c))
        )
        await syncConversationWorkspace(id)
      } catch (err: any) {
        setWorkspaceError(err?.message || 'Could not load saved conversation from server.')
      }
    }
  }

  // Handle renaming a conversation
  const handleRenameConversation = async (id: string, newTitle: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: newTitle, updatedAt: 'Just now' } : c))
    )

    if (backendStatus.isConnected) {
      try {
        await aiMentorApiService.renameConversation(id, newTitle)
      } catch (err) {
        console.warn('Remote rename failed', err)
      }
    }
  }

  // Handle deleting a conversation
  const handleDeleteConversation = async (id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id))
    if (activeConversationId === id) {
      setActiveConversationId(null)
    }

    if (backendStatus.isConnected) {
      try {
        await aiMentorApiService.deleteConversation(id)
      } catch (err) {
        console.warn('Remote delete failed', err)
      }
    }
  }

  // Clear all conversations
  const handleClearAllHistory = () => {
    setConversations([])
    setActiveConversationId(null)
    localStorage.removeItem('campusprojecthub_ai_mentor_conversations')
  }

  // Handle saving settings (persists locally and syncs to backend Student Learning Profile)
  const handleSaveSettings = (newSettings: MentorSettings) => {
    setSettings(newSettings)
    saveSettings(newSettings)
    if (backendStatus.isConnected) {
      aiMentorApiService.updateLearningProfile({
        explanationLevel: newSettings.explanationLevel,
        explanationStyle: newSettings.explanationStyle,
        preferredLanguage: newSettings.voiceLanguage || 'auto',
        defaultConstraints: {
          teamSize: newSettings.teamSize,
          durationWeeks: newSettings.durationWeeks,
        },
      })
    }
  }

  // Stop generation control
  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    stopGenerationRef.current = true
    setIsGenerating(false)
  }

  // Feature Evaluation Handlers
  const handleRunEvaluation = async (
    constraints: Partial<ProjectConstraints>,
    proposedFeatures?: string[],
    projectMeta?: { projectTitle?: string; problemStatement?: string },
    targetConversationId?: string
  ) => {
    setIsEvaluating(true)
    setWorkspaceError(null)
    const convIdForEval = targetConversationId || activeConversationId || undefined
    const resolvedTitle =
      projectMeta?.projectTitle ||
      conversationContext?.currentProjectIdea ||
      (activeConversation?.title && activeConversation.title !== 'New Project Consultation'
        ? activeConversation.title
        : 'CampusProjectHub')

    try {
      if (currentEvaluation && (!projectMeta?.projectTitle || projectMeta.projectTitle === currentEvaluation.projectTitle)) {
        const updated = await aiEvaluationApiService.reassess(
          currentEvaluation.id,
          constraints,
          proposedFeatures
        )
        setCurrentEvaluation(updated)
      } else {
        const created = await aiEvaluationApiService.createEvaluation({
          projectTitle: resolvedTitle,
          problemStatement: projectMeta?.problemStatement,
          conversationId: convIdForEval,
          constraints: {
            ...(conversationContext?.teamSize ? { teamSize: conversationContext.teamSize } : {}),
            ...(conversationContext?.technicalExperience
              ? { technicalExperience: conversationContext.technicalExperience }
              : {}),
            ...(conversationContext?.preferredTechnologies?.length
              ? { languagesAndFrameworks: conversationContext.preferredTechnologies }
              : {}),
            ...constraints,
          },
          proposedFeatures:
            proposedFeatures && proposedFeatures.length > 0
              ? proposedFeatures
              : conversationContext?.proposedFeatures?.length
              ? conversationContext.proposedFeatures
              : undefined,
        })
        setCurrentEvaluation(created)
      }
    } catch (err: any) {
      setWorkspaceError(err?.message || 'Failed to run feature evaluation.')
    } finally {
      setIsEvaluating(false)
    }
  }

  const handleRecordDecision = async (
    featureId: string,
    decision: DecisionStatus,
    modifiedScope?: string
  ) => {
    if (!currentEvaluation) return
    setWorkspaceError(null)
    try {
      const updated = await aiEvaluationApiService.recordDecision(
        currentEvaluation.id,
        featureId,
        decision,
        modifiedScope
      )
      setCurrentEvaluation(updated)
    } catch (err: any) {
      setWorkspaceError(err?.message || 'Failed to record student decision.')
    }
  }

  const handleOpenScopeModal = async () => {
    if (!currentEvaluation) return
    setIsEvaluating(true)
    setWorkspaceError(null)
    try {
      const updated = await aiEvaluationApiService.generateFinalScope(currentEvaluation.id)
      setCurrentEvaluation(updated)
      setIsScopeModalOpen(true)
    } catch (err: any) {
      setWorkspaceError(err?.message || 'Failed to generate final scope.')
    } finally {
      setIsEvaluating(false)
    }
  }

  const handleSaveFinalScope = async (updates: Partial<FinalScope>) => {
    if (!currentEvaluation) return
    setWorkspaceError(null)
    try {
      const updated = await aiEvaluationApiService.updateFinalScope(currentEvaluation.id, updates)
      setCurrentEvaluation(updated)
    } catch (err: any) {
      setWorkspaceError(err?.message || 'Failed to save final scope.')
    }
  }

  const handleOpenProposalGenerator = async () => {
    if (conversationContext?.activeProposalId) {
      navigate(`/ai-mentor/proposals/${conversationContext.activeProposalId}`)
      return
    }
    setIsGeneratingProposal(true)
    setWorkspaceError(null)
    try {
      const prop = await aiProposalApiService.generateProposal({
        projectTitle:
          currentEvaluation?.projectTitle ||
          conversationContext?.currentProjectIdea ||
          'CampusProjectHub: AI-Powered Academic Project Management Platform',
        documentType: 'MINI_PROJECT_PROPOSAL',
        sourceEvaluationId: currentEvaluation?.id,
      })
      navigate(`/ai-mentor/proposals/${prop.id}`)
    } catch (err: any) {
      setWorkspaceError('Failed to launch proposal generator: ' + (err?.message || 'Unknown error'))
    } finally {
      setIsGeneratingProposal(false)
    }
  }

  // Send message flow (streaming from backend if connected, fallback locally if offline)
  const handleSendMessage = async (text: string): Promise<boolean> => {
    const trimmed = text.trim()
    if (!trimmed || isGenerating) return false
    if (trimmed.length > 4000) {
      setWorkspaceError('Message exceeds the 4000-character limit. Please shorten your prompt.')
      return false
    }

    setWorkspaceError(null)

    const lower = trimmed.toLowerCase()
    if (
      lower.includes('evaluate') &&
      (lower.includes('feature') || lower.includes('campusprojecthub') || lower.includes('scope'))
    ) {
      handleRunEvaluation({})
    }

    const now = new Date()
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

    const userMsg: ChatMessageType = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: timeStr,
    }

    let targetConvId = activeConversationId

    // If no active conversation exists, create one immediately
    if (!targetConvId || !activeConversation) {
      const newTitle = trimmed.length > 44 ? `${trimmed.substring(0, 42)}...` : trimmed

      if (backendStatus.isConnected) {
        try {
          const remoteConv = await aiMentorApiService.createConversation(
            newTitle,
            selectedProjectId || undefined
          )
          targetConvId = remoteConv.id
          setConversations((prev) => [{ ...remoteConv, messages: [userMsg] }, ...prev])
          setActiveConversationId(remoteConv.id)
          try {
            sessionStorage.setItem('cph_active_mentor_conv', remoteConv.id)
          } catch {
            // ignore storage failure
          }
        } catch (err: any) {
          setWorkspaceError(err?.message || 'Unable to create conversation on server.')
          return false
        }
      } else {
        const fallbackConv: Conversation = {
          id: `local-conv-${Date.now()}`,
          title: newTitle || 'Project Consultation',
          createdAt: 'Today',
          updatedAt: 'Just now',
          group: 'Today',
          messages: [userMsg],
        }
        setConversations((prev) => [fallbackConv, ...prev])
        setActiveConversationId(fallbackConv.id)
        targetConvId = fallbackConv.id
      }
    } else {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === targetConvId) {
            const shouldRename =
              c.title === 'New Academic Consultation' || c.title === 'New Project Consultation'
            const updatedTitle = shouldRename
              ? trimmed.length > 44
                ? `${trimmed.substring(0, 42)}...`
                : trimmed
              : c.title
            return {
              ...c,
              title: updatedTitle,
              updatedAt: 'Just now',
              messages: [...c.messages, userMsg],
            }
          }
          return c
        })
      )
    }

    // Begin generating mentor response
    setIsGenerating(true)
    stopGenerationRef.current = false
    abortControllerRef.current = new AbortController()

    // 1. STREAMING FROM REAL BACKEND (When connected)
    if (backendStatus.isConnected && targetConvId) {
      let remoteTargetConvId = targetConvId
      if (isOfflineDraftId(targetConvId)) {
        try {
          const newRemote = await aiMentorApiService.createConversation(
            trimmed.slice(0, 42) || 'Project Consultation',
            selectedProjectId || undefined
          )
          remoteTargetConvId = newRemote.id
          setActiveConversationId(newRemote.id)
          setConversations((prev) =>
            prev.map((c) => (c.id === targetConvId ? { ...c, id: newRemote.id } : c))
          )
        } catch {
          // Continue with existing conversation ID if remote creation fails
        }
      }

      const assistantMsgId = `assistant-${Date.now()}`
      let streamText = ''

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id === remoteTargetConvId || c.id === targetConvId) {
            const pendingMsg: ChatMessageType = {
              id: assistantMsgId,
              role: 'assistant',
              content: '',
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              status: 'pending',
            }
            return {
              ...c,
              messages: [...c.messages, pendingMsg],
            }
          }
          return c
        })
      )

      await aiMentorApiService.streamMessage(
        remoteTargetConvId,
        trimmed,
        {
          onToken: (token) => {
            streamText += token
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id === remoteTargetConvId || c.id === targetConvId) {
                  return {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId ? { ...m, content: streamText } : m
                    ),
                  }
                }
                return c
              })
            )
          },
          onDone: (finalAssistantMsg) => {
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id === remoteTargetConvId || c.id === targetConvId) {
                  return {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId ? { ...finalAssistantMsg, status: 'completed' } : m
                    ),
                  }
                }
                return c
              })
            )
            setIsGenerating(false)
            syncConversationWorkspace(remoteTargetConvId)
            aiMentorApiService.getQuota().then((q) => {
              if (q) {
                setBackendStatus((prev) => ({
                  ...prev,
                  quotaRemaining: q.remaining,
                  quotaLimit: q.limit,
                }))
              }
            })
          },
          onAbort: () => {
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id === remoteTargetConvId || c.id === targetConvId) {
                  const hasPartial = streamText.trim().length > 0
                  return {
                    ...c,
                    messages: hasPartial
                      ? c.messages.map((m) =>
                          m.id === assistantMsgId
                            ? { ...m, content: streamText, status: 'interrupted' }
                            : m
                        )
                      : c.messages.filter((m) => m.id !== assistantMsgId),
                  }
                }
                return c
              })
            )
            setIsGenerating(false)
          },
          onError: (err) => {
            const reason = err?.message || 'Unable to reach AI Mentor service or persistent database.'
            setWorkspaceError(reason)
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id === remoteTargetConvId || c.id === targetConvId) {
                  return {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId
                        ? {
                            ...m,
                            content: reason,
                            status: 'failed',
                          }
                        : m
                    ),
                  }
                }
                return c
              })
            )
            setIsGenerating(false)
          },
        },
        abortControllerRef.current.signal,
        { projectId: selectedProjectId || undefined }
      )
      return true
    }

    // 2. OFFLINE / LOCAL SIMULATED STREAMING FALLBACK
    const responseTemplate = generateAcademicResponse(trimmed, settings)

    setTimeout(() => {
      if (stopGenerationRef.current) return

      const assistantMsg: ChatMessageType = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: responseTemplate.content,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        suggestedFollowUps: responseTemplate.suggestedFollowUps,
        codeSnippet: responseTemplate.codeSnippet,
        status: 'completed',
      }

      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? { ...c, messages: [...c.messages, assistantMsg], updatedAt: 'Just now' }
            : c
        )
      )
      setIsGenerating(false)
    }, 900)
    return true
  }

  // Handle clicking a card from the WelcomeScreen
  const handleSelectSuggestion = (prompt: string, title: string) => {
    void handleSendMessage(prompt).then((sent) => {
      if (sent && activeConversationId) {
        void handleRenameConversation(activeConversationId, title)
      }
    })
  }

  // Handle retrying a failed message
  const handleRetryMessage = (failedMsg: ChatMessageType) => {
    if (activeConversation && !isGenerating) {
      const msgIndex = activeConversation.messages.findIndex((m) => m.id === failedMsg.id)
      const userMsg = msgIndex > 0 ? activeConversation.messages[msgIndex - 1] : null
      if (userMsg && userMsg.role === 'user') {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConversation.id
              ? { ...c, messages: c.messages.filter((m) => m.id !== failedMsg.id && m.id !== userMsg.id) }
              : c
          )
        )
        void handleSendMessage(userMsg.content)
      }
    }
  }

  // Handle regenerating an assistant response from its preceding prompt
  const handleRegenerateResponse = (assistantMsg: ChatMessageType) => {
    if (activeConversation && !isGenerating) {
      const msgIndex = activeConversation.messages.findIndex((m) => m.id === assistantMsg.id)
      let userPrompt = ''
      for (let i = msgIndex - 1; i >= 0; i--) {
        if (activeConversation.messages[i].role === 'user') {
          userPrompt = activeConversation.messages[i].content
          break
        }
      }
      if (userPrompt) {
        void handleSendMessage(userPrompt)
      }
    }
  }

  // Handle incoming initialPrompt from IdeaSimilarityModal
  useEffect(() => {
    const state = location.state as { initialPrompt?: string; title?: string } | null
    if (state?.initialPrompt && backendStatus.isConnected && !initialPromptHandledRef.current) {
      initialPromptHandledRef.current = true
      handleSendMessage(state.initialPrompt)
    }
  }, [location.state, backendStatus.isConnected])

  // Determine if active view is WelcomeScreen or ChatConversation
  const showWelcome = !activeConversation || activeConversation.messages.length === 0

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 antialiased font-sans selection:bg-[#6658FF]/20 selection:text-[#6658FF]">
      {/* 1. Left Collapsible Sidebar */}
      <AIMentorSidebar
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={handleSelectConversation}
        onNewConversation={handleNewConversation}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        onOpenSettings={() => setIsSettingsOpen(true)}
        isOpenMobile={isOpenMobile}
        onCloseMobile={() => setIsOpenMobile(false)}
        isCollapsedDesktop={isCollapsedDesktop}
        onToggleCollapseDesktop={() => setIsCollapsedDesktop(!isCollapsedDesktop)}
      />

      {/* 2. Main Workspace Layout */}
      <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
        {/* Top Workspace Header Bar */}
        <header className="h-14 px-3 sm:px-5 bg-white dark:bg-zinc-950 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0 z-10">
          {/* Left: Mobile Toggle, Title & Runtime Provider Status */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsOpenMobile(true)}
              className="md:hidden p-1.5 rounded-lg text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer shrink-0"
              aria-label="Open sidebar drawer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="min-w-0 flex items-center gap-2">
              <h1 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate max-w-[160px] sm:max-w-[260px] lg:max-w-sm">
                {activeConversation ? activeConversation.title : 'AI Mentor'}
              </h1>

              {backendStatus.isConnected ? (
                (() => {
                  const pname = (backendStatus.providerName || '').toLowerCase()
                  const isLive =
                    backendStatus.providerMode === 'LIVE' ||
                    Boolean(
                      backendStatus.liveProviderConfigured &&
                        pname &&
                        !pname.includes('mock') &&
                        !pname.includes('fallback')
                    )
                  const quotaNote =
                    typeof backendStatus.quotaRemaining === 'number' &&
                    typeof backendStatus.quotaLimit === 'number'
                      ? ` • ${backendStatus.quotaRemaining}/${backendStatus.quotaLimit} live left today`
                      : ''
                  return (
                    <span
                      title={
                        isLive
                          ? `Live external AI provider connected (${backendStatus.providerName}${
                              backendStatus.activeModel ? ` • ${backendStatus.activeModel}` : ''
                            })${
                              backendStatus.fallbackProvider &&
                              backendStatus.fallbackProvider !== 'none'
                                ? ` with automatic ${backendStatus.fallbackProvider} fallback`
                                : ''
                            }${quotaNote}`
                          : 'Fallback Mode (Deterministic Mock AI engine — zero external paid API calls)'
                      }
                      className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border shrink-0 ${
                        isLive
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                          : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/70'
                      }`}
                    >
                      <Wifi className="w-2.5 h-2.5" />
                      <span>
                        {isLive
                          ? `Live AI (${backendStatus.providerName})${quotaNote}`
                          : 'Fallback Mode (Mock)'}
                      </span>
                    </span>
                  )
                })()
              ) : (
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70 shrink-0">
                  <WifiOff className="w-2.5 h-2.5" />
                  <span>Offline Preview</span>
                </span>
              )}
            </div>
          </div>

          {/* Right: Compact Action Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {!showWelcome && (
              <button
                type="button"
                onClick={handleNewConversation}
                aria-label="New conversation"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-900 border border-slate-200 dark:border-zinc-800 transition-colors cursor-pointer shrink-0"
                title="Start a fresh conversation"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">New Chat</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setContextPanelOpen((prev) => !prev)}
              aria-label="Toggle project context panel"
              aria-expanded={contextPanelOpen}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer shrink-0 ${
                contextPanelOpen
                  ? 'bg-[#6658FF]/10 text-[#6658FF] dark:text-indigo-300 border-[#6658FF]/30 dark:border-indigo-500/40'
                  : 'bg-white dark:bg-zinc-950 text-slate-700 dark:text-zinc-200 border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-900'
              }`}
              title="Inspect linked project context"
            >
              <PanelRight className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">Project Context</span>
              {selectedProjectId && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsAssessmentModalOpen(true)}
              aria-label="Open Feature Evaluation"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-900 border border-slate-200 dark:border-zinc-800 transition-colors cursor-pointer shrink-0"
              title="7-Dimensional Feature Evaluation"
            >
              <Layers className="w-3.5 h-3.5 text-[#6658FF] dark:text-indigo-400 shrink-0" />
              <span className="hidden xl:inline">Evaluate Scope</span>
            </button>

            <button
              type="button"
              onClick={handleOpenProposalGenerator}
              disabled={isGeneratingProposal}
              aria-label="Open Academic Proposal Generator"
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-900 border border-slate-200 dark:border-zinc-800 transition-colors cursor-pointer shrink-0"
              title="Generate Academic Proposal"
            >
              <FileText className="w-3.5 h-3.5 text-[#6658FF] dark:text-indigo-400 shrink-0" />
              <span className="hidden xl:inline">
                {isGeneratingProposal ? 'Generating...' : 'Proposal'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsVoiceOpen(true)}
              aria-label="Open AI Voice Mode"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-900 border border-slate-200 dark:border-zinc-800 transition-colors cursor-pointer shrink-0"
              title="Open AI Voice Mode"
            >
              <Headphones className="w-3.5 h-3.5 text-[#6658FF] dark:text-indigo-400 shrink-0" />
              <span className="hidden xl:inline">Voice</span>
            </button>

            <ThemeSwitcher compact />

            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="p-1.5 rounded-lg text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors shrink-0 cursor-pointer"
              title="AI Mentor Settings"
              aria-label="AI Mentor Settings"
            >
              <Settings className="w-4 h-4" />
            </button>

            <Link
              to={currentUser ? '/dashboard' : '/'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-zinc-300 hover:text-[#6658FF] dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors shrink-0"
              title={currentUser ? 'Back to Dashboard' : 'Back to Home'}
            >
              {currentUser ? (
                <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Home className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">{currentUser ? 'Dashboard' : 'Home'}</span>
            </Link>
          </div>
        </header>

        {/* Split Main Content Area: Chat Workspace + Collapsible Project Context Panel */}
        <div className="flex-1 overflow-hidden flex min-h-0">
          <main className="flex-1 overflow-hidden flex flex-col relative bg-slate-50/40 dark:bg-zinc-950 min-w-0">
            <div className="flex-1 overflow-y-auto flex flex-col">
              {/* API Error Banner */}
              {workspaceError && (
                <div className="px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto w-full pt-3">
                  <div
                    role="alert"
                    aria-live="polite"
                    className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      <span>{workspaceError}</span>
                    </div>
                    <button
                      type="button"
                      aria-label="Dismiss error banner"
                      onClick={() => setWorkspaceError(null)}
                      className="font-semibold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer shrink-0"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {/* Unified Student Project Workflow Context Strip */}
              {(conversationContext?.currentProjectIdea ||
                conversationContext?.matchedRepositoryProject ||
                currentEvaluation) && (
                <div className="px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto w-full pt-3">
                  <div className="bg-white dark:bg-zinc-900 rounded-xl border border-slate-200 dark:border-zinc-800 p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      {conversationContext?.currentProjectIdea && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800/70 font-medium max-w-xs truncate">
                          <Sparkles className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          <span className="truncate">Idea: {conversationContext.currentProjectIdea}</span>
                        </span>
                      )}

                      {conversationContext?.matchedRepositoryProject && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800/70 font-medium">
                          <span>
                            Match: <strong>{conversationContext.matchedRepositoryProject.title}</strong>
                          </span>
                          {conversationContext.matchedRepositoryProject.sourceUrl && (
                            <Link
                              to={conversationContext.matchedRepositoryProject.sourceUrl}
                              className="inline-flex items-center gap-0.5 text-[#6658FF] dark:text-indigo-400 font-semibold hover:underline ml-1"
                            >
                              <span>View</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          )}
                          {conversationContext.matchedRepositoryProject.authors?.find(
                            (a) => a.isAvailableForMentoring && a.studentId
                          ) && (
                          <button
                            type="button"
                            onClick={() => {
                              const mentor = conversationContext.matchedRepositoryProject!.authors!.find(
                                (a) => a.isAvailableForMentoring && a.studentId
                              )!
                              setGuidanceTarget({
                                projectId:
                                  conversationContext.matchedRepositoryProject!.projectId || 'repo-match',
                                projectTitle: conversationContext.matchedRepositoryProject!.title,
                                seniorId: mentor.studentId!,
                                seniorName: mentor.name,
                              })
                            }}
                            className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                          >
                            <UserCheck className="w-2.5 h-2.5" />
                            <span>Connect Mentor</span>
                          </button>
                        )}
                      </div>
                    )}

                    {currentEvaluation && (
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold border ${
                          currentEvaluation.isFinalized
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                            : 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/70'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>
                          Scope v{currentEvaluation.version} ({currentEvaluation.isFinalized ? 'Finalized' : 'Draft'})
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!currentEvaluation && (
                      <button
                        type="button"
                        onClick={() => setIsAssessmentModalOpen(true)}
                        className="px-2.5 py-1 rounded-md bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-950/70 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/70 font-semibold cursor-pointer"
                      >
                        Evaluate Features
                      </button>
                    )}
                    {conversationContext?.activeProposalId && (
                      <Link
                        to={`/ai-mentor/proposals/${conversationContext.activeProposalId}`}
                        className="px-2.5 py-1 rounded-md bg-[#6658FF] hover:bg-[#5546ef] text-white font-semibold"
                      >
                        Open Proposal
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Feature Evaluation Interactive Panel */}
            {currentEvaluation && (
              <div className="px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto w-full pt-4">
                <FeatureEvaluationCards
                  evaluation={currentEvaluation}
                  onRecordDecision={handleRecordDecision}
                  onOpenScopeModal={handleOpenScopeModal}
                  onOpenAssessmentModal={() => setIsAssessmentModalOpen(true)}
                  isBusy={isEvaluating}
                />
              </div>
            )}

            {showWelcome && !currentEvaluation ? (
              <WelcomeScreen
                userName={currentUser?.fullName}
                activeProjectTitle={projectBundle?.project.title}
                hasLinkedProject={Boolean(selectedProjectId && projectBundle)}
                recentConversations={conversations
                  .filter((c) => !isOfflineDraftId(c.id))
                  .slice(0, 3)
                  .map((c) => ({ id: c.id, title: c.title }))}
                onResumeConversation={(id) => void handleSelectConversation(id)}
                onOpenContextPanel={() => setContextPanelOpen(true)}
                onSelectSuggestion={handleSelectSuggestion}
                onSendMessage={handleSendMessage}
                isGenerating={isGenerating}
                onStopGeneration={handleStopGeneration}
                onOpenVoiceMode={() => setIsVoiceOpen(true)}
              />
            ) : (
              <ChatConversation
                messages={activeConversation ? activeConversation.messages : []}
                isGenerating={isGenerating}
                onStopGeneration={handleStopGeneration}
                onSelectFollowUp={(prompt) => handleSendMessage(prompt)}
                onRetry={handleRetryMessage}
                onRegenerate={handleRegenerateResponse}
                isOfflineDemo={!backendStatus.isConnected}
                feedbackByMessageId={feedbackByMessageId}
                onSubmitFeedback={handleSubmitFeedback}
              />
            )}
          </div>

          {/* Single Bottom Docked Message Composer (Active chat / evaluation only) */}
          {(!showWelcome || Boolean(currentEvaluation)) && (
            <MessageComposer
              variant="docked"
              onSendMessage={handleSendMessage}
              isGenerating={isGenerating}
              onStopGeneration={handleStopGeneration}
              onOpenVoiceMode={() => setIsVoiceOpen(true)}
              activeProjectTitle={projectBundle?.project.title}
            />
          )}
        </main>

        {/* Collapsible Project Context Side Panel */}
        <ProjectContextPanel
          isOpen={contextPanelOpen}
          onClose={() => setContextPanelOpen(false)}
          workspaces={workspaces}
          selectedProjectId={selectedProjectId}
          onSelectProject={(id) => {
            restoredProjectIdRef.current = id
            setSelectedProjectId(id)
            if (activeConversationId && backendStatus.isConnected && !isOfflineDraftId(activeConversationId)) {
              void aiMentorApiService.updateConversationProject(activeConversationId, id || null)
            }
          }}
          bundle={projectBundle}
          isLoading={isLoadingWorkspace}
          error={workspaceContextError}
          isAuthenticated={Boolean(currentUser)}
          onRetryLoad={() => void loadAuthorizedWorkspaces()}
          onQuickAsk={(prompt) => void handleSendMessage(prompt)}
        />
      </div>
    </div>

      {/* Voice Mode Preview Modal */}
      <VoiceModePreview
        isOpen={isVoiceOpen}
        onClose={() => setIsVoiceOpen(false)}
        activeConversationId={activeConversationId}
        onSwitchToTextChat={() => setIsVoiceOpen(false)}
        onAppendMessage={(role, content) => {
          if (!activeConversationId) return
          const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          const newMsg: ChatMessageType = {
            id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            role,
            content,
            timestamp: nowStr,
            status: 'completed',
          }
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id === activeConversationId) {
                return {
                  ...c,
                  messages: [...c.messages, newMsg],
                }
              }
              return c
            })
          )
        }}
      />

      {/* Mentor Settings Modal */}
      <AIMentorSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
        onClearAllHistory={handleClearAllHistory}
      />

      {/* Final Scope Modal */}
      <FinalScopeModal
        isOpen={isScopeModalOpen}
        onClose={() => setIsScopeModalOpen(false)}
        scope={currentEvaluation?.finalScope}
        evaluationId={currentEvaluation?.id}
        evaluation={currentEvaluation}
        onSaveScope={handleSaveFinalScope}
        onScopeUpdated={(updated) => setCurrentEvaluation(updated)}
      />

      {/* Project Assessment Constraints Modal */}
      <ProjectAssessmentModal
        isOpen={isAssessmentModalOpen}
        onClose={() => setIsAssessmentModalOpen(false)}
        currentConstraints={currentEvaluation?.constraints}
        initialProjectTitle={
          currentEvaluation?.projectTitle ||
          conversationContext?.currentProjectIdea ||
          (activeConversation?.title && activeConversation.title !== 'New Project Consultation'
            ? activeConversation.title
            : undefined)
        }
        initialProblemStatement={currentEvaluation?.finalScope?.problemStatement}
        initialFeatures={
          currentEvaluation?.features?.map((f) => f.name) ||
          (conversationContext?.proposedFeatures?.length ? conversationContext.proposedFeatures : undefined)
        }
        onRunEvaluation={handleRunEvaluation}
        isBusy={isEvaluating}
      />

      {/* Senior-Junior Mentorship Request Modal */}
      {guidanceTarget && (
        <RequestGuidanceModal
          isOpen={!!guidanceTarget}
          onClose={() => setGuidanceTarget(null)}
          projectId={guidanceTarget.projectId}
          projectTitle={guidanceTarget.projectTitle}
          seniorId={guidanceTarget.seniorId}
          seniorName={guidanceTarget.seniorName}
          initialPurpose="DISCUSS_EXTENSION"
          initialNote={`Hello ${guidanceTarget.seniorName}! While exploring "${conversationContext?.currentProjectIdea || 'our upcoming capstone'}" in the AI Mentor, we discovered your project "${guidanceTarget.projectTitle}". We would appreciate your advice on your architecture and documented engineering challenges.`}
        />
      )}
    </div>
  )
}

export default AIMentorPage
