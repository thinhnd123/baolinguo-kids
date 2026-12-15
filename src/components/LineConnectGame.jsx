import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  Eye,
  EyeOff,
  RotateCcw,
  Link2,
  Flame,
  CheckCircle2,
} from 'lucide-react';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import { fireCelebration, shuffleArray } from '../utils/gameHelpers';
import { playSfx, speakChinese } from '../utils/soundEffects';
import {
  toReadableText,
  buildPinyinLookup,
  autoDetectHanziPinyin,
} from '../utils/pinyinLookup';
import GameSummaryModal from './GameSummaryModal';

const PAIRS_PER_ROUND = 4;

function buildQuestionQueue(vocabPool, allVocab, limit, allowRepeatIfShort) {
  const basePool =
    Array.isArray(vocabPool) && vocabPool.length > 0
      ? vocabPool
      : Array.isArray(allVocab)
        ? allVocab
        : [];

  if (!basePool.length) return [];

  const targetCount = Math.max(
    1,
    Number(limit) || DEFAULT_GAME_CONFIG.questionLimits.matching || 6
  );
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

export default function LineConnectGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.matching,
  allowRepeatIfShort = DEFAULT_GAME_CONFIG.allowRepeatIfShort,
  onAddScore,
  onChooseOtherMode,
}) {
  const [questions, setQuestions] = useState([]);
  const [roundStartIndex, setRoundStartIndex] = useState(0);
  const [selectedLeftId, setSelectedLeftId] = useState(null);
  const [selectedRightId, setSelectedRightId] = useState(null);
  const [matchedIds, setMatchedIds] = useState([]);
  const [mismatchPair, setMismatchPair] = useState(null); // { leftId, rightId }
  const [hidePinyin, setHidePinyin] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusType, setStatusType] = useState('neutral'); // 'neutral' | 'success' | 'error'
  const [correctCount, setCorrectCount] = useState(0);
  const [sessionScore, setSessionScore] = useState(0);
  const [matchStreak, setMatchStreak] = useState(0);
  const [isRoundTransitioning, setIsRoundTransitioning] = useState(false);
  const [isFinished, setIsFinished] = useState(false);

  const timersRef = useRef([]);

  const pinyinLookup = useMemo(
    () => buildPinyinLookup({ vocabPool, allVocab }),
    [allVocab, vocabPool]
  );

  const clearAllTimers = useCallback(() => {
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

  const startNewGame = useCallback(() => {
    clearAllTimers();
    const nextQueue = buildQuestionQueue(
      vocabPool,
      allVocab,
      questionLimit,
      allowRepeatIfShort
    );
    setQuestions(nextQueue);
    setRoundStartIndex(0);
    setSelectedLeftId(null);
    setSelectedRightId(null);
    setMatchedIds([]);
    setMismatchPair(null);
    setStatusMessage('');
    setStatusType('neutral');
    setCorrectCount(0);
    setSessionScore(0);
    setMatchStreak(0);
    setIsRoundTransitioning(false);
    setIsFinished(false);
  }, [allowRepeatIfShort, allVocab, clearAllTimers, questionLimit, vocabPool]);

  useEffect(() => {
    startNewGame();
    return () => clearAllTimers();
  }, [startNewGame, clearAllTimers]);

  const roundPairs = useMemo(() => {
    if (!questions.length) return [];
    const slice = questions.slice(roundStartIndex, roundStartIndex + PAIRS_PER_ROUND);
    const uniqueById = [];
    const seen = new Set();

    for (const item of slice) {
      const key = String(item.roundKey || item.id);
      if (!seen.has(key)) {
        seen.add(key);
        uniqueById.push({
          ...item,
          pairKey: key,
        });
      }
    }

    return uniqueById;
  }, [questions, roundStartIndex]);

  const rightColumnItems = useMemo(() => {
    if (!roundPairs.length) return [];
    return shuffleArray(roundPairs);
  }, [roundPairs]);

  const finishSession = useCallback(() => {
    clearAllTimers();
    playSfx('powerup');
    fireCelebration();
    setIsFinished(true);
  }, [clearAllTimers]);

  const evaluatePair = useCallback(
    (leftKey, rightKey) => {
      const leftItem = roundPairs.find((item) => item.pairKey === leftKey);
      const rightItem = roundPairs.find((item) => item.pairKey === rightKey);
      if (!leftItem || !rightItem) return;

      if (leftKey === rightKey) {
        const nextMatched = [...matchedIds, leftKey];
        const nextStreak = matchStreak + 1;
        const earned = 15 + Math.min(15, (nextStreak - 1) * 5);

        playSfx('correct');
        speakChinese(leftItem.hanzi);
        setMatchedIds(nextMatched);
        setMatchStreak(nextStreak);
        setCorrectCount((c) => c + 1);
        setSessionScore((s) => s + earned);
        if (typeof onAddScore === 'function') {
          onAddScore(earned);
        }
        setSelectedLeftId(null);
        setSelectedRightId(null);
        setStatusType('success');
        setStatusMessage(
          `Nối đúng "${leftItem.hanzi}" = "${leftItem.meaning}" (+${earned} điểm)`
        );

        if (nextMatched.length >= roundPairs.length) {
          setIsRoundTransitioning(true);
          scheduleTimeout(() => {
            const nextStart = roundStartIndex + roundPairs.length;
            if (nextStart >= questions.length) {
              finishSession();
            } else {
              setRoundStartIndex(nextStart);
              setMatchedIds([]);
              setSelectedLeftId(null);
              setSelectedRightId(null);
              setMismatchPair(null);
              setStatusMessage('');
              setStatusType('neutral');
              setIsRoundTransitioning(false);
            }
          }, 650);
        }
      } else {
        playSfx('wrong');
        setMatchStreak(0);
        setMismatchPair({ leftId: leftKey, rightId: rightKey });
        setStatusType('error');
        setStatusMessage('Chưa khớp cặp! Hãy thử nối lại thẻ chữ Hán với nghĩa đúng.');

        scheduleTimeout(() => {
          setMismatchPair(null);
          setSelectedLeftId(null);
          setSelectedRightId(null);
        }, 450);
      }
    },
    [
      finishSession,
      matchedIds,
      matchStreak,
      onAddScore,
      questions.length,
      roundPairs,
      roundStartIndex,
      scheduleTimeout,
    ]
  );

  const handleSelectLeft = (pairKey, hanzi) => {
    if (isRoundTransitioning || isFinished || matchedIds.includes(pairKey) || mismatchPair) {
      return;
    }
    if (hanzi) {
      speakChinese(hanzi);
    }

    if (selectedRightId) {
      setSelectedLeftId(pairKey);
      evaluatePair(pairKey, selectedRightId);
    } else {
      setSelectedLeftId((prev) => (prev === pairKey ? null : pairKey));
    }
  };

  const handleSelectRight = (pairKey) => {
    if (isRoundTransitioning || isFinished || matchedIds.includes(pairKey) || mismatchPair) {
      return;
    }

    if (selectedLeftId) {
      setSelectedRightId(pairKey);
      evaluatePair(selectedLeftId, pairKey);
    } else {
      setSelectedRightId((prev) => (prev === pairKey ? null : pairKey));
    }
  };

  if (!questions.length && !isFinished) {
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
        title="Hoàn thành Nối Cột Siêu Tốc!"
        scoreEarned={sessionScore}
        correctCount={correctCount}
        totalQuestions={questions.length}
        onRestart={startNewGame}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  const totalRounds = Math.max(1, Math.ceil(questions.length / PAIRS_PER_ROUND));
  const currentRoundNumber = Math.min(
    totalRounds,
    Math.floor(roundStartIndex / PAIRS_PER_ROUND) + 1
  );

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
      {/* Thanh trạng thái & nút điều khiển */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-500">
            <Link2 className="w-3.5 h-3.5" />
            <span>
              Vòng {currentRoundNumber} / {totalRounds} • Đã nối {correctCount} / {questions.length} từ
            </span>
            {matchStreak > 1 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                <Flame className="w-3 h-3 text-amber-600" /> {matchStreak}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Bấm 1 thẻ <strong>Chữ Hán</strong> bên trái rồi bấm 1 thẻ <strong>Nghĩa tiếng Việt</strong> bên phải để nối cặp.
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
            onClick={startNewGame}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Chơi lại lượt</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`rounded-2xl px-4 py-2.5 text-sm font-semibold border ${
            statusType === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusType === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          {statusMessage}
        </div>
      )}

      {/* Bảng nối 2 cột */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Cột trái: Chữ Hán */}
        <div className="rounded-2xl bg-indigo-50/50 border border-indigo-100 p-4 space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
            Cột trái • Chữ Hán &amp; Phát âm
          </div>
          <div className="space-y-2.5">
            {roundPairs.map((item) => {
              const isMatched = matchedIds.includes(item.pairKey);
              const isSelected = selectedLeftId === item.pairKey;
              const isMismatch = mismatchPair?.leftId === item.pairKey;
              const displayHanzi = toReadableText(item.hanzi);
              const displayPinyin =
                toReadableText(item.pinyin) ||
                autoDetectHanziPinyin(displayHanzi, pinyinLookup);

              let cardStyle =
                'bg-white border-indigo-200 text-indigo-950 hover:border-indigo-400';
              if (isMatched) {
                cardStyle =
                  'bg-emerald-50 border-emerald-400 text-emerald-900 opacity-90';
              } else if (isMismatch) {
                cardStyle = 'bg-rose-50 border-rose-400 text-rose-800';
              } else if (isSelected) {
                cardStyle =
                  'bg-indigo-600 border-indigo-600 text-white shadow-sm scale-[1.01]';
              }

              return (
                <button
                  key={`left-${item.pairKey}`}
                  type="button"
                  disabled={isMatched}
                  onClick={() => handleSelectLeft(item.pairKey, displayHanzi)}
                  className={`w-full rounded-2xl border-2 px-4 py-3 flex items-center justify-between gap-3 text-left transition cursor-pointer ${cardStyle}`}
                >
                  <div>
                    <div className="text-2xl font-black leading-tight">{displayHanzi}</div>
                    {!hidePinyin && displayPinyin && (
                      <div
                        className={`text-xs font-semibold mt-0.5 ${
                          isSelected
                            ? 'text-indigo-100'
                            : isMatched
                              ? 'text-emerald-700'
                              : 'text-sky-600'
                        }`}
                      >
                        {displayPinyin}
                      </div>
                    )}
                  </div>

                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      if (displayHanzi) speakChinese(displayHanzi);
                    }}
                    title="Nghe phát âm"
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isMatched
                        ? 'bg-emerald-100 text-emerald-700'
                        : isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-indigo-50 text-indigo-600'
                    }`}
                  >
                    {isMatched ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cột phải: Nghĩa tiếng Việt + Emoji */}
        <div className="rounded-2xl bg-amber-50/50 border border-amber-200/70 p-4 space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-800">
            Cột phải • Nghĩa &amp; Gợi ý
          </div>
          <div className="space-y-2.5">
            {rightColumnItems.map((item) => {
              const isMatched = matchedIds.includes(item.pairKey);
              const isSelected = selectedRightId === item.pairKey;
              const isMismatch = mismatchPair?.rightId === item.pairKey;

              let cardStyle =
                'bg-white border-amber-200 text-slate-800 hover:border-amber-400';
              if (isMatched) {
                cardStyle =
                  'bg-emerald-50 border-emerald-400 text-emerald-900 opacity-90';
              } else if (isMismatch) {
                cardStyle = 'bg-rose-50 border-rose-400 text-rose-800';
              } else if (isSelected) {
                cardStyle =
                  'bg-amber-500 border-amber-500 text-white shadow-sm scale-[1.01]';
              }

              return (
                <button
                  key={`right-${item.pairKey}`}
                  type="button"
                  disabled={isMatched}
                  onClick={() => handleSelectRight(item.pairKey)}
                  className={`w-full rounded-2xl border-2 px-4 py-3 flex items-center justify-between gap-3 text-left transition cursor-pointer ${cardStyle}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-2xl shrink-0">{item.emoji || '📌'}</span>
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-extrabold truncate">
                        {item.meaning}
                      </div>
                      <div
                        className={`text-[11px] font-semibold truncate ${
                          isSelected
                            ? 'text-amber-50'
                            : isMatched
                              ? 'text-emerald-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {item.category || 'Chung'}
                      </div>
                    </div>
                  </div>

                  {isMatched && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}