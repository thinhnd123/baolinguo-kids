import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, Eye, EyeOff, RotateCcw, PackageCheck, Flame, Truck, Gauge } from 'lucide-react';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import { fireCelebration, shuffleArray } from '../utils/gameHelpers';
import { playSfx, speakChinese } from '../utils/soundEffects';
import GameSummaryModal from './GameSummaryModal';

const SLOT_COUNT = 5;
const TICK_MS = 60;

const SPEED_PRESETS = {
  slow: { id: 'slow', label: 'Chậm', step: 0.65 },
  normal: { id: 'normal', label: 'Vừa', step: 1.0 },
  fast: { id: 'fast', label: 'Nhanh', step: 1.45 },
};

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

function buildOptionCandidates(targetItem, vocabPool, allVocab) {
  const combined = [...(vocabPool || []), ...(allVocab || [])];
  const uniqueByHanzi = [];
  const seenHanzi = new Set([targetItem.hanzi]);

  for (const item of shuffleArray(combined)) {
    if (item && item.hanzi && !seenHanzi.has(item.hanzi)) {
      seenHanzi.add(item.hanzi);
      uniqueByHanzi.push(item);
    }
  }

  return uniqueByHanzi;
}

export default function ConveyorExpressGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  allowRepeatIfShort = DEFAULT_GAME_CONFIG.allowRepeatIfShort,
  onAddScore,
  onChooseOtherMode,
}) {
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [beltItems, setBeltItems] = useState([]);
  const [statusMessage, setStatusMessage] = useState('');
  const [hidePinyin, setHidePinyin] = useState(false);
  const [speedKey, setSpeedKey] = useState('slow'); // Mặc định chạy chậm cho dễ thao tác
  const [correctCount, setCorrectCount] = useState(0);
  const [sessionScore, setSessionScore] = useState(0);
  const [hitStreak, setHitStreak] = useState(0);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [isFinished, setIsFinished] = useState(false);

  const timersRef = useRef([]);
  const loopRef = useRef(null);
  const spawnCounterRef = useRef(0);
  const stepRef = useRef(SPEED_PRESETS.slow.step);
  const currentQuestion = questions[currentIndex] || null;

  useEffect(() => {
    stepRef.current = SPEED_PRESETS[speedKey]?.step ?? SPEED_PRESETS.slow.step;
  }, [speedKey]);

  const clearAllTimers = useCallback(() => {
    if (loopRef.current) {
      clearInterval(loopRef.current);
      loopRef.current = null;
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

  const createBeltCrate = useCallback((targetItem, distractors, forceTarget = false) => {
    spawnCounterRef.current += 1;
    const useTarget = forceTarget || distractors.length === 0 || Math.random() < 0.36;
    const chosen = useTarget
      ? targetItem
      : distractors[Math.floor(Math.random() * distractors.length)];

    return {
      uid: `crate-${targetItem.roundKey}-${spawnCounterRef.current}`,
      hanzi: chosen.hanzi,
      pinyin: chosen.pinyin,
      isTarget: Boolean(useTarget),
      positionX: -18,
      status: 'moving',
    };
  }, []);

  const startNewRound = useCallback(() => {
    clearAllTimers();
    spawnCounterRef.current = 0;

    const nextQueue = buildQuestionQueue(
      vocabPool,
      allVocab,
      questionLimit,
      allowRepeatIfShort
    );

    setQuestions(nextQueue);
    setCurrentIndex(0);
    setBeltItems([]);
    setStatusMessage('');
    setCorrectCount(0);
    setSessionScore(0);
    setHitStreak(0);
    setIsAdvancing(false);
    setIsFinished(false);

    if (nextQueue[0]?.hanzi) {
      speakChinese(nextQueue[0].hanzi);
    }
  }, [allowRepeatIfShort, allVocab, clearAllTimers, questionLimit, vocabPool]);

  useEffect(() => {
    startNewRound();
    return () => clearAllTimers();
  }, [startNewRound, clearAllTimers]);

  useEffect(() => {
    if (isFinished || isAdvancing || !currentQuestion) {
      if (loopRef.current) {
        clearInterval(loopRef.current);
        loopRef.current = null;
      }
      return;
    }

    const distractors = buildOptionCandidates(currentQuestion, vocabPool, allVocab);

    const initialCrates = Array.from({ length: 3 }, (_, idx) => {
      const crate = createBeltCrate(currentQuestion, distractors, idx === 1);
      return {
        ...crate,
        positionX: 8 + idx * 30,
      };
    });
    setBeltItems(initialCrates);

    loopRef.current = setInterval(() => {
      const currentStep = stepRef.current;
      setBeltItems((prev) => {
        const moved = prev
          .map((item) =>
            item.status === 'moving' ? { ...item, positionX: item.positionX + currentStep } : item
          )
          .filter((item) => item.positionX <= 104);

        const activeCount = moved.filter((item) => item.status === 'moving').length;
        const hasTargetOnBelt = moved.some((item) => item.isTarget && item.status === 'moving');
        const leftmostX = moved.reduce(
          (minX, item) => Math.min(minX, item.positionX),
          100
        );

        if (activeCount < SLOT_COUNT && leftmostX > 16) {
          moved.push(createBeltCrate(currentQuestion, distractors, !hasTargetOnBelt));
        }

        return moved;
      });
    }, TICK_MS);

    return () => {
      if (loopRef.current) {
        clearInterval(loopRef.current);
        loopRef.current = null;
      }
    };
  }, [
    allVocab,
    createBeltCrate,
    currentQuestion,
    isAdvancing,
    isFinished,
    vocabPool,
  ]);

  const handlePickCrate = (crate) => {
    if (!crate || crate.status !== 'moving' || isAdvancing || isFinished || !currentQuestion) {
      return;
    }

    if (crate.isTarget) {
      const nextStreak = hitStreak + 1;
      const earned = 15 + Math.min(15, (nextStreak - 1) * 5);

      playSfx('correct');
      speakChinese(currentQuestion.hanzi);
      setHitStreak(nextStreak);
      setCorrectCount((c) => c + 1);
      setSessionScore((s) => s + earned);
      if (typeof onAddScore === 'function') {
        onAddScore(earned);
      }
      setStatusMessage(`Giao đúng kiện "${currentQuestion.hanzi}" (+${earned} điểm)`);
      setIsAdvancing(true);

      setBeltItems((prev) =>
        prev.map((item) => (item.uid === crate.uid ? { ...item, status: 'hit' } : item))
      );

      scheduleTimeout(() => {
        const nextIdx = currentIndex + 1;
        if (nextIdx >= questions.length) {
          clearAllTimers();
          playSfx('powerup');
          fireCelebration();
          setIsFinished(true);
        } else {
          setBeltItems([]);
          setStatusMessage('');
          setIsAdvancing(false);
          setCurrentIndex(nextIdx);
          if (questions[nextIdx]?.hanzi) {
            speakChinese(questions[nextIdx].hanzi);
          }
        }
      }, 650);
    } else {
      playSfx('wrong');
      setHitStreak(0);
      setStatusMessage(
        `Nhầm kiện hàng! Hãy tìm "${currentQuestion.hanzi}" (${currentQuestion.meaning})`
      );

      setBeltItems((prev) =>
        prev.map((item) => (item.uid === crate.uid ? { ...item, status: 'miss' } : item))
      );

      scheduleTimeout(() => {
        setBeltItems((prev) =>
          prev.map((item) =>
            item.uid === crate.uid && item.status === 'miss'
              ? { ...item, status: 'moving' }
              : item
          )
        );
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
        title="Hoàn thành Băng Chuyền Giao Hàng!"
        scoreEarned={sessionScore}
        correctCount={correctCount}
        totalQuestions={questions.length}
        onRestart={startNewRound}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
      {/* Thanh trạng thái & nút điều khiển */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-500">
            <PackageCheck className="w-3.5 h-3.5" />
            <span>
              Đơn {currentIndex + 1} / {questions.length} • Đúng {correctCount} đơn
            </span>
            {hitStreak > 1 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                <Flame className="w-3 h-3 text-amber-600" /> {hitStreak}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Bấm chọn kiện hàng có <strong>Chữ Hán</strong> đúng với đơn hàng đang cần giao.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Bộ chỉnh tốc độ băng chuyền trực tiếp */}
          <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
            <span className="inline-flex items-center gap-1 px-2 text-xs font-bold text-slate-600">
              <Gauge className="w-3.5 h-3.5 text-indigo-600" />
              <span>Tốc độ:</span>
            </span>
            {Object.values(SPEED_PRESETS).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setSpeedKey(preset.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  speedKey === preset.id
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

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

      {/* Thẻ đơn hàng mục tiêu */}
      <div className="rounded-2xl bg-linear-to-r from-amber-50 via-orange-50 to-sky-50 border border-amber-200/80 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-white border border-amber-200 flex items-center justify-center text-4xl shadow-2xs">
            {currentQuestion.emoji || '📦'}
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
              <Truck className="w-3.5 h-3.5" />
              <span>Chủ đề: {currentQuestion.category || 'Chung'}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-indigo-950">
              {currentQuestion.meaning}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={() => speakChinese(currentQuestion.hanzi)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-2xs transition cursor-pointer"
        >
          <Volume2 className="w-4 h-4" />
          <span>Nghe phát âm</span>
        </button>
      </div>

      {statusMessage && (
        <div
          className={`rounded-2xl px-4 py-2.5 text-sm font-semibold border ${
            statusMessage.startsWith('Giao đúng')
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusMessage}
        </div>
      )}

      {/* Băng chuyền chuyển động ngang */}
      <div className="relative h-56 sm:h-60 rounded-3xl bg-slate-900 border-2 border-slate-800 overflow-hidden select-none">
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-4 bg-slate-700/90 border-y border-slate-600" />
        <div className="absolute inset-x-0 bottom-3 h-3 bg-amber-400/20 border-t border-dashed border-amber-300/40 flex items-center justify-between px-4 text-[10px] font-bold uppercase tracking-widest text-amber-200/70">
          <span>Băng chuyền giao hàng • {SPEED_PRESETS[speedKey]?.label}</span>
          <span>Chạm kiện hàng đúng</span>
        </div>

        {beltItems.map((crate) => {
          let crateStyle =
            'bg-white border-indigo-200 text-indigo-950 hover:border-amber-400 hover:scale-105';
          if (crate.status === 'hit') {
            crateStyle = 'bg-emerald-50 border-emerald-400 text-emerald-800 scale-105';
          } else if (crate.status === 'miss') {
            crateStyle = 'bg-rose-50 border-rose-400 text-rose-700 animate-pulse';
          }

          return (
            <button
              key={crate.uid}
              type="button"
              onClick={() => handlePickCrate(crate)}
              style={{
                left: `${crate.positionX}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute top-[46%] w-28 sm:w-32 rounded-2xl border-2 px-2.5 py-3 flex flex-col items-center justify-center text-center shadow-lg transition-colors duration-150 cursor-pointer ${crateStyle}`}
            >
              <span className="text-xl sm:text-2xl font-black leading-tight">{crate.hanzi}</span>
              {!hidePinyin && (
                <span className="text-xs font-semibold text-sky-600 mt-1">{crate.pinyin}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}