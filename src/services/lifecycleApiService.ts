import { extractApiErrorMessage, getApiBaseUrl, getApiHeaders } from './sessionService'

const getRegBase = () => `${getApiBaseUrl()}/api/registrations`
const getTeamBase = () => `${getApiBaseUrl()}/api/teams`
const getAuthBase = () => `${getApiBaseUrl()}/api/auth`

export type AcademicProjectType = 'MINI_PROJECT' | 'MAJOR_PROJECT'

export type AcademicProjectStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'APPROVED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'REJECTED'

export interface FacultyGuideDirectoryItem {
  id: string
  fullName: string
  department: string
  designation: string
  role: 'faculty' | 'admin'
}

export interface TeamMemberEntry {
  studentId: string
  fullName: string
  email: string
  usnOrEmployeeId?: string
  department?: string
  role: 'LEADER' | 'MEMBER'
  invitationStatus: 'ACCEPTED' | 'PENDING' | 'REJECTED' | 'REMOVED' | 'LEFT'
  invitedAt?: string
  respondedAt?: string
}

export interface ProjectTeamItem {
  id: string
  name: string
  projectId: string
  ownerId: string
  facultyGuideId?: string
  facultyGuideName?: string
  maxMembers: number
  status: 'ACTIVE' | 'LOCKED' | 'DISBANDED'
  members: TeamMemberEntry[]
  createdAt: string
  updatedAt: string
}

export interface RegistrationDetailBundle {
  project: {
    id: string
    title: string
    abstract: string
    problemStatement: string
    objectives: string[]
    scope?: string
    features: string[]
    technologyStack: Array<{ name: string; category?: string }>
    expectedOutcomes?: string[]
    domain?: string
    projectType?: AcademicProjectType
    proposalId?: string
    academicStatus?: AcademicProjectStatus
    academicYear: string
    semester?: string
    batch?: string
    department: string
    teamId?: string
    teamMembers: Array<{ studentId?: string; name: string; role?: string; department?: string; isLeader?: boolean }>
    facultyGuide: { facultyId?: string; name: string; designation?: string; department?: string }
    reviewStatus: string
    verificationStatus: string
    publicationStatus?: string
    sourceScheduleId?: string
    uploadedBy: string
    rejectionReason?: string
    createdAt: string
    updatedAt: string
  }
  proposal: {
    id: string
    projectTitle: string
    submission?: {
      status: string
      facultyId?: string
      facultyGuideName?: string
      facultyComments?: string
      submittedAt?: string
      reviewedAt?: string
      feedbackHistory?: Array<{
        date: string
        facultyId: string
        facultyName?: string
        status: string
        comments: string
      }>
    }
  } | null
  team: ProjectTeamItem | null
  schedule: {
    id: string
    status: string
    templateName: string
    facultyGuideId: string
    facultyGuideName: string
  } | null
  auditHistory?: Array<{
    id?: string
    projectId: string
    projectTitle?: string
    action: string
    actorId: string
    actorRole: string
    actorName?: string
    previousStatus?: string
    newStatus?: string
    notes?: string
    timestamp: string
  }>
}

export interface AdminUserItem {
  id: string
  email: string
  role: 'student' | 'faculty' | 'admin'
  fullName: string
  usnOrEmployeeId?: string
  department?: string
  semesterOrDesignation?: string
  collegeName?: string
  academicYear?: string
  approvalStatus?: 'APPROVED' | 'PENDING_APPROVAL' | 'REJECTED'
  requestedReason?: string
  rejectionReason?: string
  isActive: boolean
  createdAt?: string
  lastLoginAt?: string
}

export interface FacultyInvitationItem {
  id: string
  tokenPreview: string
  intendedEmail: string
  institutionName?: string
  department?: string
  authorizedRole: 'faculty'
  status: 'ACTIVE' | 'CONSUMED' | 'REVOKED' | 'EXPIRED'
  expiresAt: string
  consumedAt?: string
  consumedByUserId?: string
  revokedAt?: string
  revokedByAdminId?: string
  revocationReason?: string
  createdByAdminId: string
  createdByAdminName: string
  note?: string
  createdAt: string
}

export interface AdminOverviewResponse {
  stats: {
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
  users: AdminUserItem[]
  registrations: RegistrationDetailBundle[]
  recentAuditLogs: NonNullable<RegistrationDetailBundle['auditHistory']>
}

async function parseJson<T>(res: Response, fallback: string): Promise<T> {
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, res.status, fallback))
  }
  return json.data as T
}

export const lifecycleApiService = {
  async listGuides(): Promise<FacultyGuideDirectoryItem[]> {
    const res = await fetch(`${getRegBase()}/guides`, { headers: getApiHeaders() })
    return parseJson<FacultyGuideDirectoryItem[]>(res, 'Failed to load faculty directory.')
  },

  async listMyRegistrations(): Promise<RegistrationDetailBundle[]> {
    const res = await fetch(`${getRegBase()}/my`, { headers: getApiHeaders() })
    return parseJson<RegistrationDetailBundle[]>(res, 'Failed to load project registrations.')
  },

  async listFacultyRegistrations(filters?: {
    projectType?: string
    status?: string
  }): Promise<RegistrationDetailBundle[]> {
    const q = new URLSearchParams()
    if (filters?.projectType) q.set('projectType', filters.projectType)
    if (filters?.status) q.set('status', filters.status)
    const suffix = q.toString() ? `?${q.toString()}` : ''
    const res = await fetch(`${getRegBase()}/faculty${suffix}`, { headers: getApiHeaders() })
    return parseJson<RegistrationDetailBundle[]>(res, 'Failed to load assigned proposals.')
  },

  async createRegistration(payload: {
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
    submitImmediately?: boolean
  }): Promise<RegistrationDetailBundle> {
    const res = await fetch(getRegBase(), {
      method: 'POST',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    })
    return parseJson<RegistrationDetailBundle>(res, 'Failed to save project registration.')
  },

  async updateRegistration(
    projectId: string,
    payload: Partial<{
      projectType: AcademicProjectType
      title: string
      problemStatement: string
      abstract: string
      objectives: string[]
      proposedFeatures: string[]
      scope: string
      domain: string
      technologies: string[]
      expectedOutcomes: string[]
      academicYear: string
      department: string
      semester: string
      batch: string
      facultyGuideId: string
    }>
  ): Promise<RegistrationDetailBundle> {
    const res = await fetch(`${getRegBase()}/${projectId}`, {
      method: 'PUT',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    })
    return parseJson<RegistrationDetailBundle>(res, 'Failed to update project registration.')
  },

  async submitRegistration(
    projectId: string,
    payload?: { facultyGuideId?: string; comments?: string }
  ): Promise<RegistrationDetailBundle> {
    const res = await fetch(`${getRegBase()}/${projectId}/submit`, {
      method: 'POST',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload || {}),
    })
    return parseJson<RegistrationDetailBundle>(res, 'Failed to submit project registration.')
  },

  async reviewRegistration(
    projectId: string,
    payload: {
      decision: 'UNDER_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED' | 'REJECTED'
      comments: string
    }
  ): Promise<RegistrationDetailBundle> {
    const res = await fetch(`${getRegBase()}/${projectId}/review`, {
      method: 'POST',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    })
    return parseJson<RegistrationDetailBundle>(res, 'Failed to submit proposal review.')
  },

  async assignGuide(
    projectId: string,
    payload: { facultyGuideId: string; reason?: string }
  ): Promise<RegistrationDetailBundle> {
    const res = await fetch(`${getRegBase()}/${projectId}/assign-guide`, {
      method: 'POST',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    })
    return parseJson<RegistrationDetailBundle>(res, 'Failed to assign faculty guide.')
  },

  async initializeApprovedSchedule(
    projectId: string,
    payload: {
      templateId: string
      calendarConfig: {
        timezone: string
        projectStartDate: string
        workingDays: number[]
        holidays: Array<{ date: string; label: string }>
      }
    }
  ): Promise<{ bundle: RegistrationDetailBundle; schedule: any }> {
    const res = await fetch(`${getRegBase()}/${projectId}/initialize-schedule`, {
      method: 'POST',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    })
    return parseJson<{ bundle: RegistrationDetailBundle; schedule: any }>(
      res,
      'Failed to initialize project schedule.'
    )
  },

  // --- Teams ---
  async listMyTeams(): Promise<ProjectTeamItem[]> {
    const res = await fetch(`${getTeamBase()}/my`, { headers: getApiHeaders() })
    return parseJson<ProjectTeamItem[]>(res, 'Failed to load teams.')
  },

  async createTeam(payload: {
    projectId: string
    name: string
    maxMembers?: number
  }): Promise<ProjectTeamItem> {
    const res = await fetch(getTeamBase(), {
      method: 'POST',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    })
    return parseJson<ProjectTeamItem>(res, 'Failed to create project team.')
  },

  async inviteTeamMember(teamId: string, identifier: string): Promise<ProjectTeamItem> {
    const res = await fetch(`${getTeamBase()}/${teamId}/invite`, {
      method: 'POST',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ identifier }),
    })
    return parseJson<ProjectTeamItem>(res, 'Failed to send team invitation.')
  },

  async respondTeamInvitation(teamId: string, decision: 'ACCEPT' | 'REJECT'): Promise<ProjectTeamItem> {
    const res = await fetch(`${getTeamBase()}/${teamId}/respond`, {
      method: 'POST',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ decision }),
    })
    return parseJson<ProjectTeamItem>(res, 'Failed to respond to invitation.')
  },

  async removeTeamMember(teamId: string, studentId: string): Promise<ProjectTeamItem> {
    const res = await fetch(`${getTeamBase()}/${teamId}/members/${studentId}`, {
      method: 'DELETE',
      headers: getApiHeaders(),
    })
    return parseJson<ProjectTeamItem>(res, 'Failed to update team membership.')
  },

  // --- Admin ---
  async getAdminOverview(): Promise<AdminOverviewResponse> {
    const res = await fetch(`${getRegBase()}/admin/overview`, { headers: getApiHeaders() })
    return parseJson<AdminOverviewResponse>(res, 'Failed to load admin overview.')
  },

  async adminUpdateUserStatus(userId: string, isActive: boolean): Promise<AdminUserItem> {
    const res = await fetch(`${getAuthBase()}/admin/users/${userId}/status`, {
      method: 'PATCH',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ isActive }),
    })
    return parseJson<AdminUserItem>(res, 'Failed to update user account status.')
  },

  async adminProvisionUser(payload: {
    email: string
    password: string
    fullName: string
    role: 'student' | 'faculty' | 'admin'
    department?: string
    usnOrEmployeeId?: string
    semesterOrDesignation?: string
    collegeName?: string
  }): Promise<AdminUserItem> {
    const res = await fetch(`${getAuthBase()}/admin/users`, {
      method: 'POST',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    })
    return parseJson<AdminUserItem>(res, 'Failed to provision user account.')
  },

  async listFacultyInvitations(): Promise<FacultyInvitationItem[]> {
    const res = await fetch(`${getAuthBase()}/admin/faculty-invitations`, {
      headers: getApiHeaders(),
    })
    return parseJson<FacultyInvitationItem[]>(res, 'Failed to load faculty invitations.')
  },

  async createFacultyInvitation(payload: {
    intendedEmail: string
    institutionName?: string
    department?: string
    expiresInHours?: number
    note?: string
  }): Promise<{
    invitation: FacultyInvitationItem
    invitationToken: string
    invitePath: string
  }> {
    const res = await fetch(`${getAuthBase()}/admin/faculty-invitations`, {
      method: 'POST',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    })
    return parseJson(res, 'Failed to issue faculty invitation.')
  },

  async revokeFacultyInvitation(
    invitationId: string,
    reason?: string
  ): Promise<FacultyInvitationItem> {
    const res = await fetch(`${getAuthBase()}/admin/faculty-invitations/${invitationId}/revoke`, {
      method: 'POST',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason }),
    })
    return parseJson<FacultyInvitationItem>(res, 'Failed to revoke faculty invitation.')
  },

  async listFacultyRequests(): Promise<AdminUserItem[]> {
    const res = await fetch(`${getAuthBase()}/admin/faculty-requests`, {
      headers: getApiHeaders(),
    })
    return parseJson<AdminUserItem[]>(res, 'Failed to load faculty access requests.')
  },

  async reviewFacultyRequest(
    userId: string,
    decision: 'APPROVE' | 'REJECT',
    reason?: string
  ): Promise<AdminUserItem> {
    const res = await fetch(`${getAuthBase()}/admin/faculty-requests/${userId}/decision`, {
      method: 'POST',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ decision, reason }),
    })
    return parseJson<AdminUserItem>(res, 'Failed to review faculty access request.')
  },
}
