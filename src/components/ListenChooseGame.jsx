import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, CheckCircle2, XCircle, RotateCcw } from 'lucide-react';
import { speakChinese, playSfx } from '../utils/soundEffects';
import { shuffleArray, fireCelebration } from '../utils/gameHelpers';
import {
  toReadableText,
  buildPinyinLookup,
  autoDetectHanziPinyin,
} from '../utils/pinyinLookup';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import GameSummaryModal from './GameSummaryModal';

function sanitizeExplicitPinyin(rawPinyin) {
  const cleaned = toReadableText(rawPinyin);
  if (!cleaned || cleaned.toLowerCase() === 'pinyin') return '';
  return cleaned;
}

function buildQuestionQueue(pool = [], limit = 10, allowRepeat = true) {
  if (!pool.length) return [];
  const safeLimit = Math.max(1, Number(limit) || 10);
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

export default function ListenChooseGame({
  vocabPool = [],
  allVocab = [],
  streak = 0,
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  allowRepeatIfShort = DEFAULT_GAME_CONFIG.allowRepeatIfShort,
  onCorrectScore,
  onWrongStreakReset,
  onChooseOtherMode,
}) {
  const [sessionKey, setSessionKey] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [listenOptions, setListenOptions] = useState([]);
  const [showTextInListen, setShowTextInListen] = useState(false);
  const [listenFeedback, setListenFeedback] = useState(null);
  const [isFinished, setIsFinished] = useState(false);
  const [sessionScore, setSessionScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);

  const nextTimerRef = useRef(null);
  const speakTimerRef = useRef(null);

  const pinyinLookup = useMemo(
    () => buildPinyinLookup({ vocabPool, allVocab }),
    [allVocab, vocabPool]
  );

  const clearTimers = () => {
    if (nextTimerRef.current) {
      clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    if (speakTimerRef.current) {
      clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
  };

  const questions = useMemo(
    () => buildQuestionQueue(vocabPool, questionLimit, allowRepeatIfShort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vocabPool, questionLimit, allowRepeatIfShort, sessionKey]
  );

  const listenTarget = questions[questionIndex] || null;

  const setupOptionsForTarget = (target) => {
    if (!target) {
      setListenOptions([]);
      return;
    }
    const distractorPool = allVocab.length >= 4 ? allVocab : vocabPool;
    const distractors = shuffleArray(
      distractorPool.filter((item) => item.id !== target.id)
    ).slice(0, 3);
    setListenOptions(shuffleArray([target, ...distractors]));
    setListenFeedback(null);

    const targetHanzi = toReadableText(target.hanzi);
    speakTimerRef.current = setTimeout(() => {
      if (targetHanzi) speakChinese(targetHanzi);
    }, 220);
  };

  const startNewSession = () => {
    clearTimers();
    setQuestionIndex(0);
    setListenFeedback(null);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
    setSessionKey((k) => k + 1);
  };

  useEffect(() => {
    clearTimers();
    setQuestionIndex(0);
    setListenFeedback(null);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
  }, [vocabPool, questionLimit]);

  useEffect(() => {
    if (isFinished || !listenTarget) return;
    setupOptionsForTarget(listenTarget);
    return () => {
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listenTarget, isFinished]);

  useEffect(() => {
    return () => clearTimers();
  }, []);

  if (!questions.length) return null;

  if (isFinished) {
    return (
      <GameSummaryModal
        title="Hoàn thành Nghe & Chọn!"
        scoreEarned={sessionScore}
        correctCount={correctCount}
        totalQuestions={questions.length}
        onRestart={startNewSession}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  if (!listenTarget) return null;

  const targetHanzi = toReadableText(listenTarget.hanzi);
  const targetMeaning = toReadableText(listenTarget.meaning);
  const targetPinyin =
    sanitizeExplicitPinyin(listenTarget.pinyin) ||
    autoDetectHanziPinyin(targetHanzi, pinyinLookup);

  const scheduleAdvanceAfterAnswer = (delayMs) => {
    if (nextTimerRef.current) {
      clearTimeout(nextTimerRef.current);
    }
    nextTimerRef.current = setTimeout(() => {
      const nextIdx = questionIndex + 1;
      if (nextIdx >= questions.length) {
        setIsFinished(true);
      } else {
        setQuestionIndex(nextIdx);
      }
    }, delayMs);
  };

  const handleChooseListenOption = (option) => {
    if (listenFeedback || !listenTarget || isFinished) return;

    if (option.id === listenTarget.id) {
      const gained = 10 + streak * 2;
      playSfx('correct');
      fireCelebration();
      setListenFeedback({
        correct: true,
        message: `Giỏi quá! ${targetHanzi}${targetPinyin ? ` (${targetPinyin})` : ''} = ${targetMeaning}`,
      });
      setSessionScore((s) => s + gained);
      setCorrectCount((c) => c + 1);
      onCorrectScore?.(gained);
      scheduleAdvanceAfterAnswer(1450);
    } else {
      playSfx('wrong');
      setListenFeedback({
        correct: false,
        message: `Chưa đúng rồi, đáp án là ${targetHanzi}${targetPinyin ? ` (${targetPinyin} — ${targetMeaning})` : ` (${targetMeaning})`}`,
      });
      onWrongStreakReset?.();
      scheduleAdvanceAfterAnswer(1700);
    }
  };

  const progressPercent = Math.round(
    ((questionIndex + (listenFeedback?.correct ? 1 : 0)) / questions.length) * 100
  );

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm text-center space-y-6">
      {/* Thanh tiến độ số câu của lượt */}
      <div className="space-y-2 text-left">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
          <span className="uppercase tracking-wider text-indigo-500">
            Câu {questionIndex + 1} / {questions.length}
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

      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-indigo-500">
          Nghe âm thanh và chọn đáp án
        </span>
        <button
          type="button"
          onClick={() => setShowTextInListen((v) => !v)}
          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
        >
          {showTextInListen ? 'Ẩn chữ gợi ý' : 'Hiện chữ gợi ý'}
        </button>
      </div>

      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={() => targetHanzi && speakChinese(targetHanzi)}
          className="w-24 h-24 rounded-full bg-linear-to-tr from-indigo-500 to-sky-400 text-white flex items-center justify-center shadow-lg hover:scale-105 transition cursor-pointer"
          title="Bấm để nghe lại"
        >
          <Volume2 className="w-11 h-11" />
        </button>
        <p className="text-sm text-slate-500">Bấm vào loa để nghe lại phát âm tiếng Trung</p>
        {showTextInListen && (
          <div className="px-4 py-2 rounded-2xl bg-indigo-50 text-indigo-900 font-bold text-xl">
            {targetHanzi}
            {targetPinyin && (
              <span className="text-sm font-normal text-sky-600 ml-2">({targetPinyin})</span>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl mx-auto">
        {listenOptions.map((opt) => (
          <button
            key={opt.id}
            type="button"
            disabled={Boolean(listenFeedback)}
            onClick={() => handleChooseListenOption(opt)}
            className="p-5 rounded-2xl border-2 border-slate-100 hover:border-indigo-400 bg-slate-50/70 hover:bg-indigo-50/50 transition flex items-center gap-4 text-left cursor-pointer disabled:cursor-default"
          >
            <span className="text-4xl">{opt.emoji}</span>
            <div className="font-bold text-lg text-slate-800">{toReadableText(opt.meaning)}</div>
          </button>
        ))}
      </div>

      {listenFeedback && (
        <div
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold ${
            listenFeedback.correct ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
          }`}
        >
          {listenFeedback.correct ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <XCircle className="w-4 h-4" />
          )}
          <span>{listenFeedback.message}</span>
        </div>
      )}
    </div>
  );
}