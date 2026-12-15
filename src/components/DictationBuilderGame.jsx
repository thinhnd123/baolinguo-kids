import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  RotateCcw,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Lightbulb,
  Ear,
  Gauge,
} from 'lucide-react';
import { speakChinese, playSfx } from '../utils/soundEffects';
import { shuffleArray, fireCelebration } from '../utils/gameHelpers';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import {
  toReadableText,
  buildPinyinLookup,
  autoDetectHanziPinyin,
} from '../utils/pinyinLookup';
import GameSummaryModal from './GameSummaryModal';

function normalizeCategory(rawCat) {
  const val = toReadableText(rawCat);
  return val || 'Chung';
}

function resolveTokenPinyin(token, pinyinLookup) {
  const direct = toReadableText(token?.pinyin);
  if (direct) return direct;
  const hanzi = toReadableText(token?.hanzi ?? token?.text ?? token);
  return autoDetectHanziPinyin(hanzi, pinyinLookup);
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

export default function DictationBuilderGame({
  sentenceList = [],
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.sentence,
  allowRepeatIfShort = DEFAULT_GAME_CONFIG.allowRepeatIfShort,
  onAddScore,
  onChooseOtherMode,
}) {
  const [selectedSentenceCat, setSelectedSentenceCat] = useState('Tất cả');
  const [sessionKey, setSessionKey] = useState(0);
  const [sentenceIdx, setSentenceIdx] = useState(0);
  const [bankTiles, setBankTiles] = useState([]);
  const [selectedTiles, setSelectedTiles] = useState([]);
  const [showPinyin, setShowPinyin] = useState(false);
  const [showMeaningHint, setShowMeaningHint] = useState(false);
  const [status, setStatus] = useState(null); // 'correct' | 'wrong' | null
  const [isFinished, setIsFinished] = useState(false);
  const [sessionScore, setSessionScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);

  const speakTimerRef = useRef(null);
  const prevSentenceListRef = useRef(sentenceList);

  const pinyinLookup = useMemo(
    () =>
      buildPinyinLookup({
        sentences: sentenceList,
        vocabPool,
        allVocab,
      }),
    [sentenceList, vocabPool, allVocab]
  );

  const sentenceCategories = useMemo(() => {
    const unique = Array.from(
      new Set((sentenceList || []).map((s) => normalizeCategory(s.category)))
    );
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
    setShowMeaningHint(false);
    setSessionKey((k) => k + 1);
  }, [sentenceList]);

  useEffect(() => {
    if (!sentenceCategories.includes(selectedSentenceCat)) {
      setSelectedSentenceCat('Tất cả');
    }
  }, [sentenceCategories, selectedSentenceCat]);

  const activeSentences = useMemo(() => {
    const valid = (sentenceList || []).filter(
      (s) => Array.isArray(s.tokens) && s.tokens.length >= 2
    );
    if (selectedSentenceCat === 'Tất cả') return valid;
    return valid.filter((s) => normalizeCategory(s.category) === selectedSentenceCat);
  }, [sentenceList, selectedSentenceCat]);

  const sessionSentences = useMemo(
    () => buildSentenceQueue(activeSentences, questionLimit, allowRepeatIfShort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeSentences, questionLimit, allowRepeatIfShort, sessionKey]
  );

  const currentSentence = sessionSentences[sentenceIdx] || null;

  const prepareSentence = (sentence) => {
    if (!sentence || !Array.isArray(sentence.tokens) || !sentence.tokens.length) return;
    const indexedTokens = sentence.tokens.map((tok, idx) => {
      const hanzi = toReadableText(tok?.hanzi ?? tok?.text ?? tok);
      return {
        uid: `dict-${sentence.id}-${sessionKey}-${sentenceIdx}-${idx}`,
        orderIndex: idx,
        hanzi,
        pinyin: resolveTokenPinyin(tok, pinyinLookup),
      };
    });
    setBankTiles(shuffleArray(indexedTokens));
    setSelectedTiles([]);
    setStatus(null);
    setShowMeaningHint(false);
  };

  const startNewSession = () => {
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    setSentenceIdx(0);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
    setStatus(null);
    setShowMeaningHint(false);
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

  useEffect(() => {
    if (isFinished || !currentSentence) return;
    const text = currentSentence.tokens.map((t) => toReadableText(t?.hanzi ?? t)).join('');
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    speakTimerRef.current = setTimeout(() => {
      speakChinese(text, 0.85);
    }, 220);

    return () => {
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    };
  }, [currentSentence, isFinished]);

  if (!sentenceList.length) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-indigo-100 text-center space-y-2 max-w-2xl mx-auto">
        <div className="text-base font-bold text-slate-700">Chưa có mẫu câu nào trong kho dữ liệu.</div>
        <p className="text-xs text-slate-500">
          Hãy vào tab <strong>Sắp Xếp Câu</strong> để nhập file Excel mẫu câu trước nhé!
        </p>
      </div>
    );
  }

  if (isFinished) {
    return (
      <GameSummaryModal
        title="Hoàn thành Nghe & Xếp Câu!"
        scoreEarned={sessionScore}
        correctCount={correctCount}
        totalQuestions={sessionSentences.length}
        onRestart={startNewSession}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  if (!currentSentence) return null;

  const fullChineseText = currentSentence.tokens
    .map((t) => toReadableText(t?.hanzi ?? t))
    .join('');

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
      const gained = showMeaningHint ? 15 : 25;
      playSfx('correct');
      fireCelebration();
      setStatus('correct');
      setSessionScore((s) => s + gained);
      setCorrectCount((c) => c + 1);
      onAddScore(gained);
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

      {/* Bộ lọc nhóm câu & công cụ hỗ trợ */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Nhóm câu:</span>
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
          <button
            type="button"
            onClick={() => setShowMeaningHint((h) => !h)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold transition cursor-pointer"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>{showMeaningHint ? 'Ẩn gợi ý nghĩa' : 'Gợi ý nghĩa tiếng Việt'}</span>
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

      {/* Khu vực nghe audio chính (Ẩn nghĩa mặc định để luyện nghe) */}
      <div className="rounded-2xl bg-linear-to-r from-indigo-50 via-sky-50 to-amber-50 border border-indigo-100 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4 text-center sm:text-left">
          <button
            type="button"
            onClick={() => speakChinese(fullChineseText, 0.85)}
            className="w-16 h-16 rounded-2xl bg-linear-to-tr from-indigo-600 to-sky-500 text-white flex items-center justify-center shadow-md hover:scale-105 transition cursor-pointer shrink-0"
            title="Nghe câu mẫu"
          >
            <Ear className="w-8 h-8" />
          </button>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Nghe phát âm &amp; xếp lại câu ({normalizeCategory(currentSentence.category)})
            </div>
            <p className="text-sm font-semibold text-slate-700 mt-0.5">
              Lắng nghe thật kỹ câu tiếng Trung và chọn đúng thứ tự các từ bên dưới.
            </p>
            {(showMeaningHint || status === 'correct') && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/90 border border-indigo-100 text-xs sm:text-sm font-bold text-indigo-950">
                <span>{currentSentence.emoji || '💬'}</span>
                <span>“{currentSentence.meaning}”</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex sm:flex-col gap-2 shrink-0">
          <button
            type="button"
            onClick={() => speakChinese(fullChineseText, 0.85)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold shadow-2xs cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" /> Nghe chuẩn
          </button>
          <button
            type="button"
            onClick={() => speakChinese(fullChineseText, 0.65)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold shadow-2xs cursor-pointer"
          >
            <Gauge className="w-3.5 h-3.5" /> Nghe chậm
          </button>
        </div>
      </div>

      {/* Khung xếp đáp án */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Thứ tự câu bé nghe được (bấm vào thẻ để bỏ chọn):</span>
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
              Bấm vào các thẻ từ bên dưới theo đúng thứ tự vừa nghe...
            </span>
          ) : (
            selectedTiles.map((tile) => (
              <button
                key={tile.uid}
                type="button"
                onClick={() => handleReturnToBank(tile)}
                className="min-w-20 min-h-18 px-4 py-2.5 rounded-2xl bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 transition flex flex-col items-center justify-center cursor-pointer"
              >
                <span className="text-2xl font-bold leading-tight">{tile.hanzi}</span>
                {(showPinyin || status === 'correct') && tile.pinyin && (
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
            className="min-w-20 min-h-18 px-5 py-3 rounded-2xl bg-white border-2 border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 text-slate-800 shadow-2xs transition flex flex-col items-center justify-center cursor-pointer"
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
            Kiểm tra câu (+{showMeaningHint ? 15 : 25} điểm)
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
              Nghe chuẩn quá! <strong>{fullChineseText}</strong> — {currentSentence.meaning}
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
          <span>Thứ tự chưa khớp với giọng đọc rồi, bấm "Nghe chậm" để kiểm tra lại nhé!</span>
        </div>
      )}
    </div>
  );
}