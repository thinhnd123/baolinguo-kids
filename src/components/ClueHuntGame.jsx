import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Lightbulb,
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

const CLUE_POINTS = [25, 20, 15, 10];

function buildClueQueue(pool = [], limit = 10, allowRepeat = true) {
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

export default function ClueHuntGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  allowRepeatIfShort = DEFAULT_GAME_CONFIG.allowRepeatIfShort,
  onAddScore,
  onChooseOtherMode,
}) {
  const sourcePool = vocabPool.length >= 4 ? vocabPool : allVocab;

  const [sessionKey, setSessionKey] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [clueStage, setClueStage] = useState(1); // 1 -> 4
  const [options, setOptions] = useState([]);
  const [feedback, setFeedback] = useState(null);
  const [isFinished, setIsFinished] = useState(false);
  const [sessionScore, setSessionScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);

  const questions = useMemo(
    () => buildClueQueue(sourcePool, questionLimit, allowRepeatIfShort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sourcePool, questionLimit, allowRepeatIfShort, sessionKey]
  );

  const currentTarget = questions[questionIndex] || null;

  const setupRoundOptions = (target) => {
    if (!target) {
      setOptions([]);
      return;
    }
    const distractorPool = allVocab.length >= 4 ? allVocab : sourcePool;
    const distractors = shuffleArray(
      distractorPool.filter((item) => item.id !== target.id)
    ).slice(0, 3);
    setOptions(shuffleArray([target, ...distractors]));
    setClueStage(1);
    setFeedback(null);
  };

  const startNewSession = () => {
    setQuestionIndex(0);
    setClueStage(1);
    setFeedback(null);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
    setSessionKey((k) => k + 1);
  };

  useEffect(() => {
    setQuestionIndex(0);
    setClueStage(1);
    setFeedback(null);
    setIsFinished(false);
    setSessionScore(0);
    setCorrectCount(0);
  }, [sourcePool, questionLimit]);

  useEffect(() => {
    if (isFinished || !currentTarget) return;
    setupRoundOptions(currentTarget);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTarget, isFinished]);

  if (!questions.length) return null;

  if (isFinished) {
    return (
      <GameSummaryModal
        title="Hoàn thành Truy Tìm Manh Mối!"
        scoreEarned={sessionScore}
        correctCount={correctCount}
        totalQuestions={questions.length}
        onRestart={startNewSession}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  if (!currentTarget) return null;

  const potentialPoints = CLUE_POINTS[Math.min(clueStage - 1, CLUE_POINTS.length - 1)];
  const hanziCharCount = Array.from((currentTarget.hanzi || '').trim()).length;

  const handleRevealNextClue = () => {
    if (feedback || clueStage >= 4) return;
    const nextStage = clueStage + 1;
    setClueStage(nextStage);
    if (nextStage === 3) {
      speakChinese(currentTarget.hanzi, 0.9);
    }
  };

  const handleChooseOption = (option) => {
    if (feedback || isFinished) return;

    if (option.id === currentTarget.id) {
      playSfx('correct');
      fireCelebration();
      setFeedback({
        correct: true,
        chosenId: option.id,
        message: `Phá án thành công (+${potentialPoints} điểm)! ${currentTarget.hanzi} (${currentTarget.pinyin}) = ${currentTarget.meaning}`,
      });
      setSessionScore((s) => s + potentialPoints);
      setCorrectCount((c) => c + 1);
      onAddScore(potentialPoints);
      speakChinese(currentTarget.hanzi, 0.95);
    } else {
      playSfx('wrong');
      setFeedback({
        correct: false,
        chosenId: option.id,
        message: `Chưa đúng rồi! Từ cần tìm là ${currentTarget.hanzi} (${currentTarget.pinyin}) — ${currentTarget.meaning}`,
      });
    }
  };

  const handleNext = () => {
    const nextIdx = questionIndex + 1;
    if (nextIdx >= questions.length) {
      setIsFinished(true);
      return;
    }
    setQuestionIndex(nextIdx);
  };

  const progressPercent = Math.round(
    ((questionIndex + (feedback?.correct ? 1 : 0)) / questions.length) * 100
  );

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm max-w-2xl mx-auto space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
          <span className="uppercase tracking-wider text-indigo-500">
            Câu {questionIndex + 1} / {questions.length} • Thưởng hiện tại: +{potentialPoints} điểm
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600">
          <Search className="w-4 h-4" />
          <span>Truy tìm manh mối ({clueStage}/4)</span>
        </div>

        {!feedback && clueStage < 4 && (
          <button
            type="button"
            onClick={handleRevealNextClue}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold transition cursor-pointer"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>Mở thêm manh mối</span>
          </button>
        )}
      </div>

      <div className="rounded-2xl bg-linear-to-r from-indigo-50 via-sky-50 to-amber-50 border border-indigo-100 p-5 space-y-3">
        <div className="bg-white/85 rounded-xl px-4 py-2.5 border border-indigo-100/80 text-xs sm:text-sm font-semibold text-slate-700">
          <span className="text-indigo-600 font-bold">Manh mối 1:</span> Chủ đề{' '}
          <strong>{currentTarget.category || 'Chung'}</strong> • Gồm{' '}
          <strong>{hanziCharCount}</strong> chữ Hán
        </div>

        {clueStage >= 2 && (
          <div className="bg-white/85 rounded-xl px-4 py-2.5 border border-indigo-100/80 text-xs sm:text-sm font-semibold text-indigo-950">
            <span className="text-emerald-600 font-bold">Manh mối 2 (Nghĩa):</span>{' '}
            {currentTarget.meaning}
          </div>
        )}

        {clueStage >= 3 && (
          <div className="bg-white/85 rounded-xl px-4 py-2.5 border border-indigo-100/80 flex items-center justify-between gap-3">
            <span className="text-xs sm:text-sm font-semibold text-sky-900">
              <span className="text-sky-600 font-bold">Manh mối 3 (Âm thanh):</span> Nghe phát âm
              tiếng Trung
            </span>
            <button
              type="button"
              onClick={() => speakChinese(currentTarget.hanzi, 0.9)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-800 text-xs font-bold cursor-pointer shrink-0"
            >
              <Volume2 className="w-3.5 h-3.5" /> Nghe lại
            </button>
          </div>
        )}

        {clueStage >= 4 && (
          <div className="bg-white/85 rounded-xl px-4 py-2.5 border border-indigo-100/80 text-xs sm:text-sm font-semibold text-amber-950">
            <span className="text-amber-600 font-bold">Manh mối 4 (Pinyin):</span>{' '}
            {currentTarget.pinyin}
          </div>
        )}
      </div>

      {/* 4 lựa chọn CHỈ có chữ Hán */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {options.map((opt) => {
          const isChosen = feedback?.chosenId === opt.id;
          const isAnswer = feedback && opt.id === currentTarget.id;

          let btnClass =
            'bg-slate-50/70 border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 text-slate-800';
          if (isAnswer) {
            btnClass =
              'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-300';
          } else if (isChosen && !feedback.correct) {
            btnClass = 'bg-rose-50 border-rose-500 text-rose-950 ring-2 ring-rose-300';
          }

          return (
            <button
              key={opt.id}
              type="button"
              disabled={Boolean(feedback)}
              onClick={() => handleChooseOption(opt)}
              className={`p-4 rounded-2xl border-2 transition text-left cursor-pointer disabled:cursor-default ${btnClass}`}
            >
              <div className="text-2xl font-extrabold text-indigo-950">{opt.hanzi}</div>
              {feedback && (
                <div className="text-xs font-semibold text-sky-700 mt-0.5">
                  {opt.pinyin} • {opt.meaning}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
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