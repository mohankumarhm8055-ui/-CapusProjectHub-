export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export type TaskStatus =
  | 'BACKLOG'
  | 'TODO'
  | 'IN_PROGRESS'
  | 'IN_REVIEW'
  | 'BLOCKED'
  | 'COMPLETED'

export interface ITaskAcceptanceCriterion {
  id: string
  text: string
  met: boolean
}

export interface ITaskAttachmentLink {
  label: string
  url: string
}

export interface ITaskComment {
  id: string
  authorId: string
  authorName: string
  authorRole: string
  body: string
  isCorrectionRequest: boolean
  createdAt: Date
}

export interface IProjectTask {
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
  completedAt?: Date
  dependencies: string[]
  acceptanceCriteria: ITaskAcceptanceCriterion[]
  links: ITaskAttachmentLink[]
  comments: ITaskComment[]
  createdAt: Date
  updatedAt: Date
}

export type DiscussionThreadType =
  | 'GENERAL'
  | 'QUESTION'
  | 'FEEDBACK'
  | 'ANNOUNCEMENT'
  | 'TASK_THREAD'
  | 'MILESTONE_THREAD'

export interface IDiscussionReply {
  id: string
  authorId: string
  authorName: string
  authorRole: string
  body: string
  createdAt: Date
  updatedAt?: Date
}

export interface IProjectDiscussion {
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
  replies: IDiscussionReply[]
  createdAt: Date
  updatedAt: Date
}

export type ProjectHealthStatus = 'ON_TRACK' | 'NEEDS_ATTENTION' | 'AT_RISK' | 'BLOCKED'

export interface IProjectProgressReport {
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

export interface ISdlcLearningConcept {
  id: string
  term: string
  category:
    | 'REQUIREMENTS_PLANNING'
    | 'DEVELOPMENT_COLLABORATION'
    | 'TESTING_QUALITY'
    | 'ARCHITECTURE_DESIGN'
    | 'DEPLOYMENT_OPERATIONS'
    | 'DOCUMENTATION_DELIVERY'
  stageRelevance: string[]
  definition: string
  whyItMatters: string
  whereUsedInProject: string
  practicalExample: string
  commonMistakes: string
}

export interface IAIMentorWorkspaceResponse {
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
