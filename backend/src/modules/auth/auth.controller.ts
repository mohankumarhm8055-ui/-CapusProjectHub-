import { Request, Response, NextFunction } from 'express'
import { z } from 'zod'
import { authService } from './auth.service.js'
import { UserRepository, toPublicUser } from './user.model.js'

const RegisterSchema = z.object({
  email: z.string().trim().email('Valid institutional email address is required'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  role: z.enum(['student', 'faculty', 'admin']).optional(),
  inviteCode: z.string().optional(),
  invitationToken: z.string().optional(),
  usnOrEmployeeId: z.string().optional(),
  department: z.string().optional(),
  semesterOrDesignation: z.string().optional(),
  collegeName: z.string().optional(),
  academicYear: z.string().optional(),
  areasOfExpertise: z.array(z.string().trim().min(1)).optional(),
})

const FacultyRegisterSchema = z.object({
  email: z.string().trim().email('Valid institutional email address is required'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  department: z.string().trim().min(2, 'Academic department is required'),
  invitationToken: z.string().trim().optional(),
  inviteCode: z.string().trim().optional(),
  collegeName: z.string().trim().optional(),
  usnOrEmployeeId: z.string().trim().optional(),
  semesterOrDesignation: z.string().trim().optional(),
  areasOfExpertise: z.array(z.string().trim().min(1)).optional(),
})

const FacultyRequestAccessSchema = z.object({
  email: z.string().trim().email('Valid institutional email address is required'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  department: z.string().trim().min(2, 'Academic department is required'),
  collegeName: z.string().trim().optional(),
  usnOrEmployeeId: z.string().trim().optional(),
  semesterOrDesignation: z.string().trim().optional(),
  reason: z.string().trim().max(600).optional(),
})

const ValidateInvitationSchema = z.object({
  token: z.string().trim().min(1, 'Invitation token is required'),
  email: z.string().trim().email().optional(),
})

const LoginSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
  password: z.string().min(1, 'Password is required'),
})

const UpdateAcademicProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  collegeName: z.string().trim().min(2, 'College / University name is required').max(180).optional(),
  department: z.string().trim().min(2, 'Department is required').max(140).optional(),
  usnOrEmployeeId: z.string().trim().min(3, 'USN / ID must be at least 3 characters').max(40).optional(),
  semesterOrDesignation: z.string().trim().min(2, 'Semester / Designation is required').max(80).optional(),
  academicYear: z.string().trim().min(4, 'Academic year is required').max(30).optional(),
  areasOfExpertise: z.array(z.string().trim().min(1)).optional(),
})

const CreateInvitationSchema = z.object({
  intendedEmail: z.string().trim().email('Valid faculty institutional email is required'),
  institutionName: z.string().trim().max(180).optional(),
  department: z.string().trim().max(140).optional(),
  expiresInHours: z.number().int().min(1).max(720).optional(),
  note: z.string().trim().max(300).optional(),
})

const RevokeInvitationSchema = z.object({
  reason: z.string().trim().max(300).optional(),
})

const ReviewFacultyRequestSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().trim().max(500).optional(),
})

const BootstrapAdminSchema = z.object({
  provisionSecret: z.string().min(1, 'Provisioning secret is required'),
  email: z.string().trim().email(),
  password: z.string().min(8),
  fullName: z.string().trim().min(2),
  department: z.string().optional(),
  collegeName: z.string().optional(),
})

const AdminProvisionUserSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
  fullName: z.string().trim().min(2),
  role: z.enum(['student', 'faculty', 'admin']),
  usnOrEmployeeId: z.string().optional(),
  department: z.string().optional(),
  semesterOrDesignation: z.string().optional(),
  collegeName: z.string().optional(),
  academicYear: z.string().optional(),
})

const UpdateUserStatusSchema = z.object({
  isActive: z.boolean(),
})

export class AuthController {
  onboardingConfig = (_req: Request, res: Response): void => {
    res.json({
      success: true,
      data: authService.getOnboardingConfig(),
    })
  }

  validateInvitation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = ValidateInvitationSchema.parse(req.body)
      const data = await authService.validateFacultyInvitation(body.token, body.email)
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  }

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = RegisterSchema.parse(req.body)
      const result = await authService.register({
        ...body,
        userAgent: req.headers['user-agent'],
      })
      res.status(201).json({
        success: true,
        message: 'Account registered and authenticated.',
        data: result,
      })
    } catch (err) {
      next(err)
    }
  }

  registerFaculty = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = FacultyRegisterSchema.parse(req.body)
      const result = await authService.register({
        ...body,
        role: 'faculty',
        userAgent: req.headers['user-agent'],
      })
      res.status(201).json({
        success: true,
        message: 'Faculty account registered via administrator invitation.',
        data: result,
      })
    } catch (err) {
      next(err)
    }
  }

  requestFacultyAccess = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = FacultyRequestAccessSchema.parse(req.body)
      const result = await authService.requestFacultyAccess(body)
      res.status(201).json({
        success: true,
        message:
          'Your faculty access request has been submitted and is pending administrator approval.',
        data: result,
      })
    } catch (err) {
      next(err)
    }
  }

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = LoginSchema.parse(req.body)
      const result = await authService.login({
        email: body.email,
        password: body.password,
        userAgent: req.headers['user-agent'],
      })
      res.json({
        success: true,
        message: 'Signed in successfully.',
        data: result,
      })
    } catch (err) {
      next(err)
    }
  }

  logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const jti = req.user?.jti
      if (jti) {
        await authService.logout(jti)
      }
      res.json({
        success: true,
        message: 'Signed out and session invalidated.',
      })
    } catch (err) {
      next(err)
    }
  }

  me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id
      if (!userId) {
        res.status(401).json({ success: false, error: { message: 'Authentication required' } })
        return
      }
      const user = await UserRepository.findById(userId)
      if (!user) {
        res.status(401).json({ success: false, error: { message: 'User account not found' } })
        return
      }
      res.json({
        success: true,
        data: toPublicUser(user),
      })
    } catch (err) {
      next(err)
    }
  }

  getProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await UserRepository.findById(req.user!.id)
      if (!user) {
        res.status(404).json({ success: false, error: { message: 'User account not found' } })
        return
      }
      res.json({ success: true, data: toPublicUser(user) })
    } catch (err) {
      next(err)
    }
  }

  updateProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = UpdateAcademicProfileSchema.parse(req.body)
      const updated = await authService.updateAcademicProfile(req.user!.id, body)
      res.json({
        success: true,
        message: updated.profileStatus.isComplete
          ? 'Academic profile completed and saved.'
          : 'Academic profile saved.',
        data: updated,
      })
    } catch (err) {
      next(err)
    }
  }

  adminCreateInvitation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = CreateInvitationSchema.parse(req.body)
      const data = await authService.createFacultyInvitation(
        req.user!.id,
        req.user!.fullName || req.user!.email || 'Administrator',
        body
      )
      res.status(201).json({
        success: true,
        message: `Faculty invitation issued for ${body.intendedEmail.toLowerCase()}.`,
        data,
      })
    } catch (err) {
      next(err)
    }
  }

  adminListInvitations = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await authService.listFacultyInvitations()
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  }

  adminRevokeInvitation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = RevokeInvitationSchema.parse(req.body || {})
      const data = await authService.revokeFacultyInvitation(
        String(req.params.invitationId),
        req.user!.id,
        body.reason
      )
      res.json({
        success: true,
        message: 'Faculty invitation revoked.',
        data,
      })
    } catch (err) {
      next(err)
    }
  }

  adminListFacultyRequests = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await authService.listFacultyRequests()
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  }

  adminReviewFacultyRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = ReviewFacultyRequestSchema.parse(req.body)
      const data = await authService.reviewFacultyRequest(
        req.user!.id,
        String(req.params.userId),
        body.decision,
        body.reason
      )
      res.json({
        success: true,
        message:
          body.decision === 'APPROVE'
            ? `Approved faculty access for ${data.fullName}.`
            : `Declined faculty access request for ${data.fullName}.`,
        data,
      })
    } catch (err) {
      next(err)
    }
  }

  bootstrapAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = BootstrapAdminSchema.parse(req.body)
      const user = await authService.provisionAdminWithSecret(body)
      res.status(201).json({
        success: true,
        message: 'Administrator account provisioned.',
        data: user,
      })
    } catch (err) {
      next(err)
    }
  }

  adminListUsers = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const users = await authService.listUsers()
      res.json({
        success: true,
        data: users,
      })
    } catch (err) {
      next(err)
    }
  }

  adminProvisionUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = AdminProvisionUserSchema.parse(req.body)
      const user = await authService.provisionUserByAdmin(body)
      res.status(201).json({
        success: true,
        message: `${body.role} account provisioned.`,
        data: user,
      })
    } catch (err) {
      next(err)
    }
  }

  adminUpdateUserStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = String(req.params.userId)
      const body = UpdateUserStatusSchema.parse(req.body)
      const updated = await authService.updateUserStatus(userId, body.isActive)
      if (!updated) {
        res.status(404).json({ success: false, error: { message: 'User not found' } })
        return
      }
      res.json({
        success: true,
        message: `Account ${body.isActive ? 'activated' : 'deactivated'}.`,
        data: updated,
      })
    } catch (err) {
      next(err)
    }
  }
}

export const authController = new AuthController()
