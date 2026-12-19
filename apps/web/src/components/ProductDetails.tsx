import { useState } from 'react'
import { sendFollowUp } from '../lib/followUp.js'
import { prepareRepair, type GenerationPlan, type QualityReview, type ReasoningEffort } from '@vissor/shared'
import { useStore } from '../store/store.js'
import { useLocale, useT } from '../lib/i18n/index.js'
import { api } from '../lib/api.js'

export function ProductDetails({ plan }: { plan: GenerationPlan }): JSX.Element | null {
  const t = useT()
  const product = plan.product
  if (!product) return null
  return (
    <details className="product-plan">
      <summary>{t('product.plan')}</summary>
      <ul>{product.facts.map((fact, i) => <li key={i}>{fact}</li>)}</ul>
      <p>{product.style}</p>
      {product.shots.map((shot, i) => (
        <div key={i}>
          <strong>{i + 1}. {plan.images[i].replace(/^\d{1,2}[.、\s]+/u, '')}</strong>
          <div>{shot.layout}</div>
          {shot.copy && <div className="product-copy">{shot.copy}</div>}
          {shot.refs.length > 0 && <div>{t('product.refs', { ids: shot.refs.join(', ') })}</div>}
        </div>
      ))}
    </details>
  )
}

export function ReviewResults({ turnId, review }: { turnId: string; review: QualityReview }): JSX.Element {
  const locale = useLocale()
  const busy = useStore(s => !!s.activeTurnId)
  const chat = useStore(s => s.chat)
  const [choices, setChoices] = useState<Record<string, boolean>>({})
  const t = useT()
  const items = useStore(s => s.items)
  const openDrawer = useStore(s => s.openDrawer)
  if (review.status !== 'reviewed') {
    return <div className="product-review">{t(review.status === 'canceled' ? 'product.canceled' : 'product.unavailable')}</div>
  }
  const flagged = review.checks.filter(check => check.issues.length)
  const completed = new Set(chat.filter(m => m.role === 'agent' && m.status === 'completed').map(m => m.turnId))
  const repaired = new Set(chat.flatMap(m => m.role === 'user' && m.repair?.sourceTurnId === turnId && completed.has(m.turnId)
    ? m.repair.itemIds : []))
  const available = flagged.filter(check => items.some(i => i.kind === 'image' && i.id === check.itemId))
  const selected = available.map(check => check.itemId).filter(id => choices[id] ?? !repaired.has(id))
  const repair = (itemIds: string[]) => {
    const request = { sourceTurnId: turnId, itemIds }
    const job = prepareRepair(chat, items, request)
    if (!job) return
    setChoices({})
    void sendFollowUp({
      text: t('product.request', { ids: job.edits.map(e => e.number).join(locale === 'zh' ? '、' : ', ') }),
      attachedAssetIds: job.attachedAssetIds,
      repair: request,
      variantCount: itemIds.length,
      aspectRatio: job.plan.aspectRatio,
      reasoningEffort: job.reasoningEffort as ReasoningEffort | undefined,
    })
  }
  return (
    <div className="product-review">
      <strong>{t(flagged.length ? 'product.flagged' : 'product.clear', { n: review.checks.length, count: flagged.length })}</strong>
      {review.checks.map(({ itemId, issues }, index) => {
        if (!issues.length) return null
        const item = items.find(i => i.id === itemId)
        return (
          <div className="product-finding" key={itemId}>
            {item?.kind === 'image' && (
              <button className="product-preview" type="button" onClick={() => openDrawer(item.assetId)} aria-label={t('product.preview', { n: index + 1 })}>
                <img loading="lazy" src={api.fileUrl(item.assetId)} alt="" />
              </button>
            )}
            <div className="product-finding-body">
              <div className="product-finding-actions">
                <label>
                  {available.length > 1 && item?.kind === 'image' && (
                    <input type="checkbox" checked={selected.includes(itemId)} disabled={busy}
                      onChange={e => setChoices({ ...choices, [itemId]: e.currentTarget.checked })} />
                  )}
                  <strong>{t('product.output', { n: index + 1 })}</strong>
                </label>
                {item?.kind === 'image' && (
                  <button type="button" disabled={busy} onClick={() => repair([itemId])}
                    aria-label={t('product.repairNumber', { n: index + 1 })}>
                    {t(repaired.has(itemId) ? 'product.again' : 'product.repair')}
                  </button>
                )}
              </div>
              {issues.map((issue, i) => <p key={i}>{issue}</p>)}
            </div>
          </div>
        )
      })}
      {available.length > 0 && <div className="product-repair-footer">
        {available.length > 1 && (
          <button type="button" disabled={busy || !selected.length} onClick={() => repair(selected)}>
            {t('product.batch', { n: selected.length })}
          </button>
        )}
        <div>{t('product.keepOriginal')}</div>
      </div>}
    </div>
  )
}
