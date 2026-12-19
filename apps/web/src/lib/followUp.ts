import { DEFAULT_IMAGE_COUNT, type ChatSendRequest } from '@vissor/shared'
import { useStore } from '../store/store.js'
import { api } from './api.js'
import { fitCameraTo } from './camera.js'

export async function sendFollowUp(input: Omit<ChatSendRequest, 'turnId' | 'projectId'>) {
  const { project, activeTurnId, startPendingSkeletons, clearPendingSkeletons } = useStore.getState()
  if (!project || activeTurnId) return
  const turnId = crypto.randomUUID()
  const createdAt = Date.now()
  useStore.setState(s => ({
    chat: [
      ...s.chat,
      { ...input, id: crypto.randomUUID(), role: 'user', turnId, createdAt },
      { id: crypto.randomUUID(), role: 'agent', turnId, status: 'streaming', text: '', producedItemIds: [], createdAt },
    ],
    activeTurnId: turnId,
  }))
  startPendingSkeletons(turnId, input.variantCount ?? DEFAULT_IMAGE_COUNT, input.aspectRatio ?? 'square')
  const slots = useStore.getState().pendingSkeletons[turnId]
  if (slots?.length) useStore.getState().setCamera(fitCameraTo(slots))
  try {
    await api.sendChat({ ...input, projectId: project.id, turnId })
  } catch (err) {
    if (useStore.getState().project?.id !== project.id) return
    clearPendingSkeletons(turnId)
    useStore.setState(s => ({
      chat: s.chat.map(m => m.role === 'agent' && m.turnId === turnId
        ? { ...m, status: 'failed', error: String(err) }
        : m),
      activeTurnId: s.activeTurnId === turnId ? null : s.activeTurnId,
    }))
  }
}
