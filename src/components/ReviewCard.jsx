import { formatDate, getSourceMark, statusLabel } from '../utils/format.js';

export default function ReviewCard({ review, selected, onClick, compact = false }) {
  const sourceClass = ({ 'Яндекс Карты': 'yandex', '2ГИС': 'twogis', Приложение: 'app', Соцсети: 'social' })[review.source] || 'other';
  const sentimentClass = review.sentiment === 'positive' ? 'positive' : review.sentiment === 'negative' ? 'negative' : 'neutral';
  const classificationLabel = review.classificationSource === 'ai'
    ? `ИИ · ${review.confidence}%`
    : review.classificationSource === 'human'
      ? 'Проверено вручную'
      : 'Нужен ИИ-анализ';

  return (
    <button className={`review-card ${selected ? 'selected' : ''} ${compact ? 'compact' : ''}`} onClick={onClick}>
      <div className="review-card-top">
        <div className="review-source-line">
          <span className={`source-mark source-mark-${sourceClass}`}>{getSourceMark(review.source)}</span>
          <span className="review-source">{review.source}</span>
          <span className="meta-separator">·</span>
          <span className="review-branch">{review.branch}</span>
        </div>
        <time className="review-date">{formatDate(review.date)}</time>
      </div>
      <p className="review-text">{review.text}</p>
      <div className="review-card-bottom">
        <div className="tag-row">
          <span className={`tag tag-${sentimentClass}`}>{review.category}</span>
          {review.critical && <span className="tag tag-critical">Критичный сигнал</span>}
          {review.classificationSource === 'ai' && review.confidence < 70 && <span className="tag tag-review-warning">Низкая уверенность</span>}
          {!compact && <span className={`tag tag-status status-${review.status}`}>{statusLabel(review.status)}</span>}
        </div>
        <span className={`confidence ${review.classificationSource === 'ai' && review.confidence < 70 ? 'confidence-low' : ''}`} title={classificationLabel}>
          {classificationLabel}
        </span>
      </div>
    </button>
  );
}
