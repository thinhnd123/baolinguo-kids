import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Volume2,
  RotateCcw,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Lightbulb,
  Upload,
  Download,
  FileSpreadsheet,
  ListChecks,
} from 'lucide-react';
import { speakChinese, playSfx } from '../utils/soundEffects';
import { shuffleArray, fireCelebration } from '../utils/gameHelpers';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import SentenceManagerDrawer from './SentenceManagerDrawer';
import GameSummaryModal from './GameSummaryModal';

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

function parseTokensFromExcel(rawSentence, rawPinyin) {
  const hanziParts = rawSentence.includes('|')
    ? rawSentence.split('|').map((s) => s.trim()).filter(Boolean)
    : Array.from(rawSentence.replace(/\s+/g, ''));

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

function buildSentenceQueue(pool = [], limit = 8, allowRepeat = true) {
  if (!pool.length) return [];
  const safeLimit = Math.max(1, Number(limit) || 8);
  const shuffled = shuffleArray(pool);

  if (!allowRepeat) {
    return shuffled.slice(0, Math.min(safeLimit, shuffled.length));
  }

  const queue = [];
  while (queue.length < safeLimit) {
    const chunk = shuffleArray(pool);
    for (const item of chunk) {
      queue.push(item);
      if (queue.length >= safeLimit) break;
    }
  }
  return queue;
}

export default function SentenceBuilderGame({
  sentenceList = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.sentence,
  allowRepeatIfShort = DEFAULT_GAME_CONFIG.allowRepeatIfShort,
  onImportSentences,
  onAddSentence,
  onEditSentence,
  onDeleteSentence,
  onResetSentences,
  onAddScore,
  onChooseOtherMode,
}) {
  const [showManager, setShowManager] = useState(false);
  const fileInputRef = useRef(null);
  const prevSentenceListRef = useRef(sentenceList);

  const [selectedSentenceCat, setSelectedSentenceCat] = useState('Tất cả');
  const [sessionKey, setSessionKey] = useState(0);
  const [sentenceIdx, setSentenceIdx] = useState(0);
  const [bankTiles, setBankTiles] = useState([]);
  const [selectedTiles, setSelectedTiles] = useState([]);
  const [showPinyin, setShowPinyin] = useState(true);
  const [status, setStatus] = useState(null); // 'correct' | 'wrong' | null
  const [showHint, setShowHint] = useState(false);
  const [excelNotice, setExcelNotice] = useState(null);
  const [isFinished, setIsFinished] = useState(false);
  const [sessionScore, setSessionScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);

  const sentenceCategories = useMemo(() => {
    const unique = Array.from(new Set(sentenceList.map((s) => s.category || 'Chung')));
    return ['Tất cả', ...unique];
  }, [sentenceList]);

  useEffect(() => {
    if (prevSentenceListRef.current === sentenceList) return;
    prevSentenceListRef.current = sentenceList;

    setSelectedSentenceCat('Tất cả');
    setSentenceIdx(0);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
    setStatus(null);
    setShowHint(false);
    setSessionKey((k) => k + 1);
  }, [sentenceList]);

  useEffect(() => {
    if (!sentenceCategories.includes(selectedSentenceCat)) {
      setSelectedSentenceCat('Tất cả');
    }
  }, [sentenceCategories, selectedSentenceCat]);

  const activeSentences = useMemo(() => {
    if (selectedSentenceCat === 'Tất cả') return sentenceList;
    return sentenceList.filter((s) => (s.category || 'Chung') === selectedSentenceCat);
  }, [sentenceList, selectedSentenceCat]);

  const sessionSentences = useMemo(
    () => buildSentenceQueue(activeSentences, questionLimit, allowRepeatIfShort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeSentences, questionLimit, allowRepeatIfShort, sessionKey]
  );

  const currentSentence = sessionSentences[sentenceIdx] || null;

  const prepareSentence = (sentence) => {
    if (!sentence || !Array.isArray(sentence.tokens) || !sentence.tokens.length) return;
    const indexedTokens = sentence.tokens.map((tok, idx) => ({
      uid: `${sentence.id}-${sessionKey}-${sentenceIdx}-${idx}`,
      orderIndex: idx,
      hanzi: tok.hanzi,
      pinyin: tok.pinyin || '',
    }));
    setBankTiles(shuffleArray(indexedTokens));
    setSelectedTiles([]);
    setStatus(null);
    setShowHint(false);
  };

  const startNewSession = () => {
    setSentenceIdx(0);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
    setStatus(null);
    setShowHint(false);
    setSessionKey((k) => k + 1);
  };

  useEffect(() => {
    setSentenceIdx(0);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
    if (sessionSentences.length) {
      prepareSentence(sessionSentences[0]);
    } else {
      setBankTiles([]);
      setSelectedTiles([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionSentences]);

  const handleDownloadSentenceTemplate = () => {
    const sampleRows = [
      {
        'Câu tiếng Trung': '我|喜欢|喝|牛奶',
        Pinyin: 'wǒ|xǐhuan|hē|niúnǎi',
        Nghĩa: 'Tôi thích uống sữa tươi.',
        Emoji: '🥛',
        'Chủ đề': 'Bài 1 - Đồ ăn',
      },
      {
        'Câu tiếng Trung': '小猫|在|椅子|上面',
        Pinyin: 'xiǎo māo|zài|yǐzi|shàngmiàn',
        Nghĩa: 'Con mèo ở trên chiếc ghế.',
        Emoji: '🐱',
        'Chủ đề': 'Bài 2 - Nâng cao',
      },
    ];

    const guideRows = [
      {
        'Tên cột': 'Câu tiếng Trung',
        'Bắt buộc': 'Có',
        'Hướng dẫn':
          'Dùng dấu gạch đứng "|" để tách từng khối từ cho bé ghép (VD: 我|喜欢|喝|牛奶). Nếu không dùng "|", hệ thống tách từng chữ.',
      },
      {
        'Tên cột': 'Pinyin',
        'Bắt buộc': 'Khuyên dùng',
        'Hướng dẫn':
          'Dùng dấu "|" tương ứng từng khối từ (VD: wǒ|xǐhuan|hē|niúnǎi). Có thể để trống.',
      },
      {
        'Tên cột': 'Nghĩa',
        'Bắt buộc': 'Có',
        'Hướng dẫn': 'Nhập nghĩa tiếng Việt của cả câu để hiển thị làm gợi ý đề bài.',
      },
      {
        'Tên cột': 'Emoji',
        'Bắt buộc': 'Không',
        'Hướng dẫn': 'Biểu tượng minh họa cho câu (mặc định: 💬).',
      },
      {
        'Tên cột': 'Chủ đề / Bài',
        'Bắt buộc': 'Không',
        'Hướng dẫn':
          'Tên bài học hoặc chủ đề (VD: Bài 1, Chủ đề...). Hỗ trợ các tên cột: Chủ đề, Bài, Bài học.',
      },
    ];

    const workbook = XLSX.utils.book_new();
    const wsSentences = XLSX.utils.json_to_sheet(sampleRows);
    const wsGuide = XLSX.utils.json_to_sheet(guideRows);
    XLSX.utils.book_append_sheet(workbook, wsSentences, 'Sentences');
    XLSX.utils.book_append_sheet(workbook, wsGuide, 'HuongDan');

    XLSX.writeFile(workbook, 'baolinguo-mau-cau.xlsx');
    playSfx('correct');
    setExcelNotice({
      type: 'success',
      text: 'Đã tải file mẫu "baolinguo-mau-cau.xlsx" (gồm sheet Sentences và HuongDan).',
    });
  };

  const handleExportSentencesExcel = () => {
    if (!sentenceList.length) return;
    const rows = sentenceList.map((item, idx) => ({
      STT: idx + 1,
      'Câu tiếng Trung': (item.tokens || []).map((t) => t.hanzi).join('|'),
      Pinyin: (item.tokens || []).map((t) => t.pinyin || '').join('|'),
      Nghĩa: item.meaning,
      Emoji: item.emoji || '💬',
      'Chủ đề': item.category || 'Chung',
    }));
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Sentences');

    const dateStamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `baolinguo-sentences-${dateStamp}.xlsx`);
    playSfx('correct');
    setExcelNotice({
      type: 'success',
      text: `Đã xuất ${sentenceList.length} câu ra file Excel.`,
    });
  };

  const handleImportSentencesExcel = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const targetSheetName = workbook.SheetNames.includes('Sentences')
        ? 'Sentences'
        : workbook.SheetNames[0];
      const worksheet = workbook.Sheets[targetSheetName];
      const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

      const parsedSentences = [];
      rawRows.forEach((row, idx) => {
        const rawSentence = pickField(row, [
          'Câu tiếng Trung',
          'Cau tieng Trung',
          'sentence',
          'Sentence',
          'hanzi',
          'Hanzi',
        ]);
        const meaning = pickField(row, ['Nghĩa', 'Nghia', 'meaning', 'Meaning']);
        const rawPinyin = pickField(row, ['Pinyin', 'pinyin']);
        const emoji = pickField(row, ['Emoji', 'emoji']) || '💬';
        const category =
          pickField(row, [
            'Chủ đề',
            'Chu de',
            'Chủ đề / Bài',
            'Chu de / Bai',
            'Bài',
            'Bai',
            'Bài học',
            'Bai hoc',
            'category',
            'Category',
          ]) || 'Chung';

        if (!rawSentence || !meaning) return;
        const tokens = parseTokensFromExcel(rawSentence, rawPinyin);
        if (tokens.length < 2) return;

        parsedSentences.push({
          id: `excel-sent-${Date.now()}-${idx}`,
          meaning,
          emoji,
          category,
          tokens,
        });
      });

      if (parsedSentences.length > 0) {
        onImportSentences(parsedSentences);
        setSelectedSentenceCat('Tất cả');
        setSentenceIdx(0);
        setIsFinished(false);
        setSessionKey((k) => k + 1);
        playSfx('correct');
        setExcelNotice({
          type: 'success',
          text: `Đã nhập ${parsedSentences.length} câu từ "${file.name}" và làm mới bộ lọc bài/chủ đề.`,
        });
      } else {
        playSfx('wrong');
        setExcelNotice({
          type: 'warning',
          text: `Không tìm thấy câu hợp lệ trong "${file.name}". Cần có cột "Câu tiếng Trung" và "Nghĩa" (tối thiểu 2 từ/chữ).`,
        });
      }
    } catch {
      playSfx('wrong');
      setExcelNotice({
        type: 'warning',
        text: 'Không thể đọc file Excel câu. Hãy kiểm tra định dạng .xlsx hoặc .xls.',
      });
    }
  };

  if (isFinished) {
    return (
      <GameSummaryModal
        title="Hoàn thành Sắp Xếp Câu!"
        scoreEarned={sessionScore}
        correctCount={correctCount}
        totalQuestions={sessionSentences.length}
        onRestart={startNewSession}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  if (!currentSentence) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-indigo-100 text-center space-y-4 max-w-2xl mx-auto">
        <div className="text-base font-bold text-slate-700">Chưa có câu nào trong danh sách.</div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          onChange={handleImportSentencesExcel}
          className="hidden"
        />
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSentenceTemplate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-sm font-semibold cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" /> Tải mẫu câu
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold cursor-pointer"
          >
            <Upload className="w-4 h-4" /> Nhập Excel câu
          </button>
        </div>
      </div>
    );
  }

  const fullChineseText = currentSentence.tokens.map((t) => t.hanzi).join('');

  const handlePickFromBank = (tile) => {
    if (status === 'correct') return;
    speakChinese(tile.hanzi, 0.95);
    setBankTiles((prev) => prev.filter((item) => item.uid !== tile.uid));
    setSelectedTiles((prev) => [...prev, tile]);
    setStatus(null);
  };

  const handleReturnToBank = (tile) => {
    if (status === 'correct') return;
    setSelectedTiles((prev) => prev.filter((item) => item.uid !== tile.uid));
    setBankTiles((prev) => [...prev, tile]);
    setStatus(null);
  };

  const handleCheckSentence = () => {
    if (selectedTiles.length !== currentSentence.tokens.length || status === 'correct') return;
    const userBuilt = selectedTiles.map((t) => t.hanzi).join('');

    if (userBuilt === fullChineseText) {
      playSfx('correct');
      fireCelebration();
      setStatus('correct');
      setSessionScore((s) => s + 20);
      setCorrectCount((c) => c + 1);
      onAddScore(20);
      speakChinese(fullChineseText, 0.85);
    } else {
      playSfx('wrong');
      setStatus('wrong');
    }
  };

  const handleNextSentence = () => {
    const nextIdx = sentenceIdx + 1;
    if (nextIdx >= sessionSentences.length) {
      setIsFinished(true);
      return;
    }
    setSentenceIdx(nextIdx);
    prepareSentence(sessionSentences[nextIdx]);
  };

  const progressPercent = Math.round(
    ((sentenceIdx + (status === 'correct' ? 1 : 0)) / sessionSentences.length) * 100
  );

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm max-w-3xl mx-auto space-y-6">
      {/* Thanh tiến độ số câu của lượt */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
          <span className="uppercase tracking-wider text-indigo-500">
            Câu {sentenceIdx + 1} / {sessionSentences.length}
          </span>
          <button
            type="button"
            onClick={startNewSession}
            className="inline-flex items-center gap-1 text-slate-500 hover:text-indigo-600 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Làm lại lượt
          </button>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-indigo-600 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Thanh Nhập/Xuất/Tải mẫu Excel câu & chọn nhóm câu */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Bài / Chủ đề:</span>
          <select
            value={selectedSentenceCat}
            onChange={(e) => {
              setSelectedSentenceCat(e.target.value);
              setSentenceIdx(0);
              setIsFinished(false);
              setSessionKey((k) => k + 1);
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-medium bg-slate-50"
          >
            {sentenceCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-400">({activeSentences.length} câu)</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleImportSentencesExcel}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleDownloadSentenceTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold transition cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Tải mẫu câu
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-semibold transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Nhập Excel câu
          </button>
          <button
            type="button"
            onClick={handleExportSentencesExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Xuất Excel câu
          </button>

          <button
            type="button"
            onClick={() => setShowManager((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              showManager
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" />
            <span>{showManager ? 'Ẩn danh sách câu' : `Quản lý câu (${sentenceList.length})`}</span>
          </button>
        </div>
      </div>

      {excelNotice && (
        <div
          className={`px-4 py-2.5 rounded-2xl text-xs font-medium border flex items-center justify-between gap-2 ${
            excelNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          <span>{excelNotice.text}</span>
          <button
            type="button"
            onClick={() => setExcelNotice(null)}
            className="underline cursor-pointer shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {showManager && (
        <SentenceManagerDrawer
          sentenceList={sentenceList}
          onAddSentence={onAddSentence}
          onEditSentence={onEditSentence}
          onDeleteSentence={onDeleteSentence}
          onResetSentences={onResetSentences}
          onClose={() => setShowManager(false)}
        />
      )}

      {/* Thanh tiêu đề & công cụ hỗ trợ */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-indigo-500">
          Sắp xếp các từ thành câu tiếng Trung hoàn chỉnh
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHint((h) => !h)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition cursor-pointer"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>{showHint ? 'Ẩn gợi ý' : 'Gợi ý từ đầu'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPinyin((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {showPinyin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPinyin ? 'Ẩn Pinyin' : 'Hiện Pinyin'}</span>
          </button>
        </div>
      </div>

      {/* Đề bài tiếng Việt & loa phát âm mẫu */}
      <div className="rounded-2xl bg-linear-to-r from-indigo-50 via-sky-50 to-amber-50 border border-indigo-100 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="text-5xl">{currentSentence.emoji || '💬'}</span>
          <div>
            <div className="text-xs font-medium text-slate-500">
              Câu cần ghép ({currentSentence.category || 'Chung'}):
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-indigo-950">
              “{currentSentence.meaning}”
            </div>
            {showHint && (
              <div className="text-xs font-semibold text-amber-700 mt-1">
                Từ mở đầu là: <strong>{currentSentence.tokens[0].hanzi}</strong>
                {currentSentence.tokens[0].pinyin ? ` (${currentSentence.tokens[0].pinyin})` : ''}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => speakChinese(fullChineseText, 0.85)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs sm:text-sm font-semibold shadow-2xs cursor-pointer"
        >
          <Volume2 className="w-4 h-4" /> Nghe câu mẫu
        </button>
      </div>

      {/* Khung xếp đáp án */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Thứ tự câu bé đã chọn (bấm vào thẻ để bỏ chọn):</span>
          {selectedTiles.length > 0 && status !== 'correct' && (
            <button
              type="button"
              onClick={() => prepareSentence(currentSentence)}
              className="inline-flex items-center gap-1 text-indigo-600 hover:underline font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Xếp lại
            </button>
          )}
        </div>

        <div className="min-h-24 p-4 rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/40 flex flex-wrap items-center justify-center gap-3">
          {selectedTiles.length === 0 ? (
            <span className="text-sm text-slate-400">
              Bấm vào các thẻ từ bên dưới để xếp thành câu...
            </span>
          ) : (
            selectedTiles.map((tile) => (
              <button
                key={tile.uid}
                type="button"
                onClick={() => handleReturnToBank(tile)}
                className="px-4 py-2.5 rounded-2xl bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 transition flex flex-col items-center cursor-pointer"
              >
                <span className="text-2xl font-bold leading-tight">{tile.hanzi}</span>
                {showPinyin && tile.pinyin && (
                  <span className="text-[11px] text-indigo-100 mt-0.5">{tile.pinyin}</span>
                )}
              </button>
            ))
          )}
        </div>
      </div>

      {/* Kho thẻ từ bị xáo trộn */}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        {bankTiles.map((tile) => (
          <button
            key={tile.uid}
            type="button"
            onClick={() => handlePickFromBank(tile)}
            className="px-5 py-3 rounded-2xl bg-white border-2 border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 text-slate-800 shadow-2xs transition flex flex-col items-center cursor-pointer"
          >
            <span className="text-2xl font-extrabold text-indigo-950 leading-tight">
              {tile.hanzi}
            </span>
            {showPinyin && tile.pinyin && (
              <span className="text-xs font-medium text-sky-600 mt-0.5">{tile.pinyin}</span>
            )}
          </button>
        ))}
      </div>

      {/* Nút kiểm tra & Phản hồi */}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        {status !== 'correct' && (
          <button
            type="button"
            disabled={selectedTiles.length !== currentSentence.tokens.length}
            onClick={handleCheckSentence}
            className={`px-6 py-3 rounded-2xl font-semibold text-sm transition ${
              selectedTiles.length === currentSentence.tokens.length
                ? 'bg-emerald-500 hover:bg-emerald-600 text-white shadow cursor-pointer'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            Kiểm tra câu (+20 điểm)
          </button>
        )}

        <button
          type="button"
          onClick={handleNextSentence}
          className="inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition cursor-pointer"
        >
          <span>{sentenceIdx + 1 >= sessionSentences.length ? 'Xem tổng kết' : 'Câu tiếp theo'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {status === 'correct' && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>
              Chính xác! <strong>{fullChineseText}</strong> — {currentSentence.meaning}
            </span>
          </div>
          <button
            type="button"
            onClick={handleNextSentence}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-semibold cursor-pointer shrink-0"
          >
            {sentenceIdx + 1 >= sessionSentences.length ? 'Xem tổng kết' : 'Tiếp tục'}{' '}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {status === 'wrong' && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2 text-sm font-medium">
          <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>Thứ tự chưa khớp rồi, bé thử đổi vị trí các thẻ từ nhé!</span>
        </div>
      )}
    </div>
  );
}