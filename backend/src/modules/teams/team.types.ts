export type TeamStatus = 'ACTIVE' | 'LOCKED' | 'DISBANDED'

export type TeamInvitationStatus = 'ACCEPTED' | 'PENDING' | 'REJECTED' | 'REMOVED' | 'LEFT'

export interface ITeamMemberEntry {
  studentId: string
  fullName: string
  email: string
  usnOrEmployeeId?: string
  department?: string
  role: 'LEADER' | 'MEMBER'
  invitationStatus: TeamInvitationStatus
  invitedBy?: string
  invitedAt?: Date
  respondedAt?: Date
}

export interface IProjectTeam {
  id: string
  name: string
  projectId: string
  ownerId: string
  facultyGuideId?: string
  facultyGuideName?: string
  maxMembers: number
  status: TeamStatus
  members: ITeamMemberEntry[]
  createdAt: Date
  updatedAt: Date
}
