import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Layers,
  Volume2,
  Eye,
  EyeOff,
  RotateCcw,
  Sparkles,
  Trophy,
  Play,
  SkipForward,
  Clock,
  CheckCircle2,
  XCircle,
  FolderKanban,
} from 'lucide-react';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import { INITIAL_VOCAB } from '../data/vocabData';
import { fireCelebration, shuffleArray } from '../utils/gameHelpers';
import { playSfx, speakChinese } from '../utils/soundEffects';

const ROUND_SECONDS = 20;
const BOARD_CARD_COUNT = 6;

function toReadableText(value) {
  if (value === null || value === undefined || typeof value === 'boolean') {
    return '';
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim();
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => toReadableText(item))
      .filter(Boolean)
      .join('');
  }
  if (typeof value === 'object') {
    const candidateKeys = [
      'hanzi',
      'chinese',
      'text',
      'word',
      'label',
      'value',
      'meaning',
      'vietnamese',
      'translation',
      'pinyin',
      'category',
      'title',
      'name',
    ];
    for (const key of candidateKeys) {
      if (value[key] !== undefined && value[key] !== null && typeof value[key] !== 'object') {
        const extracted = String(value[key]).trim();
        if (extracted) return extracted;
      }
    }
    for (const key of candidateKeys) {
      if (value[key] !== undefined && value[key] !== null && typeof value[key] === 'object') {
        const extracted = toReadableText(value[key]);
        if (extracted) return extracted;
      }
    }
  }
  return '';
}

function normalizeCategory(rawCategory) {
  const cleaned = toReadableText(rawCategory);
  return cleaned || 'Từ vựng tổng hợp';
}

function buildBlitzRound({ vocabPool, allVocab, usedCategories }) {
  const activePool =
    Array.isArray(vocabPool) && vocabPool.length > 0
      ? vocabPool
      : Array.isArray(allVocab) && allVocab.length > 0
        ? allVocab
        : INITIAL_VOCAB;

  const fullBank =
    Array.isArray(allVocab) && allVocab.length > 0 ? allVocab : INITIAL_VOCAB;

  const uniqueItems = [];
  const seenHanzi = new Set();

  for (const item of [...activePool, ...fullBank, ...INITIAL_VOCAB]) {
    const hanzi = toReadableText(item?.hanzi);
    const meaning = toReadableText(item?.meaning);
    if (hanzi && meaning && !seenHanzi.has(hanzi)) {
      seenHanzi.add(hanzi);
      uniqueItems.push({
        id: toReadableText(item?.id) || hanzi,
        hanzi,
        pinyin: toReadableText(item?.pinyin),
        meaning,
        category: normalizeCategory(item?.category),
      });
    }
  }

  const byCategory = new Map();
  for (const item of uniqueItems) {
    const list = byCategory.get(item.category) || [];
    list.push(item);
    byCategory.set(item.category, list);
  }

  const eligibleCategories = Array.from(byCategory.entries())
    .filter(([, list]) => list.length >= 2)
    .map(([cat]) => cat);

  const categoryPool =
    eligibleCategories.length > 0
      ? eligibleCategories
      : Array.from(byCategory.keys());

  const unseenCats = categoryPool.filter((c) => !usedCategories.has(c));
  const targetCategory =
    (unseenCats.length > 0 ? unseenCats : categoryPool)[
      Math.floor(Math.random() * (unseenCats.length > 0 ? unseenCats : categoryPool).length)
    ] || 'Từ vựng tổng hợp';

  usedCategories.add(targetCategory);

  const matchingItems = shuffleArray(byCategory.get(targetCategory) || []);
  const targetCount = Math.min(3, Math.max(2, matchingItems.length));
  const pickedTargets = matchingItems.slice(0, targetCount);

  const usedInRound = new Set(pickedTargets.map((t) => t.hanzi));
  const otherItems = shuffleArray(
    uniqueItems.filter((item) => item.category !== targetCategory && !usedInRound.has(item.hanzi))
  );

  const distractorsNeeded = Math.max(0, BOARD_CARD_COUNT - pickedTargets.length);
  const pickedDistractors = otherItems.slice(0, distractorsNeeded);

  for (const d of pickedDistractors) {
    usedInRound.add(d.hanzi);
  }

  // Nếu kho từ vựng không đủ từ khác chủ đề, bổ sung thêm các từ khác chưa dùng trong vòng
  if (pickedTargets.length + pickedDistractors.length < BOARD_CARD_COUNT) {
    for (const extra of shuffleArray(uniqueItems)) {
      if (!usedInRound.has(extra.hanzi)) {
        usedInRound.add(extra.hanzi);
        pickedDistractors.push(extra);
        if (pickedTargets.length + pickedDistractors.length >= BOARD_CARD_COUNT) break;
      }
    }
  }

  const targetHanziSet = new Set(pickedTargets.map((t) => t.hanzi));

  const cards = shuffleArray([...pickedTargets, ...pickedDistractors])
    .slice(0, BOARD_CARD_COUNT)
    .map((item, idx) => ({
      slotId: `blitz-slot-${idx}-${item.hanzi}`,
      index: idx,
      hanzi: item.hanzi,
      pinyin: item.pinyin,
      meaning: item.meaning,
      category: item.category,
      isTargetCategory: targetHanziSet.has(item.hanzi),
    }));

  return {
    targetCategory,
    targetCount: cards.filter((c) => c.isTargetCategory).length,
    cards,
  };
}

export default function CategoryBlitzGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  onAddScore,
  onChooseOtherMode,
}) {
  const [hidePinyin, setHidePinyin] = useState(false);
  const [hideMeaning, setHideMeaning] = useState(true);

  const [phase, setPhase] = useState('setup'); // 'setup' | 'playing' | 'answered' | 'finished'
  const [roundIndex, setRoundIndex] = useState(0);
  const [roundData, setRoundData] = useState(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);

  const [selectedIndices, setSelectedIndices] = useState([]);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusTone, setStatusTone] = useState('neutral');

  const usedCategoriesRef = useRef(new Set());

  const totalRounds = Math.max(
    1,
    Number(questionLimit) || DEFAULT_GAME_CONFIG.questionLimits.listen || 8
  );

  const loadRound = useCallback(
    (nextIdx) => {
      const nextRound = buildBlitzRound({
        vocabPool,
        allVocab,
        usedCategories: usedCategoriesRef.current,
      });
      setRoundIndex(nextIdx);
      setRoundData(nextRound);
      setSelectedIndices([]);
      setTimeLeft(ROUND_SECONDS);
      setPhase('playing');
      setStatusTone('neutral');
      setStatusMessage(
        `Lượt ${nextIdx + 1}/${totalRounds}: Chọn ${nextRound.targetCount} từ thuộc chủ đề "${nextRound.targetCategory}" rồi bấm Chốt nhóm!`
      );
    },
    [allVocab, totalRounds, vocabPool]
  );

  const handleStart = () => {
    usedCategoriesRef.current = new Set();
    setScore(0);
    setStreak(0);
    setCorrectCount(0);
    loadRound(0);
  };

  const concludeRound = useCallback(
    (isCorrect, customMsg) => {
      if (phase !== 'playing' || !roundData) return;

      const rightWords = roundData.cards
        .filter((c) => c.isTargetCategory)
        .map((c) => c.hanzi);

      if (isCorrect) {
        const nextStreak = streak + 1;
        const earned = 140 + Math.min(4, nextStreak - 1) * 30;
        playSfx('correct');
        if (rightWords[0]) {
          speakChinese(rightWords[0]);
        }

        setScore((s) => s + earned);
        setStreak(nextStreak);
        setCorrectCount((c) => c + 1);
        if (typeof onAddScore === 'function') {
          onAddScore(earned);
        }

        setPhase('answered');
        setStatusTone('success');
        setStatusMessage(
          customMsg ||
            `Chuẩn xác! Nhóm "${roundData.targetCategory}" gồm: ${rightWords.join(' • ')} (+${earned} điểm)`
        );
      } else {
        playSfx('wrong');
        setStreak(0);
        setPhase('answered');
        setStatusTone('error');
        setStatusMessage(
          customMsg ||
            `Chưa khớp nhóm từ "${roundData.targetCategory}"! Đáp án đúng: ${rightWords.join(' • ')}`
        );
      }
    },
    [onAddScore, phase, roundData, streak]
  );

  useEffect(() => {
    if (phase !== 'playing') return;
    const id = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'playing' || timeLeft > 0 || !roundData) return;
    const rightWords = roundData.cards
      .filter((c) => c.isTargetCategory)
      .map((c) => c.hanzi);
    concludeRound(
      false,
      `Hết giờ! Nhóm "${roundData.targetCategory}" gồm: ${rightWords.join(' • ')}`
    );
  }, [concludeRound, phase, roundData, timeLeft]);

  const handleToggleCard = useCallback(
    (idx) => {
      if (phase !== 'playing' || !roundData?.cards?.[idx]) return;
      const card = roundData.cards[idx];
      if (card.hanzi) {
        speakChinese(card.hanzi);
      }
      setSelectedIndices((prev) =>
        prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
      );
    },
    [phase, roundData]
  );

  const handleConfirmGroup = useCallback(() => {
    if (phase !== 'playing' || !roundData) return;

    const expectedIndices = new Set(
      roundData.cards.filter((c) => c.isTargetCategory).map((c) => c.index)
    );
    const chosenSet = new Set(selectedIndices);

    const exactMatch =
      expectedIndices.size === chosenSet.size &&
      Array.from(expectedIndices).every((idx) => chosenSet.has(idx));

    const rightWords = roundData.cards
      .filter((c) => c.isTargetCategory)
      .map((c) => c.hanzi);

    if (exactMatch) {
      concludeRound(
        true,
        `Truy tìm chuẩn xác! Các từ thuộc "${roundData.targetCategory}": ${rightWords.join(' • ')} (+điểm)`
      );
    } else {
      concludeRound(
        false,
        `Chưa khớp đúng nhóm "${roundData.targetCategory}"! Đáp án đúng là: ${rightWords.join(' • ')}`
      );
    }
  }, [concludeRound, phase, roundData, selectedIndices]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.repeat || phase !== 'playing' || !roundData) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        handleConfirmGroup();
        return;
      }
      const numIdx = ['1', '2', '3', '4', '5', '6'].indexOf(String(e.key || ''));
      if (numIdx !== -1 && roundData.cards?.[numIdx]) {
        e.preventDefault();
        handleToggleCard(numIdx);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleConfirmGroup, handleToggleCard, phase, roundData]);

  const handleNext = () => {
    const nextIdx = roundIndex + 1;
    if (nextIdx >= totalRounds) {
      playSfx('powerup');
      fireCelebration();
      setPhase('finished');
      return;
    }
    loadRound(nextIdx);
  };

  if (phase === 'setup') {
    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
            <FolderKanban className="w-4 h-4 text-amber-500" />
            <span>Sân khấu trình chiếu • Truy Tìm Đúng Nhóm Từ</span>
          </div>
          <h2 className="text-2xl font-black text-indigo-950">
            Lọc các từ vựng thuộc đúng chủ đề mục tiêu
          </h2>
          <p className="text-sm text-slate-500">
            Màn hình khóa một chủ đề từ vựng và bày ra 6 thẻ từ — người chơi chọn đúng các từ thuộc chủ đề đó rồi chốt nhóm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setHidePinyin((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            {hidePinyin ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hidePinyin ? 'Đang ẩn Pinyin' : 'Đang hiện Pinyin'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHideMeaning((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            {hideMeaning ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hideMeaning ? 'Đang ẩn nghĩa Việt' : 'Đang hiện nghĩa Việt'}</span>
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Bắt đầu Truy Tìm ({totalRounds} lượt)</span>
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'finished') {
    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6 text-center">
        <div className="w-16 h-16 rounded-3xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
          <Trophy className="w-9 h-9" />
        </div>
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-600">
            Hoàn tất truy tìm nhóm từ
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-indigo-950">
            Tổng điểm: {score} điểm
          </h2>
          <p className="text-sm text-slate-600">
            Chốt đúng <strong>{correctCount}/{totalRounds}</strong> lượt
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Chơi lại</span>
          </button>

          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold transition cursor-pointer"
          >
            Đổi cài đặt
          </button>

          {typeof onChooseOtherMode === 'function' && (
            <button
              type="button"
              onClick={onChooseOtherMode}
              className="px-5 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-sm font-bold transition cursor-pointer"
            >
              Chọn trò chơi khác
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 border border-indigo-100 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
          <Layers className="w-4 h-4 text-amber-500" />
          <span>
            Lượt {roundIndex + 1} / {totalRounds} • Điểm: {score} • Chuỗi đúng: {streak}
          </span>

          {phase === 'playing' && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-black ${
                timeLeft <= 5
                  ? 'bg-rose-100 text-rose-700 border-rose-300 animate-pulse'
                  : 'bg-sky-50 text-sky-700 border-sky-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{timeLeft}s</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHidePinyin((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {hidePinyin ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hidePinyin ? 'Hiện Pinyin' : 'Ẩn Pinyin'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHideMeaning((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {hideMeaning ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hideMeaning ? 'Hiện nghĩa' : 'Ẩn nghĩa'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Cài đặt</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-bold border ${
            statusTone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusTone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-indigo-50/70 border-indigo-100 text-indigo-900'
          }`}
        >
          {statusMessage}
        </div>
      )}

      {/* Bảng mục tiêu chủ đề */}
      <div className="rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
            Chủ đề mục tiêu cần truy tìm
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white">
            {roundData?.targetCategory}
          </div>
        </div>

        <div className="px-4 py-2 rounded-2xl bg-white/10 border border-amber-300/40 text-right">
          <div className="text-xs font-bold text-indigo-200">Cần chọn</div>
          <div className="text-xl font-black text-amber-300">
            {selectedIndices.length} / {roundData?.targetCount || 0} thẻ
          </div>
        </div>
      </div>

      {/* Ma trận 6 thẻ từ vựng */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {roundData?.cards?.map((card) => {
          const isPicked = selectedIndices.includes(card.index);
          let cardClass =
            'bg-slate-50 hover:bg-indigo-50 border-slate-200 text-indigo-950';

          if (phase === 'answered') {
            if (card.isTargetCategory) {
              cardClass = 'bg-emerald-50 border-emerald-500 text-emerald-950';
            } else if (isPicked) {
              cardClass = 'bg-rose-50 border-rose-400 text-rose-900';
            } else {
              cardClass = 'bg-slate-50 border-slate-200 text-slate-400 opacity-75';
            }
          } else if (isPicked) {
            cardClass = 'bg-indigo-600 border-indigo-600 text-white shadow-xs';
          }

          return (
            <button
              key={card.slotId}
              type="button"
              disabled={phase !== 'playing'}
              onClick={() => handleToggleCard(card.index)}
              className={`rounded-2xl border-2 p-4 text-left transition flex flex-col justify-between gap-2 ${
                phase === 'playing' ? 'cursor-pointer' : 'cursor-default'
              } ${cardClass}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center ${
                    phase === 'playing' && isPicked
                      ? 'bg-white/20 text-white'
                      : 'bg-indigo-600 text-white'
                  }`}
                >
                  {card.index + 1}
                </span>

                <div className="flex items-center gap-1.5">
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      if (card.hanzi) speakChinese(card.hanzi);
                    }}
                    className={`p-1.5 rounded-lg ${
                      phase === 'playing' && isPicked
                        ? 'hover:bg-white/20 text-white'
                        : 'hover:bg-slate-200 text-slate-600'
                    }`}
                    title="Nghe phát âm"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </span>

                  {phase === 'answered' && card.isTargetCategory && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  )}
                  {phase === 'answered' && isPicked && !card.isTargetCategory && (
                    <XCircle className="w-5 h-5 text-rose-500" />
                  )}
                </div>
              </div>

              <div>
                <div className="text-2xl font-black">{card.hanzi}</div>
                {(!hidePinyin || phase === 'answered') && card.pinyin && (
                  <div
                    className={`text-xs font-bold mt-0.5 ${
                      phase === 'playing' && isPicked ? 'text-indigo-100' : 'text-sky-700'
                    }`}
                  >
                    {card.pinyin}
                  </div>
                )}
                {(!hideMeaning || phase === 'answered') && card.meaning && (
                  <div
                    className={`text-xs mt-0.5 ${
                      phase === 'playing' && isPicked ? 'text-indigo-50' : 'text-slate-600'
                    }`}
                  >
                    {card.meaning}
                  </div>
                )}
                {phase === 'answered' && (
                  <div className="text-[11px] font-extrabold uppercase tracking-wide mt-1.5 text-slate-700">
                    Nhóm: {card.category}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {phase === 'playing' && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleConfirmGroup}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Chốt nhóm từ (Enter)</span>
          </button>
        </div>
      )}

      {phase === 'answered' && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
            <span>
              {roundIndex + 1 >= totalRounds
                ? 'Xem kết quả chung cuộc'
                : 'Lượt truy tìm tiếp theo'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}