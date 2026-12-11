import { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { MAX_CONFIGURABLE_TEAM_SIZE, teamService } from './team.service.js'

const CreateTeamSchema = z.object({
  projectId: z.string().trim().min(1, 'Project ID is required'),
  name: z.string().trim().min(2, 'Team name must be at least 2 characters').max(80),
  maxMembers: z.number().int().min(1).max(MAX_CONFIGURABLE_TEAM_SIZE).optional(),
})

const InviteMemberSchema = z.object({
  identifier: z.string().trim().min(2, 'Provide a student email, USN, or user ID'),
})

const RespondInvitationSchema = z.object({
  decision: z.enum(['ACCEPT', 'REJECT']),
})

export const TeamController = {
  async createTeam(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = CreateTeamSchema.parse(req.body)
      const team = await teamService.createTeam(req.user!, body)
      res.status(201).json({ success: true, data: team })
    } catch (err) {
      next(err)
    }
  },

  async listMyTeams(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const teams = await teamService.listTeams(req.user!)
      res.json({ success: true, data: teams })
    } catch (err) {
      next(err)
    }
  },

  async getTeamById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const team = await teamService.getTeamById(req.user!, String(req.params.teamId))
      res.json({ success: true, data: team })
    } catch (err) {
      next(err)
    }
  },

  async inviteMember(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = InviteMemberSchema.parse(req.body)
      const team = await teamService.inviteStudent(req.user!, String(req.params.teamId), body.identifier)
      res.json({ success: true, message: 'Invitation sent.', data: team })
    } catch (err) {
      next(err)
    }
  },

  async respondInvitation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = RespondInvitationSchema.parse(req.body)
      const team = await teamService.respondToInvitation(
        req.user!,
        String(req.params.teamId),
        body.decision
      )
      res.json({
        success: true,
        message: `Invitation ${body.decision === 'ACCEPT' ? 'accepted' : 'declined'}.`,
        data: team,
      })
    } catch (err) {
      next(err)
    }
  },

  async removeMember(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const team = await teamService.removeMemberOrLeave(
        req.user!,
        String(req.params.teamId),
        String(req.params.studentId)
      )
      res.json({ success: true, message: 'Team membership updated.', data: team })
    } catch (err) {
      next(err)
    }
  },
}
