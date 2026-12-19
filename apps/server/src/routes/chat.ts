import type { FastifyInstance } from 'fastify'
import { randomUUID } from 'node:crypto'
import type {
  ChatSendRequest,
  ChatSendResponse,
  UserMessage,
} from '@vissor/shared'
import { requireAuth } from '../auth.js'
import { MAX_IMAGE_COUNT, prepareRepair } from '@vissor/shared'
import { appendUserMessage, cancelTurn, runTurn } from '../codex.js'
import { getProject, readAssetsIndex, readChat, readItems } from '../store.js'

export async function chatRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAuth)

  app.post<{ Body: ChatSendRequest }>('/api/chat', async (req, reply) => {
    const {
      projectId,
      turnId,
      text,
      repair,
      variantCount,
      stylePreset,
      aspectRatio,
      reasoningEffort,
    } = req.body
    if (!projectId || !text) {
      return reply.code(400).send({ error: 'bad_request' })
    }
    if (variantCount !== undefined && (!Number.isInteger(variantCount) || variantCount < 1 || variantCount > MAX_IMAGE_COUNT)) {
      return reply.code(400).send({ error: 'invalid_image_count', max: MAX_IMAGE_COUNT })
    }
    const project = await getProject(projectId)
    if (!project || project.ownerId !== req.authUser!.id) {
      return reply.code(404).send({ error: 'not_found' })
    }

    let repairJob
    if (repair) {
      const [chat, items] = await Promise.all([readChat(projectId), readItems(projectId)])
      if (chat.some(m => m.turnId === turnId || (m.role === 'agent' && m.status === 'streaming'))) {
        return reply.code(409).send({ error: 'turn_in_progress' })
      }
      repairJob = prepareRepair(chat, items, repair)
      if (!repairJob) return reply.code(400).send({ error: 'invalid_repair_targets' })
    }
    const attachedAssetIds = repairJob?.attachedAssetIds ?? req.body.attachedAssetIds ?? []
    const assets = await readAssetsIndex(projectId)
    const attachedImagePaths: string[] = []
    for (const id of attachedAssetIds) {
      const a = assets[id]
      if (!a && repairJob) return reply.code(400).send({ error: 'missing_repair_input' })
      if (a) attachedImagePaths.push(a.absPath)
    }

    const userMessage: UserMessage = {
      id: randomUUID(),
      role: 'user',
      turnId,
      text,
      attachedAssetIds,
      repair,
      variantCount: repairJob?.edits.length ?? variantCount,
      stylePreset,
      aspectRatio: repairJob?.plan.aspectRatio ?? aspectRatio,
      reasoningEffort: repairJob?.reasoningEffort ?? reasoningEffort,
      createdAt: Date.now(),
    }
    await appendUserMessage(projectId, userMessage)

    void runTurn({
      projectId,
      turnId,
      text,
      attachedImagePaths,
      repairJob,
      variantCount: userMessage.variantCount,
      stylePreset,
      aspectRatio: userMessage.aspectRatio,
      reasoningEffort: userMessage.reasoningEffort,
    }).catch((err) => {
      app.log.error({ err, projectId, turnId }, 'runTurn failed')
    })

    return {
      turnId,
      userMessage,
    } satisfies ChatSendResponse
  })

  app.post<{ Body: { projectId?: string; turnId?: string } }>(
    '/api/chat/cancel',
    async (req, reply) => {
      const { projectId, turnId } = req.body ?? {}
      if (!projectId || !turnId) {
        return reply.code(400).send({ error: 'bad_request' })
      }
      const project = await getProject(projectId)
      if (!project || project.ownerId !== req.authUser!.id) {
        return reply.code(404).send({ error: 'not_found' })
      }
      const canceled = cancelTurn(projectId, turnId)
      return { canceled }
    },
  )
}
