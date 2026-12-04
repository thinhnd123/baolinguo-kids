import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  X,
  Volume2,
  ArrowRight,
  RotateCcw,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { speakChinese, playSfx } from '../utils/soundEffects';
import { shuffleArray, fireCelebration } from '../utils/gameHelpers';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import GameSummaryModal from './GameSummaryModal';

function buildTrueFalseQueue(pool = [], allPool = [], limit = 10, allowRepeat = true) {
  const base = pool.length >= 2 ? pool : allPool;
  const distractorSource = allPool.length >= 2 ? allPool : base;
  if (!base.length) return [];

  const safeLimit = Math.max(1, Number(limit) || 10);
  const rawList = [];

  if (!allowRepeat) {
    const picked = shuffleArray(base).slice(0, Math.min(safeLimit, base.length));
    rawList.push(...picked);
  } else {
    while (rawList.length < safeLimit) {
      const chunk = shuffleArray(base);
      for (const item of chunk) {
        rawList.push(item);
        if (rawList.length >= safeLimit) break;
      }
    }
  }

  return rawList.map((vocab, idx) => {
    const isActuallyTrue = Math.random() < 0.5;
    if (isActuallyTrue) {
      return {
        uid: `tf-${vocab.id}-${idx}`,
        vocab,
        shownHanzi: vocab.hanzi,
        shownPinyin: vocab.pinyin,
        shownMeaning: vocab.meaning,
        shownEmoji: vocab.emoji,
        isTrue: true,
        reason: `Đúng! ${vocab.hanzi} (${vocab.pinyin}) có nghĩa là "${vocab.meaning}".`,
      };
    }

    const others = distractorSource.filter((d) => d.id !== vocab.id);
    const trapWord = others.length
      ? others[Math.floor(Math.random() * others.length)]
      : vocab;

    const trapType = Math.random() < 0.5 ? 'meaning' : 'pinyin';
    if (trapType === 'meaning') {
      return {
        uid: `tf-${vocab.id}-${idx}`,
        vocab,
        shownHanzi: vocab.hanzi,
        shownPinyin: vocab.pinyin,
        shownMeaning: trapWord.meaning,
        shownEmoji: trapWord.emoji,
        isTrue: false,
        reason: `Sai rồi! ${vocab.hanzi} (${vocab.pinyin}) nghĩa là "${vocab.meaning}", không phải "${trapWord.meaning}".`,
      };
    }

    return {
      uid: `tf-${vocab.id}-${idx}`,
      vocab,
      shownHanzi: vocab.hanzi,
      shownPinyin: trapWord.pinyin,
      shownMeaning: vocab.meaning,
      shownEmoji: vocab.emoji,
      isTrue: false,
      reason: `Sai rồi! Pinyin của ${vocab.hanzi} là "${vocab.pinyin}", không phải "${trapWord.pinyin}".`,
    };
  });
}

export default function TrueFalseGame({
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
  const [feedback, setFeedback] = useState(null); // { correct: boolean, message: string }
  const [isFinished, setIsFinished] = useState(false);
  const [sessionScore, setSessionScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);

  const speakTimerRef = useRef(null);

  const questions = useMemo(
    () => buildTrueFalseQueue(vocabPool, allVocab, questionLimit, allowRepeatIfShort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vocabPool, allVocab, questionLimit, allowRepeatIfShort, sessionKey]
  );

  const currentQ = questions[questionIndex] || null;

  const startNewSession = () => {
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    setQuestionIndex(0);
    setFeedback(null);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
    setSessionKey((k) => k + 1);
  };

  useEffect(() => {
    setQuestionIndex(0);
    setFeedback(null);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
  }, [vocabPool, allVocab, questionLimit]);

  useEffect(() => {
    if (isFinished || !currentQ) return;
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    speakTimerRef.current = setTimeout(() => {
      speakChinese(currentQ.shownHanzi, 0.95);
    }, 180);

    return () => {
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    };
  }, [currentQ, isFinished]);

  if (!questions.length) return null;

  if (isFinished) {
    return (
      <GameSummaryModal
        title="Hoàn thành Đúng Hay Sai?"
        scoreEarned={sessionScore}
        correctCount={correctCount}
        totalQuestions={questions.length}
        onRestart={startNewSession}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  if (!currentQ) return null;

  const handleAnswer = (userSaysTrue) => {
    if (feedback || isFinished) return;

    const isRight = userSaysTrue === currentQ.isTrue;
    if (isRight) {
      const gained = 10 + streak * 2;
      playSfx('correct');
      fireCelebration();
      setFeedback({
        correct: true,
        message: `Chính xác (+${gained} điểm)! ${currentQ.reason}`,
      });
      setSessionScore((s) => s + gained);
      setCorrectCount((c) => c + 1);
      onCorrectScore?.(gained);
    } else {
      playSfx('wrong');
      setFeedback({
        correct: false,
        message: `Chưa chuẩn rồi! ${currentQ.reason}`,
      });
      onWrongStreakReset?.();
    }
  };

  const handleNext = () => {
    const nextIdx = questionIndex + 1;
    if (nextIdx >= questions.length) {
      setIsFinished(true);
      return;
    }
    setQuestionIndex(nextIdx);
    setFeedback(null);
  };

  const progressPercent = Math.round(
    ((questionIndex + (feedback?.correct ? 1 : 0)) / questions.length) * 100
  );

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm max-w-2xl mx-auto text-center space-y-6">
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
          Phản xạ nhanh: Chữ Hán, Pinyin &amp; Nghĩa có khớp nhau không?
        </span>
        <button
          type="button"
          onClick={() => speakChinese(currentQ.shownHanzi, 0.95)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-semibold cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5" /> Nghe
        </button>
      </div>

      {/* Thẻ cặp ghép cần phán đoán */}
      <div className="rounded-3xl bg-linear-to-br from-indigo-50 via-sky-50 to-amber-50 border-2 border-indigo-100 p-6 space-y-3">
        <div className="text-5xl font-extrabold text-indigo-950">{currentQ.shownHanzi}</div>
        <div className="text-lg font-bold text-sky-700">{currentQ.shownPinyin}</div>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white border border-indigo-100 shadow-2xs">
          <span className="text-2xl">{currentQ.shownEmoji}</span>
          <span className="text-lg font-extrabold text-slate-800">{currentQ.shownMeaning}</span>
        </div>
      </div>

      {/* 2 nút ĐÚNG / SAI */}
      <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
        <button
          type="button"
          disabled={Boolean(feedback)}
          onClick={() => handleAnswer(true)}
          className="py-4 px-5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white font-extrabold text-base shadow transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-default"
        >
          <Check className="w-5 h-5" />
          <span>ĐÚNG</span>
        </button>

        <button
          type="button"
          disabled={Boolean(feedback)}
          onClick={() => handleAnswer(false)}
          className="py-4 px-5 rounded-2xl bg-rose-500 hover:bg-rose-600 disabled:opacity-60 text-white font-extrabold text-base shadow transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-default"
        >
          <X className="w-5 h-5" />
          <span>SAI</span>
        </button>
      </div>

      {/* Phản hồi */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-left ${
            feedback.correct
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
            {feedback.correct ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>

          <button
            type="button"
            onClick={handleNext}
            className={`inline-flex items-center gap-1 px-4 py-2 rounded-xl text-white text-xs sm:text-sm font-semibold cursor-pointer shrink-0 ${
              feedback.correct
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            <span>{questionIndex + 1 >= questions.length ? 'Xem tổng kết' : 'Câu tiếp'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}