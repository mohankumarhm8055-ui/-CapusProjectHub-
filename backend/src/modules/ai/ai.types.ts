export type AIProviderMode = 'LIVE' | 'DETERMINISTIC_FALLBACK'

export interface AIMessagePayload {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export interface AIStreamCompleteMetadata {
  provider: string
  model: string
  providerMode?: AIProviderMode
  isFallback?: boolean
  fallbackReason?: string
  tokensUsed?: number
  [key: string]: any
}

export interface StreamCallbacks {
  onToken: (token: string) => void | Promise<void>
  onComplete: (fullText: string, metadata?: AIStreamCompleteMetadata) => void | Promise<void>
  onError: (error: Error) => void | Promise<void>
}

export interface GenerateOptions {
  messages: AIMessagePayload[]
  systemPrompt?: string
  temperature?: number
  maxTokens?: number
  abortSignal?: AbortSignal
}

export interface AIProviderResponse {
  content: string
  model: string
  provider: string
  tokensUsed?: number
  providerMode?: AIProviderMode
  isFallback?: boolean
  fallbackReason?: string
}

export interface IAIProvider {
  name: string
  model?: string
  isAvailable(): boolean
  generateResponse(options: GenerateOptions): Promise<AIProviderResponse>
  streamResponse(options: GenerateOptions, callbacks: StreamCallbacks): Promise<void>
}
