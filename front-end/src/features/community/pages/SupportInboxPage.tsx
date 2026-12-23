import { Inbox, CheckCircle2, RotateCcw, Phone, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { communityApi, type SupportMessage } from '../../../services/api/Community.api';

export default function SupportInboxPage() {
  const [items, setItems] = useState<SupportMessage[]>([]), [page, setPage] = useState(1), [total, setTotal] = useState(0);
  const [loadedKey, setLoadedKey] = useState(''), [error, setError] = useState(''), [revision, setRevision] = useState(0), [busy, setBusy] = useState(false);
  const requestKey = `${page}:${revision}`;
  const loading = loadedKey !== requestKey;
  useEffect(() => {
    let active = true;
    communityApi.support(page).then(result => { if (active) { setError(''); setItems(result.items); setTotal(result.total); } }).catch(() => { if (active) setError('Không thể tải hộp thư. Chỉ quản trị viên được truy cập.'); }).finally(() => { if (active) setLoadedKey(requestKey); });
    return () => { active = false; };
  }, [page, revision, requestKey]);
  async function resolve(item: SupportMessage) { setBusy(true); try { await communityApi.resolve(item.id, !item.resolved); setRevision(value => value + 1); } catch { setError('Không thể cập nhật yêu cầu.'); } finally { setBusy(false); } }
  return <section className="supplemental-page community-page">
    <header className="mb-8"><h1 className="flex items-center gap-3"><Inbox size={24} className="text-indigo-600 dark:text-indigo-400 shrink-0" />Hộp thư hỗ trợ</h1><p className="ui-muted mt-2">Tiếp nhận lời nhắn từ người học và theo dõi các yêu cầu đã xử lý.</p></header>
    {!loading && error && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3"><p>{error}</p><button className="ui-button" onClick={() => setRevision(value => value + 1)}><RefreshCw size={16} />Thử lại</button></div>}
    {loading ? <p role="status">Đang tải yêu cầu hỗ trợ…</p> : !items.length ? !error && <div className="ui-empty"><Inbox size={32} className="mx-auto mb-3 text-indigo-400" /><h2 className="text-base font-semibold text-slate-900 dark:text-white">Hộp thư đang trống</h2><p className="ui-muted mt-2">Yêu cầu từ biểu mẫu liên hệ sẽ xuất hiện tại đây.</p></div> : <><div className="ui-toolbar mb-5"><p className="ui-muted">{total} yêu cầu liên hệ</p></div><div className="space-y-4">{items.map(item => <article className="space-y-4" key={item.id}>
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-base font-semibold text-slate-900 dark:text-white break-words">{item.subject}</h2><p className="ui-muted mt-2 text-sm">{item.fullName} · {new Date(item.createdAt).toLocaleString('vi-VN')}</p></div><span className="ui-badge">{item.resolved ? 'Đã xử lý' : 'Chờ xử lý'}</span></div>
      <p className="ui-muted break-all">Mã yêu cầu <code className="select-all">{item.id}</code></p>
      <p className="whitespace-pre-wrap break-words leading-7 max-w-prose">{item.message}</p>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-4"><a className="inline-flex items-center gap-2 text-sm font-medium text-indigo-600 dark:text-indigo-400" href={`tel:${item.phone.replace(/[^+0-9]/g, '')}`}><Phone size={16} />{item.phone}</a><button className={item.resolved ? 'ui-button' : 'ui-primary'} disabled={busy} onClick={() => void resolve(item)}>{item.resolved ? <RotateCcw size={16} /> : <CheckCircle2 size={16} />}{item.resolved ? 'Mở lại yêu cầu' : 'Đánh dấu đã xử lý'}</button></div>
    </article>)}</div></>}
    {total > 0 && <nav className="mt-7" aria-label="Phân trang hỗ trợ"><button className="ui-button" disabled={page === 1 || loading} onClick={() => setPage(page - 1)}><ChevronLeft size={16} />Trang trước</button><span className="ui-muted">Trang {page} / {Math.max(1, Math.ceil(total / 20))}</span><button className="ui-button" disabled={page * 20 >= total || loading} onClick={() => setPage(page + 1)}>Trang sau<ChevronRight size={16} /></button></nav>}
  </section>;
}
