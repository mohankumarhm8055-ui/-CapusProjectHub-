import type { IProposal } from '../proposals/proposal.model.js'
import type {
  AcademicProjectStatus,
  AcademicProjectType,
  IProject,
} from '../repository/project.model.js'
import type { IProjectSchedule } from '../schedules/schedule.types.js'
import type { IProjectTeam } from '../teams/team.types.js'
import type { IAuditLog } from '../repository/auditLog.model.js'

export interface RegistrationDetailBundle {
  project: IProject
  proposal: IProposal | null
  team: IProjectTeam | null
  schedule: IProjectSchedule | null
  auditHistory?: IAuditLog[]
}

export interface CreateRegistrationInput {
  projectType: AcademicProjectType
  title: string
  problemStatement: string
  abstract?: string
  objectives: string[]
  proposedFeatures: string[]
  scope: string
  domain: string
  technologies: string[]
  expectedOutcomes: string[]
  academicYear: string
  department: string
  semester?: string
  batch?: string
  facultyGuideId?: string
  sourceProposalId?: string
  submitImmediately?: boolean
}

export interface UpdateRegistrationInput {
  projectType?: AcademicProjectType
  title?: string
  problemStatement?: string
  abstract?: string
  objectives?: string[]
  proposedFeatures?: string[]
  scope?: string
  domain?: string
  technologies?: string[]
  expectedOutcomes?: string[]
  academicYear?: string
  department?: string
  semester?: string
  batch?: string
  facultyGuideId?: string
}

export interface RegistrationOverviewStats {
  totalUsers: number
  studentsCount: number
  facultyCount: number
  adminCount: number
  totalRegistrations: number
  byAcademicStatus: Record<AcademicProjectStatus, number>
  pendingApprovalsCount: number
  unassignedGuideCount: number
  approvedAwaitingScheduleCount: number
}
