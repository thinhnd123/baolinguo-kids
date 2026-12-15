import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Volume2,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Upload,
  Download,
  FileSpreadsheet,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { speakChinese, playSfx } from '../utils/soundEffects';
import { normalizePinyin } from '../utils/gameHelpers';
import {
  toReadableText,
  buildPinyinLookup,
  autoDetectHanziPinyin,
} from '../utils/pinyinLookup';

const CATEGORY_OPTIONS = ['Hoa quả', 'Động vật', 'Thiên nhiên', 'Đồ vật', 'Đồ ăn'];
const ITEMS_PER_PAGE = 16;

function pickField(row, keys = []) {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null && String(row[key]).trim() !== '') {
      return String(row[key]).trim();
    }
  }
  const lowerMap = Object.keys(row).reduce((acc, k) => {
    acc[k.trim().toLowerCase()] = row[k];
    return acc;
  }, {});
  for (const key of keys) {
    const val = lowerMap[key.toLowerCase()];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function sanitizeExplicitPinyin(rawPinyin) {
  const cleaned = toReadableText(rawPinyin);
  if (!cleaned || cleaned.toLowerCase() === 'pinyin') return '';
  return cleaned;
}

export default function VocabManagerTab({
  vocabList = [],
  onAddVocab,
  onEditVocab,
  onDeleteVocab,
}) {
  const fileInputRef = useRef(null);

  const [newWord, setNewWord] = useState({
    hanzi: '',
    pinyin: '',
    meaning: '',
    emoji: '🌟',
    category: 'Hoa quả',
  });

  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({
    hanzi: '',
    pinyin: '',
    meaning: '',
    emoji: '🌟',
    category: 'Hoa quả',
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [excelNotice, setExcelNotice] = useState(null);

  // Tìm kiếm, lọc chủ đề & phân trang
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('Tất cả');
  const [currentPage, setCurrentPage] = useState(1);

  const pinyinLookup = useMemo(
    () => buildPinyinLookup({ allVocab: vocabList }),
    [vocabList]
  );

  const resolveItemPinyin = (hanzi, explicitPinyin) => {
    const cleanHanzi = toReadableText(hanzi);
    const cleanPinyin = sanitizeExplicitPinyin(explicitPinyin);
    return cleanPinyin || autoDetectHanziPinyin(cleanHanzi, pinyinLookup);
  };

  const allCategories = useMemo(() => {
    const unique = Array.from(new Set(vocabList.map((v) => v.category)));
    return ['Tất cả', ...unique];
  }, [vocabList]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qPlain = normalizePinyin(searchQuery);

    return vocabList.filter((item) => {
      if (filterCategory !== 'Tất cả' && item.category !== filterCategory) {
        return false;
      }
      if (!q) return true;

      const resolvedPinyin =
        sanitizeExplicitPinyin(item.pinyin) ||
        autoDetectHanziPinyin(toReadableText(item.hanzi), pinyinLookup);
      const matchHanzi = toReadableText(item.hanzi).toLowerCase().includes(q);
      const matchPinyin =
        resolvedPinyin.toLowerCase().includes(q) ||
        normalizePinyin(resolvedPinyin).includes(qPlain);
      const matchMeaning = toReadableText(item.meaning).toLowerCase().includes(q);

      return matchHanzi || matchPinyin || matchMeaning;
    });
  }, [vocabList, searchQuery, filterCategory, pinyinLookup]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / ITEMS_PER_PAGE));

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filterCategory]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedList = useMemo(() => {
    const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredList.slice(startIdx, startIdx + ITEMS_PER_PAGE);
  }, [filteredList, currentPage]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const hanzi = toReadableText(newWord.hanzi);
    const meaning = toReadableText(newWord.meaning);
    if (!hanzi || !meaning) return;

    const resolvedPinyin = resolveItemPinyin(hanzi, newWord.pinyin);
    const item = {
      id: Date.now(),
      hanzi,
      pinyin: resolvedPinyin,
      pinyinPlain: normalizePinyin(resolvedPinyin || hanzi),
      meaning,
      emoji: newWord.emoji || '🌟',
      category: newWord.category || 'Khác',
    };
    onAddVocab(item);
    setNewWord({ hanzi: '', pinyin: '', meaning: '', emoji: '🌟', category: 'Hoa quả' });
    setCurrentPage(1);
    playSfx('correct');
  };

  const startEditing = (item) => {
    setEditingId(item.id);
    setConfirmDeleteId(null);
    setEditDraft({
      hanzi: item.hanzi,
      pinyin: resolveItemPinyin(item.hanzi, item.pinyin),
      meaning: item.meaning,
      emoji: item.emoji,
      category: item.category,
    });
  };

  const cancelEditing = () => {
    setEditingId(null);
  };

  const handleSaveEdit = (e, originalItem) => {
    e.preventDefault();
    const hanzi = toReadableText(editDraft.hanzi);
    const meaning = toReadableText(editDraft.meaning);
    if (!hanzi || !meaning) return;

    const resolvedPinyin = resolveItemPinyin(hanzi, editDraft.pinyin);
    const updated = {
      ...originalItem,
      hanzi,
      pinyin: resolvedPinyin,
      pinyinPlain: normalizePinyin(resolvedPinyin || hanzi),
      meaning,
      emoji: editDraft.emoji.trim() || '🌟',
      category: editDraft.category || 'Khác',
    };
    onEditVocab(updated);
    setEditingId(null);
    playSfx('correct');
  };

  const handleDeleteClick = (id) => {
    if (confirmDeleteId === id) {
      onDeleteVocab(id);
      setConfirmDeleteId(null);
      if (editingId === id) setEditingId(null);
      playSfx('wrong');
    } else {
      setConfirmDeleteId(id);
    }
  };

  const handleDownloadVocabTemplate = () => {
    const sampleRows = [
      {
        'Chữ Hán': '牛奶',
        Pinyin: 'niúnǎi',
        Nghĩa: 'Sữa tươi',
        Emoji: '🥛',
        'Chủ đề': 'Đồ ăn',
      },
      {
        'Chữ Hán': '西瓜',
        Pinyin: 'xīguā',
        Nghĩa: 'Quả dưa hấu',
        Emoji: '🍉',
        'Chủ đề': 'Hoa quả',
      },
      {
        'Chữ Hán': '小鸟',
        Pinyin: 'xiǎo niǎo',
        Nghĩa: 'Con chim nhỏ',
        Emoji: '🐦',
        'Chủ đề': 'Động vật',
      },
    ];

    const guideRows = [
      {
        'Tên cột': 'Chữ Hán',
        'Bắt buộc': 'Có',
        'Hướng dẫn': 'Nhập từ tiếng Trung cần học. Nếu đã tồn tại trong kho, hệ thống sẽ cập nhật đè thông tin mới.',
      },
      {
        'Tên cột': 'Pinyin',
        'Bắt buộc': 'Không',
        'Hướng dẫn': 'Nhập phiên âm Pinyin có thanh điệu (VD: niúnǎi). Nếu để trống, ứng dụng tự động nhận diện Pinyin từ Chữ Hán.',
      },
      {
        'Tên cột': 'Nghĩa',
        'Bắt buộc': 'Có',
        'Hướng dẫn': 'Nhập nghĩa tiếng Việt ngắn gọn cho trẻ dễ hiểu.',
      },
      {
        'Tên cột': 'Emoji',
        'Bắt buộc': 'Không',
        'Hướng dẫn': 'Nhập 1 biểu tượng emoji minh họa (VD: 🥛). Nếu để trống sẽ tự dùng 🌟.',
      },
      {
        'Tên cột': 'Chủ đề',
        'Bắt buộc': 'Không',
        'Hướng dẫn': 'Dùng để lọc từ theo bài/chủ đề khi chơi (VD: Hoa quả, Động vật, Bài 1). Mặc định: Khác.',
      },
    ];

    const workbook = XLSX.utils.book_new();
    const wsVocab = XLSX.utils.json_to_sheet(sampleRows);
    const wsGuide = XLSX.utils.json_to_sheet(guideRows);
    XLSX.utils.book_append_sheet(workbook, wsVocab, 'Vocabularies');
    XLSX.utils.book_append_sheet(workbook, wsGuide, 'HuongDan');

    XLSX.writeFile(workbook, 'baolinguo-mau-tu-vung.xlsx');
    playSfx('correct');
    setExcelNotice({
      type: 'success',
      text: 'Đã tải file mẫu "baolinguo-mau-tu-vung.xlsx" (gồm sheet Vocabularies và HuongDan).',
    });
  };

  const handleExportExcel = () => {
    if (!vocabList.length) return;
    const rows = vocabList.map((item, idx) => ({
      STT: idx + 1,
      'Chữ Hán': item.hanzi,
      Pinyin: resolveItemPinyin(item.hanzi, item.pinyin),
      Nghĩa: item.meaning,
      Emoji: item.emoji,
      'Chủ đề': item.category,
    }));
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Vocabularies');

    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `baolinguo-vocab-${dateStamp}.xlsx`);
    playSfx('correct');
    setExcelNotice({
      type: 'success',
      text: `Đã xuất ${vocabList.length} từ vựng ra file Excel.`,
    });
  };

  const handleImportExcel = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      // Ưu tiên sheet Vocabularies nếu có, nếu không lấy sheet đầu tiên
      const targetSheetName = workbook.SheetNames.includes('Vocabularies')
        ? 'Vocabularies'
        : workbook.SheetNames[0];
      const worksheet = workbook.Sheets[targetSheetName];
      const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

      const existingByHanzi = new Map(
        vocabList.map((v) => [toReadableText(v.hanzi), v])
      );

      let addedCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;

      rawRows.forEach((row, index) => {
        const hanzi = toReadableText(
          pickField(row, ['Chữ Hán', 'Chu Han', 'hanzi', 'Hanzi', '汉字'])
        );
        const meaning = toReadableText(
          pickField(row, ['Nghĩa', 'Nghia', 'meaning', 'Meaning', 'vietnamese'])
        );
        const rawPinyin = sanitizeExplicitPinyin(
          pickField(row, ['Pinyin', 'pinyin'])
        );
        const emoji = pickField(row, ['Emoji', 'emoji']);
        const category = pickField(row, ['Chủ đề', 'Chu de', 'category', 'Category']);

        if (!hanzi || !meaning) {
          skippedCount += 1;
          return;
        }

        const existingItem = existingByHanzi.get(hanzi);
        if (existingItem) {
          const nextPinyin =
            rawPinyin ||
            sanitizeExplicitPinyin(existingItem.pinyin) ||
            autoDetectHanziPinyin(hanzi, pinyinLookup);
          const updatedItem = {
            ...existingItem,
            hanzi,
            pinyin: nextPinyin,
            pinyinPlain: normalizePinyin(nextPinyin || hanzi),
            meaning,
            emoji: emoji || existingItem.emoji || '🌟',
            category: category || existingItem.category || 'Khác',
          };
          onEditVocab(updatedItem);
          existingByHanzi.set(hanzi, updatedItem);
          updatedCount += 1;
        } else {
          const resolvedPinyin =
            rawPinyin || autoDetectHanziPinyin(hanzi, pinyinLookup);
          const newItem = {
            id: Date.now() + index + Math.floor(Math.random() * 1000),
            hanzi,
            pinyin: resolvedPinyin,
            pinyinPlain: normalizePinyin(resolvedPinyin || hanzi),
            meaning,
            emoji: emoji || '🌟',
            category: category || 'Khác',
          };
          onAddVocab(newItem);
          existingByHanzi.set(hanzi, newItem);
          addedCount += 1;
        }
      });

      if (addedCount > 0 || updatedCount > 0) {
        playSfx('correct');
        const parts = [];
        if (addedCount > 0) parts.push(`thêm mới ${addedCount} từ`);
        if (updatedCount > 0) parts.push(`cập nhật ${updatedCount} từ`);
        if (skippedCount > 0) parts.push(`bỏ qua ${skippedCount} dòng trống`);

        setExcelNotice({
          type: 'success',
          text: `Đã xử lý file "${file.name}": ${parts.join(', ')}.`,
        });
        setCurrentPage(1);
      } else {
        playSfx('wrong');
        setExcelNotice({
          type: 'warning',
          text: `Không tìm thấy dòng hợp lệ nào trong "${file.name}". Kiểm tra lại cột Chữ Hán và Nghĩa.`,
        });
      }
    } catch {
      playSfx('wrong');
      setExcelNotice({
        type: 'warning',
        text: 'Không thể đọc file Excel. Hãy đảm bảo file có định dạng .xlsx hoặc .xls hợp lệ.',
      });
    }
  };

  return (
    <section className="space-y-6">
      {/* Thanh Nhập / Xuất / Tải mẫu Excel */}
      <div className="bg-white rounded-2xl p-4 border border-indigo-100 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs sm:text-sm text-slate-600">
          <strong>Excel (.xlsx):</strong> hỗ trợ cột{' '}
          <code className="px-1.5 py-0.5 rounded bg-slate-100 text-indigo-700">Chữ Hán</code>,{' '}
          <code className="px-1.5 py-0.5 rounded bg-slate-100 text-indigo-700">Pinyin</code> (tự nhận diện nếu trống),{' '}
          <code className="px-1.5 py-0.5 rounded bg-slate-100 text-indigo-700">Nghĩa</code>,{' '}
          <code className="px-1.5 py-0.5 rounded bg-slate-100 text-indigo-700">Emoji</code>,{' '}
          <code className="px-1.5 py-0.5 rounded bg-slate-100 text-indigo-700">Chủ đề</code>.
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleImportExcel}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleDownloadVocabTemplate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-semibold transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Tải mẫu Excel</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs sm:text-sm font-semibold transition cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Nhập Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs sm:text-sm font-semibold transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Xuất Excel</span>
          </button>
        </div>
      </div>

      {excelNotice && (
        <div
          className={`px-4 py-3 rounded-2xl text-xs sm:text-sm font-medium border flex items-center justify-between gap-2 ${
            excelNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          <span>{excelNotice.text}</span>
          <button
            type="button"
            onClick={() => setExcelNotice(null)}
            className="text-xs underline cursor-pointer shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Form thêm từng từ thủ công */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl p-5 shadow-sm border border-indigo-100 grid grid-cols-1 sm:grid-cols-6 gap-3"
      >
        <input
          type="text"
          placeholder="Chữ Hán (VD: 牛奶)"
          value={newWord.hanzi}
          onChange={(e) => setNewWord({ ...newWord, hanzi: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          required
        />
        <input
          type="text"
          placeholder="Pinyin (tự tạo nếu trống)"
          value={newWord.pinyin}
          onChange={(e) => setNewWord({ ...newWord, pinyin: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
        />
        <input
          type="text"
          placeholder="Nghĩa (VD: Sữa tươi)"
          value={newWord.meaning}
          onChange={(e) => setNewWord({ ...newWord, meaning: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          required
        />
        <input
          type="text"
          placeholder="Emoji (🥛)"
          value={newWord.emoji}
          onChange={(e) => setNewWord({ ...newWord, emoji: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
        />
        <select
          value={newWord.category}
          onChange={(e) => setNewWord({ ...newWord, category: e.target.value })}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
        >
          {CATEGORY_OPTIONS.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl px-4 py-2.5 text-sm transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm từ</span>
        </button>
      </form>

      {/* Thanh Tìm kiếm & Lọc chủ đề trong Kho từ */}
      <div className="bg-white rounded-2xl p-3.5 border border-indigo-100 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-60">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo Chữ Hán, Pinyin (có/không dấu) hoặc Nghĩa..."
            className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 text-sm focus:border-indigo-400 outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              title="Xóa tìm kiếm"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-medium bg-slate-50"
          >
            {allCategories.map((cat) => (
              <option key={cat} value={cat}>
                Chủ đề: {cat}
              </option>
            ))}
          </select>

          <span className="text-xs font-semibold text-slate-500 px-2">
            Hiển thị {filteredList.length} / {vocabList.length} từ
          </span>
        </div>
      </div>

      {/* Danh sách thẻ từ vựng (Phân trang) */}
      {paginatedList.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 border border-slate-100 text-center text-sm text-slate-500">
          Không tìm thấy từ vựng nào khớp với điều kiện tìm kiếm.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          {paginatedList.map((item) => {
            const isEditing = editingId === item.id;
            const isConfirmingDelete = confirmDeleteId === item.id;
            const displayPinyin = resolveItemPinyin(item.hanzi, item.pinyin);

            if (isEditing) {
              return (
                <form
                  key={item.id}
                  onSubmit={(e) => handleSaveEdit(e, item)}
                  className="bg-indigo-50/70 rounded-2xl p-4 border-2 border-indigo-300 shadow-sm flex flex-col gap-2"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={editDraft.emoji}
                      onChange={(e) => setEditDraft({ ...editDraft, emoji: e.target.value })}
                      className="w-16 px-2.5 py-1.5 rounded-xl border border-indigo-200 bg-white text-center text-base"
                      aria-label="Emoji"
                    />
                    <input
                      type="text"
                      value={editDraft.hanzi}
                      onChange={(e) => setEditDraft({ ...editDraft, hanzi: e.target.value })}
                      placeholder="Chữ Hán"
                      className="flex-1 px-3 py-1.5 rounded-xl border border-indigo-200 bg-white text-sm font-bold"
                      required
                    />
                  </div>

                  <input
                    type="text"
                    value={editDraft.pinyin}
                    onChange={(e) => setEditDraft({ ...editDraft, pinyin: e.target.value })}
                    placeholder="Pinyin (tự tạo nếu trống)"
                    className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-white text-sm"
                  />

                  <input
                    type="text"
                    value={editDraft.meaning}
                    onChange={(e) => setEditDraft({ ...editDraft, meaning: e.target.value })}
                    placeholder="Nghĩa"
                    className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-white text-sm"
                    required
                  />

                  <select
                    value={editDraft.category}
                    onChange={(e) => setEditDraft({ ...editDraft, category: e.target.value })}
                    className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-white text-xs font-medium"
                  >
                    {CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    {!CATEGORY_OPTIONS.includes(editDraft.category) && (
                      <option value={editDraft.category}>{editDraft.category}</option>
                    )}
                  </select>

                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={cancelEditing}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-600 text-xs font-semibold border border-slate-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Hủy
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Lưu
                    </button>
                  </div>
                </form>
              );
            }

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex flex-col items-center text-center gap-2"
              >
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {item.category}
                </span>
                <span className="text-4xl">{item.emoji}</span>
                <div className="text-2xl font-bold text-indigo-900">{item.hanzi}</div>
                {displayPinyin && (
                  <div className="text-sm font-medium text-sky-600">{displayPinyin}</div>
                )}
                <div className="text-sm text-slate-600">{item.meaning}</div>

                <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => speakChinese(item.hanzi)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Nghe
                  </button>

                  <button
                    type="button"
                    onClick={() => startEditing(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-amber-50 text-amber-700 hover:bg-amber-100 text-xs font-semibold cursor-pointer"
                    title="Sửa từ vựng"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Sửa
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteClick(item.id)}
                    onMouseLeave={() => isConfirmingDelete && setConfirmDeleteId(null)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      isConfirmingDelete
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                    }`}
                    title={isConfirmingDelete ? 'Bấm lần nữa để xóa hẳn' : 'Xóa từ vựng'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isConfirmingDelete ? 'Xác nhận' : 'Xóa'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Điều hướng phân trang */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> Trước
          </button>

          <div className="px-4 py-2 rounded-xl bg-indigo-50 text-indigo-800 text-xs sm:text-sm font-bold">
            Trang {currentPage} / {totalPages}
          </div>

          <button
            type="button"
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            Sau <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </section>
  );
}