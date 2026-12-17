import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import type { Student, Company, GuidanceMemo, SelectionMemoWithCompany, GuidanceCategory } from '../types';
import { GUIDANCE_DEFAULT_CATEGORY } from '../types';
import { getStudent, getStudentCompanies, getStudentSelectionMemos, getStudentGuidanceMemos, createGuidanceMemo, updateGuidanceMemo, deleteGuidanceMemo } from '../api/studentsApi';
import { Button, ConfirmModal, Input, Select, Textarea } from '../components/ui';

// 指導メモの文面テンプレート。ワンタップで本文とカテゴリをセットする。
const GUIDANCE_TEMPLATES: { label: string; category: GuidanceCategory; text: string }[] = [
  {
    label: '履歴書チェック',
    category: '履歴書',
    text: '履歴書を確認した。誤字脱字と志望動機の具体性を見直すよう指導した。次回までに修正版を持ってくること。',
  },
  {
    label: '面接練習',
    category: '面接',
    text: '面接練習を実施した。自己PRは結論から話すこと、質問への回答は具体例を入れることを指導した。',
  },
  {
    label: 'ES添削',
    category: 'ES',
    text: 'エントリーシートを添削した。企業研究に基づく志望理由と、自分の経験とのつながりを強めるよう指導した。',
  },
  {
    label: '進捗確認',
    category: 'その他',
    text: '就活の進捗を確認した。応募先と選考スケジュールを整理し、次にやることを一緒に決めた。',
  },
  {
    label: '内定後フォロー',
    category: 'その他',
    text: '内定後の手続きについて確認した。提出書類と期限を整理し、不安な点がないか聞き取った。',
  },
];

export default function StudentDetailPage() {
  const { studentId } = useParams<{ studentId: string }>();
  const [student, setStudent] = useState<Student | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectionMemos, setSelectionMemos] = useState<SelectionMemoWithCompany[]>([]);
  const [guidanceMemos, setGuidanceMemos] = useState<GuidanceMemo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // 指導メモフォーム
  const [memoCategory, setMemoCategory] = useState<GuidanceCategory>(GUIDANCE_DEFAULT_CATEGORY);
  const [memoContent, setMemoContent] = useState('');
  const [memoDate, setMemoDate] = useState('');
  const [memoSuccess, setMemoSuccess] = useState<string | null>(null);
  // 指導メモ削除の確認モーダル（対象メモID）
  const [deleteMemoId, setDeleteMemoId] = useState<number | null>(null);
  const [deletingMemo, setDeletingMemo] = useState(false);
  // 上書き確認待ちのテンプレート（入力中テキストがある時に画面内で確認する）
  const [pendingTemplate, setPendingTemplate] = useState<(typeof GUIDANCE_TEMPLATES)[number] | null>(null);
  
  // 編集モード
  const [editingMemo, setEditingMemo] = useState<GuidanceMemo | null>(null);

  // タイムラインの絞り込み
  const [timelineFilter, setTimelineFilter] = useState<'all' | 'selection' | 'guidance'>('all');

  const fetchStudentData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      if (!studentId) {
        throw new Error('学生IDが指定されていません');
      }
      
      // 学生情報取得
      const studentData = await getStudent(Number(studentId));
      setStudent(studentData);
      
      // 応募企業取得
      const companiesData = await getStudentCompanies(Number(studentId));
      setCompanies(companiesData);
      
      // 選考メモ取得
      const selectionMemosData = await getStudentSelectionMemos(Number(studentId));
      setSelectionMemos(selectionMemosData);
      
      // 指導メモ取得
      const memosData = await getStudentGuidanceMemos(Number(studentId));
      setGuidanceMemos(memosData);
      
    } catch (err) {
      setError('学生データの取得に失敗しました');
      console.error('Student detail fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  // データ取得は useEffect が本来の用途（画面表示時に外部からデータを取得する）
  // のため、set-state-in-effect の警告をここだけ無効化する
  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect
    fetchStudentData();
  }, [fetchStudentData]);

  // 新しい指導メモを追加
  async function handleAddMemo(e: React.FormEvent) {
    e.preventDefault();
    
    if (!studentId || !memoContent.trim()) return;
    
    try {
      const newMemo = await createGuidanceMemo(Number(studentId), {
        category: memoCategory,
        memo: memoContent,
        next_guidance_date: memoDate || '',
      });
      
      setGuidanceMemos([newMemo, ...guidanceMemos]);
      resetMemoForm();
      setMemoSuccess('指導メモが追加されました');
      
      setTimeout(() => setMemoSuccess(null), 3000);
      
    } catch (err) {
      setError('メモの追加に失敗しました');
      console.error('Add memo error:', err);
    }
  }

  // 指導メモ編集モード
  function startEditing(memo: GuidanceMemo) {
    setEditingMemo(memo);
    setMemoCategory(memo.category);
    setMemoContent(memo.memo);
    setMemoDate(memo.next_guidance_date || '');
  }

  // 指導メモを更新
  async function handleUpdateMemo(e: React.FormEvent) {
    e.preventDefault();
    
    if (!editingMemo || !memoContent.trim()) return;
    
    try {
      const updatedMemo = await updateGuidanceMemo(editingMemo.id, {
        category: memoCategory,
        memo: memoContent,
        next_guidance_date: memoDate || '',
      });
      
      setGuidanceMemos(guidanceMemos.map(m => 
        m.id === editingMemo.id ? updatedMemo : m
      ));
      resetMemoForm();
      setMemoSuccess('指導メモが更新されました');
      
      setTimeout(() => setMemoSuccess(null), 3000);
      
    } catch (err) {
      setError('メモの更新に失敗しました');
      console.error('Update memo error:', err);
    }
  }

  // 指導メモを削除（確認モーダルで「削除する」を押したとき）
  async function handleDeleteMemo() {
    if (deleteMemoId === null || deletingMemo) return;
    const memoId = deleteMemoId;
    setDeletingMemo(true);
    try {
      await deleteGuidanceMemo(memoId);
      setGuidanceMemos(guidanceMemos.filter(m => m.id !== memoId));
      setMemoSuccess('指導メモが削除されました');
      
      setTimeout(() => setMemoSuccess(null), 3000);
      
    } catch (err) {
      setError('メモの削除に失敗しました');
      console.error('Delete memo error:', err);
    } finally {
      setDeletingMemo(false);
      setDeleteMemoId(null);
    }
  }

  // テンプレートを本文とカテゴリにセットする。
  // 既に入力がある場合は、画面内の確認UIで上書きしてよいか聞く。
  function applyTemplate(template: (typeof GUIDANCE_TEMPLATES)[number]) {
    if (memoContent.trim() && memoContent !== template.text) {
      setPendingTemplate(template);
      return;
    }
    setPendingTemplate(null);
    setMemoCategory(template.category);
    setMemoContent(template.text);
  }

  // 画面内の確認UIで「上書きする」を押したとき
  function confirmPendingTemplate() {
    if (!pendingTemplate) return;
    setMemoCategory(pendingTemplate.category);
    setMemoContent(pendingTemplate.text);
    setPendingTemplate(null);
  }

  // フォームをリセット
  function resetMemoForm() {
    setMemoCategory(GUIDANCE_DEFAULT_CATEGORY);
    setMemoContent('');
    setMemoDate('');
    setEditingMemo(null);
    setPendingTemplate(null);
  }

  // 選考メモと指導メモを時系列（新しい順）に1本に統合する
  type TimelineItem =
    | { kind: 'selection'; id: number; created_at: string; memo: SelectionMemoWithCompany }
    | { kind: 'guidance'; id: number; created_at: string; memo: GuidanceMemo };
  const timelineItems: TimelineItem[] = [
    ...selectionMemos.map((memo): TimelineItem => ({ kind: 'selection', id: memo.id, created_at: memo.created_at, memo })),
    ...guidanceMemos.map((memo): TimelineItem => ({ kind: 'guidance', id: memo.id, created_at: memo.created_at, memo })),
  ]
    .filter((item) => timelineFilter === 'all' || item.kind === timelineFilter)
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);

  // 画面遷移
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
        <span className="ml-2">読み込み中...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="alert alert-danger">
        {error}
        <Button type="button" onClick={fetchStudentData} className="btn btn-sm btn-secondary ml-4">
          再試行
        </Button>
      </div>
    );
  }

  if (!student) {
    return (
      <div className="alert alert-warning">
        学生が見つかりません
      </div>
    );
  }

  return (
    <div className="space-y-6 student-detail-print">
      {/* 戻るボタン・印刷ボタン（印刷時は隠す） */}
      <div className="no-print flex flex-wrap gap-2">
        <Link to="/" className="btn btn-secondary">
          ← ダッシュボードに戻る
        </Link>
        <Button
          type="button"
          className="btn btn-primary"
          onClick={() => window.print()}
        >
          📄 PDFで保存（印刷）
        </Button>
        <span className="self-center text-sm text-muted">
          開いた画面で送信先を「PDFに保存」にするとPDFになります
        </span>
      </div>

      {/* 学生基本情報 */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            {student.name}
            <span className="ml-2 text-muted">(ID: {student.id})</span>
          </h2>
        </div>
        <div className="card-body">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-muted">応募企業数</p>
              <p className="text-2xl font-bold">{companies.length}</p>
            </div>
            <div>
              <p className="text-muted">指導メモ数</p>
              <p className="text-2xl font-bold">{guidanceMemos.length}</p>
            </div>
            <div>
              <p className="text-muted">選考メモ数</p>
              <p className="text-2xl font-bold">{selectionMemos.length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* 応募企業一覧 */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">応募企業一覧</h3>
        </div>
        <div className="card-body">
          {companies.length === 0 ? (
            <p className="text-muted">応募企業がありません</p>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>企業名</th>
                    <th>職種</th>
                    <th>ステータス</th>
                    <th>次回選考日</th>
                    <th>作成日</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.map(company => (
                    <tr key={company.id}>
                      <td className="font-medium">{company.company_name}</td>
                      <td>{company.job_type}</td>
                      <td>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium status-badge ${company.status}`}>
                          {company.status}
                        </span>
                      </td>
                      <td className="text-sm">
                        {company.next_selection_date || '-'}
                      </td>
                      <td className="text-sm text-muted">
                        {company.created_at ? new Date(company.created_at).toLocaleDateString('ja-JP') : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 選考タイムライン（選考メモと指導メモを時系列に統合） */}
      {/* 印刷時は下の選考メモ・指導メモと重複するので隠す */}
      <div className="card no-print">
        <div className="card-header">
          <h3 className="card-title">タイムライン</h3>
        </div>
        <div className="card-body">
          <div className="flex flex-wrap gap-2 mb-4">
            <Button
              type="button"
              onClick={() => setTimelineFilter('all')}
              className={timelineFilter === 'all' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
            >
              全部
            </Button>
            <Button
              type="button"
              onClick={() => setTimelineFilter('selection')}
              className={timelineFilter === 'selection' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
            >
              選考メモのみ
            </Button>
            <Button
              type="button"
              onClick={() => setTimelineFilter('guidance')}
              className={timelineFilter === 'guidance' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
            >
              指導メモのみ
            </Button>
          </div>
          {timelineItems.length === 0 ? (
            <p className="text-muted">表示するメモがありません</p>
          ) : (
            <div className="space-y-4">
              {timelineItems.map(item => (
                <div
                  key={`${item.kind}-${item.id}`}
                  className="border border-gray-200 dark:border-slate-700 rounded-lg p-4"
                >
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    {item.kind === 'selection' ? (
                      <>
                        <span className="px-2 py-1 rounded text-xs font-medium bg-blue-100 text-blue-600 dark:bg-blue-900/60 dark:text-blue-300">
                          選考メモ
                        </span>
                        <span className="font-medium">{item.memo.company_name}</span>
                        {item.memo.company_status && (
                          <span className="text-sm text-muted">{item.memo.company_status}</span>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="px-2 py-1 rounded text-xs font-medium bg-green-100 text-green-600 dark:bg-green-900/60 dark:text-green-300">
                          指導メモ
                        </span>
                        <span className={`px-2 py-1 rounded text-xs font-medium ${
                          item.memo.category === '履歴書' ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/60 dark:text-blue-300' :
                          item.memo.category === '面接' ? 'bg-green-100 text-green-600 dark:bg-green-900/60 dark:text-green-300' :
                          item.memo.category === 'ES' ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/60 dark:text-purple-300' :
                          'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
                        }`}>
                          {item.memo.category}
                        </span>
                      </>
                    )}
                    <span className="text-sm text-muted ml-auto">
                      {new Date(item.created_at).toLocaleDateString('ja-JP')}
                    </span>
                  </div>
                  <p className="mb-2 whitespace-pre-wrap break-words">{item.memo.memo}</p>
                  {item.kind === 'selection' && item.memo.next_selection_date && (
                    <p className="text-sm text-muted">
                      次回選考日: {item.memo.next_selection_date}
                    </p>
                  )}
                  {item.kind === 'guidance' && item.memo.next_guidance_date && (
                    <p className="text-sm text-muted">
                      次回指導日: {item.memo.next_guidance_date}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 選考メモ一覧 */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">選考メモ</h3>
        </div>
        <div className="card-body">
          {selectionMemos.length === 0 ? (
            <p className="text-muted">選考メモがありません</p>
          ) : (
            <div className="space-y-4">
              {selectionMemos.map(memo => (
                <div key={memo.id} className="border border-gray-200 dark:border-slate-700 rounded-lg p-4">
                  <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
                    <div>
                      <p className="font-medium">{memo.company_name}</p>
                      <p className="text-sm text-muted">{memo.job_type} - {memo.company_status}</p>
                    </div>
                    <span className="text-sm text-muted">
                      {new Date(memo.created_at).toLocaleDateString('ja-JP')}
                    </span>
                  </div>
                  <p className="mb-2 whitespace-pre-wrap break-words">{memo.memo}</p>
                  {memo.next_selection_date && (
                    <p className="text-sm text-muted">
                      次回選考日: {memo.next_selection_date}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 指導メモ一覧 */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">指導メモ</h3>
        </div>
        <div className="card-body">
          {/* メモ追加・編集フォーム */}
          <form onSubmit={editingMemo ? handleUpdateMemo : handleAddMemo} className="space-y-4 mb-6 no-print">
            <h4 className="font-semibold">
              {editingMemo ? '指導メモを編集' : '新しいメモを追加'}
            </h4>
            {memoSuccess && (
              <div className="alert alert-success">{memoSuccess}</div>
            )}

            {/* 文面テンプレート（本文とカテゴリをワンタップでセット） */}
            <div>
              <p className="form-label">テンプレート</p>
              <div className="flex flex-wrap gap-2">
                {GUIDANCE_TEMPLATES.map((template) => (
                  <Button
                    key={template.label}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => applyTemplate(template)}
                  >
                    {template.label}
                  </Button>
                ))}
              </div>
              {pendingTemplate && (
                <div className="alert alert-warning mt-2 flex flex-wrap items-center gap-2" role="alert">
                  <span>入力中のメモ内容を「{pendingTemplate.label}」テンプレートで上書きしますか？</span>
                  <Button type="button" className="btn btn-primary btn-sm" onClick={confirmPendingTemplate}>
                    上書きする
                  </Button>
                  <Button type="button" className="btn btn-secondary btn-sm" onClick={() => setPendingTemplate(null)}>
                    キャンセル
                  </Button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="form-group">
                <label className="form-label" htmlFor="guidance-category">カテゴリ</label>
                <Select
                  id="guidance-category"
                  value={memoCategory}
                  onChange={(e) => setMemoCategory(e.target.value as GuidanceCategory)}
                  className="form-select"
                >
                  {(['履歴書', '面接', 'ES', 'その他'] as GuidanceCategory[]).map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </Select>
              </div>
              
              <div className="form-group">
                <label className="form-label" htmlFor="guidance-next-date">次回指導日</label>
                <Input
                  id="guidance-next-date"
                  type="date"
                  value={memoDate}
                  onChange={(e) => setMemoDate(e.target.value)}
                  className="form-input"
                />
              </div>
              
              <div className="form-group md:col-span-1">
                <div className="form-label" aria-hidden="true">&nbsp;</div>
                <div className="flex gap-2">
                  <Button type="submit" className="btn btn-primary flex-1">
                    {editingMemo ? '更新' : '追加'}
                  </Button>
                  {editingMemo && (
                    <Button type="button" onClick={resetMemoForm} className="btn btn-secondary flex-1">
                      キャンセル
                    </Button>
                  )}
                </div>
              </div>
            </div>
            
            <div className="form-group">
              <label className="form-label" htmlFor="guidance-memo-content">メモ内容</label>
              <Textarea
                id="guidance-memo-content"
                value={memoContent}
                onChange={(e) => setMemoContent(e.target.value)}
                placeholder="指導内容を記録..."
                className="form-textarea"
                required
              />
            </div>
          </form>

          {/* メモ一覧 */}
          {guidanceMemos.length === 0 ? (
            <p className="text-muted">指導メモがありません</p>
          ) : (
            <div className="space-y-4">
              {guidanceMemos.map(memo => (
                <div key={memo.id} className="border border-gray-200 dark:border-slate-700 rounded-lg p-4">
                  <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
                    <div>
                      <span className={`px-2 py-1 rounded text-xs font-medium mr-2 ${
                        memo.category === '履歴書' ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/60 dark:text-blue-300' :
                        memo.category === '面接' ? 'bg-green-100 text-green-600 dark:bg-green-900/60 dark:text-green-300' :
                        memo.category === 'ES' ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/60 dark:text-purple-300' :
                        'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
                      }`}>
                        {memo.category}
                      </span>
                      <span className="text-sm text-muted">
                        {new Date(memo.created_at).toLocaleDateString('ja-JP')}
                      </span>
                    </div>
                    <div className="flex gap-2 no-print">
                      <Button
                        type="button"
                        onClick={() => startEditing(memo)}
                        className="btn btn-sm btn-secondary text-xs"
                      >
                        編集
                      </Button>
                      <Button 
                        type="button"
                        onClick={() => setDeleteMemoId(memo.id)} 
                        className="btn btn-sm btn-danger text-xs"
                      >
                        削除
                      </Button>
                    </div>
                  </div>
                  <p className="mb-2 whitespace-pre-wrap break-words">{memo.memo}</p>
                  {memo.next_guidance_date && (
                    <p className="text-sm text-muted">
                      次回指導日: {memo.next_guidance_date}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {deleteMemoId !== null && (
        <ConfirmModal
          title="指導メモを削除"
          message="本当にこのメモを削除しますか？"
          confirmLabel="削除する"
          danger
          busy={deletingMemo}
          onConfirm={handleDeleteMemo}
          onCancel={() => setDeleteMemoId(null)}
        />
      )}
    </div>
  );
}
