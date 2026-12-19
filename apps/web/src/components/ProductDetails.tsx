import type { GenerationPlan, QualityReview } from '@vissor/shared'
import { useStore } from '../store/store.js'
import { useT } from '../lib/i18n/index.js'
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

export function ReviewResults({ review }: { review: QualityReview }): JSX.Element {
  const t = useT()
  const items = useStore(s => s.items)
  const openDrawer = useStore(s => s.openDrawer)
  if (review.status !== 'reviewed') {
    return <div className="product-review">{t(review.status === 'canceled' ? 'product.canceled' : 'product.unavailable')}</div>
  }
  const flagged = review.checks.filter(check => check.issues.length)
  return (
    <div className="product-review">
      <strong>{t(flagged.length ? 'product.flagged' : 'product.clear', { n: review.checks.length, count: flagged.length })}</strong>
      {review.checks.map(({ itemId, issues }, index) => {
        if (!issues.length) return null
        const item = items.find(i => i.id === itemId)
        return (
          <div className="product-finding" key={itemId}>
            {item?.kind === 'image' && (
              <button type="button" onClick={() => openDrawer(item.assetId)} aria-label={t('product.preview', { n: index + 1 })}>
                <img loading="lazy" src={api.fileUrl(item.assetId)} alt="" />
              </button>
            )}
            <div>
              <strong>{t('product.output', { n: index + 1 })}</strong>
              {issues.map((issue, i) => <p key={i}>{issue}</p>)}
            </div>
          </div>
        )
      })}
    </div>
  )
}
