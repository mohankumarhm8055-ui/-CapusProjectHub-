import { config } from '../../config/env.js'
import {
  getAIProvider,
  getAIProviderChain,
  SYSTEM_MENTOR_PROMPT,
} from './ai.provider.js'
import { conversationService } from './conversation.service.js'
import { IMessage } from './message.model.js'
import { AIMessagePayload, AIProviderMode, IAIProvider } from './ai.types.js'
import { aiQuotaService, sanitizeForExternalAI } from './aiQuota.service.js'
import { repositorySearchService } from '../repository/repository.search.service.js'
import { knowledgeService } from './knowledge/knowledge.service.js'
import { conversationalEngine } from './conversational-engine/conversational.engine.js'
import type { AuthUser } from '../../middleware/auth.middleware.js'
import { ProjectRepository } from '../repository/project.model.js'
import { workspaceService } from '../workspace/workspace.service.js'
import {
  EngineeringDecisionRepository,
  RequirementTraceabilityRepository,
} from '../continuity/continuity.model.js'
import { ProjectEvidenceRepository } from '../intelligence/intelligence.model.js'
import {
  buildAuthorizedProjectSnapshot,
  buildPublishedRepositorySnapshot,
  buildProjectAwareMockMentorResponse,
  formatProjectContextForPrompt,
  type AuthorizedProjectSnapshot,
} from './project-context.mentor.js'
import {
  classifyQuestionCategory,
  detectIncorrectUserAssumptions,
  detectUnavailableSourceInspectionRequest,
  normalizeAcademicQuery,
} from './conversational-engine/query.understanding.js'

export class AIService {
  private provider: IAIProvider
  private hasCustomProvider: boolean

  constructor(customProvider?: IAIProvider) {
    this.hasCustomProvider = Boolean(customProvider)
    this.provider = customProvider || getAIProvider()
  }

  setProvider(provider: IAIProvider) {
    this.provider = provider
    this.hasCustomProvider = true
  }

  resetProviderToConfig() {
    this.hasCustomProvider = false
    this.provider = getAIProvider()
  }

  getProviderChain() {
    return getAIProviderChain(this.hasCustomProvider ? this.provider : undefined)
  }

  getProviderName(): string {
    const chain = this.getProviderChain()
    return chain.providers[0]?.name || this.provider.name
  }

  getRuntimeStatus(): {
    activeProvider: string
    configuredProvider: string
    fallbackProvider: string
    autoFallbackEnabled: boolean
    activeModel: string
    providerMode: AIProviderMode
    liveProviderConfigured: boolean
    dailyLiveLimitPerUser: number
  } {
    const chain = this.getProviderChain()
    const primaryActive = chain.providers[0] || this.provider
    const isLive = primaryActive.name !== 'mock'
    return {
      activeProvider: primaryActive.name,
      configuredProvider: this.hasCustomProvider ? primaryActive.name : chain.primaryName,
      fallbackProvider: chain.secondaryName,
      autoFallbackEnabled: chain.autoFallback,
      activeModel: primaryActive.model || 'campusprojecthub-academic-v1-mock',
      providerMode: isLive ? 'LIVE' : 'DETERMINISTIC_FALLBACK',
      liveProviderConfigured: chain.providers.some((p) => p.name !== 'mock'),
      dailyLiveLimitPerUser: config.AI_USER_DAILY_LIVE_LIMIT,
    }
  }

  /**
   * Builds repository context using already-retrieved matches from ConversationalEngine (zero duplicate queries)
   * or falls back to single multi-signal retrieval when needed.
   */
  private async buildRepositoryContext(
    userPrompt: string,
    fallbackIdea?: string,
    preferredTechnologies: string[] = [],
    preFetchedMatches?: any[],
    retrievalFailedAlready?: boolean
  ): Promise<{ contextString: string; retrievedCount: number; retrievalLatencyMs: number; failed: boolean }> {
    if (retrievalFailedAlready) {
      return {
        contextString:
          '\n\n[COLLEGE REPOSITORY INTELLIGENCE UNAVAILABLE]\nRepository search failed during this turn. You MUST explicitly tell the student that repository search is unavailable and NEVER claim no matching project exists.',
        retrievedCount: 0,
        retrievalLatencyMs: 0,
        failed: true,
      }
    }

    try {
      let matches = preFetchedMatches
      let latencyMs = 0

      if (!matches) {
        const start = Date.now()
        matches = await repositorySearchService.compareStudentIdea(
          userPrompt,
          userPrompt,
          preferredTechnologies,
          undefined
        )
        if (matches.length === 0 && fallbackIdea && fallbackIdea.trim().length >= 3) {
          matches = await repositorySearchService.compareStudentIdea(
            fallbackIdea,
            fallbackIdea,
            preferredTechnologies,
            undefined
          )
        }
        latencyMs = Date.now() - start
      }

      if (matches.length === 0) {
        return {
          contextString: `\n\n[COLLEGE REPOSITORY INTELLIGENCE DETECTED]\nSearch executed across accessible repository records: No matching prior project found. You may tell the student no close match exists in the accessible repository, without claiming global novelty outside the college archive.`,
          retrievedCount: 0,
          retrievalLatencyMs: latencyMs,
          failed: false,
        }
      }

      const formattedMatches = matches.slice(0, 2).map((top, index) => {
        const p = top.project
        const batchInfo = p.batch || 'Unavailable — not explicitly recorded in repository metadata'
        const semesterInfo = p.semester || 'Not recorded'
        const missing =
          top.sourceAttribution.missingDetails.length > 0
            ? top.sourceAttribution.missingDetails.join(', ')
            : 'None noted'
        const limitations =
          p.limitations && p.limitations.length > 0
            ? p.limitations.join('; ')
            : 'None explicitly documented (do not assume no limitations exist)'
        const futureWork =
          p.futureEnhancements && p.futureEnhancements.length > 0
            ? p.futureEnhancements.join('; ')
            : 'None explicitly documented'

        return `Match #${index + 1}: "${p.title}"
- Source Link: /explore-projects/${p.id}
- Academic Year: ${p.academicYear} | Batch: ${batchInfo} | Semester: ${semesterInfo}
- Department: ${p.department}
- Verification Status: ${top.sourceAttribution.verificationStatus} (${top.sourceAttribution.sourceType})
- Academic Similarity Classification: ${top.academicClassification} (${top.classification})
- Classification Reason: ${top.classificationReason}
- Documented Problem: ${p.problemStatement}
- Documented Solution: ${top.analysis.documentedSolution}
- Documented Features: ${p.features.join('; ') || 'Not listed'}
- Documented Modules: ${p.modules.map((m: any) => `${m.name}: ${m.description}`).join('; ') || 'Not listed'}
- Documented Tech Stack: ${p.technologyStack.map((t: any) => t.name).join(', ') || 'Not listed'}
- Documented Limitations: ${limitations}
- Documented Future Enhancements: ${futureWork}
- GitHub Link: ${p.githubUrl || 'Not archived'}
- Reports Archived: ${p.reportDocuments.length > 0 ? p.reportDocuments.map((d: any) => d.title).join(', ') : 'Not archived'}
- Screenshots Archived: ${p.screenshots.length > 0 ? `${p.screenshots.length} available` : 'Not archived'}
- Missing Details in Documented Record: ${missing}`
      })

      return {
        contextString: `\n\n[COLLEGE REPOSITORY INTELLIGENCE DETECTED]
${formattedMatches.join('\n\n')}
- Grounding Directive: Cite only confirmed facts above. Never invent missing fields (such as batch, links, or metrics) and NEVER emit arbitrary similarity or originality percentages. Never equate overlap with plagiarism.`,
        retrievedCount: matches.length,
        retrievalLatencyMs: latencyMs,
        failed: false,
      }
    } catch {
      return {
        contextString:
          '\n\n[COLLEGE REPOSITORY INTELLIGENCE UNAVAILABLE]\nRepository search threw an unexpected error. Explicitly disclose that retrieval failed.',
        retrievedCount: 0,
        retrievalLatencyMs: 0,
        failed: true,
      }
    }
  }

  private buildConversationStateSummary(context?: any): string {
    if (!context) return ''
    const parts: string[] = []
    if (context.currentProjectIdea) parts.push(`Active Project Idea: ${context.currentProjectIdea}`)
    if (context.projectCategory) parts.push(`Domain: ${context.projectCategory}`)

    // Explicit Confirmed Constraints vs Pending Assumptions
    const confirmedList = new Set(context.explicitlyProvidedConstraints || [])
    parts.push(
      `Learning Depth: ${context.technicalExperience || 'intermediate'} (${confirmedList.has('experience') ? 'Confirmed by student' : 'Profile/Default'})`
    )
    if (context.explanationStyle) parts.push(`Explanation Style: ${context.explanationStyle}`)
    if (context.languagePreference && context.languagePreference !== 'auto') {
      parts.push(`Preferred Communication Language: ${context.languagePreference}`)
    }
    if (context.teamSize) {
      parts.push(`Team Size: ${context.teamSize} (${confirmedList.has('teamSize') ? 'Confirmed' : 'Profile default'})`)
    }
    if (context.developmentWeeks) {
      parts.push(`Timeline: ${context.developmentWeeks} weeks (${confirmedList.has('developmentWeeks') ? 'Confirmed' : 'Profile default'})`)
    }
    if (context.budget) parts.push(`Budget: ${context.budget}`)
    if (context.hardwareRequirements) parts.push(`Hardware: ${context.hardwareRequirements}`)
    if (context.availableDatasets) parts.push(`Datasets: ${context.availableDatasets}`)
    if (context.academicRequirements) parts.push(`Academic Requirement: ${context.academicRequirements}`)
    if (context.preferredTechnologies?.length) {
      parts.push(`Known/Preferred Technologies: ${context.preferredTechnologies.join(', ')}`)
    }
    if (context.acceptedRecommendations?.length) {
      parts.push(`Accepted Recommendations: ${context.acceptedRecommendations.join(', ')}`)
    }
    if (context.rejectedRecommendations?.length) {
      parts.push(`Rejected Features: ${context.rejectedRecommendations.join(', ')}`)
    }
    if (context.previousProjectIdeas?.length) {
      parts.push(`Prior Ideas Discussed: ${context.previousProjectIdeas.map((p: any) => p.title).join(', ')}`)
    }
    if (context.askedQuestionKeys?.length) {
      parts.push(`Questions Already Asked (DO NOT REPEAT): ${context.askedQuestionKeys.join(', ')}`)
    }
    if (context.matchedRepositoryProject?.title) {
      parts.push(
        `Matched Repository Benchmark: ${context.matchedRepositoryProject.title} (${context.matchedRepositoryProject.sourceUrl || 'link unavailable'})`
      )
    }
    if (context.activeIdeaAnalysis) {
      const a = context.activeIdeaAnalysis
      parts.push(
        `12-Dim Idea Summary: Problem="${a.coreProblem}" | Users="${(a.targetUsers || []).join(', ')}" | Solution="${a.proposedSolution}"`
      )
    }
    if (parts.length === 0) return ''
    return `\n\n[ACTIVE STUDENT PROJECT & LEARNING CONTEXT]\n${parts.join('\n')}`
  }

  /**
   * Resolves read-only authorized project context for the current user.
   * Rejects cross-team IDOR attempts (403 FORBIDDEN) while safely supporting sanitized
   * publicly published repository dossiers and degrading cleanly on missing IDs.
   */
  async resolveAuthorizedProjectSnapshot(
    actor: AuthUser | undefined,
    ownerId: string,
    projectId?: string
  ): Promise<AuthorizedProjectSnapshot | null> {
    if (!projectId) return null
    const effectiveActor: AuthUser = actor || { id: ownerId, role: 'student' }
    try {
      const bundle = await workspaceService.getWorkspaceBundle(effectiveActor, projectId)
      const [decisions, evidenceRecords, traceabilityRecords] = await Promise.all([
        EngineeringDecisionRepository.listByProject(projectId).catch(() => []),
        ProjectEvidenceRepository.listByProject(projectId).catch(() => []),
        RequirementTraceabilityRepository.listByProject(projectId).catch(() => []),
      ])
      return buildAuthorizedProjectSnapshot({
        ...bundle,
        decisions,
        evidenceRecords,
        traceabilityRecords,
      })
    } catch (err: any) {
      if (err?.statusCode === 403 || err?.statusCode === 404) {
        const repoProject = await ProjectRepository.findById(projectId).catch(() => null)
        if (repoProject) {
          const isAllowedPublicDossier =
            repoProject.reviewStatus !== 'DRAFT' &&
            repoProject.reviewStatus !== 'REJECTED' &&
            repoProject.publicationStatus !== 'UNPUBLISHED' &&
            repoProject.publicationStatus !== 'ARCHIVED' &&
            (repoProject.publicationStatus === 'PUBLISHED' ||
              (repoProject.sourceType === 'ADMIN_IMPORTED_HISTORICAL' &&
                repoProject.visibility !== 'AUTHENTICATED_ONLY') ||
              (repoProject.sourceType === 'ADMIN_IMPORTED_HISTORICAL' && Boolean(actor)))

          if (isAllowedPublicDossier) {
            return buildPublishedRepositorySnapshot(repoProject)
          }
        }
      }

      if (err?.statusCode === 403) {
        throw err
      }
      return null
    }
  }

  private buildLiveBudgetedPrompt(
    sections: {
      basePrompt: string
      workspaceContext: string
      stateSummary: string
      repoContext: string
      knowledgeContext: string
      adaptiveDirective: string
    },
    maxChars: number
  ): string {
    const priorityBlock = [
      sections.basePrompt,
      sections.workspaceContext,
      sections.stateSummary ? sanitizeForExternalAI(sections.stateSummary) : '',
      sections.adaptiveDirective,
    ]
      .filter(Boolean)
      .join('\n')

    const remainingBudget = Math.max(0, maxChars - priorityBlock.length)
    let repoSection = sections.repoContext
      ? sanitizeForExternalAI(sections.repoContext)
      : ''
    let knowledgeSection = sections.knowledgeContext
      ? sanitizeForExternalAI(sections.knowledgeContext)
      : ''

    if (repoSection.length + knowledgeSection.length > remainingBudget) {
      const repoCap = Math.floor(remainingBudget * 0.6)
      const knowledgeCap = Math.max(0, remainingBudget - repoCap)
      if (repoSection.length > repoCap) {
        repoSection = repoCap > 120 ? `${repoSection.slice(0, repoCap - 3)}...` : ''
      }
      if (knowledgeSection.length > knowledgeCap) {
        knowledgeSection =
          knowledgeCap > 120 ? `${knowledgeSection.slice(0, knowledgeCap - 3)}...` : ''
      }
    }

    const assembled = [
      sections.basePrompt,
      sections.workspaceContext,
      sections.stateSummary ? sanitizeForExternalAI(sections.stateSummary) : '',
      repoSection,
      knowledgeSection,
      sections.adaptiveDirective,
    ]
      .filter(Boolean)
      .join('\n')

    return assembled.length > maxChars ? assembled.slice(0, maxChars) : assembled
  }

  /**
   * Builds separate live-LLM and deterministic-fallback prompts without anchoring live models
   * on boilerplate mock responses, while respecting PII boundaries and free-tier token budgets.
   */
  private async preparePromptContext(
    conversationId: string,
    ownerId: string,
    userPrompt: string,
    history: IMessage[],
    projectSnapshot: AuthorizedProjectSnapshot | null = null,
    hasLiveCandidate = false
  ): Promise<{
    liveSystemPrompt: string
    mockFallbackSystemPrompt: string
    liveMessages: AIMessagePayload[]
    formattedMessages: AIMessagePayload[]
    telemetry: {
      retrievalLatencyMs: number
      retrievedRecordsCount: number
      retrievalFailed: boolean
    }
  }> {
    const turnResult = await conversationalEngine.processTurn(
      conversationId,
      ownerId,
      userPrompt,
      history
    )

    const queryInfo = normalizeAcademicQuery(userPrompt)
    const questionCategory = classifyQuestionCategory(
      queryInfo,
      turnResult.updatedContext || {},
      projectSnapshot
    )
    const unavailableInspection = detectUnavailableSourceInspectionRequest(queryInfo, projectSnapshot)
    const detectedAssumptions = detectIncorrectUserAssumptions(userPrompt, projectSnapshot)

    const explicitlyQueriesRepository =
      /\b(similar|similarity|overlap|past projects?|previous projects?|seniors?|repository|original|duplicate|compare)\b/i.test(
        queryInfo.lower
      )

    let repoContext = ''
    let retrievalLatencyMs = turnResult.retrievalTelemetry?.latencyMs || 0
    let retrievedRecordsCount = turnResult.retrievalTelemetry?.retrievedCount || 0
    let retrievalFailed = turnResult.retrievalTelemetry?.failed || false

    const shouldRunLiveRepoLookup =
      Boolean(turnResult.retrievedMatches?.length) ||
      Boolean(turnResult.retrievalTelemetry?.failed) ||
      (hasLiveCandidate &&
        (!projectSnapshot
          ? !queryInfo.hasCodeBlock && !queryInfo.hasErrorOrStackTrace
          : explicitlyQueriesRepository))

    if (shouldRunLiveRepoLookup) {
      const repoResult = await this.buildRepositoryContext(
        userPrompt,
        turnResult.updatedContext?.currentProjectIdea,
        turnResult.updatedContext?.preferredTechnologies || [],
        turnResult.retrievedMatches,
        turnResult.retrievalTelemetry?.failed
      )
      repoContext = repoResult.contextString
      retrievalLatencyMs = Math.max(retrievalLatencyMs, repoResult.retrievalLatencyMs)
      retrievedRecordsCount = Math.max(retrievedRecordsCount, repoResult.retrievedCount)
      retrievalFailed = retrievalFailed || repoResult.failed
    }

    const isNonCphProject =
      Boolean(projectSnapshot && !projectSnapshot.title.toLowerCase().includes('campusprojecthub')) ||
      Boolean(
        turnResult.updatedContext?.currentProjectIdea &&
          !turnResult.updatedContext.currentProjectIdea.toLowerCase().includes('campusprojecthub') &&
          !turnResult.updatedContext.currentProjectIdea.toLowerCase().includes('college project management')
      )

    const knowledgeContext = knowledgeService.queryKnowledge(userPrompt, {
      hasActiveUserProject: isNonCphProject,
      isCampusProjectHubTopic:
        turnResult.intent === 'CAMPUSPROJECTHUB_INTRO' ||
        turnResult.intent === 'COMPARISON_INQUIRY',
    })
    const stateSummary = this.buildConversationStateSummary(turnResult.updatedContext)
    const workspaceContext = projectSnapshot ? formatProjectContextForPrompt(projectSnapshot) : ''
    const projectAwareOverride = buildProjectAwareMockMentorResponse(userPrompt, projectSnapshot, {
      history,
      context: turnResult.updatedContext,
    })

    const level = turnResult.updatedContext?.technicalExperience || 'intermediate'
    const langPref = turnResult.updatedContext?.languagePreference || 'auto'

    const directiveNotes = [
      `Adapt technical depth for a **${level}** engineering student without reducing accuracy.`,
      `Detected Intent Category: ${questionCategory} | Desired Style: ${
        queryInfo.verbosity === 'concise'
          ? 'CONCISE & DIRECT (answer briefly without filler, greetings, or long boilerplate)'
          : 'CLEAR & STRUCTURED (deeply technical, practical, and directly focused on the question)'
      }.`,
      `Language preference: ${langPref} (keep code identifiers, library names, and API names in English).`,
      'Use verified [AUTHORIZED_PROJECT_WORKSPACE_CONTEXT] and [COLLEGE REPOSITORY INTELLIGENCE DETECTED] facts strictly when present; never fabricate links, files, schema details, team members, or scores.',
      ...(questionCategory === 'ERROR_DEBUGGING'
        ? [
            'Debugging Rule: Diagnose Most Likely Cause(s) FIRST, explain why it occurs, then give concrete fix and verification step.',
          ]
        : []),
      ...(unavailableInspection.needsDisclosure
        ? [
            `Strict Honesty Alert: The user referenced "${unavailableInspection.requestedArtifact}", which is NOT readable/cloned in this workspace. Explicitly disclose that live source/README files cannot be inspected unless pasted, and avoid claiming to read them.`,
          ]
        : []),
      ...(detectedAssumptions.length > 0
        ? [`User Assumption Mismatch To Correct: ${detectedAssumptions.join(' ')}`]
        : []),
      'Skip repetitive greetings, generic praise, and unnecessary trailing questions when the answer is complete.',
    ]

    const adaptiveDirective = `\n\n[ADAPTIVE_TEACHING_DIRECTIVE]\n${directiveNotes.join('\n- ')}`

    const liveSystemPrompt = this.buildLiveBudgetedPrompt(
      {
        basePrompt: SYSTEM_MENTOR_PROMPT,
        workspaceContext,
        stateSummary,
        repoContext,
        knowledgeContext: knowledgeContext || '',
        adaptiveDirective,
      },
      config.AI_MAX_INPUT_CHARS
    )

    let mockFallbackSystemPrompt = SYSTEM_MENTOR_PROMPT
    if (workspaceContext) mockFallbackSystemPrompt += workspaceContext
    if (stateSummary) mockFallbackSystemPrompt += stateSummary
    if (repoContext) mockFallbackSystemPrompt += `\n${repoContext}`
    if (knowledgeContext) mockFallbackSystemPrompt += `\n\n${knowledgeContext}`
    mockFallbackSystemPrompt += `\n\n[CONVERSATIONAL_ENGINE_RESPONSE]\n${projectAwareOverride || turnResult.responseMarkdown}`

    // Selective recent window (10 turns) keeping latest turn complete and compacting verbose older assistant turns
    const recentSlice = history.slice(-10)
    const formattedMessages: AIMessagePayload[] = recentSlice.map((m, idx) => ({
      role: m.role,
      content:
        idx < recentSlice.length - 2 && m.role === 'assistant' && m.content.length > 1600
          ? `${m.content.slice(0, 1500)}\n...[earlier response truncated for context window]...`
          : m.content,
    }))

    const liveMessages: AIMessagePayload[] = formattedMessages.map((m) => ({
      role: m.role,
      content: sanitizeForExternalAI(m.content),
    }))

    return {
      liveSystemPrompt,
      mockFallbackSystemPrompt,
      liveMessages,
      formattedMessages,
      telemetry: { retrievalLatencyMs, retrievedRecordsCount, retrievalFailed },
    }
  }

  /**
   * Generates a non-streaming academic mentor response with Primary -> Secondary -> Mock failover and persistence
   */
  async generateMentorResponse(
    conversationId: string,
    ownerId: string,
    userPrompt: string,
    options?: {
      actor?: AuthUser
      projectId?: string
      projectSnapshot?: AuthorizedProjectSnapshot | null
    }
  ): Promise<IMessage> {
    const startTime = Date.now()
    const projectSnapshot =
      options?.projectSnapshot !== undefined
        ? options.projectSnapshot
        : await this.resolveAuthorizedProjectSnapshot(options?.actor, ownerId, options?.projectId)

    await conversationService.addMessage(conversationId, ownerId, 'user', userPrompt)
    const history = await conversationService.getConversationMessages(conversationId, ownerId)

    const chain = this.getProviderChain()
    const hasLiveCandidate = chain.providers.some((p) => p.name !== 'mock')

    const {
      liveSystemPrompt,
      mockFallbackSystemPrompt,
      liveMessages,
      formattedMessages,
      telemetry,
    } = await this.preparePromptContext(
      conversationId,
      ownerId,
      userPrompt,
      history,
      projectSnapshot,
      hasLiveCandidate
    )

    let liveQuotaChecked = false
    let liveQuotaAllowed = true
    const fallbackReasons: string[] = []
    let finalRes: any = null

    for (let i = 0; i < chain.providers.length; i++) {
      const candidate = chain.providers[i]
      const isMock = candidate.name === 'mock'

      if (!isMock) {
        if (!liveQuotaChecked) {
          liveQuotaChecked = true
          const quotaCheck = await aiQuotaService.checkAndConsumeLiveQuota(ownerId)
          liveQuotaAllowed = quotaCheck.allowed
          if (!liveQuotaAllowed) {
            fallbackReasons.push(
              `Per-user daily live AI quota (${quotaCheck.status.limit}/day) reached.`
            )
          }
        }
        if (!liveQuotaAllowed) {
          continue
        }
      }

      try {
        const res = await candidate.generateResponse({
          messages: isMock ? formattedMessages : liveMessages,
          systemPrompt: isMock ? mockFallbackSystemPrompt : liveSystemPrompt,
          temperature: isMock ? 0.7 : 0.35,
          maxTokens: isMock ? 3072 : 2048,
        })

        if (!res || typeof res.content !== 'string' || !res.content.trim()) {
          const emptyErr: any = new Error(`${candidate.name} returned an empty response.`)
          emptyErr.code = 'INVALID_AI_RESPONSE'
          throw emptyErr
        }

        const providerMode: AIProviderMode = isMock ? 'DETERMINISTIC_FALLBACK' : 'LIVE'
        const isFallback = isMock || i > 0
        let fallbackReason = fallbackReasons.length > 0 ? fallbackReasons.join(' | ') : undefined
        if (!fallbackReason && isMock && chain.primaryName !== 'mock') {
          fallbackReason = `Live provider (${chain.primaryName}) unavailable or unconfigured.`
        }

        finalRes = {
          ...res,
          providerMode,
          isFallback,
          fallbackReason,
        }
        break
      } catch (providerErr: any) {
        const msg = providerErr?.message || `${candidate.name} upstream error`
        fallbackReasons.push(msg)
        if (i === chain.providers.length - 1) {
          const err: any = new Error(
            `AI provider request failed (${fallbackReasons.join(' | ')}). Please retry shortly.`
          )
          err.statusCode = 502
          err.code =
            providerErr?.code === 'INVALID_AI_RESPONSE'
              ? 'INVALID_AI_RESPONSE'
              : 'AI_PROVIDER_UNAVAILABLE'
          throw err
        }
      }
    }

    if (!finalRes || typeof finalRes.content !== 'string' || !finalRes.content.trim()) {
      const err: any = new Error(
        'AI provider returned an empty or invalid response. No fabricated answer was saved.'
      )
      err.statusCode = 502
      err.code = 'INVALID_AI_RESPONSE'
      throw err
    }

    const responseLatencyMs = Date.now() - startTime

    return conversationService.addMessage(
      conversationId,
      ownerId,
      'assistant',
      finalRes.content,
      'completed',
      {
        provider: finalRes.provider,
        model: finalRes.model,
        providerMode: finalRes.providerMode,
        isFallback: finalRes.isFallback,
        fallbackReason: finalRes.fallbackReason,
        tokensUsed: finalRes.tokensUsed,
        responseLatencyMs,
        retrievalLatencyMs: telemetry.retrievalLatencyMs,
        retrievedRecordsCount: telemetry.retrievedRecordsCount,
        retrievalFailed: telemetry.retrievalFailed,
      }
    )
  }

  /**
   * Generates a streaming response via SSE with clean pre-first-token Primary -> Secondary -> Mock failover
   */
  async streamMentorResponse(
    conversationId: string,
    ownerId: string,
    userPrompt: string,
    callbacks: {
      onToken: (token: string) => void
      onDone: (assistantMessage: IMessage) => void
      onError: (err: Error) => void
    },
    abortSignal?: AbortSignal,
    options?: {
      actor?: AuthUser
      projectId?: string
      projectSnapshot?: AuthorizedProjectSnapshot | null
    }
  ): Promise<void> {
    const startTime = Date.now()
    const projectSnapshot =
      options?.projectSnapshot !== undefined
        ? options.projectSnapshot
        : await this.resolveAuthorizedProjectSnapshot(options?.actor, ownerId, options?.projectId)

    await conversationService.addMessage(conversationId, ownerId, 'user', userPrompt)
    const history = await conversationService.getConversationMessages(conversationId, ownerId)

    const chain = this.getProviderChain()
    const hasLiveCandidate = chain.providers.some((p) => p.name !== 'mock')

    const {
      liveSystemPrompt,
      mockFallbackSystemPrompt,
      liveMessages,
      formattedMessages,
      telemetry,
    } = await this.preparePromptContext(
      conversationId,
      ownerId,
      userPrompt,
      history,
      projectSnapshot,
      hasLiveCandidate
    )

    let liveQuotaChecked = false
    let liveQuotaAllowed = true
    const fallbackReasons: string[] = []

    for (let i = 0; i < chain.providers.length; i++) {
      const candidate = chain.providers[i]
      const isMock = candidate.name === 'mock'

      if (abortSignal?.aborted) {
        return
      }

      if (!isMock) {
        if (!liveQuotaChecked) {
          liveQuotaChecked = true
          const quotaCheck = await aiQuotaService.checkAndConsumeLiveQuota(ownerId)
          liveQuotaAllowed = quotaCheck.allowed
          if (!liveQuotaAllowed) {
            fallbackReasons.push(
              `Per-user daily live AI quota (${quotaCheck.status.limit}/day) reached.`
            )
          }
        }
        if (!liveQuotaAllowed) {
          continue
        }
      }

      let emittedForCandidate = false
      let terminalStreamFailure = false
      let suppressedPreTokenError: Error | null = null

      try {
        await candidate.streamResponse(
          {
            messages: isMock ? formattedMessages : liveMessages,
            systemPrompt: isMock ? mockFallbackSystemPrompt : liveSystemPrompt,
            temperature: isMock ? 0.7 : 0.35,
            maxTokens: isMock ? 3072 : 2048,
            abortSignal,
          },
          {
            onToken: (token) => {
              emittedForCandidate = true
              callbacks.onToken(token)
            },
            onComplete: async (fullText, metadata) => {
              try {
                if (abortSignal?.aborted && (!fullText || !fullText.trim())) {
                  return
                }
                if (!abortSignal?.aborted && (!fullText || !fullText.trim())) {
                  throw new Error(`${candidate.name} stream returned empty content.`)
                }

                const providerMode: AIProviderMode = isMock ? 'DETERMINISTIC_FALLBACK' : 'LIVE'
                const isFallback = isMock || i > 0
                let fallbackReason =
                  fallbackReasons.length > 0 ? fallbackReasons.join(' | ') : undefined
                if (!fallbackReason && isMock && chain.primaryName !== 'mock') {
                  fallbackReason = `Live provider (${chain.primaryName}) unavailable or unconfigured.`
                }

                const assistantMsg = await conversationService.addMessage(
                  conversationId,
                  ownerId,
                  'assistant',
                  fullText,
                  abortSignal?.aborted ? 'interrupted' : 'completed',
                  {
                    ...metadata,
                    provider: metadata?.provider || candidate.name,
                    model: metadata?.model || candidate.model,
                    providerMode,
                    isFallback,
                    fallbackReason,
                    responseLatencyMs: Date.now() - startTime,
                    retrievalLatencyMs: telemetry.retrievalLatencyMs,
                    retrievedRecordsCount: telemetry.retrievedRecordsCount,
                    retrievalFailed: telemetry.retrievalFailed,
                  }
                )
                callbacks.onDone(assistantMsg)
              } catch (err: any) {
                terminalStreamFailure = true
                callbacks.onError(err)
              }
            },
            onError: (err) => {
              if (!emittedForCandidate && i < chain.providers.length - 1 && !abortSignal?.aborted) {
                suppressedPreTokenError = err
                return
              }
              terminalStreamFailure = true
              callbacks.onError(err)
            },
          }
        )
        const preErr = suppressedPreTokenError as Error | null
        if (preErr) {
          fallbackReasons.push(
            preErr.message || `${candidate.name} stream failed.`
          )
          continue
        }
        return
      } catch (err: any) {
        if (abortSignal?.aborted || emittedForCandidate || terminalStreamFailure) {
          if (!terminalStreamFailure && !abortSignal?.aborted) {
            callbacks.onError(err instanceof Error ? err : new Error(String(err)))
          }
          return
        }
        fallbackReasons.push(err?.message || `${candidate.name} stream failed.`)
        if (i === chain.providers.length - 1) {
          callbacks.onError(
            new Error(
              `All configured AI providers failed (${fallbackReasons.join(' | ')}).`
            )
          )
          return
        }
      }
    }

    callbacks.onError(
      new Error(
        fallbackReasons.length > 0
          ? fallbackReasons.join(' | ')
          : 'No eligible AI provider was available to handle the request.'
      )
    )
  }
}

export const aiService = new AIService()
