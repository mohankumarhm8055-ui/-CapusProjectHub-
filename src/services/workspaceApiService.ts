import { extractApiErrorMessage, getApiBaseUrl, getApiHeaders } from './sessionService'

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
export type TaskStatus = 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'BLOCKED' | 'COMPLETED'
export type ProjectHealthStatus = 'ON_TRACK' | 'NEEDS_ATTENTION' | 'AT_RISK' | 'BLOCKED'
export type DiscussionThreadType =
  | 'GENERAL'
  | 'QUESTION'
  | 'FEEDBACK'
  | 'ANNOUNCEMENT'
  | 'TASK_THREAD'
  | 'MILESTONE_THREAD'

export interface ProjectTaskItem {
  id: string
  projectId: string
  milestoneActivityId?: string
  title: string
  description: string
  assignedTo: string[]
  createdBy: string
  priority: TaskPriority
  status: TaskStatus
  blockedReason?: string
  startDate?: string
  dueDate?: string
  estimatedHours?: number
  actualHours?: number
  completedAt?: string
  acceptanceCriteria: Array<{ id: string; text: string; met: boolean }>
  links: Array<{ label: string; url: string }>
  comments: Array<{
    id: string
    authorId: string
    authorName: string
    authorRole: string
    body: string
    isCorrectionRequest: boolean
    createdAt: string
  }>
  createdAt: string
  updatedAt: string
}

export interface ProjectDiscussionItem {
  id: string
  projectId: string
  threadType: DiscussionThreadType
  title: string
  body: string
  taskId?: string
  milestoneActivityId?: string
  authorId: string
  authorName: string
  authorRole: string
  isPinned: boolean
  readBy: string[]
  replies: Array<{
    id: string
    authorId: string
    authorName: string
    authorRole: string
    body: string
    createdAt: string
  }>
  createdAt: string
  updatedAt: string
}

export interface ProjectProgressSummary {
  taskCompletionPercent: number
  milestoneCompletionPercent: number
  overallProgressPercent: number
  academicStatus: string
  totalTasks: number
  completedTasks: number
  inProgressTasks: number
  inReviewTasks: number
  todoTasks: number
  backlogTasks: number
  blockedTasks: number
  overdueTasks: number
  upcomingDeadlines: Array<{
    kind: 'TASK' | 'MILESTONE'
    id: string
    title: string
    dueDate: string
    priority?: TaskPriority
    isOverdue: boolean
  }>
  completedMilestones: number
  totalMilestones: number
  pendingReviews: number
  health: ProjectHealthStatus
  healthReasons: string[]
  recommendedNextAction: string
}

export interface SdlcConceptItem {
  id: string
  term: string
  category: string
  stageRelevance: string[]
  definition: string
  whyItMatters: string
  whereUsedInProject: string
  practicalExample: string
  commonMistakes: string
}

export interface WorkspaceAIMentorReply {
  aiGenerated: true
  provider: string
  providerMode: 'LIVE' | 'DETERMINISTIC_FALLBACK'
  isFallback: boolean
  fallbackReason?: string
  mode: 'QA' | 'TASK_BREAKDOWN' | 'TECH_GUIDANCE' | 'QUALITY_CHECK' | 'WEEKLY_REVIEW'
  summary: string
  groundedFacts: string[]
  recommendations: string[]
  suggestedSubtasks?: Array<{
    title: string
    description: string
    priority: TaskPriority
    estimatedHours: number
    acceptanceCriteria: string[]
  }>
  limitationsNote: string
}

export interface WorkspaceSummaryCard {
  projectId: string
  title: string
  projectType: string
  academicStatus: string
  publicationStatus: string
  facultyGuideName: string
  scheduleId: string | null
  progress: ProjectProgressSummary
}

export interface WorkspaceBundle {
  project: {
    id: string
    title: string
    abstract: string
    problemStatement: string
    objectives: string[]
    scope?: string
    features: string[]
    technologyStack: Array<{ name: string }>
    expectedOutcomes?: string[]
    projectType?: string
    domain?: string
    academicYear: string
    semester?: string
    department: string
    academicStatus?: string
    publicationStatus?: string
    githubUrl?: string
    demoUrl?: string
    backendDeploymentUrl?: string
    documentationUrl?: string
    facultyGuide?: { facultyId?: string; name: string; department?: string }
  }
  proposal: {
    id: string
    submission?: {
      status: string
      facultyComments?: string
      feedbackHistory?: Array<{
        date: string
        facultyName: string
        status: string
        comments: string
      }>
    }
  } | null
  team: {
    id: string
    name: string
    status: string
    maxMembers: number
    members: Array<{
      studentId: string
      fullName: string
      email?: string
      usnOrEmployeeId?: string
      role: 'LEADER' | 'MEMBER'
      invitationStatus: string
    }>
  } | null
  schedule: {
    id: string
    templateName: string
    status: string
    activities: Array<{
      activityId: string
      sequenceNumber: number
      title: string
      description: string
      startDate: string
      deadline: string
      isMandatory: boolean
      requiredSubmissionDescription: string
      activityStatus: string
      facultyReviewStatus: string
    }>
  } | null
  tasks: ProjectTaskItem[]
  discussions: ProjectDiscussionItem[]
  submissions?: Array<{
    id: string
    activityId: string
    activityTitle: string
    status: string
    latestRevisionNumber?: number
    lastSubmittedByStudentName?: string
  }>
  weeklyReports?: Array<{
    id: string
    weekNumber: number
    status: string
    updatedAt?: string
  }>
  auditHistory: Array<{
    id?: string
    action: string
    actorName?: string
    actorRole: string
    previousStatus?: string
    newStatus?: string
    notes?: string
    timestamp: string
  }>
  progress: ProjectProgressSummary
  learningConcepts: SdlcConceptItem[]
}

export interface RoleDashboardPayload {
  user: {
    id: string
    fullName: string
    email: string
    role: string
    department?: string
  }
  metrics: {
    totalProjects: number
    activeProjects: number
    totalTasks: number
    completedTasks: number
    overdueItems: number
    pendingReviews: number
    unreadNotifications: number
  }
  projects: WorkspaceSummaryCard[]
  pendingInvitations: Array<{
    teamId: string
    teamName: string
    projectId: string
    projectTitle: string
    invitedAt?: string
    maxMembers: number
    acceptedCount: number
  }>
  pendingReviewQueue: Array<{
    kind: 'PROPOSAL_REVIEW' | 'SCHEDULE_INIT' | 'ACTIVITY_SUBMISSION' | 'FINAL_REVIEW'
    projectId: string
    title: string
    subtitle: string
    to: string
    priority: 'HIGH' | 'MEDIUM'
    status: string
  }>
  upcomingDeadlines: Array<{
    projectId: string
    projectTitle: string
    scheduleId: string | null
    kind: 'TASK' | 'MILESTONE'
    id: string
    title: string
    dueDate: string
    priority?: TaskPriority
    isOverdue: boolean
    to: string
  }>
  recentNotifications: Array<{
    id: string
    title: string
    message: string
    category: string
    link?: string
    isRead: boolean
    createdAt: string
  }>
  adminSummary?: {
    totalUsers: number
    studentsCount: number
    facultyCount: number
    totalRegistrations: number
    unassignedGuideCount: number
    pendingApprovalsCount: number
    approvedAwaitingScheduleCount: number
  }
}

async function request<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...opts,
    headers: {
      ...getApiHeaders({ 'Content-Type': 'application/json' }),
      ...(opts.headers as Record<string, string> | undefined),
    },
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, res.status, `Request failed (${res.status})`))
  }
  return json.data as T
}

export const workspaceApiService = {
  getDashboard(): Promise<RoleDashboardPayload> {
    return request<RoleDashboardPayload>('/api/workspace/dashboard')
  },
  listMyWorkspaces(): Promise<WorkspaceSummaryCard[]> {
    return request<WorkspaceSummaryCard[]>('/api/workspace/my-projects')
  },
  getWorkspace(projectId: string): Promise<WorkspaceBundle> {
    return request<WorkspaceBundle>(`/api/workspace/${projectId}`)
  },
  createTask(
    projectId: string,
    payload: {
      title: string
      description?: string
      assignedTo?: string[]
      priority?: TaskPriority
      status?: TaskStatus
      dueDate?: string
      estimatedHours?: number
      milestoneActivityId?: string
      acceptanceCriteria?: Array<{ text: string; met?: boolean }>
    }
  ): Promise<ProjectTaskItem> {
    return request<ProjectTaskItem>(`/api/workspace/${projectId}/tasks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },
  updateTask(
    projectId: string,
    taskId: string,
    payload: Partial<{
      title: string
      description: string
      assignedTo: string[]
      priority: TaskPriority
      status: TaskStatus
      blockedReason: string
      dueDate: string
      acceptanceCriteria: Array<{ id: string; text: string; met: boolean }>
    }>
  ): Promise<ProjectTaskItem> {
    return request<ProjectTaskItem>(`/api/workspace/${projectId}/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  },
  addTaskComment(
    projectId: string,
    taskId: string,
    payload: { body: string; isCorrectionRequest?: boolean }
  ): Promise<ProjectTaskItem> {
    return request<ProjectTaskItem>(`/api/workspace/${projectId}/tasks/${taskId}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },
  configureMilestones(
    projectId: string,
    activities: Array<{
      activityId?: string
      title: string
      description: string
      startDate: string
      deadline: string
      isMandatory: boolean
      requiredSubmissionDescription: string
    }>
  ) {
    return request(`/api/workspace/${projectId}/milestones/configure`, {
      method: 'POST',
      body: JSON.stringify({ activities }),
    })
  },
  createDiscussion(
    projectId: string,
    payload: {
      threadType?: DiscussionThreadType
      title: string
      body: string
      isPinned?: boolean
    }
  ): Promise<ProjectDiscussionItem> {
    return request<ProjectDiscussionItem>(`/api/workspace/${projectId}/discussions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },
  replyToDiscussion(projectId: string, threadId: string, body: string): Promise<ProjectDiscussionItem> {
    return request<ProjectDiscussionItem>(`/api/workspace/${projectId}/discussions/${threadId}/replies`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    })
  },
  markDiscussionRead(projectId: string, threadId: string): Promise<ProjectDiscussionItem> {
    return request<ProjectDiscussionItem>(`/api/workspace/${projectId}/discussions/${threadId}/read`, {
      method: 'POST',
    })
  },
  askAIMentor(
    projectId: string,
    payload: { mode: WorkspaceAIMentorReply['mode']; prompt?: string; taskId?: string }
  ): Promise<WorkspaceAIMentorReply> {
    return request<WorkspaceAIMentorReply>(`/api/workspace/${projectId}/ai-mentor`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },
  updateDevelopmentLinks(
    projectId: string,
    payload: {
      githubUrl?: string
      demoUrl?: string
      backendDeploymentUrl?: string
      documentationUrl?: string
    }
  ): Promise<WorkspaceBundle['project']> {
    return request<WorkspaceBundle['project']>(`/api/workspace/${projectId}/development-links`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
  },
}
