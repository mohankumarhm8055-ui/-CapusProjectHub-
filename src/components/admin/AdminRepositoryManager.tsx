import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  Plus,
  Search,
  Edit3,
  Eye,
  Upload,
  Globe,
  Lock,
  Archive,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Trash2,
  ExternalLink,
  Image as ImageIcon,
  FileText,
  Sparkles,
  Code2,
  Wrench,
  Send,
  Save,
  X,
  GitBranch,
  AlertTriangle,
} from 'lucide-react'
import {
  repositoryService,
  type AdminProjectRecord,
  type AdminProjectStatus,
  type AdminProjectWritePayload,
  type LicenseVerificationStatus,
} from '../../services/repositoryService'
import { getProjectCoverFallback } from '../../utils/visualFallbacks'
import { RepositoryAssetImage } from '../common/RepositoryAssetImage'
import { AdminProjectPreviewModal, type AdminPreviewData } from './AdminProjectPreviewModal'

const PROJECT_CATEGORIES = [
  'Web Development',
  'Full Stack Development',
  'Artificial Intelligence',
  'Machine Learning',
  'Deep Learning',
  'NLP',
  'Data Science',
  'Data Analytics',
  'Cybersecurity',
  'IoT & Embedded Systems',
  'Mobile Application',
] as const

const DEPARTMENTS = [
  'Computer Science & Engineering',
  'Computer Science & Data Science',
  'Information Science & Engineering',
  'Data Science & Artificial Intelligence',
  'Electrical and Electronics Engineering',
  'Electronics and Communication Engineering',
] as const

const ACADEMIC_YEARS = ['2026–27', '2025–26', '2024–25', '2023–24'] as const

const QUICK_LANGUAGES = ['TypeScript', 'JavaScript', 'Python', 'Java', 'C++', 'Go']
const QUICK_TECHS = ['React', 'Vite', 'Node.js', 'Express', 'MongoDB', 'PostgreSQL', 'Tailwind CSS', 'Docker']

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ACCEPTED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp'])

interface TagListFieldProps {
  id: string
  label: string
  placeholder: string
  items: string[]
  onChange: (next: string[]) => void
  quickPicks?: string[]
  helperText?: string
  icon?: React.ReactNode
}

const TagListField: React.FC<TagListFieldProps> = ({
  id,
  label,
  placeholder,
  items,
  onChange,
  quickPicks,
  helperText,
  icon,
}) => {
  const [draft, setDraft] = useState('')

  const addValues = (raw: string) => {
    const candidates = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (candidates.length === 0) return
    const next = [...items]
    for (const c of candidates) {
      if (!next.some((existing) => existing.toLowerCase() === c.toLowerCase())) {
        next.push(c)
      }
    }
    onChange(next)
    setDraft('')
  }

  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200"
      >
        {icon}
        <span>{label}</span>
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              addValues(draft)
            }
          }}
          placeholder={placeholder}
          className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6658FF]/25 focus:border-[#6658FF]"
        />
        <button
          type="button"
          onClick={() => addValues(draft)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-700 cursor-pointer shrink-0"
        >
          Add
        </button>
      </div>

      {quickPicks && quickPicks.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-400 dark:text-zinc-500">Quick add:</span>
          {quickPicks
            .filter((pick) => !items.some((x) => x.toLowerCase() === pick.toLowerCase()))
            .map((pick) => (
              <button
                key={pick}
                type="button"
                onClick={() => addValues(pick)}
                className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-zinc-700/80 bg-slate-50 dark:bg-zinc-900 text-[11px] text-slate-600 dark:text-zinc-300 hover:border-[#6658FF]/50 hover:text-[#6658FF] cursor-pointer"
              >
                + {pick}
              </button>
            ))}
        </div>
      )}

      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {items.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#6658FF]/10 text-[#5B4DF5] dark:text-[#A59EFF] border border-[#6658FF]/20 text-xs font-mono font-medium"
            >
              <span>{item}</span>
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() => onChange(items.filter((x) => x !== item))}
                className="hover:text-rose-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {helperText && <p className="text-[11px] text-slate-500 dark:text-zinc-400">{helperText}</p>}
    </div>
  )
}

interface BulletListFieldProps {
  id: string
  label: string
  placeholder: string
  items: string[]
  onChange: (next: string[]) => void
}

const BulletListField: React.FC<BulletListFieldProps> = ({
  id,
  label,
  placeholder,
  items,
  onChange,
}) => {
  const [draft, setDraft] = useState('')

  const handleAdd = () => {
    const clean = draft.trim()
    if (!clean) return
    if (!items.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      onChange([...items, clean])
    }
    setDraft('')
  }

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700 dark:text-zinc-200">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              handleAdd()
            }
          }}
          placeholder={placeholder}
          className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6658FF]/25 focus:border-[#6658FF]"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-700 cursor-pointer shrink-0"
        >
          Add
        </button>
      </div>
      {items.length > 0 && (
        <ul className="space-y-1.5 pt-1">
          {items.map((item, idx) => (
            <li
              key={`${item}-${idx}`}
              className="flex items-start justify-between gap-2 rounded-lg border border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60 px-3 py-1.5 text-xs text-slate-700 dark:text-zinc-300"
            >
              <span className="leading-relaxed">{item}</span>
              <button
                type="button"
                aria-label={`Delete item ${idx + 1}`}
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                className="text-slate-400 hover:text-rose-600 shrink-0 mt-0.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

interface AdminRepositoryManagerProps {
  openFormNonce?: number
  onStatsChanged?: () => Promise<void> | void
}

export const AdminRepositoryManager: React.FC<AdminRepositoryManagerProps> = ({
  openFormNonce = 0,
  onStatsChanged,
}) => {
  const [mode, setMode] = useState<'LIST' | 'FORM'>('LIST')
  const [editingId, setEditingId] = useState<string | null>(null)

  // Directory State
  const [projects, setProjects] = useState<AdminProjectRecord[]>([])
  const [counts, setCounts] = useState({ total: 0, published: 0, draft: 0, unpublished: 0, archived: 0 })
  const [listLoading, setListLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | AdminProjectStatus>('ALL')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [originFilter, setOriginFilter] = useState<
    'ALL' | 'ADMIN_PUBLISHED' | 'EXTERNAL_OPEN_SOURCE' | 'HISTORICAL_ARCHIVE' | 'STUDENT_SUBMISSION'
  >('ALL')

  // Form State
  const [title, setTitle] = useState('')
  const [shortDescription, setShortDescription] = useState('')
  const [detailedDescription, setDetailedDescription] = useState('')
  const [category, setCategory] = useState<string>('Web Development')
  const [department, setDepartment] = useState<string>('Computer Science & Engineering')
  const [academicYear, setAcademicYear] = useState<string>('2026–27')
  const [displayType, setDisplayType] = useState('')
  const [programmingLanguages, setProgrammingLanguages] = useState<string[]>([])
  const [technologies, setTechnologies] = useState<string[]>([])
  const [objectives, setObjectives] = useState<string[]>([])
  const [features, setFeatures] = useState<string[]>([])
  const [outcomes, setOutcomes] = useState<string[]>([])
  const [githubUrl, setGithubUrl] = useState('')
  const [liveUrl, setLiveUrl] = useState('')
  const [visibility, setVisibility] = useState<'PUBLIC' | 'AUTHENTICATED_ONLY'>('PUBLIC')
  const [mentorName, setMentorName] = useState('')
  const [contributors, setContributors] = useState<string[]>([])
  const [isExternalProject, setIsExternalProject] = useState(false)
  const [externalAuthor, setExternalAuthor] = useState('')
  const [externalAuthorHandle, setExternalAuthorHandle] = useState('')
  const [externalLicenseName, setExternalLicenseName] = useState('')
  const [externalLicenseStatus, setExternalLicenseStatus] = useState<LicenseVerificationStatus>(
    'UNVERIFIED_FLAGGED_FOR_REVIEW'
  )
  const [externalLicenseNotes, setExternalLicenseNotes] = useState('')
  const [externalDemoNotes, setExternalDemoNotes] = useState('')

  // Thumbnail Upload State
  const [uploadedFileId, setUploadedFileId] = useState<string | undefined>(undefined)
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null)
  const [existingScreenshotUrl, setExistingScreenshotUrl] = useState<string | null>(null)
  const [removeThumbnail, setRemoveThumbnail] = useState(false)
  const [uploadedImageName, setUploadedImageName] = useState<string | null>(null)
  const [isUploadingImage, setIsUploadingImage] = useState(false)

  // Feedback, Preview & Reason Dialog State
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successNotice, setSuccessNotice] = useState<{
    message: string
    publishedProjectId?: string
    isPublic?: boolean
  } | null>(null)
  const [previewData, setPreviewData] = useState<AdminPreviewData | null>(null)
  const [previewFromForm, setPreviewFromForm] = useState(false)
  const errorAlertRef = useRef<HTMLDivElement | null>(null)
  const submitLockRef = useRef(false)
  const formIdempotencyKeyRef = useRef(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `cph-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  )
  const [reasonModal, setReasonModal] = useState<{
    project: AdminProjectRecord
    action: 'UNPUBLISH' | 'ARCHIVE'
    reason: string
    modalError?: string
  } | null>(null)

  const focusErrorAlert = useCallback((message: string) => {
    setErrorMsg(message)
    requestAnimationFrame(() => {
      errorAlertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }, [])

  const loadDirectory = useCallback(async () => {
    setListLoading(true)
    setErrorMsg(null)
    try {
      const data = await repositoryService.adminListProjects({
        search: searchTerm,
        status: statusFilter,
        category: categoryFilter,
        origin: originFilter,
      })
      setProjects(data.projects)
      setCounts(data.counts)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load repository projects.')
    } finally {
      setListLoading(false)
    }
  }, [searchTerm, statusFilter, categoryFilter, originFilter])

  useEffect(() => {
    void loadDirectory()
  }, [loadDirectory])

  const resetForm = useCallback(() => {
    setEditingId(null)
    setTitle('')
    setShortDescription('')
    setDetailedDescription('')
    setCategory('Web Development')
    setDepartment('Computer Science & Engineering')
    setAcademicYear('2026–27')
    setDisplayType('')
    setProgrammingLanguages([])
    setTechnologies([])
    setObjectives([])
    setFeatures([])
    setOutcomes([])
    setGithubUrl('')
    setLiveUrl('')
    setVisibility('PUBLIC')
    setMentorName('')
    setContributors([])
    setIsExternalProject(false)
    setExternalAuthor('')
    setExternalAuthorHandle('')
    setExternalLicenseName('')
    setExternalLicenseStatus('UNVERIFIED_FLAGGED_FOR_REVIEW')
    setExternalLicenseNotes('')
    setExternalDemoNotes('')
    setUploadedFileId(undefined)
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    setExistingScreenshotUrl(null)
    setRemoveThumbnail(false)
    setUploadedImageName(null)
    setErrorMsg(null)
    formIdempotencyKeyRef.current =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `cph-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  }, [])

  const lastHandledNonceRef = useRef(0)
  useEffect(() => {
    if (openFormNonce > lastHandledNonceRef.current) {
      lastHandledNonceRef.current = openFormNonce
      resetForm()
      setSuccessNotice(null)
      setMode('FORM')
    }
  }, [openFormNonce, resetForm])

  const openEditForm = (record: AdminProjectRecord) => {
    setEditingId(record.id)
    setTitle(record.title)
    setShortDescription(record.subtitle || record.problemStatement || '')
    setDetailedDescription(record.abstract || '')
    setCategory(record.category || 'Web Development')
    setDepartment(record.department || 'Computer Science & Engineering')
    setAcademicYear(record.academicYear || '2026–27')
    setDisplayType(record.displayType || '')

    const langs = (record.technologyStack || [])
      .filter((t) => (t.category || '').toLowerCase().includes('language'))
      .map((t) => t.name)
    const tools = (record.technologyStack || [])
      .filter((t) => !(t.category || '').toLowerCase().includes('language'))
      .map((t) => t.name)

    setProgrammingLanguages(langs)
    setTechnologies(tools)
    setObjectives(record.objectives || [])
    setFeatures(record.features || [])
    setOutcomes(
      record.expectedOutcomes && record.expectedOutcomes.length > 0
        ? record.expectedOutcomes
        : record.learningOutcomes || []
    )
    setGithubUrl(record.githubUrl || '')
    setLiveUrl(record.demoUrl || '')
    setVisibility(record.visibility === 'AUTHENTICATED_ONLY' ? 'AUTHENTICATED_ONLY' : 'PUBLIC')
    setMentorName(record.facultyGuide?.name || '')
    setContributors((record.teamMembers || []).map((m) => m.name))
    const ext = record.externalAttribution
    setIsExternalProject(Boolean(ext?.isExternal))
    setExternalAuthor(ext?.originalAuthor || '')
    setExternalAuthorHandle(ext?.originalAuthorHandle || '')
    setExternalLicenseName(ext?.licenseName || '')
    setExternalLicenseStatus(ext?.licenseStatus || 'UNVERIFIED_FLAGGED_FOR_REVIEW')
    setExternalLicenseNotes(ext?.licenseNotes || '')
    setExternalDemoNotes(ext?.liveDemoNotes || '')

    setUploadedFileId(undefined)
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
    setLocalPreviewUrl(null)
    setExistingScreenshotUrl(record.screenshots?.[0]?.url || null)
    setRemoveThumbnail(false)
    setUploadedImageName(record.screenshots?.[0]?.caption || null)
    setErrorMsg(null)
    setSuccessNotice(null)
    setMode('FORM')
  }

  const handleImageSelected = async (file: File | undefined) => {
    if (!file) return
    setErrorMsg(null)

    if (!ACCEPTED_IMAGE_TYPES.has(file.type.toLowerCase())) {
      setErrorMsg('Unsupported image format. Please choose a PNG, JPG, JPEG, or WEBP file.')
      return
    }
    if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
      setErrorMsg('Thumbnail image must be non-empty and under 5 MB.')
      return
    }

    const previewBlobUrl = URL.createObjectURL(file)
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return previewBlobUrl
    })
    setRemoveThumbnail(false)
    setUploadedImageName(file.name)
    setIsUploadingImage(true)

    try {
      const uploaded = await repositoryService.uploadAdminThumbnail(file)
      setUploadedFileId(uploaded.fileId)
      setUploadedImageName(uploaded.originalName)
    } catch (err: any) {
      setUploadedFileId(undefined)
      setErrorMsg(err?.message || 'Image upload failed.')
    } finally {
      setIsUploadingImage(false)
    }
  }

  const buildPayload = (statusAction?: 'DRAFT' | 'PUBLISHED'): AdminProjectWritePayload => ({
    title: title.trim(),
    shortDescription: shortDescription.trim(),
    detailedDescription: detailedDescription.trim(),
    category: category.trim(),
    department: department.trim(),
    academicYear: academicYear.trim(),
    displayType: displayType.trim(),
    programmingLanguages,
    technologies,
    objectives,
    features,
    outcomes,
    githubUrl: githubUrl.trim(),
    liveUrl: liveUrl.trim(),
    visibility,
    ...(statusAction ? { statusAction } : {}),
    ...(uploadedFileId ? { thumbnailFileId: uploadedFileId } : {}),
    ...(removeThumbnail ? { removeThumbnail: true } : {}),
    mentorName: mentorName.trim() || undefined,
    contributors,
    ...(isExternalProject
      ? {
          externalAttribution: {
            isExternal: true,
            originalAuthor: externalAuthor.trim(),
            originalAuthorHandle: externalAuthorHandle.trim() || undefined,
            sourcePlatform: 'GitHub',
            licenseName: externalLicenseName.trim() || undefined,
            licenseStatus:
              externalLicenseStatus === 'VERIFIED' && externalLicenseName.trim()
                ? 'VERIFIED'
                : 'UNVERIFIED_FLAGGED_FOR_REVIEW',
            licenseNotes: externalLicenseNotes.trim() || undefined,
            liveDemoStatus: liveUrl.trim() ? 'AVAILABLE' : 'UNAVAILABLE',
            liveDemoNotes: externalDemoNotes.trim() || undefined,
          },
        }
      : {
          externalAttribution: { isExternal: false },
        }),
    ...(editingId ? {} : { idempotencyKey: formIdempotencyKeyRef.current }),
  })

  const validateClientForm = (): string | null => {
    if (title.trim().length < 3) return 'Project title must be at least 3 characters.'
    if (shortDescription.trim().length < 10) return 'Short description must be at least 10 characters.'
    if (detailedDescription.trim().length < 20) return 'Detailed description must be at least 20 characters.'
    if (isExternalProject && externalAuthor.trim().length < 2) {
      return 'Original creator / author name is required for External Open-Source projects.'
    }
    for (const [label, val] of [
      ['GitHub repository URL', githubUrl.trim()],
      ['Live deployment URL', liveUrl.trim()],
    ] as const) {
      if (val) {
        try {
          const parsed = new URL(val)
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return `${label} must start with http:// or https://.`
          }
        } catch {
          return `Invalid ${label}: enter a full URL starting with https://.`
        }
      }
    }
    return null
  }

  const handleSaveProject = async (action?: 'DRAFT' | 'PUBLISHED') => {
    if (submitLockRef.current) return
    const clientErr = validateClientForm()
    if (clientErr) {
      setPreviewData(null)
      focusErrorAlert(clientErr)
      return
    }
    if (isUploadingImage) {
      setPreviewData(null)
      focusErrorAlert('Please wait for the project thumbnail upload to finish.')
      return
    }

    submitLockRef.current = true
    setIsSubmitting(true)
    setErrorMsg(null)
    setSuccessNotice(null)

    try {
      const payload = buildPayload(action)
      const saved = editingId
        ? await repositoryService.adminUpdateProject(editingId, payload)
        : await repositoryService.adminCreateProject(payload)

      setSuccessNotice({
        message:
          saved.adminStatus === 'PUBLISHED'
            ? `"${saved.title}" is now published in the Student Project Repository.`
            : editingId
            ? `Updated "${saved.title}" successfully.`
            : `Saved "${saved.title}" as a draft.`,
        publishedProjectId: saved.adminStatus === 'PUBLISHED' ? saved.id : undefined,
        isPublic: saved.visibility !== 'AUTHENTICATED_ONLY',
      })
      setPreviewData(null)
      setMode('LIST')
      resetForm()
      await loadDirectory()
      await onStatsChanged?.()
    } catch (err: any) {
      setPreviewData(null)
      focusErrorAlert(err?.message || 'Failed to save repository project.')
    } finally {
      submitLockRef.current = false
      setIsSubmitting(false)
    }
  }

  const handleQuickPublish = async (project: AdminProjectRecord) => {
    setIsSubmitting(true)
    setErrorMsg(null)
    setSuccessNotice(null)
    try {
      const updated = await repositoryService.adminPublishProject(project.id)
      setSuccessNotice({
        message: `Published "${updated.title}" to the Student Repository.`,
        publishedProjectId: updated.id,
        isPublic: updated.visibility !== 'AUTHENTICATED_ONLY',
      })
      await loadDirectory()
      await onStatsChanged?.()
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to publish project.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleConfirmReasonAction = async () => {
    if (!reasonModal) return
    const cleanReason = reasonModal.reason.trim()
    if (cleanReason.length < 4) {
      setReasonModal({
        ...reasonModal,
        modalError: 'Please provide an audit reason of at least 4 characters.',
      })
      return
    }
    setIsSubmitting(true)
    setErrorMsg(null)
    setSuccessNotice(null)
    setReasonModal({ ...reasonModal, modalError: undefined })
    try {
      if (reasonModal.action === 'UNPUBLISH') {
        await repositoryService.adminUnpublishProject(reasonModal.project.id, cleanReason)
        setSuccessNotice({
          message: `Unpublished "${reasonModal.project.title}". It is no longer visible to students.`,
        })
      } else {
        await repositoryService.adminArchiveProject(reasonModal.project.id, cleanReason)
        setSuccessNotice({
          message: `Archived "${reasonModal.project.title}". It has been removed from public/student search.`,
        })
      }
      setReasonModal(null)
      await loadDirectory()
      await onStatsChanged?.()
    } catch (err: any) {
      const msg = err?.message || 'Failed to update project status.'
      setReasonModal((prev) => (prev ? { ...prev, modalError: msg } : null))
    } finally {
      setIsSubmitting(false)
    }
  }

  const openPreviewFromForm = () => {
    const thumb = removeThumbnail
      ? undefined
      : localPreviewUrl || existingScreenshotUrl || undefined
    setPreviewFromForm(true)
    setPreviewData({
      title: title.trim() || 'Untitled Project',
      shortDescription: shortDescription.trim(),
      detailedDescription: detailedDescription.trim(),
      category,
      department,
      academicYear,
      displayType: displayType.trim() || undefined,
      visibility,
      programmingLanguages,
      technologies,
      objectives,
      features,
      outcomes,
      githubUrl: githubUrl.trim() || undefined,
      liveUrl: liveUrl.trim() || undefined,
      mentorName: mentorName.trim() || undefined,
      contributors,
      externalAttribution: isExternalProject
        ? {
            isExternal: true,
            originalAuthor: externalAuthor.trim(),
            originalAuthorHandle: externalAuthorHandle.trim() || undefined,
            licenseName: externalLicenseName.trim() || undefined,
            licenseStatus:
              externalLicenseStatus === 'VERIFIED' && externalLicenseName.trim()
                ? 'VERIFIED'
                : 'UNVERIFIED_FLAGGED_FOR_REVIEW',
            licenseNotes: externalLicenseNotes.trim() || undefined,
            liveDemoStatus: liveUrl.trim() ? 'AVAILABLE' : 'UNAVAILABLE',
            liveDemoNotes: externalDemoNotes.trim() || undefined,
          }
        : undefined,
      thumbnailSrc: thumb,
      statusLabel: 'Admin Preview',
    })
  }

  const openPreviewFromRecord = (record: AdminProjectRecord) => {
    const langs = (record.technologyStack || [])
      .filter((t) => (t.category || '').toLowerCase().includes('language'))
      .map((t) => t.name)
    const tools = (record.technologyStack || [])
      .filter((t) => !(t.category || '').toLowerCase().includes('language'))
      .map((t) => t.name)
    setPreviewFromForm(false)
    setPreviewData({
      title: record.title,
      shortDescription: record.subtitle || record.problemStatement,
      detailedDescription: record.abstract,
      category: record.category || record.department,
      department: record.department,
      academicYear: record.academicYear,
      displayType: record.displayType,
      visibility: record.visibility === 'AUTHENTICATED_ONLY' ? 'AUTHENTICATED_ONLY' : 'PUBLIC',
      programmingLanguages: langs,
      technologies: tools,
      objectives: record.objectives || [],
      features: record.features || [],
      outcomes:
        record.expectedOutcomes && record.expectedOutcomes.length > 0
          ? record.expectedOutcomes
          : record.learningOutcomes || [],
      githubUrl: record.githubUrl,
      liveUrl: record.demoUrl,
      mentorName: record.facultyGuide?.name,
      contributors: (record.teamMembers || []).map((m) => m.name),
      externalAttribution: record.externalAttribution,
      thumbnailSrc: record.screenshots?.[0]?.url,
      statusLabel: record.adminStatus,
    })
  }

  const statusBadgeClass = (s: AdminProjectStatus) => {
    if (s === 'PUBLISHED') {
      return 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
    }
    if (s === 'DRAFT') {
      return 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
    }
    if (s === 'UNPUBLISHED') {
      return 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700'
    }
    return 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
  }

  const formActiveThumb = removeThumbnail
    ? null
    : localPreviewUrl || existingScreenshotUrl

  const categoryOptions = Array.from(new Set([...PROJECT_CATEGORIES, ...(category ? [category] : [])]))
  const departmentOptions = Array.from(new Set([...DEPARTMENTS, ...(department ? [department] : [])]))
  const academicYearOptions = Array.from(new Set([...ACADEMIC_YEARS, ...(academicYear ? [academicYear] : [])]))

  const hasDirectoryFilters = Boolean(
    searchTerm.trim() || statusFilter !== 'ALL' || categoryFilter !== 'ALL' || originFilter !== 'ALL'
  )

  return (
    <section className="space-y-6">
      {errorMsg && (
        <div
          ref={errorAlertRef}
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </span>
          <button
            type="button"
            aria-label="Dismiss alert"
            onClick={() => setErrorMsg(null)}
            className="text-rose-700/70 hover:text-rose-900 dark:text-rose-300/80 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successNotice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{successNotice.message}</span>
          </span>
          {successNotice.publishedProjectId && (
            <Link
              to={`/explore-projects/${successNotice.publishedProjectId}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <span>View in Student Repository</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      )}

      {mode === 'LIST' ? (
        <>
          {/* Real Repository Status Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'All Repository Records', value: counts.total, filter: 'ALL' as const },
              { label: 'Published Live', value: counts.published, filter: 'PUBLISHED' as const },
              { label: 'Admin Drafts', value: counts.draft, filter: 'DRAFT' as const },
              { label: 'Unpublished', value: counts.unpublished, filter: 'UNPUBLISHED' as const },
              { label: 'Archived', value: counts.archived, filter: 'ARCHIVED' as const },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setStatusFilter(item.filter)}
                className={`cph-card rounded-xl p-4 text-left transition-all cursor-pointer border ${
                  statusFilter === item.filter
                    ? 'border-[#6658FF] dark:border-[#7C70FF] ring-2 ring-[#6658FF]/15'
                    : 'hover:border-slate-300 dark:hover:border-zinc-700'
                }`}
              >
                <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">{item.label}</p>
                <p className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-zinc-50 mt-1 cph-tabular">
                  {item.value}
                </p>
              </button>
            ))}
          </div>

          {/* Toolbar & Add CTA */}
          <div className="cph-card rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                  Manage Repository
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Create, preview, edit, publish, unpublish, or archive official projects in the student-facing repository.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetForm()
                  setSuccessNotice(null)
                  setMode('FORM')
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Project</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-zinc-800/90">
              <div className="relative min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-3 top-2.5" />
                <input
                  aria-label="Search admin repository projects"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search title, stack, department..."
                  className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                />
              </div>

              <select
                aria-label="Filter projects by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-800 dark:text-zinc-100"
              >
                <option value="ALL">All Statuses</option>
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
                <option value="UNPUBLISHED">Unpublished</option>
                <option value="ARCHIVED">Archived</option>
              </select>

              <select
                aria-label="Filter projects by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-800 dark:text-zinc-100"
              >
                <option value="ALL">All Categories</option>
                {PROJECT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter projects by origin"
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value as any)}
                className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-800 dark:text-zinc-100"
              >
                <option value="ALL">All Origins</option>
                <option value="ADMIN_PUBLISHED">Admin Published</option>
                <option value="EXTERNAL_OPEN_SOURCE">External / Open-Source</option>
                <option value="HISTORICAL_ARCHIVE">Historical Archives</option>
                <option value="STUDENT_SUBMISSION">Student Submissions</option>
              </select>
            </div>
          </div>

          {/* Project Listing */}
          {listLoading ? (
            <div className="cph-card rounded-xl p-10 text-center text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
              Loading institutional repository projects...
            </div>
          ) : projects.length === 0 ? (
            <div className="cph-card rounded-xl p-10 text-center space-y-3">
              <FileText className="w-8 h-8 text-slate-400 dark:text-zinc-500 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-zinc-100">
                {counts.total === 0
                  ? 'No admin-managed repository projects yet'
                  : 'No projects match the selected filters'}
              </p>
              <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
                {counts.total === 0
                  ? 'Create a curated repository project directly to showcase academic work to students.'
                  : 'Adjust or reset your active search query and status/category/origin filters.'}
              </p>
              <div className="pt-1 flex flex-wrap justify-center gap-2">
                {hasDirectoryFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('')
                      setStatusFilter('ALL')
                      setCategoryFilter('ALL')
                      setOriginFilter('ALL')
                    }}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Reset Filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    resetForm()
                    setSuccessNotice(null)
                    setMode('FORM')
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add New Project</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {projects.map((p) => {
                const thumbUrl = p.screenshots?.[0]?.url
                const fallback = getProjectCoverFallback(p.title, p.category || p.department)
                const isPublished = p.adminStatus === 'PUBLISHED'
                return (
                  <article
                    key={p.id}
                    className="cph-card rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row gap-4 items-start md:items-center justify-between"
                  >
                    <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center w-full max-w-full min-w-0 flex-1">
                      <div className="w-full sm:w-28 h-20 rounded-xl overflow-hidden bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shrink-0">
                        <RepositoryAssetImage
                          src={thumbUrl || fallback}
                          fallbackSrc={fallback}
                          alt={p.title}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="w-full min-w-0 space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold border ${statusBadgeClass(p.adminStatus)}`}
                          >
                            {p.adminStatus}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium border ${
                              p.visibility === 'AUTHENTICATED_ONLY'
                                ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                                : 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30'
                            }`}
                          >
                            {p.visibility === 'AUTHENTICATED_ONLY' ? (
                              <>
                                <Lock className="w-3 h-3" />
                                Campus Only
                              </>
                            ) : (
                              <>
                                <Globe className="w-3 h-3" />
                                Public
                              </>
                            )}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-medium">
                            {p.category || p.department}
                          </span>
                          {p.externalAttribution?.isExternal && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 font-semibold">
                              <GitBranch className="w-3 h-3" />
                              External / Open-Source
                            </span>
                          )}
                          {p.externalAttribution?.isExternal &&
                            p.externalAttribution.licenseStatus !== 'VERIFIED' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 font-semibold">
                                <AlertTriangle className="w-3 h-3" />
                                License Review
                              </span>
                            )}
                          <span className="font-mono text-slate-400 dark:text-zinc-500">
                            {p.academicYear}
                          </span>
                        </div>

                        <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-zinc-50 truncate">
                          {p.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-zinc-400 line-clamp-2">
                          {p.externalAttribution?.isExternal
                            ? `By ${p.externalAttribution.originalAuthor} · ${p.subtitle || p.abstract}`
                            : p.subtitle || p.abstract}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {(p.technologies || []).slice(0, 5).map((t) => (
                            <span
                              key={t}
                              className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800/90 text-[11px] font-mono text-slate-700 dark:text-zinc-300"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 w-full md:w-auto pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => openPreviewFromRecord(p)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:border-[#6658FF] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Preview</span>
                      </button>

                      {isPublished && (
                        <Link
                          to={`/explore-projects/${p.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 text-xs font-semibold text-[#5B4DF5] dark:text-[#A59EFF] hover:border-[#6658FF]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>View Live</span>
                        </Link>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditForm(p)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      {!isPublished ? (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleQuickPublish(p)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Publish</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => setReasonModal({ project: p, action: 'UNPUBLISH', reason: '' })}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-100 cursor-pointer disabled:opacity-50"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Unpublish</span>
                        </button>
                      )}

                      {p.adminStatus !== 'ARCHIVED' && (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => setReasonModal({ project: p, action: 'ARCHIVE', reason: '' })}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Archive</span>
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      ) : (
        /* Add / Edit Project Studio */
        <div className="space-y-6">
          <div className="cph-card rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setMode('LIST')
                  setErrorMsg(null)
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Directory</span>
              </button>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-zinc-50 truncate">
                  {editingId ? `Edit Project: ${title || 'Repository Entry'}` : 'Add New Repository Project'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Create and publish projects directly into the CampusProjectHub Student Repository.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openPreviewFromForm}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:border-[#6658FF] cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Project</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Primary Form Sections (8 cols) */}
            <div className="lg:col-span-8 space-y-6">
              {/* Group 1: Core Project Information */}
              <div className="cph-card rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="border-b border-slate-100 dark:border-zinc-800 pb-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#6658FF]" />
                    <span>1. Core Project Details</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Primary identity displayed across project cards, repository search, and detail views.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="admin-proj-title" className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                      Project Title <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] text-slate-400 dark:text-zinc-500 cph-tabular">
                      {title.trim().length}/3 min chars
                    </span>
                  </div>
                  <input
                    id="admin-proj-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Campus Energy Telemetry & Predictive Analytics Suite"
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#6658FF]/25 focus:border-[#6658FF]"
                    required
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="admin-proj-short" className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                      Short Description <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] text-slate-400 dark:text-zinc-500 cph-tabular">
                      {shortDescription.trim().length}/10 min chars
                    </span>
                  </div>
                  <input
                    id="admin-proj-short"
                    type="text"
                    value={shortDescription}
                    onChange={(e) => setShortDescription(e.target.value)}
                    placeholder="Concise 1-line summary shown on Explore Projects cards (min 10 chars)"
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#6658FF]/25 focus:border-[#6658FF]"
                    required
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="admin-proj-detail" className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                      Detailed Description <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] text-slate-400 dark:text-zinc-500 cph-tabular">
                      {detailedDescription.trim().length}/20 min chars
                    </span>
                  </div>
                  <textarea
                    id="admin-proj-detail"
                    rows={5}
                    value={detailedDescription}
                    onChange={(e) => setDetailedDescription(e.target.value)}
                    placeholder="Full technical and academic overview. Separate paragraphs with blank lines (min 20 chars)."
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#6658FF]/25 focus:border-[#6658FF]"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="admin-proj-cat" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5">
                      Project Category <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="admin-proj-cat"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2.5 text-xs text-slate-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#6658FF]/25 focus:border-[#6658FF]"
                    >
                      {categoryOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="admin-proj-type" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5">
                      Project Type (Optional)
                    </label>
                    <input
                      id="admin-proj-type"
                      type="text"
                      value={displayType}
                      onChange={(e) => setDisplayType(e.target.value)}
                      placeholder="e.g., Web Application, ML Service, IoT System"
                      className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2.5 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#6658FF]/25 focus:border-[#6658FF]"
                    />
                  </div>

                  <div>
                    <label htmlFor="admin-proj-dept" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5">
                      Department <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="admin-proj-dept"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2.5 text-xs text-slate-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#6658FF]/25 focus:border-[#6658FF]"
                    >
                      {departmentOptions.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="admin-proj-year" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1.5">
                      Academic Year <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="admin-proj-year"
                      value={academicYear}
                      onChange={(e) => setAcademicYear(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2.5 text-xs text-slate-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#6658FF]/25 focus:border-[#6658FF]"
                    >
                      {academicYearOptions.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Group 2: Technical Stack & Languages */}
              <div className="cph-card rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="border-b border-slate-100 dark:border-zinc-800 pb-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-[#6658FF]" />
                    <span>2. Technologies &amp; Programming Languages</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Press Enter or comma to add multiple items cleanly for technology filtering and AI comparison.
                  </p>
                </div>

                <TagListField
                  id="admin-proj-langs"
                  label="Programming Languages"
                  placeholder="Add language (e.g., TypeScript, Python)..."
                  items={programmingLanguages}
                  onChange={setProgrammingLanguages}
                  quickPicks={QUICK_LANGUAGES}
                  icon={<Code2 className="w-3.5 h-3.5 text-[#6658FF]" />}
                />

                <TagListField
                  id="admin-proj-techs"
                  label="Technologies, Frameworks & Tools"
                  placeholder="Add technology or tool (e.g., React, Express, MongoDB)..."
                  items={technologies}
                  onChange={setTechnologies}
                  quickPicks={QUICK_TECHS}
                  icon={<Wrench className="w-3.5 h-3.5 text-[#6658FF]" />}
                />
              </div>

              {/* Group 3: Objectives, Features & Outcomes */}
              <div className="cph-card rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="border-b border-slate-100 dark:border-zinc-800 pb-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>3. Objectives, Key Features &amp; Outcomes</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Structured academic goals and deliverables shown inside the project dossier (optional).
                  </p>
                </div>

                <BulletListField
                  id="admin-proj-objectives"
                  label="Project Objectives"
                  placeholder="Add an objective and press Enter..."
                  items={objectives}
                  onChange={setObjectives}
                />

                <BulletListField
                  id="admin-proj-features"
                  label="Key Features"
                  placeholder="Add a key feature and press Enter..."
                  items={features}
                  onChange={setFeatures}
                />

                <BulletListField
                  id="admin-proj-outcomes"
                  label="Project Outcomes"
                  placeholder="Add an outcome or result and press Enter..."
                  items={outcomes}
                  onChange={setOutcomes}
                />
              </div>
            </div>

            {/* Right Sidebar Sections (4 cols) */}
            <div className="lg:col-span-4 space-y-6">
              {/* Group 4: Thumbnail Upload */}
              <div className="cph-card rounded-2xl p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-[#6658FF]" />
                    <span>4. Project Thumbnail</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Optional cover image (PNG, JPG, JPEG, or WEBP up to 5 MB).
                  </p>
                </div>

                {formActiveThumb ? (
                  <div className="space-y-2.5">
                    <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-zinc-700 aspect-[16/10] bg-slate-100 dark:bg-zinc-900">
                      <RepositoryAssetImage
                        src={formActiveThumb}
                        fallbackSrc={getProjectCoverFallback(title || 'Preview', category)}
                        alt="Thumbnail preview"
                        className="w-full h-full object-cover"
                        loading="eager"
                      />
                      {isUploadingImage && (
                        <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center text-white text-xs font-semibold">
                          Uploading image...
                        </div>
                      )}
                    </div>
                    {uploadedImageName && (
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                          Selected: {uploadedImageName}
                        </p>
                        {uploadedFileId && !isUploadingImage && (
                          <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-2 py-0.5 rounded-full shrink-0">
                            Ready
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <label className="flex-1 text-center px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer">
                        Replace Image
                        <input
                          aria-label="Replace project thumbnail"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="sr-only"
                          onChange={(e) => void handleImageSelected(e.target.files?.[0])}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadedFileId(undefined)
                          if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl)
                          setLocalPreviewUrl(null)
                          setExistingScreenshotUrl(null)
                          setRemoveThumbnail(true)
                          setUploadedImageName(null)
                        }}
                        className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 dark:border-zinc-700 bg-slate-50/70 dark:bg-zinc-900/50 p-6 text-center hover:border-[#6658FF] transition-colors cursor-pointer">
                    <Upload className="w-6 h-6 text-[#6658FF]" />
                    <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                      {isUploadingImage ? 'Uploading image...' : 'Click to upload thumbnail'}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                      PNG, JPG, JPEG, or WEBP (max 5 MB)
                    </span>
                    <input
                      aria-label="Upload project thumbnail"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => void handleImageSelected(e.target.files?.[0])}
                    />
                  </label>
                )}
              </div>

              {/* Group 5: Repository Links & Contributors */}
              <div className="cph-card rounded-2xl p-5 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  5. Links &amp; Attribution (Optional)
                </h3>

                <div>
                  <label htmlFor="admin-proj-github" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                    GitHub Repository URL
                  </label>
                  <input
                    id="admin-proj-github"
                    type="url"
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    placeholder="https://github.com/org/repo"
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label htmlFor="admin-proj-live" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                    Live Deployment URL
                  </label>
                  <input
                    id="admin-proj-live"
                    type="url"
                    value={liveUrl}
                    onChange={(e) => setLiveUrl(e.target.value)}
                    placeholder="https://your-app.netlify.app"
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label htmlFor="admin-proj-mentor" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                    Faculty Mentor / Guide
                  </label>
                  <input
                    id="admin-proj-mentor"
                    type="text"
                    value={mentorName}
                    onChange={(e) => setMentorName(e.target.value)}
                    placeholder="Optional mentor name"
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                  />
                </div>

                <TagListField
                  id="admin-proj-contributors"
                  label="Contributors / Team Members"
                  placeholder="Add contributor name..."
                  items={contributors}
                  onChange={setContributors}
                />

                <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 space-y-3">
                  <label className="flex items-start gap-2.5 cursor-pointer text-xs">
                    <input
                      id="admin-proj-external-toggle"
                      type="checkbox"
                      checked={isExternalProject}
                      onChange={(e) => setIsExternalProject(e.target.checked)}
                      className="mt-0.5 rounded accent-[#6658FF]"
                    />
                    <span>
                      <strong className="text-slate-900 dark:text-zinc-100 block">
                        External / Open-Source Project Attribution
                      </strong>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Marks this entry with an External / Open-Source badge and preserves original creator &amp; license status.
                      </span>
                    </span>
                  </label>

                  {isExternalProject && (
                    <div className="space-y-3 rounded-xl border border-indigo-200/80 dark:border-indigo-500/25 bg-indigo-50/40 dark:bg-indigo-500/5 p-3.5">
                      <div>
                        <label htmlFor="admin-ext-author" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                          Original Creator / Author <span className="text-rose-500">*</span>
                        </label>
                        <input
                          id="admin-ext-author"
                          type="text"
                          value={externalAuthor}
                          onChange={(e) => setExternalAuthor(e.target.value)}
                          placeholder="e.g., Akash Karmakar"
                          className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                        />
                      </div>

                      <div>
                        <label htmlFor="admin-ext-handle" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                          Original Creator Handle
                        </label>
                        <input
                          id="admin-ext-handle"
                          type="text"
                          value={externalAuthorHandle}
                          onChange={(e) => setExternalAuthorHandle(e.target.value)}
                          placeholder="e.g., akashwav"
                          className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label htmlFor="admin-ext-lic-status" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                            License Verification
                          </label>
                          <select
                            id="admin-ext-lic-status"
                            value={externalLicenseStatus}
                            onChange={(e) => setExternalLicenseStatus(e.target.value as LicenseVerificationStatus)}
                            className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-2 text-xs text-slate-800 dark:text-zinc-100"
                          >
                            <option value="UNVERIFIED_FLAGGED_FOR_REVIEW">Unverified / Flagged for Review</option>
                            <option value="VERIFIED">Verified SPDX License</option>
                          </select>
                        </div>

                        <div>
                          <label htmlFor="admin-ext-lic-name" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                            License Name
                          </label>
                          <input
                            id="admin-ext-lic-name"
                            type="text"
                            value={externalLicenseName}
                            onChange={(e) => setExternalLicenseName(e.target.value)}
                            placeholder="e.g., MIT License"
                            className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="admin-ext-lic-notes" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                          License Review Notes
                        </label>
                        <input
                          id="admin-ext-lic-notes"
                          type="text"
                          value={externalLicenseNotes}
                          onChange={(e) => setExternalLicenseNotes(e.target.value)}
                          placeholder="Verification note or review flag..."
                          className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                        />
                      </div>

                      <div>
                        <label htmlFor="admin-ext-demo-notes" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                          Live Demo Availability Note
                        </label>
                        <input
                          id="admin-ext-demo-notes"
                          type="text"
                          value={externalDemoNotes}
                          onChange={(e) => setExternalDemoNotes(e.target.value)}
                          placeholder="Note when demo URL is omitted/unavailable..."
                          className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Group 6: Visibility & Publishing */}
              <div className="cph-card rounded-2xl p-5 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  6. Visibility &amp; Publish Controls
                </h3>

                <div className="space-y-2 text-xs">
                  <label
                    className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors ${
                      visibility === 'PUBLIC'
                        ? 'border-[#6658FF] bg-[#6658FF]/5 dark:bg-[#6658FF]/10'
                        : 'border-slate-200 dark:border-zinc-800'
                    }`}
                  >
                    <input
                      type="radio"
                      name="admin-proj-visibility"
                      value="PUBLIC"
                      checked={visibility === 'PUBLIC'}
                      onChange={() => setVisibility('PUBLIC')}
                      className="mt-0.5 accent-[#6658FF]"
                    />
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-emerald-600" />
                        Public Repository
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Visible to all visitors and students on Explore Projects once published.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors ${
                      visibility === 'AUTHENTICATED_ONLY'
                        ? 'border-[#6658FF] bg-[#6658FF]/5 dark:bg-[#6658FF]/10'
                        : 'border-slate-200 dark:border-zinc-800'
                    }`}
                  >
                    <input
                      type="radio"
                      name="admin-proj-visibility"
                      value="AUTHENTICATED_ONLY"
                      checked={visibility === 'AUTHENTICATED_ONLY'}
                      onChange={() => setVisibility('AUTHENTICATED_ONLY')}
                      className="mt-0.5 accent-[#6658FF]"
                    />
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-amber-600" />
                        Campus Signed-In Only
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Restricted to signed-in students, faculty guides, and admins.
                      </p>
                    </div>
                  </label>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex flex-col gap-2.5">
                  {errorMsg && (
                    <p className="text-[11px] font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-lg px-2.5 py-2">
                      {errorMsg}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={isSubmitting || isUploadingImage}
                    onClick={() => void handleSaveProject('PUBLISHED')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {isSubmitting
                        ? 'Saving...'
                        : editingId
                        ? 'Save & Publish Project'
                        : 'Publish Project'}
                    </span>
                  </button>

                  {editingId && (
                    <button
                      type="button"
                      disabled={isSubmitting || isUploadingImage}
                      onClick={() => void handleSaveProject(undefined)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-800 dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Changes (Keep Status)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isSubmitting || isUploadingImage}
                    onClick={() => void handleSaveProject('DRAFT')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save as Draft</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      <AdminProjectPreviewModal
        isOpen={Boolean(previewData)}
        data={previewData}
        onClose={() => setPreviewData(null)}
        onPublishFromPreview={
          previewFromForm
            ? () => void handleSaveProject('PUBLISHED')
            : undefined
        }
        isSaving={isSubmitting}
      />

      {/* Unpublish / Archive Reason Modal */}
      {reasonModal &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-reason-title"
          >
            <div className="bg-white dark:bg-zinc-950 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-zinc-800 shadow-2xl space-y-4">
              <h3 id="admin-reason-title" className="text-base font-semibold text-slate-900 dark:text-zinc-50">
                {reasonModal.action === 'ARCHIVE'
                  ? `Archive "${reasonModal.project.title}"`
                  : `Unpublish "${reasonModal.project.title}"`}
              </h3>
              <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                {reasonModal.action === 'ARCHIVE'
                  ? 'Archiving immediately removes this record and its public assets from student and public repository listings.'
                  : 'Unpublishing hides this project from students and public visitors while retaining it for admin edits.'}
              </p>
              <div>
                <label htmlFor="admin-reason-input" className="block text-xs font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                  Audit Reason <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="admin-reason-input"
                  rows={3}
                  value={reasonModal.reason}
                  onChange={(e) =>
                    setReasonModal({ ...reasonModal, reason: e.target.value, modalError: undefined })
                  }
                  placeholder="Provide reason (min 4 characters)..."
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#6658FF]/25 focus:border-[#6658FF]"
                />
                {reasonModal.modalError && (
                  <p role="alert" className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {reasonModal.modalError}
                  </p>
                )}
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setReasonModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleConfirmReasonAction()}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${
                    reasonModal.action === 'ARCHIVE'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {isSubmitting
                    ? 'Updating...'
                    : reasonModal.action === 'ARCHIVE'
                    ? 'Confirm Archive'
                    : 'Confirm Unpublish'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  )
}

export default AdminRepositoryManager
