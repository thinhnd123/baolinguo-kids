import React, { useEffect, useMemo, useState } from 'react';
import {
  Volume2,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  RotateCcw,
  Search,
  Filter,
} from 'lucide-react';
import { speakChinese, playSfx } from '../utils/soundEffects';

function normalizeCategory(rawCat) {
  const val = String(rawCat ?? '').trim();
  return val || 'Chung';
}

function parsePipeTokens(rawHanzi, rawPinyin) {
  const hanziParts = rawHanzi.includes('|')
    ? rawHanzi.split('|').map((s) => s.trim()).filter(Boolean)
    : Array.from(rawHanzi.replace(/\s+/g, ''));

  const pinyinParts = rawPinyin
    ? rawPinyin.includes('|')
      ? rawPinyin.split('|').map((s) => s.trim())
      : rawPinyin.trim().split(/\s+/)
    : [];

  return hanziParts.map((hanzi, idx) => ({
    hanzi,
    pinyin: pinyinParts[idx] || '',
  }));
}

export default function SentenceManagerDrawer({
  sentenceList = [],
  onAddSentence,
  onEditSentence,
  onDeleteSentence,
  onResetSentences,
  onClose,
}) {
  const [searchText, setSearchText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Tất cả');
  const [editingId, setEditingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [formState, setFormState] = useState({
    hanziPipe: '',
    pinyinPipe: '',
    meaning: '',
    emoji: '💬',
    category: 'Chung',
  });

  const [editState, setEditState] = useState({
    hanziPipe: '',
    pinyinPipe: '',
    meaning: '',
    emoji: '💬',
    category: 'Chung',
  });

  const normalizedSentences = useMemo(() => {
    return (sentenceList || []).map((item) => ({
      ...item,
      category: normalizeCategory(item.category),
    }));
  }, [sentenceList]);

  const categoryCounts = useMemo(() => {
    const map = new Map();
    for (const item of normalizedSentences) {
      map.set(item.category, (map.get(item.category) || 0) + 1);
    }
    return map;
  }, [normalizedSentences]);

  const categoryOptions = useMemo(() => {
    const unique = Array.from(categoryCounts.keys());
    return ['Tất cả', ...unique];
  }, [categoryCounts]);

  useEffect(() => {
    if (!categoryOptions.includes(selectedCategory)) {
      setSelectedCategory('Tất cả');
    }
  }, [categoryOptions, selectedCategory]);

  const filteredSentences = useMemo(() => {
    const q = searchText.trim().toLowerCase();

    return normalizedSentences.filter((item) => {
      if (selectedCategory !== 'Tất cả' && item.category !== selectedCategory) {
        return false;
      }

      if (!q) return true;

      const fullHanzi = (item.tokens || []).map((t) => t.hanzi).join('').toLowerCase();
      const fullPinyin = (item.tokens || []).map((t) => t.pinyin || '').join(' ').toLowerCase();
      const meaning = (item.meaning || '').toLowerCase();
      const cat = item.category.toLowerCase();

      return (
        fullHanzi.includes(q) ||
        fullPinyin.includes(q) ||
        meaning.includes(q) ||
        cat.includes(q)
      );
    });
  }, [normalizedSentences, selectedCategory, searchText]);

  const handleCreateSentence = (e) => {
    e.preventDefault();
    if (!formState.hanziPipe.trim() || !formState.meaning.trim()) return;
    const tokens = parsePipeTokens(formState.hanziPipe, formState.pinyinPipe);
    if (tokens.length < 2) return;

    const cleanCat = normalizeCategory(formState.category);

    const newItem = {
      id: `sent-${Date.now()}`,
      meaning: formState.meaning.trim(),
      emoji: formState.emoji.trim() || '💬',
      category: cleanCat,
      tokens,
    };

    onAddSentence(newItem);
    setFormState({
      hanziPipe: '',
      pinyinPipe: '',
      meaning: '',
      emoji: '💬',
      category: cleanCat,
    });
    playSfx('correct');
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setConfirmDeleteId(null);
    setEditState({
      hanziPipe: (item.tokens || []).map((t) => t.hanzi).join('|'),
      pinyinPipe: (item.tokens || []).map((t) => t.pinyin || '').join('|'),
      meaning: item.meaning || '',
      emoji: item.emoji || '💬',
      category: normalizeCategory(item.category),
    });
  };

  const handleSaveEdit = (e, originalItem) => {
    e.preventDefault();
    if (!editState.hanziPipe.trim() || !editState.meaning.trim()) return;
    const tokens = parsePipeTokens(editState.hanziPipe, editState.pinyinPipe);
    if (tokens.length < 2) return;

    const updatedItem = {
      ...originalItem,
      meaning: editState.meaning.trim(),
      emoji: editState.emoji.trim() || '💬',
      category: normalizeCategory(editState.category),
      tokens,
    };

    onEditSentence(updatedItem);
    setEditingId(null);
    playSfx('correct');
  };

  const handleDelete = (id) => {
    if (confirmDeleteId === id) {
      onDeleteSentence(id);
      setConfirmDeleteId(null);
      if (editingId === id) setEditingId(null);
      playSfx('wrong');
    } else {
      setConfirmDeleteId(id);
    }
  };

  const isFiltered = selectedCategory !== 'Tất cả' || searchText.trim() !== '';

  return (
    <div className="rounded-3xl bg-slate-50/90 border-2 border-indigo-200 p-5 sm:p-6 space-y-5">
      {/* Đầu trang quản lý câu */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-indigo-100">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold text-indigo-950">
            Quản lý danh sách câu ({normalizedSentences.length} câu)
          </h3>
          <p className="text-xs text-slate-500">
            Dùng dấu <code className="px-1 rounded bg-white border">|</code> để tách từng khối từ cho bé ghép (VD: <code className="px-1 rounded bg-white border">我|喜欢|吃|苹果</code>).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onResetSentences}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Khôi phục câu mẫu
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
          >
            <X className="w-3.5 h-3.5" /> Đóng danh sách
          </button>
        </div>
      </div>

      {/* Form thêm nhanh 1 câu mới */}
      <form
        onSubmit={handleCreateSentence}
        className="bg-white rounded-2xl p-4 border border-indigo-100 grid grid-cols-1 sm:grid-cols-6 gap-2.5"
      >
        <input
          type="text"
          value={formState.hanziPipe}
          onChange={(e) => setFormState({ ...formState, hanziPipe: e.target.value })}
          placeholder="Khối chữ (VD: 我|爱|学|中文)"
          className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
          required
        />
        <input
          type="text"
          value={formState.pinyinPipe}
          onChange={(e) => setFormState({ ...formState, pinyinPipe: e.target.value })}
          placeholder="Pinyin (VD: wǒ|ài|xué|zhōngwén)"
          className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
        />
        <input
          type="text"
          value={formState.meaning}
          onChange={(e) => setFormState({ ...formState, meaning: e.target.value })}
          placeholder="Nghĩa tiếng Việt"
          className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
          required
        />
        <div className="flex gap-2">
          <input
            type="text"
            value={formState.emoji}
            onChange={(e) => setFormState({ ...formState, emoji: e.target.value })}
            placeholder="Emoji"
            className="w-14 px-2 py-2 rounded-xl border border-slate-200 text-center text-sm"
          />
          <input
            type="text"
            value={formState.category}
            onChange={(e) => setFormState({ ...formState, category: e.target.value })}
            placeholder="Bài / Chủ đề"
            className="flex-1 min-w-0 px-2.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Thêm câu
        </button>
      </form>

      {/* Bộ lọc theo Bài / Chủ đề + Ô tìm kiếm câu */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
            <Filter className="w-3.5 h-3.5 text-indigo-500" /> Bài / Chủ đề:
          </span>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-medium text-slate-700 outline-none focus:border-indigo-400"
          >
            {categoryOptions.map((cat) => {
              const count =
                cat === 'Tất cả' ? normalizedSentences.length : categoryCounts.get(cat) || 0;
              return (
                <option key={cat} value={cat}>
                  {cat} ({count})
                </option>
              );
            })}
          </select>

          <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-1 rounded-full">
            {isFiltered
              ? `Hiển thị ${filteredSentences.length} / ${normalizedSentences.length} câu`
              : `Tổng cộng ${normalizedSentences.length} câu`}
          </span>
        </div>

        <div className="relative flex-1 sm:max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Tìm theo chữ Hán, Pinyin, nghĩa hoặc bài..."
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm outline-none focus:border-indigo-400"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Danh sách các câu */}
      <div className="space-y-3 max-h-112 overflow-y-auto pr-1">
        {filteredSentences.length === 0 ? (
          <div className="bg-white rounded-2xl p-6 text-center text-xs sm:text-sm text-slate-500 border border-slate-100 space-y-2">
            <div>Không tìm thấy câu phù hợp với bộ lọc hiện tại.</div>
            {isFiltered && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('Tất cả');
                  setSearchText('');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold cursor-pointer"
              >
                Xóa bộ lọc hiện tại
              </button>
            )}
          </div>
        ) : (
          filteredSentences.map((item, index) => {
            const isEditing = editingId === item.id;
            const isConfirming = confirmDeleteId === item.id;
            const fullSentence = (item.tokens || []).map((t) => t.hanzi).join('');

            if (isEditing) {
              return (
                <form
                  key={item.id}
                  onSubmit={(e) => handleSaveEdit(e, item)}
                  className="bg-white rounded-2xl p-4 border-2 border-indigo-300 shadow-2xs space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Khối chữ Hán (cách nhau bởi |)
                      </label>
                      <input
                        type="text"
                        value={editState.hanziPipe}
                        onChange={(e) => setEditState({ ...editState, hanziPipe: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-xl border border-indigo-200 text-sm font-bold"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Khối Pinyin (cách nhau bởi |)
                      </label>
                      <input
                        type="text"
                        value={editState.pinyinPipe}
                        onChange={(e) => setEditState({ ...editState, pinyinPipe: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-xl border border-indigo-200 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
                    <input
                      type="text"
                      value={editState.meaning}
                      onChange={(e) => setEditState({ ...editState, meaning: e.target.value })}
                      placeholder="Nghĩa tiếng Việt"
                      className="sm:col-span-3 px-3 py-1.5 rounded-xl border border-indigo-200 text-sm"
                      required
                    />
                    <input
                      type="text"
                      value={editState.emoji}
                      onChange={(e) => setEditState({ ...editState, emoji: e.target.value })}
                      placeholder="Emoji"
                      className="px-2.5 py-1.5 rounded-xl border border-indigo-200 text-center text-sm"
                    />
                    <input
                      type="text"
                      value={editState.category}
                      onChange={(e) => setEditState({ ...editState, category: e.target.value })}
                      placeholder="Bài / Chủ đề"
                      className="sm:col-span-2 px-3 py-1.5 rounded-xl border border-indigo-200 text-sm"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Hủy
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Lưu thay đổi
                    </button>
                  </div>
                </form>
              );
            }

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-2xs flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <span className="text-xs font-bold text-slate-400 pt-1">#{index + 1}</span>
                  <span className="text-2xl leading-none pt-0.5">{item.emoji || '💬'}</span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base sm:text-lg font-extrabold text-indigo-950">
                        {fullSentence}
                      </span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                        {item.category}
                      </span>
                    </div>
                    <div className="text-xs sm:text-sm font-medium text-slate-700">
                      {item.meaning}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {(item.tokens || []).map((tok, idx) => (
                        <span
                          key={idx}
                          className="text-[11px] px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600"
                        >
                          {tok.hanzi}
                          {tok.pinyin ? ` (${tok.pinyin})` : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => speakChinese(fullSentence, 0.85)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-semibold cursor-pointer"
                    title="Nghe câu"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Nghe
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-semibold cursor-pointer"
                    title="Sửa câu"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    onMouseLeave={() => isConfirming && setConfirmDeleteId(null)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      isConfirming
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                    }`}
                    title={isConfirming ? 'Bấm lần nữa để xóa' : 'Xóa câu'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isConfirming ? 'Xác nhận' : 'Xóa'}</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}