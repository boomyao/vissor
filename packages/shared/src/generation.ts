import type { AspectRatio } from './api.js'
import type { CanvasItem, ChatMessage } from './types.js'

export const MAX_IMAGE_COUNT = 12
export const DEFAULT_IMAGE_COUNT = 1
export const REVIEW_STATUS = 'Reviewing product images'

export interface ProductPlan {
  facts: string[]
  style: string
  shots: { layout: string; copy: string; refs: number[] }[]
}

export type QualityReview =
  | { status: 'reviewed'; checks: { itemId: string; issues: string[] }[] }
  | { status: 'unavailable' | 'canceled' }

export interface GenerationPlan {
  product?: ProductPlan | null
  images: string[]
  aspectRatio?: AspectRatio
}

export interface RepairRequest {
  sourceTurnId: string
  itemIds: string[]
}

export function prepareRepair(chat: ChatMessage[], items: CanvasItem[], request: RepairRequest) {
  const { sourceTurnId, itemIds } = request
  if (!sourceTurnId || !Array.isArray(itemIds) || !itemIds.length || itemIds.length > MAX_IMAGE_COUNT) return
  const user = chat.find(m => m.role === 'user' && m.turnId === sourceTurnId)
  const agent = chat.find(m => m.role === 'agent' && m.turnId === sourceTurnId)
  if (user?.role !== 'user' || agent?.role !== 'agent' || agent.status === 'streaming') return
  const review = agent.qualityReview
  if (review?.status !== 'reviewed') return
  const originalRefs = user.repair
    ? user.attachedAssetIds.slice(0, -user.repair.itemIds.length)
    : user.attachedAssetIds
  const source = agent.generationPlan
  const aligned = source?.images.length === review.checks.length
  const targets = []
  for (const [index, check] of review.checks.entries()) {
    if (!itemIds.includes(check.itemId)) continue
    const item = items.find(i => i.id === check.itemId)
    if (!check.issues.length || item?.kind !== 'image' || item.turnId !== sourceTurnId) return
    const shot = aligned ? source?.product?.shots[index] : undefined
    const refs = shot?.refs.filter(n => n <= originalRefs.length).slice(0, 4) ?? []
    const input: number = originalRefs.length + targets.length + 1
    targets.push({
      assetId: item.assetId,
      input,
      number: index + 1,
      title: aligned ? source.images[index] : `#${index + 1}`,
      issues: check.issues,
      shot: { layout: shot?.layout ?? '', copy: shot?.copy ?? '', refs: [...refs, input] },
    })
  }
  if (targets.length !== itemIds.length) return
  const plan: GenerationPlan = {
    images: targets.map(t => t.title),
    aspectRatio: source?.aspectRatio,
    product: source?.product ? { ...source.product, shots: targets.map(t => t.shot) } : null,
  }
  return {
    plan,
    attachedAssetIds: [...originalRefs, ...targets.map(t => t.assetId)],
    edits: targets.map(({ input, number, issues }) => ({ input, number, issues })),
    reasoningEffort: user.reasoningEffort,
  }
}

export function imageSlotPosition(
  items: CanvasItem[],
  turnId: string,
  index: number,
): { x: number; y: number } {
  const step = 512 + 24
  const sibling = items.find((item) => item.turnId === turnId)
  if (sibling) {
    const firstIndex = sibling.variantIndex ?? 0
    return {
      x: sibling.x + (index % 4 - firstIndex % 4) * step,
      y: sibling.y + (Math.floor(index / 4) - Math.floor(firstIndex / 4)) * step,
    }
  }
  const bottom = items.reduce((max, item) => Math.max(max, item.y + item.h), 0)
  return {
    x: (index % 4) * step,
    y: bottom + (items.length ? 48 : 0) + Math.floor(index / 4) * step,
  }
}
