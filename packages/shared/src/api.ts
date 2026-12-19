// Wire types for the HTTP/SSE API.

import type { AgentErrorKind, Asset, CanvasItem, ChatMessage, Project, ProjectSnapshot, TurnId } from './types.js'
import type { GenerationPlan, QualityReview, RepairRequest } from './generation.js'

/** Built-in style presets selectable from the command bar. */
export type StylePreset =
  | 'minimal'
  | 'photoreal'
  | 'illustration'
  | '3d'
  | 'sketch'

/** Target aspect ratio for generated images. */
export type AspectRatio = 'square' | 'portrait' | 'landscape' | 'wide'

/**
 * Codex reasoning budget. Higher values make codex think longer before
 * calling tools — in this app that translates into more reliable
 * tool selection (the native `image_gen` tool vs. shell fallbacks),
 * richer prompt expansion, and more variation between variants.
 * Lower values are faster but can starve image generation outright.
 */
export type ReasoningEffort = 'low' | 'medium' | 'high' | 'xhigh'

export const ASPECT_DIMS: Record<AspectRatio, { w: number; h: number }> = {
  square: { w: 512, h: 512 },
  portrait: { w: 384, h: 512 },
  landscape: { w: 512, h: 384 },
  wide: { w: 640, h: 360 },
}

export interface ChatSendRequest {
  projectId: string
  /** Caller-allocated, so the client can optimistically render. */
  turnId: TurnId
  text: string
  /** Asset ids to attach as reference images. */
  attachedAssetIds: string[]
  repair?: RepairRequest
  variantCount?: number
  /** Optional style preset applied to the prompt. */
  stylePreset?: StylePreset
  /** Optional aspect ratio (applied both to prompt and to tile size). */
  aspectRatio?: AspectRatio
  /** Codex reasoning budget — see {@link ReasoningEffort}. */
  reasoningEffort?: ReasoningEffort
}

export interface ChatSendResponse {
  turnId: TurnId
  /** Pre-materialised user message so the client doesn't have to synth it. */
  userMessage: ChatMessage
}

/** Server-sent event pushed over the project-scoped SSE channel. */
export type ChatStreamEvent =
  | { kind: 'turn.started'; turnId: TurnId; agentMessageId: string }
  | { kind: 'turn.status'; turnId: TurnId; statusLine: string }
  | { kind: 'turn.plan'; turnId: TurnId; plan: GenerationPlan }
  | { kind: 'turn.text.delta'; turnId: TurnId; delta: string }
  | { kind: 'turn.text.final'; turnId: TurnId; text: string }
  | { kind: 'turn.review'; turnId: TurnId; review: QualityReview }
  | { kind: 'turn.completed'; turnId: TurnId }
  | {
      kind: 'turn.failed'
      turnId: TurnId
      error: string
      errorKind?: AgentErrorKind
    }
  | { kind: 'asset.added'; asset: Asset }
  | { kind: 'item.added'; item: CanvasItem }
  | { kind: 'item.updated'; item: CanvasItem }
  | { kind: 'item.removed'; itemId: string }
  | { kind: 'session.codexId'; codexSessionId: string }

export interface UploadResponse {
  assets: Asset[]
}

export interface CreateProjectRequest {
  name?: string
}

export interface ListProjectsResponse {
  projects: Project[]
}

export interface GetProjectResponse {
  snapshot: ProjectSnapshot
}

export interface PatchItemRequest {
  /** Partial update: x/y/w/h/z, plus text (for CanvasText items). */
  x?: number
  y?: number
  w?: number
  h?: number
  z?: number
  text?: string
}

/**
 * PATCH /api/projects/:id body. Both fields optional, but the server
 * rejects a request that carries neither. Historically known as
 * `RenameProjectRequest` because name was the only patchable field.
 */
export interface RenameProjectRequest {
  name?: string
  canvasBg?: string
}

export interface PlaceAssetRequest {
  assetId: string
  /** World-space top-left. */
  x: number
  y: number
  /** Optional explicit size; defaults to the asset's intrinsic size. */
  w?: number
  h?: number
}

export interface PlaceTextRequest {
  x: number
  y: number
  w?: number
  h?: number
  text?: string
}

// ---------- auth ----------

export interface AuthUserPublic {
  id: string
  username: string
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  user: AuthUserPublic
}

export interface MeResponse {
  user: AuthUserPublic | null
}

export const Routes = {
  projectsList: '/api/projects',
  projectsCreate: '/api/projects',
  projectGet: (id: string) => `/api/projects/${id}`,
  projectPatch: (id: string) => `/api/projects/${id}`,
  projectDelete: (id: string) => `/api/projects/${id}`,
  projectDuplicate: (id: string) => `/api/projects/${id}/duplicate`,
  projectStream: (id: string) => `/api/projects/${id}/stream`,
  chatSend: '/api/chat',
  chatCancel: '/api/chat/cancel',
  authLogin: '/api/auth/login',
  authLogout: '/api/auth/logout',
  authMe: '/api/auth/me',
  uploads: '/api/uploads',
  file: (assetId: string) => `/api/files/${assetId}`,
  itemsPlace: (projectId: string) => `/api/projects/${projectId}/items`,
  itemsPlaceText: (projectId: string) => `/api/projects/${projectId}/items/text`,
  itemPatch: (projectId: string, itemId: string) =>
    `/api/projects/${projectId}/items/${itemId}`,
  itemDelete: (projectId: string, itemId: string) =>
    `/api/projects/${projectId}/items/${itemId}`,
} as const
