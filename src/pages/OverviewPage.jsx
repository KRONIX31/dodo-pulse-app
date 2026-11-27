import StatCard from '../components/StatCard.jsx';
import ReviewCard from '../components/ReviewCard.jsx';

export default function OverviewPage({ reviews, stats, topics, sentiment, onOpenReviews, onSelectReview, onReclassify, reclassifying }) {
  const recent = [...reviews].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 5);
  const maxTopic = Math.max(1, ...topics.map((item) => item.count));
  const needsAI = reviews.filter((review) => review.classificationSource !== 'ai' && review.classificationSource !== 'human').length;

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">Сводка по обратной связи</div>
          <h1>Обзор отзывов</h1>
          <p>ИИ выделяет темы, тональность и сигналы, требующие внимания управляющего.</p>
        </div>
        <div className="overview-actions">
          <button className="button button-secondary" onClick={onOpenReviews}>Все отзывы <span aria-hidden="true">→</span></button>
          <button className="button button-primary" onClick={onReclassify} disabled={reclassifying || needsAI === 0} title={needsAI === 0 ? 'Все отзывы уже классифицированы или откорректированы вручную' : 'Повторно проанализировать отзывы с помощью ИИ'}>
            {reclassifying ? 'ИИ анализирует…' : `ИИ-анализ (${needsAI})`}
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard label="Всего отзывов" value={stats.total} note="В текущем наборе" icon="inbox" />
        <StatCard label="Нужна реакция" value={stats.attention} note="Негативные и критичные обращения" icon="alert" tone="orange" />
        <StatCard label="Повторяющиеся проблемы" value={stats.repeated} note="От 2 негативных отзывов по теме и пиццерии" icon="layers" tone="blue" />
        <StatCard label="Низкая уверенность" value={stats.lowConfidence} note="Нужно проверить классификацию" icon="info" tone="purple" />
      </div>

      <div className="overview-grid">
        <section className="surface-card topics-card">
          <div className="section-heading">
            <div><h2>Повторяющиеся проблемы</h2><p>Негативные отзывы по одной теме и пиццерии</p></div>
            <span className="subtle-pill">От 2 случаев</span>
          </div>
          {topics.length === 0 ? <div className="empty-state">Пока нет повторяющихся негативных тем. Единичные обращения остаются в ленте отзывов.</div> : (
            <div className="topic-bars">
              {topics.slice(0, 6).map((topic) => (
                <div className="topic-bar-row" key={`${topic.name}-${topic.branch}`}>
                  <span className="topic-bar-name" title={`${topic.name} · ${topic.branch}`}>{topic.name} · {topic.branch}</span>
                  <div className="topic-bar-track"><span style={{ width: `${(topic.count / maxTopic) * 100}%` }} /></div>
                  <b>{topic.count}</b>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="surface-card sentiment-card">
          <div className="section-heading">
            <div><h2>Тональность</h2><p>Распределение всех отзывов</p></div>
          </div>
          <div className="sentiment-content">
            <div
              className="sentiment-donut"
              style={{ '--negative': `${sentiment.negative}%`, '--neutral': `${sentiment.neutral}%` }}
            >
              <div><strong>{stats.total}</strong><span>отзывов</span></div>
            </div>
            <div className="sentiment-legend">
              <div><span><i className="legend-dot negative-dot" />Негативные</span><b>{sentiment.negative}%</b></div>
              <div><span><i className="legend-dot neutral-dot" />Нейтральные</span><b>{sentiment.neutral}%</b></div>
              <div><span><i className="legend-dot positive-dot" />Позитивные</span><b>{sentiment.positive}%</b></div>
            </div>
          </div>
        </section>
      </div>

      <section className="recent-section">
        <div className="section-heading recent-heading">
          <div><h2>Последние отзывы</h2><p>Оригинальный текст и результат классификации</p></div>
          <button className="text-button" onClick={onOpenReviews}>Открыть ленту <span>→</span></button>
        </div>
        <div className="recent-list">
          {recent.map((review) => (
            <ReviewCard key={review.id} review={review} compact onClick={() => onSelectReview(review.id)} />
          ))}
          {recent.length === 0 && <div className="empty-state">Отзывы появятся здесь после загрузки.</div>}
        </div>
      </section>
    </>
  );
}
