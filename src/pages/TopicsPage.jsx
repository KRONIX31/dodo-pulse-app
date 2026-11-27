import { formatDate } from '../utils/format.js';

export default function TopicsPage({ reviews, topics, onShowReviews }) {
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">Повторяющиеся обращения</div>
          <h1>Проблемные темы</h1>
          <p>Показываем повторения в рамках одной пиццерии, а не делаем вывод по единичной жалобе.</p>
        </div>
      </div>

      {topics.length === 0 ? <div className="empty-state empty-large">Пока нет тем, по которым набралось хотя бы два негативных отзыва в одной пиццерии.</div> : (
        <div className="topic-cards-grid">
          {topics.map((topic) => {
            const examples = reviews
              .filter((review) => review.category === topic.name && review.branch === topic.branch && review.sentiment === 'negative')
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 3);

            return (
              <article className="topic-detail-card" key={`${topic.name}-${topic.branch}`}>
                <div className="topic-detail-top"><span className="topic-kicker">ПОВТОРЯЮЩАЯСЯ ТЕМА</span><strong>{topic.count}</strong></div>
                <h2>{topic.name}</h2>
                <p className="topic-branch-line">{topic.branch}</p>
                <div className="topic-examples">
                  {examples.map((review) => (
                    <div className="topic-example" key={review.id}>
                      <p>«{review.text}»</p>
                      <span>{formatDate(review.date)} <i>·</i> {review.source}</span>
                    </div>
                  ))}
                </div>
                <button className="text-button" onClick={() => onShowReviews(topic.name)}>Все отзывы по теме <span>→</span></button>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
