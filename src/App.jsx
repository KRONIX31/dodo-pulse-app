import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import Sidebar from './components/Sidebar.jsx';
import Topbar from './components/Topbar.jsx';
import AddReviewModal from './components/AddReviewModal.jsx';
import Icon from './components/Icon.jsx';
import OverviewPage from './pages/OverviewPage.jsx';
import ReviewsPage from './pages/ReviewsPage.jsx';
import TopicsPage from './pages/TopicsPage.jsx';
import { api } from './services/api.js';

function calculateTopics(reviews) {
  const grouped = new Map();
  reviews.filter((review) => review.sentiment === 'negative').forEach((review) => {
    const key = `${review.category}::${review.branch}`;
    const item = grouped.get(key) || { name: review.category, branch: review.branch, count: 0 };
    item.count += 1;
    grouped.set(key, item);
  });

  // Единичная жалоба — сигнал для карточки отзыва, но ещё не системная проблема.
  return [...grouped.values()]
    .filter((item) => item.count >= 2)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru'));
}

function calculateStats(reviews, topics) {
  return {
    total: reviews.length,
    attention: reviews.filter((review) => review.status !== 'done' && (review.critical || review.sentiment === 'negative')).length,
    repeated: topics.length,
    lowConfidence: reviews.filter((review) => review.status !== 'done' && review.classificationSource === 'ai' && review.confidence < 70).length,
  };
}

function calculateSentiment(reviews) {
  const total = reviews.length || 1;
  const count = {
    negative: reviews.filter((item) => item.sentiment === 'negative').length,
    neutral: reviews.filter((item) => item.sentiment === 'neutral').length,
    positive: reviews.filter((item) => item.sentiment === 'positive').length,
  };
  return {
    negative: Math.round((count.negative / total) * 100),
    neutral: Math.round((count.neutral / total) * 100),
    positive: Math.round((count.positive / total) * 100),
  };
}

function exportReviews(reviews) {
  const fields = ['id', 'date', 'source', 'branch', 'text', 'sourceUrl', 'category', 'sentiment', 'confidence', 'critical', 'reason', 'classificationSource', 'aiModel', 'status'];
  const rows = [fields, ...reviews.map((review) => fields.map((field) => review[field] ?? ''))];
  const csv = `\uFEFF${rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(';')).join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'dodo-pulse-reviews.csv';
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [reviews, setReviews] = useState([]);
  const [page, setPage] = useState('overview');
  const [selectedId, setSelectedId] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState('Все');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reclassifying, setReclassifying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  const showToast = useCallback((message) => {
    setToast(message);
    window.clearTimeout(showToast.timeoutId);
    showToast.timeoutId = window.setTimeout(() => setToast(''), 3500);
  }, []);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const result = await api.getReviews();
      setReviews(result);
      setSelectedId((current) => current ?? result[0]?.id ?? null);
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadReviews(); }, [loadReviews]);

  // Each page is a new view: do not carry the previous page's scroll offset.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);

  const topics = useMemo(() => calculateTopics(reviews), [reviews]);
  const stats = useMemo(() => calculateStats(reviews, topics), [reviews, topics]);
  const sentiment = useMemo(() => calculateSentiment(reviews), [reviews]);
  const selectedReview = reviews.find((review) => review.id === selectedId) || null;

  async function handleStatusChange(id, status) {
    try {
      const updated = await api.updateStatus(id, status);
      setReviews((current) => current.map((review) => review.id === id ? updated : review));
      showToast(status === 'done' ? 'Отзыв отмечен как обработанный.' : 'Отзыв возвращён в новые.');
    } catch (error) {
      showToast(error.message);
    }
  }

  async function handleCategoryChange(id, category) {
    try {
      const updated = await api.updateCategory(id, category);
      setReviews((current) => current.map((review) => (review.id === id ? updated : review)));
      showToast(`Категория изменена на «${category}». Ручная правка сохранена.`);
    } catch (error) {
      showToast(error.message);
    }
  }

  async function handleDeleteReview(id) {
    if (!window.confirm('Удалить отзыв? Это действие нельзя отменить.')) return;
    try {
      await api.deleteReview(id);
      const rest = reviews.filter((review) => review.id !== id);
      setReviews(rest);
      if (selectedId === id) setSelectedId(rest[0]?.id ?? null);
      showToast('Отзыв удалён.');
    } catch (error) {
      showToast(error.message);
    }
  }

  async function handleAddReview(payload) {
    setSaving(true);
    try {
      const review = await api.addReview(payload);
      setReviews((current) => [review, ...current]);
      setSelectedId(review.id);
      setPage('reviews');
      setSelectedCategory('Все');
      showToast(review.critical
        ? 'Отзыв добавлен. ИИ отметил критичный сигнал — проверьте исходный текст.'
        : review.confidence < 70
          ? 'Отзыв добавлен. У ИИ низкая уверенность — проверьте результат классификации.'
          : 'Отзыв добавлен и классифицирован с помощью ИИ.');
    } finally {
      setSaving(false);
    }
  }

  async function handleReclassify() {
    setReclassifying(true);
    try {
      const result = await api.reclassifyReviews();
      setReviews(result.reviews);
      showToast(result.processed > 0
        ? `ИИ проанализировал ${result.processed} отзывов. Модель: ${result.model}.`
        : 'Нет отзывов для повторной классификации: все категории уже исправлены вручную.');
    } catch (error) {
      showToast(error.message);
    } finally {
      setReclassifying(false);
    }
  }

  function openCategory(category) {
    setSelectedCategory(category);
    setPage('reviews');
  }

  const pageContent = () => {
    if (loading) {
      return <div className="page-state"><div className="loader" /><strong>Загружаем отзывы</strong><span>Получаем данные рабочего пространства</span></div>;
    }
    if (loadError) {
      return (
        <div className="page-state error-state">
          <div className="state-icon"><Icon name="alert" size={24} /></div>
          <strong>Не удалось загрузить отзывы</strong>
          <span>{loadError}</span>
          <button className="button button-primary" onClick={loadReviews}><Icon name="refresh" size={16} /> Повторить</button>
        </div>
      );
    }
    if (page === 'overview') {
      return <OverviewPage reviews={reviews} stats={stats} topics={topics} sentiment={sentiment} onOpenReviews={() => setPage('reviews')} onSelectReview={(id) => { setSelectedId(id); setPage('reviews'); }} onReclassify={handleReclassify} reclassifying={reclassifying} />;
    }
    if (page === 'topics') {
      return <TopicsPage reviews={reviews} topics={topics} onShowReviews={openCategory} />;
    }
    return (
      <ReviewsPage
        key={`${page}-${selectedCategory}`}
        reviews={reviews}
        selectedReview={selectedReview}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onStatusChange={handleStatusChange}
        onCategoryChange={handleCategoryChange}
        onDelete={handleDeleteReview}
        initialCategory={selectedCategory}
        onExport={() => exportReviews(reviews)}
      />
    );
  };

  return (
    <div className="app-shell">
      <Sidebar page={page} onNavigate={(next) => { setPage(next); setSelectedCategory('Все'); }} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="app-main">
        <Topbar onMenu={() => setMobileOpen(true)} onAdd={() => setModalOpen(true)} />
        <main className="main-content">
          {pageContent()}
          {!loading && !loadError && <footer className="app-footer"><span>Dodo Pulse</span></footer>}
        </main>
      </div>
      <AddReviewModal open={modalOpen} onClose={() => setModalOpen(false)} onSubmit={handleAddReview} busy={saving} />
      {toast && <div className="toast-message"><span className="toast-check"><Icon name="check" size={15} /></span>{toast}</div>}
    </div>
  );
}
