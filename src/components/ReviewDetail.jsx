import Icon from './Icon.jsx';
import { CATEGORIES } from '../../shared/classify.js';
import { formatDate, getSourceMark, sentimentLabel, statusLabel } from '../utils/format.js';

export default function ReviewDetail({ review, onStatusChange, onCategoryChange, onDelete }) {
  if (!review) {
    return (
      <aside className="detail-panel detail-empty">
        <div className="detail-empty-icon"><Icon name="inbox" size={24} /></div>
        <strong>Выберите отзыв</strong>
        <p>Здесь появится исходный текст, результат ИИ-классификации и текущий статус.</p>
      </aside>
    );
  }

  const sourceClass = ({ 'Яндекс Карты': 'yandex', '2ГИС': 'twogis', Приложение: 'app', Соцсети: 'social' })[review.source] || 'other';
  const sentiment = review.sentiment === 'positive' ? 'positive' : review.sentiment === 'negative' ? 'negative' : 'neutral';
  const isAI = review.classificationSource === 'ai';
  const isHuman = review.classificationSource === 'human';

  return (
    <aside className="detail-panel">
      <div className="detail-heading">
        <div>
          <div className="eyebrow">Карточка отзыва</div>
          <h3>Отзыв №{review.id}</h3>
          <p>{review.source} <span>·</span> {formatDate(review.date, { year: 'numeric' })}</p>
        </div>
        <span className={`tag tag-status status-${review.status}`}>{statusLabel(review.status)}</span>
      </div>

      <div className="detail-original">
        <div className="detail-section-label">Исходный текст</div>
        <p>«{review.text}»</p>
        {review.sourceUrl && (
          <a className="source-link" href={review.sourceUrl} target="_blank" rel="noreferrer">
            <Icon name="arrow" size={14} /> Открыть исходный отзыв
          </a>
        )}
      </div>

      <div className="detail-facts">
        <div className="detail-fact"><span>Пиццерия</span><strong>{review.branch}</strong></div>
        <div className="detail-fact"><span>Тема</span><strong>{review.category}</strong></div>
        <div className="detail-fact"><span>Тональность</span><strong className={`sentiment-text ${sentiment}`}>{sentimentLabel(review.sentiment)}</strong></div>
        <div className="detail-fact"><span>Критичный сигнал</span><strong className={review.critical ? 'sentiment-text negative' : ''}>{review.critical ? 'Да — проверьте оригинал' : 'Не выявлен'}</strong></div>
      </div>

      <div className="confidence-box">
        <div className="confidence-heading">
          <div>
            <strong>{isAI ? 'Уверенность ИИ-классификации' : isHuman ? 'Результат ручной проверки' : 'Предварительная классификация'}</strong>
            <small>{isAI ? `Модель: ${review.aiModel || 'OpenRouter'}` : isHuman ? 'Категория изменена управляющим' : 'Старый результат до подключения ИИ'}</small>
          </div>
          <b>{isHuman ? '✓' : `${review.confidence ?? 0}%`}</b>
        </div>
        {!isHuman && <div className="confidence-track"><span style={{ width: `${Math.max(0, Math.min(100, review.confidence ?? 0))}%` }} /></div>}
        <p>{review.reason}</p>
        {isAI && review.analyzedAt && <small className="analysis-timestamp">Проанализировано: {new Date(review.analyzedAt).toLocaleString('ru-RU')}</small>}
        {!isAI && !isHuman && <div className="inline-warning"><Icon name="info" size={15} /> Запустите повторный анализ на странице «Обзор», чтобы обработать этот отзыв с помощью ИИ.</div>}
        {review.critical && <div className="inline-warning"><Icon name="alert" size={15} /> Критичный сигнал нельзя считать подтверждённым фактом. Проверьте исходный отзыв.</div>}
        {isAI && review.confidence < 70 && <div className="inline-warning"><Icon name="alert" size={15} /> Низкая уверенность модели. Результат стоит проверить по исходному тексту.</div>}
      </div>

      <div className="category-box">
        <div className="category-heading">
          <strong>Категория обращения</strong>
          <small>При необходимости исправьте результат. Ручная правка сохранится при повторном анализе.</small>
        </div>
        <select
          className="category-select"
          value={review.category}
          onChange={(event) => onCategoryChange(review.id, event.target.value)}
          aria-label="Категория отзыва"
        >
          {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>

      <div className="detail-note">
        <Icon name="info" size={16} />
        <span>ИИ помогает обнаружить повторяющиеся сигналы, но не принимает решение за управляющего. Критичные и неоднозначные отзывы нужно перепроверять по оригиналу.</span>
      </div>

      <div className="detail-actions">
        {review.status !== 'done' && (
          <button className="button button-primary full-width" onClick={() => onStatusChange(review.id, 'done')}>
            <Icon name="check" size={16} /> Отметить обработанным
          </button>
        )}
        {review.status === 'done' && (
          <button className="button button-secondary full-width" onClick={() => onStatusChange(review.id, 'new')}>
            Вернуть в новые
          </button>
        )}
      </div>

      <div className="detail-delete">
        <button className="button button-danger full-width" onClick={() => onDelete(review.id)}>
          <Icon name="close" size={16} /> Удалить отзыв
        </button>
        <span className="delete-hint">Например, если обращение содержит мат или оскорбления</span>
      </div>

      <div className="detail-id"><span className={`source-mark source-mark-${sourceClass}`}>{getSourceMark(review.source)}</span> Источник: {review.source}</div>
    </aside>
  );
}
