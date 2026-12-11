import { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { registrationService } from './registration.service.js'

const CreateRegistrationSchema = z.object({
  projectType: z.enum(['MINI_PROJECT', 'MAJOR_PROJECT']),
  title: z.string().trim().min(3, 'Project title must be at least 3 characters').max(180),
  problemStatement: z.string().trim().min(10, 'Problem statement must be at least 10 characters'),
  abstract: z.string().trim().optional(),
  objectives: z.array(z.string().trim().min(1)).min(1, 'Provide at least one project objective'),
  proposedFeatures: z.array(z.string().trim().min(1)).min(1, 'Provide at least one proposed feature'),
  scope: z.string().trim().min(5, 'Specify project scope'),
  domain: z.string().trim().min(2, 'Select a domain'),
  technologies: z.array(z.string().trim().min(1)).min(1, 'Select at least one technology'),
  expectedOutcomes: z.array(z.string().trim().min(1)).min(1, 'Specify at least one expected outcome'),
  academicYear: z.string().trim().min(4, 'Academic year is required'),
  department: z.string().trim().min(2, 'Department is required'),
  semester: z.string().trim().optional(),
  batch: z.string().trim().optional(),
  facultyGuideId: z.string().trim().optional(),
  sourceProposalId: z.string().trim().optional(),
  submitImmediately: z.boolean().optional().default(false),
})

const UpdateRegistrationSchema = CreateRegistrationSchema.partial().omit({
  sourceProposalId: true,
  submitImmediately: true,
})

const SubmitRegistrationSchema = z.object({
  facultyGuideId: z.string().trim().optional(),
  comments: z.string().trim().optional(),
})

const ReviewRegistrationSchema = z.object({
  decision: z.enum(['UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED']),
  comments: z.string().trim().min(1, 'Review comments are required'),
})

const AssignGuideSchema = z.object({
  facultyGuideId: z.string().trim().min(1, 'facultyGuideId is required'),
  reason: z.string().trim().optional(),
})

const InitializeScheduleSchema = z.object({
  templateId: z.string().trim().min(1, 'Schedule templateId is required'),
  templateVersion: z.number().int().positive().optional(),
  calendarConfig: z.object({
    timezone: z.string().default('UTC_DATE_ONLY'),
    projectStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD start date'),
    workingDays: z.array(z.number().int().min(0).max(6)).min(1),
    holidays: z
      .array(
        z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          label: z.string().min(1),
        })
      )
      .optional()
      .default([]),
  }),
})

export const RegistrationController = {
  async listGuides(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const guides = await registrationService.listActiveFacultyDirectory()
      res.json({ success: true, data: guides })
    } catch (err) {
      next(err)
    }
  },

  async listMyRegistrations(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await registrationService.listStudentRegistrations(req.user!)
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async listFacultyRegistrations(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectType = req.query.projectType ? String(req.query.projectType) : undefined
      const status = req.query.status ? String(req.query.status) : undefined
      const data = await registrationService.listFacultyRegistrations(req.user!, {
        projectType,
        status,
      })
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async getAdminOverview(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await registrationService.getAdminOverview(req.user!)
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async getDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await registrationService.getRegistrationDetail(
        req.user!,
        String(req.params.projectId)
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = CreateRegistrationSchema.parse(req.body)
      const data = await registrationService.createRegistration(req.user!, body)
      res.status(201).json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = UpdateRegistrationSchema.parse(req.body)
      const data = await registrationService.updateRegistration(
        req.user!,
        String(req.params.projectId),
        body
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async submit(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = SubmitRegistrationSchema.parse(req.body || {})
      const data = await registrationService.submitRegistration(
        req.user!,
        String(req.params.projectId),
        body
      )
      res.json({ success: true, message: 'Project registration submitted.', data })
    } catch (err) {
      next(err)
    }
  },

  async review(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = ReviewRegistrationSchema.parse(req.body)
      const data = await registrationService.reviewRegistration(
        req.user!,
        String(req.params.projectId),
        body
      )
      res.json({ success: true, message: `Proposal marked ${body.decision}.`, data })
    } catch (err) {
      next(err)
    }
  },

  async assignGuide(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = AssignGuideSchema.parse(req.body)
      const data = await registrationService.assignGuide(
        req.user!,
        String(req.params.projectId),
        body
      )
      res.json({ success: true, message: 'Faculty guide updated.', data })
    } catch (err) {
      next(err)
    }
  },

  async initializeSchedule(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = InitializeScheduleSchema.parse(req.body)
      const data = await registrationService.initializeApprovedSchedule(
        req.user!,
        String(req.params.projectId),
        body
      )
      res.status(201).json({ success: true, message: 'Project schedule initialized.', data })
    } catch (err) {
      next(err)
    }
  },
}
