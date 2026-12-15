import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, Eye, EyeOff, RotateCcw, Sparkles, Flame } from 'lucide-react';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import { fireCelebration, shuffleArray } from '../utils/gameHelpers';
import { playSfx, speakChinese } from '../utils/soundEffects';
import {
  toReadableText,
  buildPinyinLookup,
  autoDetectHanziPinyin,
} from '../utils/pinyinLookup';
import GameSummaryModal from './GameSummaryModal';

const HOLE_COUNT = 6;
const POP_INTERVAL_MS = 950;
const POP_DURATION_MS = 1650;

function sanitizeExplicitPinyin(rawPinyin) {
  const cleaned = toReadableText(rawPinyin);
  if (!cleaned || cleaned.toLowerCase() === 'pinyin') return '';
  return cleaned;
}

function buildQuestionQueue(vocabPool, allVocab, limit, allowRepeatIfShort) {
  const basePool =
    Array.isArray(vocabPool) && vocabPool.length > 0
      ? vocabPool
      : Array.isArray(allVocab)
        ? allVocab
        : [];

  if (!basePool.length) return [];

  const targetCount = Math.max(1, Number(limit) || DEFAULT_GAME_CONFIG.questionLimits.listen || 10);
  const queue = [];

  while (queue.length < targetCount) {
    const chunk = shuffleArray(basePool);
    for (const item of chunk) {
      queue.push({
        ...item,
        roundKey: `${item.id}-${queue.length}`,
      });
      if (queue.length >= targetCount) break;
    }
    if (!allowRepeatIfShort && basePool.length >= targetCount) {
      break;
    }
  }

  return queue;
}

function buildDistractorPool(targetItem, vocabPool, allVocab) {
  const combined = [...(vocabPool || []), ...(allVocab || [])];
  const uniqueByHanzi = [];
  const seenHanzi = new Set([toReadableText(targetItem?.hanzi)]);

  for (const item of shuffleArray(combined)) {
    const hanzi = toReadableText(item?.hanzi);
    if (item && hanzi && !seenHanzi.has(hanzi)) {
      seenHanzi.add(hanzi);
      uniqueByHanzi.push(item);
    }
  }

  return uniqueByHanzi;
}

export default function WhackHanziGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  allowRepeatIfShort = DEFAULT_GAME_CONFIG.allowRepeatIfShort,
  onAddScore,
  onChooseOtherMode,
}) {
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [activeMoles, setActiveMoles] = useState({}); // { [holeIndex]: { token, hanzi, pinyin, isTarget, status: 'up' | 'hit' | 'miss' } }
  const [statusMessage, setStatusMessage] = useState('');
  const [hidePinyin, setHidePinyin] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [sessionScore, setSessionScore] = useState(0);
  const [hitStreak, setHitStreak] = useState(0);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [isFinished, setIsFinished] = useState(false);

  const timersRef = useRef([]);
  const spawnerRef = useRef(null);
  const currentQuestion = questions[currentIndex] || null;

  const pinyinLookup = useMemo(
    () => buildPinyinLookup({ vocabPool, allVocab }),
    [allVocab, vocabPool]
  );

  const resolveMolePinyin = useCallback(
    (item) => {
      const hanzi = toReadableText(item?.hanzi);
      return (
        sanitizeExplicitPinyin(item?.pinyin) ||
        autoDetectHanziPinyin(hanzi, pinyinLookup)
      );
    },
    [pinyinLookup]
  );

  const clearAllTimers = useCallback(() => {
    if (spawnerRef.current) {
      clearInterval(spawnerRef.current);
      spawnerRef.current = null;
    }
    timersRef.current.forEach((timerId) => clearTimeout(timerId));
    timersRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn, delay) => {
    const id = setTimeout(() => {
      timersRef.current = timersRef.current.filter((item) => item !== id);
      fn();
    }, delay);
    timersRef.current.push(id);
    return id;
  }, []);

  const startNewRound = useCallback(() => {
    clearAllTimers();
    const nextQueue = buildQuestionQueue(
      vocabPool,
      allVocab,
      questionLimit,
      allowRepeatIfShort
    );
    setQuestions(nextQueue);
    setCurrentIndex(0);
    setActiveMoles({});
    setStatusMessage('');
    setCorrectCount(0);
    setSessionScore(0);
    setHitStreak(0);
    setIsAdvancing(false);
    setIsFinished(false);

    const firstHanzi = toReadableText(nextQueue[0]?.hanzi);
    if (firstHanzi) {
      speakChinese(firstHanzi);
    }
  }, [allowRepeatIfShort, allVocab, clearAllTimers, questionLimit, vocabPool]);

  useEffect(() => {
    startNewRound();
    return () => clearAllTimers();
  }, [startNewRound, clearAllTimers]);

  useEffect(() => {
    if (isFinished || isAdvancing || !currentQuestion) {
      if (spawnerRef.current) {
        clearInterval(spawnerRef.current);
        spawnerRef.current = null;
      }
      return;
    }

    const distractors = buildDistractorPool(currentQuestion, vocabPool, allVocab);

    const spawnWave = () => {
      setActiveMoles((prev) => {
        const occupiedIndices = Object.keys(prev).map(Number);
        const availableIndices = Array.from({ length: HOLE_COUNT }, (_, idx) => idx).filter(
          (idx) => !occupiedIndices.includes(idx)
        );
        if (!availableIndices.length) return prev;

        const hasVisibleTarget = Object.values(prev).some(
          (mole) => mole.isTarget && mole.status === 'up'
        );
        const chosenHole = shuffleArray(availableIndices)[0];
        const useTarget = !hasVisibleTarget || Math.random() < 0.42;

        let chosenItem = currentQuestion;
        if (!useTarget && distractors.length > 0) {
          chosenItem = distractors[Math.floor(Math.random() * distractors.length)];
        }

        const hanzi = toReadableText(chosenItem?.hanzi);
        const pinyin = resolveMolePinyin(chosenItem);
        const moleToken = `${currentQuestion.roundKey}-${chosenHole}-${Date.now()}-${Math.random()}`;
        const nextState = {
          ...prev,
          [chosenHole]: {
            token: moleToken,
            hanzi,
            pinyin,
            isTarget: Boolean(useTarget),
            status: 'up',
          },
        };

        scheduleTimeout(() => {
          setActiveMoles((curr) => {
            if (!curr[chosenHole] || curr[chosenHole].token !== moleToken) return curr;
            const copy = { ...curr };
            delete copy[chosenHole];
            return copy;
          });
        }, POP_DURATION_MS);

        return nextState;
      });
    };

    // Cho chuột xuất hiện ngay khi vào câu hỏi mới
    spawnWave();
    spawnerRef.current = setInterval(spawnWave, POP_INTERVAL_MS);

    return () => {
      if (spawnerRef.current) {
        clearInterval(spawnerRef.current);
        spawnerRef.current = null;
      }
    };
  }, [
    allVocab,
    currentQuestion,
    isAdvancing,
    isFinished,
    resolveMolePinyin,
    scheduleTimeout,
    vocabPool,
  ]);

  const handleWhackMole = (holeIndex, mole) => {
    if (!mole || mole.status !== 'up' || isAdvancing || isFinished || !currentQuestion) {
      return;
    }

    const targetHanzi = toReadableText(currentQuestion.hanzi);
    const targetMeaning = toReadableText(currentQuestion.meaning);

    if (mole.isTarget) {
      const nextStreak = hitStreak + 1;
      const earned = 15 + Math.min(15, (nextStreak - 1) * 5);

      playSfx('correct');
      if (targetHanzi) speakChinese(targetHanzi);
      setHitStreak(nextStreak);
      setCorrectCount((c) => c + 1);
      setSessionScore((s) => s + earned);
      if (typeof onAddScore === 'function') {
        onAddScore(earned);
      }
      setStatusMessage(`Chính xác! "${targetHanzi}" (+${earned} điểm)`);
      setIsAdvancing(true);

      setActiveMoles((prev) => ({
        ...prev,
        [holeIndex]: { ...mole, status: 'hit' },
      }));

      scheduleTimeout(() => {
        const nextIdx = currentIndex + 1;
        if (nextIdx >= questions.length) {
          clearAllTimers();
          playSfx('powerup');
          fireCelebration();
          setIsFinished(true);
        } else {
          setActiveMoles({});
          setStatusMessage('');
          setIsAdvancing(false);
          setCurrentIndex(nextIdx);
          const nextHanzi = toReadableText(questions[nextIdx]?.hanzi);
          if (nextHanzi) {
            speakChinese(nextHanzi);
          }
        }
      }, 650);
    } else {
      playSfx('wrong');
      setHitStreak(0);
      setStatusMessage(`Chưa đúng! Thử tìm "${targetHanzi}" (${targetMeaning})`);

      setActiveMoles((prev) => ({
        ...prev,
        [holeIndex]: { ...mole, status: 'miss' },
      }));

      scheduleTimeout(() => {
        setActiveMoles((prev) => {
          if (!prev[holeIndex] || prev[holeIndex].status !== 'miss') return prev;
          const copy = { ...prev };
          delete copy[holeIndex];
          return copy;
        });
      }, 450);
    }
  };

  if (!currentQuestion && !isFinished) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-indigo-100 shadow-sm text-center space-y-3">
        <p className="text-base font-bold text-indigo-950">Chưa có từ vựng để bắt đầu lượt chơi</p>
        <p className="text-sm text-slate-500">
          Hãy thêm từ mới trong tab Kho từ hoặc đổi sang chủ đề khác.
        </p>
      </div>
    );
  }

  if (isFinished) {
    return (
      <GameSummaryModal
        title="Hoàn thành Đập Chuột Chữ Hán!"
        scoreEarned={sessionScore}
        correctCount={correctCount}
        totalQuestions={questions.length}
        onRestart={startNewRound}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  const questionHanzi = toReadableText(currentQuestion.hanzi);
  const questionMeaning = toReadableText(currentQuestion.meaning);
  const questionCategory = toReadableText(currentQuestion.category) || 'Chung';

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
      {/* Thanh trạng thái & nút điều khiển */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-500">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              Câu {currentIndex + 1} / {questions.length} • Đúng {correctCount} câu
            </span>
            {hitStreak > 1 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                <Flame className="w-3 h-3 text-amber-600" /> {hitStreak}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Đập vào chú chuột mang <strong>Chữ Hán</strong> khớp với nghĩa và gợi ý bên dưới.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHidePinyin((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {hidePinyin ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hidePinyin ? 'Hiện Pinyin' : 'Ẩn Pinyin'}</span>
          </button>

          <button
            type="button"
            onClick={startNewRound}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Chơi lại lượt</span>
          </button>
        </div>
      </div>

      {/* Thẻ gợi ý từ cần tìm */}
      <div className="rounded-2xl bg-linear-to-r from-indigo-50 via-sky-50 to-amber-50 border border-indigo-100 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-white border border-indigo-100 flex items-center justify-center text-4xl shadow-2xs">
            {currentQuestion.emoji || '🐭'}
          </div>
          <div>
            <span className="text-xs font-semibold text-indigo-600">
              Chủ đề: {questionCategory}
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-indigo-950">
              {questionMeaning}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={() => questionHanzi && speakChinese(questionHanzi)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-2xs transition cursor-pointer"
        >
          <Volume2 className="w-4 h-4" />
          <span>Nghe phát âm</span>
        </button>
      </div>

      {statusMessage && (
        <div
          className={`rounded-2xl px-4 py-2.5 text-sm font-semibold border ${
            statusMessage.startsWith('Chính xác')
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusMessage}
        </div>
      )}

      {/* Sân chơi 6 hang đập chuột */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {Array.from({ length: HOLE_COUNT }, (_, holeIndex) => {
          const mole = activeMoles[holeIndex];
          const displayMolePinyin = mole ? resolveMolePinyin(mole) : '';

          let moleClasses =
            'bg-white border-indigo-200 text-indigo-950 hover:border-indigo-400 hover:-translate-y-0.5';
          if (mole?.status === 'hit') {
            moleClasses = 'bg-emerald-50 border-emerald-400 text-emerald-800 scale-[1.03]';
          } else if (mole?.status === 'miss') {
            moleClasses = 'bg-rose-50 border-rose-400 text-rose-700 animate-pulse';
          }

          return (
            <div
              key={holeIndex}
              className="relative h-36 rounded-2xl bg-linear-to-b from-amber-50/70 to-amber-100/70 border border-amber-200/80 p-3 flex items-end justify-center overflow-hidden"
            >
              {/* Miệng hang nền */}
              <div className="w-full h-9 rounded-full bg-amber-900/15 border border-amber-900/10 flex items-center justify-center text-[11px] font-bold text-amber-900/50">
                Hang #{holeIndex + 1}
              </div>

              {/* Chuột trồi lên */}
              {mole ? (
                <button
                  type="button"
                  onClick={() => handleWhackMole(holeIndex, mole)}
                  className={`absolute inset-x-3 top-3 bottom-5 rounded-2xl border-2 px-3 py-2 flex flex-col items-center justify-center text-center shadow-sm transition-all duration-150 cursor-pointer ${moleClasses}`}
                >
                  <span className="text-xs font-bold text-amber-600 mb-0.5">🐭</span>
                  <span className="text-2xl sm:text-3xl font-black leading-tight">
                    {mole.hanzi}
                  </span>
                  {!hidePinyin && displayMolePinyin && (
                    <span className="text-xs font-semibold text-sky-600 mt-1">
                      {displayMolePinyin}
                    </span>
                  )}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}