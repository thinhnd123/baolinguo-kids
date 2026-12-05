import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, RotateCcw, Flame, Lightbulb, Sparkles, SkipForward } from 'lucide-react';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import { fireCelebration, normalizePinyin, shuffleArray } from '../utils/gameHelpers';
import { playSfx, speakChinese } from '../utils/soundEffects';
import GameSummaryModal from './GameSummaryModal';

const MAX_LIVES = 6;
const PINYIN_LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');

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

function getTargetPinyinChars(item) {
  const raw = item?.pinyinPlain || normalizePinyin(item?.pinyin || '');
  return raw
    .toLowerCase()
    .split('')
    .filter((ch) => /[a-z0-9]/.test(ch));
}

function getTargetHanziChars(item) {
  return Array.from((item?.hanzi || '').trim()).filter((ch) => !/\s/.test(ch));
}

function buildHanziChoices(targetHanziChars, vocabPool, allVocab) {
  const uniqueTarget = Array.from(new Set(targetHanziChars));
  const combined = [...(vocabPool || []), ...(allVocab || [])];
  const distractors = [];
  const seen = new Set(uniqueTarget);

  for (const item of shuffleArray(combined)) {
    const chars = Array.from((item?.hanzi || '').trim());
    for (const ch of chars) {
      if (ch && !/\s/.test(ch) && !seen.has(ch)) {
        seen.add(ch);
        distractors.push(ch);
        if (distractors.length >= 6) break;
      }
    }
    if (distractors.length >= 6) break;
  }

  return shuffleArray([...uniqueTarget, ...distractors]);
}

export default function WordGuessGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  allowRepeatIfShort = DEFAULT_GAME_CONFIG.allowRepeatIfShort,
  onAddScore,
  onChooseOtherMode,
}) {
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [guessedChars, setGuessedChars] = useState([]);
  const [livesLeft, setLivesLeft] = useState(MAX_LIVES);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusType, setStatusType] = useState('neutral'); // 'neutral' | 'success' | 'error'
  const [correctCount, setCorrectCount] = useState(0);
  const [sessionScore, setSessionScore] = useState(0);
  const [winStreak, setWinStreak] = useState(0);
  const [isRoundLocked, setIsRoundLocked] = useState(false);
  const [isFinished, setIsFinished] = useState(false);

  const timersRef = useRef([]);
  const currentQuestion = questions[currentIndex] || null;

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

  const startNewSession = useCallback(() => {
    clearAllTimers();
    const nextQueue = buildQuestionQueue(
      vocabPool,
      allVocab,
      questionLimit,
      allowRepeatIfShort
    );
    setQuestions(nextQueue);
    setCurrentIndex(0);
    setGuessedChars([]);
    setLivesLeft(MAX_LIVES);
    setStatusMessage('');
    setStatusType('neutral');
    setCorrectCount(0);
    setSessionScore(0);
    setWinStreak(0);
    setIsRoundLocked(false);
    setIsFinished(false);

    if (nextQueue[0]?.hanzi) {
      speakChinese(nextQueue[0].hanzi);
    }
  }, [allowRepeatIfShort, allVocab, clearAllTimers, questionLimit, vocabPool]);

  useEffect(() => {
    startNewSession();
    return () => clearAllTimers();
  }, [startNewSession, clearAllTimers]);

  const targetHanziChars = useMemo(
    () => (currentQuestion ? getTargetHanziChars(currentQuestion) : []),
    [currentQuestion]
  );

  const targetPinyinChars = useMemo(
    () => (currentQuestion ? getTargetPinyinChars(currentQuestion) : []),
    [currentQuestion]
  );

  const hanziChoices = useMemo(
    () =>
      currentQuestion
        ? buildHanziChoices(targetHanziChars, vocabPool, allVocab)
        : [],
    [allVocab, currentQuestion, targetHanziChars, vocabPool]
  );

  const advanceToNextOrFinish = useCallback(
    (nextIdx) => {
      clearAllTimers();
      if (nextIdx >= questions.length) {
        playSfx('powerup');
        fireCelebration();
        setIsFinished(true);
      } else {
        setGuessedChars([]);
        setLivesLeft(MAX_LIVES);
        setStatusMessage('');
        setStatusType('neutral');
        setIsRoundLocked(false);
        setCurrentIndex(nextIdx);
        if (questions[nextIdx]?.hanzi) {
          speakChinese(questions[nextIdx].hanzi);
        }
      }
    },
    [clearAllTimers, questions]
  );

  const handleManualNext = () => {
    if (!questions.length || isFinished) return;
    advanceToNextOrFinish(currentIndex + 1);
  };

  const handleGuessChar = (rawChar) => {
    if (!currentQuestion || isRoundLocked || isFinished) return;
    const ch = String(rawChar || '').toLowerCase();
    if (!ch || guessedChars.includes(ch)) return;

    const nextGuessed = [...guessedChars, ch];
    setGuessedChars(nextGuessed);

    const matchesHanzi = targetHanziChars.some(
      (item) => item.toLowerCase() === ch
    );
    const matchesPinyin = targetPinyinChars.includes(ch);

    if (matchesHanzi || matchesPinyin) {
      playSfx('correct');

      const allHanziRevealed =
        targetHanziChars.length > 0 &&
        targetHanziChars.every((item) => nextGuessed.includes(item.toLowerCase()));

      if (allHanziRevealed) {
        const nextStreak = winStreak + 1;
        const earned = 15 + Math.min(15, (nextStreak - 1) * 5);

        speakChinese(currentQuestion.hanzi);
        setWinStreak(nextStreak);
        setCorrectCount((c) => c + 1);
        setSessionScore((s) => s + earned);
        if (typeof onAddScore === 'function') {
          onAddScore(earned);
        }
        setStatusType('success');
        setStatusMessage(
          `Giải mã thành công "${currentQuestion.hanzi}" (${currentQuestion.pinyin}) +${earned} điểm!`
        );
        setIsRoundLocked(true);

        scheduleTimeout(() => {
          advanceToNextOrFinish(currentIndex + 1);
        }, 750);
      } else {
        setStatusType('success');
        setStatusMessage(`Mở đúng ký tự "${rawChar}"! Tiếp tục tìm các ô Chữ Hán còn lại.`);
      }
    } else {
      const nextLives = livesLeft - 1;
      playSfx('wrong');
      setLivesLeft(nextLives);
      setWinStreak(0);

      if (nextLives <= 0) {
        setStatusType('error');
        setStatusMessage(
          `Hết đèn lồng! Đáp án là "${currentQuestion.hanzi}" (${currentQuestion.pinyin} - ${currentQuestion.meaning}).`
        );
        setIsRoundLocked(true);
        scheduleTimeout(() => {
          advanceToNextOrFinish(currentIndex + 1);
        }, 1150);
      } else {
        setStatusType('error');
        setStatusMessage(`Ký tự "${rawChar}" chưa có trong từ này. Còn ${nextLives} đèn lồng.`);
      }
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
        title="Hoàn thành Đoán Chữ Hán Ẩn!"
        scoreEarned={sessionScore}
        correctCount={correctCount}
        totalQuestions={questions.length}
        onRestart={startNewSession}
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
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              Từ {currentIndex + 1} / {questions.length} • Đúng {correctCount} từ
            </span>
            {winStreak > 1 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                <Flame className="w-3 h-3 text-amber-600" /> {winStreak}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Chọn đủ các <strong>Chữ Hán</strong> để mở khóa từ vựng (có thể bấm chữ cái Pinyin để gợi ý).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900">
            <span>Đèn lồng:</span>
            <span>
              {Array.from({ length: MAX_LIVES }, (_, idx) =>
                idx < livesLeft ? '🏮' : '⚫'
              ).join('')}
            </span>
          </div>

          <button
            type="button"
            onClick={handleManualNext}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold transition cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
            <span>Câu tiếp theo</span>
          </button>

          <button
            type="button"
            onClick={startNewSession}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Chơi lại lượt</span>
          </button>
        </div>
      </div>

      {/* Thẻ gợi ý nghĩa & phát âm */}
      <div className="rounded-2xl bg-linear-to-r from-indigo-50 via-purple-50 to-amber-50 border border-indigo-100 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-white border border-indigo-100 flex items-center justify-center text-4xl shadow-2xs">
            {currentQuestion.emoji || '🏮'}
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600">
              <Lightbulb className="w-3.5 h-3.5" />
              <span>Gợi ý chủ đề: {currentQuestion.category || 'Chung'}</span>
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

      {/* Hàng ô chữ Hán & ô chữ cái Pinyin */}
      <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-5 space-y-5 text-center">
        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Ô Chữ Hán
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {targetHanziChars.map((ch, idx) => {
              const revealed =
                isRoundLocked || guessedChars.includes(ch.toLowerCase());
              return (
                <div
                  key={`${currentQuestion.roundKey}-hz-${idx}`}
                  className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border-2 flex items-center justify-center text-2xl sm:text-3xl font-black transition ${
                    revealed
                      ? 'bg-white border-indigo-300 text-indigo-950 shadow-2xs'
                      : 'bg-indigo-100/70 border-indigo-200 text-indigo-400'
                  }`}
                >
                  {revealed ? ch : '?'}
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Ô Chữ Cái Pinyin (không dấu thanh)
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {targetPinyinChars.map((ch, idx) => {
              const revealed = isRoundLocked || guessedChars.includes(ch);
              return (
                <div
                  key={`${currentQuestion.roundKey}-py-${idx}`}
                  className={`w-9 h-10 sm:w-10 sm:h-11 rounded-xl border flex items-center justify-center text-sm sm:text-base font-extrabold uppercase transition ${
                    revealed
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-white border-slate-300 text-slate-400'
                  }`}
                >
                  {revealed ? ch : '_'}
                </div>
              );
            })}
          </div>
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

      {/* Bàn phím chọn Chữ Hán */}
      <div className="space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider text-indigo-500">
          Chọn Chữ Hán
        </div>
        <div className="flex flex-wrap gap-2">
          {hanziChoices.map((ch, idx) => {
            const used = guessedChars.includes(ch.toLowerCase());
            return (
              <button
                key={`${currentQuestion.roundKey}-hzbtn-${idx}-${ch}`}
                type="button"
                disabled={used || isRoundLocked}
                onClick={() => handleGuessChar(ch)}
                className={`min-w-12 h-12 px-3.5 rounded-xl border-2 text-xl font-black transition cursor-pointer ${
                  used
                    ? 'bg-slate-100 border-slate-200 text-slate-300 cursor-not-allowed'
                    : 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-950'
                }`}
              >
                {ch}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bàn phím chọn chữ cái Pinyin A-Z */}
      <div className="space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Chọn chữ cái Pinyin
        </div>
        <div className="grid grid-cols-7 sm:grid-cols-9 md:grid-cols-13 gap-1.5">
          {PINYIN_LETTERS.map((letter) => {
            const used = guessedChars.includes(letter);
            return (
              <button
                key={letter}
                type="button"
                disabled={used || isRoundLocked}
                onClick={() => handleGuessChar(letter)}
                className={`h-10 rounded-xl border text-xs sm:text-sm font-extrabold uppercase transition cursor-pointer ${
                  used
                    ? 'bg-slate-100 border-slate-200 text-slate-300 cursor-not-allowed'
                    : 'bg-white hover:bg-sky-50 border-slate-200 hover:border-sky-300 text-slate-700'
                }`}
              >
                {letter}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}