import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { workspaceService } from './workspace.service.js'

const createTaskSchema = z.object({
  title: z.string().trim().min(3, 'Task title must be at least 3 characters.').max(200),
  description: z.string().trim().max(4000).optional(),
  milestoneActivityId: z.string().trim().max(120).optional(),
  assignedTo: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  status: z.enum(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'COMPLETED']).optional(),
  startDate: z.string().trim().max(30).optional(),
  dueDate: z.string().trim().max(30).optional(),
  estimatedHours: z.number().min(0.5).max(500).optional(),
  dependencies: z.array(z.string().trim().max(120)).max(20).optional(),
  acceptanceCriteria: z
    .array(z.object({ text: z.string().trim().min(2).max(500), met: z.boolean().optional() }))
    .max(30)
    .optional(),
  links: z.array(z.object({ label: z.string().trim().min(1).max(120), url: z.string().trim().min(1).max(500) })).max(20).optional(),
})

const updateTaskSchema = z.object({
  title: z.string().trim().min(3).optional(),
  description: z.string().trim().optional(),
  milestoneActivityId: z.string().trim().optional(),
  assignedTo: z.array(z.string().trim().min(1)).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  status: z.enum(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'COMPLETED']).optional(),
  blockedReason: z.string().trim().optional(),
  startDate: z.string().trim().optional(),
  dueDate: z.string().trim().optional(),
  estimatedHours: z.number().min(0.5).max(500).optional(),
  actualHours: z.number().min(0).max(1000).optional(),
  dependencies: z.array(z.string().trim()).optional(),
  acceptanceCriteria: z
    .array(z.object({ id: z.string().trim().min(1), text: z.string().trim().min(2), met: z.boolean() }))
    .optional(),
  links: z.array(z.object({ label: z.string().trim().min(1), url: z.string().trim().min(1) })).optional(),
})

const taskCommentSchema = z.object({
  body: z.string().trim().min(2, 'Comment cannot be empty.'),
  isCorrectionRequest: z.boolean().optional(),
})

const configureMilestonesSchema = z.object({
  activities: z
    .array(
      z.object({
        activityId: z.string().trim().optional(),
        title: z.string().trim().min(2),
        description: z.string().trim().min(2),
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        isMandatory: z.boolean(),
        requiredSubmissionDescription: z.string().trim().min(2),
      })
    )
    .min(1, 'At least one milestone is required.'),
})

const createDiscussionSchema = z.object({
  threadType: z
    .enum(['GENERAL', 'QUESTION', 'FEEDBACK', 'ANNOUNCEMENT', 'TASK_THREAD', 'MILESTONE_THREAD'])
    .optional(),
  title: z.string().trim().min(3, 'Discussion title must be at least 3 characters.').max(200),
  body: z.string().trim().min(3, 'Discussion body must be at least 3 characters.').max(4000),
  taskId: z.string().trim().max(120).optional(),
  milestoneActivityId: z.string().trim().max(120).optional(),
  isPinned: z.boolean().optional(),
})

const replySchema = z.object({
  body: z.string().trim().min(1, 'Reply cannot be empty.').max(4000),
})

const aiMentorSchema = z.object({
  mode: z.enum(['QA', 'TASK_BREAKDOWN', 'TECH_GUIDANCE', 'QUALITY_CHECK', 'WEEKLY_REVIEW']),
  prompt: z.string().trim().max(2000).optional(),
  taskId: z.string().trim().max(120).optional(),
})

const optionalHttpUrl = z
  .string()
  .trim()
  .max(500)
  .refine((val) => val === '' || /^https?:\/\/.+/i.test(val), {
    message: 'Links must start with http:// or https://.',
  })
  .optional()

const developmentLinksSchema = z.object({
  githubUrl: optionalHttpUrl,
  demoUrl: optionalHttpUrl,
  backendDeploymentUrl: optionalHttpUrl,
  documentationUrl: optionalHttpUrl,
})

export class WorkspaceController {
  async getDashboard(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await workspaceService.getRoleDashboard(req.user!)
      res.status(200).json({ status: 'success', data })
    } catch (err) {
      next(err)
    }
  }

  async listMyProjects(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await workspaceService.listAccessibleWorkspaces(req.user!)
      res.status(200).json({ status: 'success', data })
    } catch (err) {
      next(err)
    }
  }

  async getWorkspace(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await workspaceService.getWorkspaceBundle(req.user!, String(req.params.projectId))
      res.status(200).json({ status: 'success', data })
    } catch (err) {
      next(err)
    }
  }

  async createTask(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = createTaskSchema.parse(req.body)
      const data = await workspaceService.createTask(req.user!, String(req.params.projectId), parsed)
      res.status(201).json({ status: 'success', data })
    } catch (err) {
      next(err)
    }
  }

  async updateTask(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = updateTaskSchema.parse(req.body)
      const data = await workspaceService.updateTask(
        req.user!,
        String(req.params.projectId),
        String(req.params.taskId),
        parsed
      )
      res.status(200).json({ status: 'success', data })
    } catch (err) {
      next(err)
    }
  }

  async addTaskComment(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = taskCommentSchema.parse(req.body)
      const data = await workspaceService.addTaskComment(
        req.user!,
        String(req.params.projectId),
        String(req.params.taskId),
        parsed
      )
      res.status(201).json({ status: 'success', data })
    } catch (err) {
      next(err)
    }
  }

  async configureMilestones(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = configureMilestonesSchema.parse(req.body)
      const data = await workspaceService.configureMilestones(
        req.user!,
        String(req.params.projectId),
        parsed.activities
      )
      res.status(200).json({ status: 'success', data })
    } catch (err) {
      next(err)
    }
  }

  async createDiscussion(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = createDiscussionSchema.parse(req.body)
      const data = await workspaceService.createDiscussion(req.user!, String(req.params.projectId), parsed)
      res.status(201).json({ status: 'success', data })
    } catch (err) {
      next(err)
    }
  }

  async replyToDiscussion(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = replySchema.parse(req.body)
      const data = await workspaceService.replyToDiscussion(
        req.user!,
        String(req.params.projectId),
        String(req.params.threadId),
        parsed.body
      )
      res.status(201).json({ status: 'success', data })
    } catch (err) {
      next(err)
    }
  }

  async markDiscussionRead(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await workspaceService.markDiscussionRead(
        req.user!,
        String(req.params.projectId),
        String(req.params.threadId)
      )
      res.status(200).json({ status: 'success', data })
    } catch (err) {
      next(err)
    }
  }

  async askAIMentor(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = aiMentorSchema.parse(req.body)
      const data = await workspaceService.askProjectAIMentor(
        req.user!,
        String(req.params.projectId),
        parsed
      )
      res.status(200).json({ status: 'success', data })
    } catch (err) {
      next(err)
    }
  }

  async updateDevelopmentLinks(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = developmentLinksSchema.parse(req.body)
      const data = await workspaceService.updateDevelopmentLinks(
        req.user!,
        String(req.params.projectId),
        parsed
      )
      res.status(200).json({ status: 'success', data })
    } catch (err) {
      next(err)
    }
  }
}

export const workspaceController = new WorkspaceController()
