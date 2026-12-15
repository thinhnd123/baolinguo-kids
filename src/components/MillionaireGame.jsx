import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crown,
  Volume2,
  ArrowRight,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Split,
  RefreshCw,
  Users,
  ShieldCheck,
  Flag,
} from 'lucide-react';
import { speakChinese, playSfx } from '../utils/soundEffects';
import { shuffleArray, fireCelebration } from '../utils/gameHelpers';
import {
  toReadableText,
  buildPinyinLookup,
  autoDetectHanziPinyin,
} from '../utils/pinyinLookup';
import GameSummaryModal from './GameSummaryModal';

const PRIZE_LADDER = [
  { level: 1, points: 10, safe: false, tierLabel: 'Khởi động' },
  { level: 2, points: 20, safe: false, tierLabel: 'Khởi động' },
  { level: 3, points: 30, safe: false, tierLabel: 'Khởi động' },
  { level: 4, points: 50, safe: true, tierLabel: 'Mốc an toàn 1' },
  { level: 5, points: 75, safe: false, tierLabel: 'Tăng tốc' },
  { level: 6, points: 100, safe: false, tierLabel: 'Tăng tốc' },
  { level: 7, points: 150, safe: true, tierLabel: 'Mốc an toàn 2' },
  { level: 8, points: 220, safe: false, tierLabel: 'Về đích' },
  { level: 9, points: 300, safe: false, tierLabel: 'Về đích' },
  { level: 10, points: 500, safe: true, tierLabel: 'Đỉnh Triệu Phú' },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

function resolveVocabPinyin(item, pinyinLookup) {
  const direct = toReadableText(item?.pinyin);
  if (direct) return direct;
  const hanzi = toReadableText(item?.hanzi);
  return autoDetectHanziPinyin(hanzi, pinyinLookup);
}

function createMillionaireQuestion(target, distractorPool, levelIndex, pinyinLookup) {
  const others = shuffleArray(distractorPool.filter((v) => v.id !== target.id)).slice(0, 3);
  const rawChoices = shuffleArray([target, ...others]);
  const targetHanzi = toReadableText(target?.hanzi);
  const targetPinyin = resolveVocabPinyin(target, pinyinLookup);
  const targetMeaning = toReadableText(target?.meaning);

  // Tầng 1 (câu 1-3): Cho nghĩa + emoji + âm thanh -> chọn Chữ Hán + Pinyin
  if (levelIndex <= 2) {
    return {
      target,
      targetHanzi,
      targetPinyin,
      targetMeaning,
      tier: 1,
      promptTitle: 'Nghe & nhìn nghĩa, chọn đúng từ tiếng Trung tương ứng:',
      mainDisplay: targetMeaning,
      subDisplay: target.emoji || '💡',
      canPlayAudio: true,
      autoSpeak: true,
      choices: rawChoices.map((item) => {
        const hanzi = toReadableText(item.hanzi);
        return {
          id: item.id,
          primary: hanzi,
          secondary: resolveVocabPinyin(item, pinyinLookup),
          isCorrect: item.id === target.id,
        };
      }),
    };
  }

  // Tầng 2 (câu 4-7): Cho Chữ Hán + âm thanh (ẩn Pinyin) -> chọn Nghĩa tiếng Việt
  if (levelIndex <= 6) {
    return {
      target,
      targetHanzi,
      targetPinyin,
      targetMeaning,
      tier: 2,
      promptTitle: 'Nhìn chữ Hán (đã ẩn Pinyin) và chọn đúng nghĩa tiếng Việt:',
      mainDisplay: targetHanzi,
      subDisplay: `Chủ đề: ${toReadableText(target.category) || 'Chung'}`,
      canPlayAudio: true,
      autoSpeak: true,
      choices: rawChoices.map((item) => ({
        id: item.id,
        primary: toReadableText(item.meaning),
        secondary: item.emoji || '',
        isCorrect: item.id === target.id,
      })),
    };
  }

  // Tầng 3 (câu 8-10): Chỉ cho Chữ Hán (tắt tự đọc) -> chọn đúng Pinyin + Nghĩa
  return {
    target,
    targetHanzi,
    targetPinyin,
    targetMeaning,
    tier: 3,
    promptTitle: 'Thử thách cao cấp: Chọn đúng Pinyin và nghĩa của chữ Hán này:',
    mainDisplay: targetHanzi,
    subDisplay: 'Không tự phát âm ở chặng về đích',
    canPlayAudio: false,
    autoSpeak: false,
    choices: rawChoices.map((item) => ({
      id: item.id,
      primary: resolveVocabPinyin(item, pinyinLookup),
      secondary: toReadableText(item.meaning),
      isCorrect: item.id === target.id,
    })),
  };
}

function buildMillionaireRun(pool = [], allPool = [], pinyinLookup) {
  const safePool = Array.isArray(pool) ? pool : [];
  const safeAllPool = Array.isArray(allPool) ? allPool : [];
  const base = safePool.length >= 4 ? safePool : safeAllPool;
  const distractorSource = safeAllPool.length >= 4 ? safeAllPool : base;
  if (base.length < 4) return [];

  const pickedTargets = [];
  while (pickedTargets.length < PRIZE_LADDER.length) {
    const chunk = shuffleArray(base);
    for (const item of chunk) {
      pickedTargets.push(item);
      if (pickedTargets.length >= PRIZE_LADDER.length) break;
    }
  }

  return pickedTargets.map((target, idx) =>
    createMillionaireQuestion(target, distractorSource, idx, pinyinLookup)
  );
}

export default function MillionaireGame({
  vocabPool = [],
  allVocab = [],
  onAddScore,
  onChooseOtherMode,
}) {
  const [sessionKey, setSessionKey] = useState(0);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [feedback, setFeedback] = useState(null); // { correct: boolean, chosenId: string | number, message: string }
  const [eliminatedIds, setEliminatedIds] = useState([]);
  const [audiencePoll, setAudiencePoll] = useState(null); // [{ letter, percent }]
  const [lifelines, setLifelines] = useState({
    fiftyFifty: true,
    swapQuestion: true,
    audience: true,
  });
  const [isFinished, setIsFinished] = useState(false);
  const [finalAwardedScore, setFinalAwardedScore] = useState(0);
  const [summaryTitle, setSummaryTitle] = useState('Tổng kết Đấu Trường Triệu Phú');
  const [correctCount, setCorrectCount] = useState(0);

  const speakTimerRef = useRef(null);

  const pinyinLookup = useMemo(
    () => buildPinyinLookup({ vocabPool, allVocab }),
    [allVocab, vocabPool]
  );

  const startNewGame = useCallback(() => {
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    const built = buildMillionaireRun(vocabPool, allVocab, pinyinLookup);
    setQuestions(built);
    setCurrentIndex(0);
    setFeedback(null);
    setEliminatedIds([]);
    setAudiencePoll(null);
    setLifelines({
      fiftyFifty: true,
      swapQuestion: true,
      audience: true,
    });
    setIsFinished(false);
    setFinalAwardedScore(0);
    setSummaryTitle('Tổng kết Đấu Trường Triệu Phú');
    setCorrectCount(0);
    setSessionKey((k) => k + 1);
  }, [allVocab, pinyinLookup, vocabPool]);

  useEffect(() => {
    startNewGame();
    return () => {
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    };
  }, [startNewGame]);

  const currentQuestion = questions[currentIndex] || null;
  const currentLadder = PRIZE_LADDER[currentIndex] || PRIZE_LADDER[0];

  useEffect(() => {
    if (isFinished || !currentQuestion || !currentQuestion.autoSpeak) return;
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    speakTimerRef.current = setTimeout(() => {
      if (currentQuestion.targetHanzi) {
        speakChinese(currentQuestion.targetHanzi, 0.9);
      }
    }, 220);

    return () => {
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    };
  }, [currentIndex, sessionKey, isFinished, currentQuestion]);

  const securedScore = useMemo(() => {
    if (currentIndex === 0) return 0;
    return PRIZE_LADDER[currentIndex - 1]?.points || 0;
  }, [currentIndex]);

  const safeFallbackScore = useMemo(() => {
    let safePts = 0;
    for (let i = 0; i < currentIndex; i++) {
      if (PRIZE_LADDER[i]?.safe) {
        safePts = PRIZE_LADDER[i].points;
      }
    }
    return safePts;
  }, [currentIndex]);

  if (!questions.length) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-indigo-100 text-center max-w-xl mx-auto space-y-2">
        <div className="text-base font-bold text-slate-700">
          Cần ít nhất 4 từ vựng trong kho để mở Đấu Trường Triệu Phú.
        </div>
        <p className="text-xs text-slate-500">
          Hãy thêm từ vựng trong tab <strong>Kho từ</strong> rồi thử lại nhé.
        </p>
      </div>
    );
  }

  if (isFinished) {
    return (
      <GameSummaryModal
        title={summaryTitle}
        scoreEarned={finalAwardedScore}
        correctCount={correctCount}
        totalQuestions={PRIZE_LADDER.length}
        onRestart={startNewGame}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  if (!currentQuestion) return null;

  const finishGameWithScore = (pts, titleText) => {
    setFinalAwardedScore(pts);
    setSummaryTitle(titleText);
    if (pts > 0) {
      onAddScore?.(pts);
    }
    setIsFinished(true);
  };

  // Quyền trợ giúp 1: 50/50
  const handleUseFiftyFifty = () => {
    if (!lifelines.fiftyFifty || feedback || eliminatedIds.length > 0) return;
    const wrongChoices = currentQuestion.choices.filter((c) => !c.isCorrect);
    const toRemove = shuffleArray(wrongChoices)
      .slice(0, 2)
      .map((c) => c.id);
    setEliminatedIds(toRemove);
    setLifelines((prev) => ({ ...prev, fiftyFifty: false }));
    playSfx('powerup');
  };

  // Quyền trợ giúp 2: Đổi câu hỏi mới
  const handleUseSwapQuestion = () => {
    if (!lifelines.swapQuestion || feedback) return;
    const base = vocabPool.length >= 4 ? vocabPool : allVocab;
    const distractorSource = allVocab.length >= 4 ? allVocab : base;
    const usedIds = new Set(questions.map((q) => q.target.id));
    const candidates = base.filter((v) => !usedIds.has(v.id));
    const replacementTarget =
      candidates.length > 0
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : base[Math.floor(Math.random() * base.length)];

    const newQ = createMillionaireQuestion(
      replacementTarget,
      distractorSource,
      currentIndex,
      pinyinLookup
    );

    setQuestions((prev) => prev.map((q, idx) => (idx === currentIndex ? newQ : q)));
    setEliminatedIds([]);
    setAudiencePoll(null);
    setLifelines((prev) => ({ ...prev, swapQuestion: false }));
    playSfx('powerup');

    if (newQ.autoSpeak && newQ.targetHanzi) {
      speakChinese(newQ.targetHanzi, 0.9);
    }
  };

  // Quyền trợ giúp 3: Hỏi ý kiến cả lớp
  const handleUseAudiencePoll = () => {
    if (!lifelines.audience || feedback) return;
    const activeChoices = currentQuestion.choices.filter(
      (c) => !eliminatedIds.includes(c.id)
    );

    const baseCorrectShare =
      currentIndex <= 2 ? 72 : currentIndex <= 6 ? 58 : 46;
    const correctShare = Math.min(
      85,
      baseCorrectShare + Math.floor(Math.random() * 12)
    );
    let remaining = 100 - correctShare;

    const wrongActive = activeChoices.filter((c) => !c.isCorrect);
    const sharesMap = {};
    activeChoices.forEach((c) => {
      if (c.isCorrect) sharesMap[c.id] = correctShare;
    });

    wrongActive.forEach((c, i) => {
      if (i === wrongActive.length - 1) {
        sharesMap[c.id] = remaining;
      } else {
        const part = Math.floor(remaining / (wrongActive.length - i));
        sharesMap[c.id] = part;
        remaining -= part;
      }
    });

    const pollData = currentQuestion.choices.map((c, idx) => ({
      letter: OPTION_LETTERS[idx],
      percent: eliminatedIds.includes(c.id) ? 0 : sharesMap[c.id] || 0,
      eliminated: eliminatedIds.includes(c.id),
    }));

    setAudiencePoll(pollData);
    setLifelines((prev) => ({ ...prev, audience: false }));
    playSfx('powerup');
  };

  const handleSelectChoice = (choice) => {
    if (feedback || eliminatedIds.includes(choice.id)) return;

    const { targetHanzi, targetPinyin, targetMeaning } = currentQuestion;
    if (choice.isCorrect) {
      playSfx('correct');
      fireCelebration();
      setCorrectCount((c) => c + 1);
      setFeedback({
        correct: true,
        chosenId: choice.id,
        message: `Chính xác! Bạn đã chinh phục mốc ${currentLadder.points} điểm (${targetHanzi}${targetPinyin ? ` — ${targetPinyin}` : ''}: ${targetMeaning}).`,
      });
      if (targetHanzi) {
        speakChinese(targetHanzi, 0.9);
      }
    } else {
      playSfx('wrong');
      setFeedback({
        correct: false,
        chosenId: choice.id,
        message: `Rất tiếc! Đáp án đúng là ${targetHanzi}${targetPinyin ? ` (${targetPinyin})` : ''} — ${targetMeaning}. Điểm bảo toàn của bạn: ${safeFallbackScore} điểm.`,
      });
    }
  };

  const handleNextStep = () => {
    if (!feedback) return;

    if (!feedback.correct) {
      finishGameWithScore(
        safeFallbackScore,
        safeFallbackScore > 0
          ? `Dừng bước ở Câu ${currentIndex + 1} — Bảo toàn ${safeFallbackScore} điểm!`
          : `Kết thúc ở Câu ${currentIndex + 1} — Thử lại lượt mới nhé!`
      );
      return;
    }

    const nextIdx = currentIndex + 1;
    if (nextIdx >= PRIZE_LADDER.length) {
      playSfx('powerup');
      fireCelebration();
      finishGameWithScore(
        PRIZE_LADDER[PRIZE_LADDER.length - 1].points,
        'Xuất sắc! Chinh phục đỉnh Triệu Phú Tiếng Trung!'
      );
      return;
    }

    setCurrentIndex(nextIdx);
    setFeedback(null);
    setEliminatedIds([]);
    setAudiencePoll(null);
  };

  const handleWalkAway = () => {
    if (feedback || securedScore <= 0) return;
    playSfx('powerup');
    finishGameWithScore(
      securedScore,
      `Dừng cuộc chơi an toàn — Bảo toàn ${securedScore} điểm!`
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Cột trái: Sân khấu câu hỏi & Quyền trợ giúp */}
      <div className="lg:col-span-8 bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
        {/* Thanh trạng thái trên cùng */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">
              <Crown className="w-3.5 h-3.5 text-amber-600" />
              Câu {currentLadder.level} / {PRIZE_LADDER.length} • Mốc {currentLadder.points} điểm
            </span>
            <span className="text-xs font-semibold text-slate-400">
              ({currentLadder.tierLabel})
            </span>
          </div>

          <div className="flex items-center gap-2">
            {securedScore > 0 && !feedback && (
              <button
                type="button"
                onClick={handleWalkAway}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" /> Dừng &amp; nhận {securedScore}đ
              </button>
            )}

            <button
              type="button"
              onClick={startNewGame}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-indigo-600 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Chơi lại
            </button>
          </div>
        </div>

        {/* 3 Quyền trợ giúp */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-500">Quyền trợ giúp (mỗi quyền 1 lần):</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!lifelines.fiftyFifty || Boolean(feedback)}
              onClick={handleUseFiftyFifty}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
                lifelines.fiftyFifty && !feedback
                  ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200 cursor-pointer'
                  : 'bg-slate-100 text-slate-400 border-slate-200 line-through cursor-not-allowed'
              }`}
            >
              <Split className="w-3.5 h-3.5" /> 50/50
            </button>

            <button
              type="button"
              disabled={!lifelines.swapQuestion || Boolean(feedback)}
              onClick={handleUseSwapQuestion}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
                lifelines.swapQuestion && !feedback
                  ? 'bg-sky-50 hover:bg-sky-100 text-sky-700 border-sky-200 cursor-pointer'
                  : 'bg-slate-100 text-slate-400 border-slate-200 line-through cursor-not-allowed'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" /> Đổi câu hỏi
            </button>

            <button
              type="button"
              disabled={!lifelines.audience || Boolean(feedback)}
              onClick={handleUseAudiencePoll}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
                lifelines.audience && !feedback
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 cursor-pointer'
                  : 'bg-slate-100 text-slate-400 border-slate-200 line-through cursor-not-allowed'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> Hỏi cả lớp
            </button>
          </div>
        </div>

        {/* Biểu đồ trợ giúp "Hỏi ý kiến cả lớp" nếu đã kích hoạt */}
        {audiencePoll && (
          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
            <div className="text-xs font-bold text-emerald-900">
              📊 Kết quả khảo sát nhanh từ cả lớp:
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              {audiencePoll.map((item) => (
                <div
                  key={item.letter}
                  className={`p-2 rounded-xl bg-white border border-emerald-100 text-center ${
                    item.eliminated ? 'opacity-35' : ''
                  }`}
                >
                  <div className="text-xs font-extrabold text-slate-700">{item.letter}</div>
                  <div className="w-full h-14 bg-slate-100 rounded-lg my-1 flex items-end justify-center overflow-hidden">
                    <div
                      className="w-full bg-emerald-500 transition-all duration-300"
                      style={{ height: `${item.percent}%` }}
                    />
                  </div>
                  <div className="text-xs font-bold text-emerald-700">{item.percent}%</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Khung câu hỏi trung tâm */}
        <div className="rounded-3xl bg-linear-to-br from-indigo-950 via-indigo-900 to-sky-900 text-white p-6 text-center space-y-3 shadow-md">
          <div className="text-xs font-semibold uppercase tracking-wider text-sky-200">
            {currentQuestion.promptTitle}
          </div>

          <div className="text-4xl sm:text-5xl font-black tracking-wide py-1">
            {currentQuestion.mainDisplay}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-white/10 text-indigo-100">
              {currentQuestion.subDisplay}
            </span>

            {currentQuestion.canPlayAudio && currentQuestion.targetHanzi && (
              <button
                type="button"
                onClick={() => speakChinese(currentQuestion.targetHanzi, 0.9)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-indigo-950 text-xs font-extrabold cursor-pointer transition"
              >
                <Volume2 className="w-3.5 h-3.5" /> Nghe phát âm
              </button>
            )}
          </div>
        </div>

        {/* 4 đáp án A, B, C, D */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {currentQuestion.choices.map((choice, idx) => {
            const isEliminated = eliminatedIds.includes(choice.id);
            const isChosen = feedback?.chosenId === choice.id;
            const isAnswer = feedback && choice.isCorrect;

            let cardStyle =
              'bg-slate-50 border-slate-200 hover:border-indigo-500 hover:bg-indigo-50/60 text-slate-800';
            if (isEliminated) {
              cardStyle =
                'bg-slate-100/60 border-slate-200 text-slate-300 opacity-40 cursor-not-allowed';
            } else if (isAnswer) {
              cardStyle =
                'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-300';
            } else if (isChosen && !feedback.correct) {
              cardStyle = 'bg-rose-50 border-rose-500 text-rose-950 ring-2 ring-rose-300';
            }

            return (
              <button
                key={choice.id}
                type="button"
                disabled={Boolean(feedback) || isEliminated}
                onClick={() => handleSelectChoice(choice)}
                className={`p-4 rounded-2xl border-2 text-left transition flex items-center gap-3.5 cursor-pointer disabled:cursor-default ${cardStyle}`}
              >
                <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white font-black text-sm flex items-center justify-center shrink-0">
                  {OPTION_LETTERS[idx]}
                </span>
                <div className="min-w-0">
                  <div className="text-lg font-extrabold truncate">{choice.primary}</div>
                  {choice.secondary && (
                    <div className="text-xs font-semibold opacity-75 truncate">
                      {choice.secondary}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Phản hồi sau khi chọn đáp án */}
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
              onClick={handleNextStep}
              className={`inline-flex items-center gap-1 px-4 py-2 rounded-xl text-white text-xs sm:text-sm font-semibold cursor-pointer shrink-0 ${
                feedback.correct
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              <span>
                {!feedback.correct
                  ? 'Xem kết quả'
                  : currentIndex + 1 >= PRIZE_LADDER.length
                    ? 'Nhận cúp Triệu Phú'
                    : 'Leo mốc tiếp'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Cột phải: Thang mốc thưởng 10 bậc */}
      <aside className="lg:col-span-4 bg-white rounded-3xl p-5 border border-indigo-100 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 flex items-center gap-1.5">
            <Crown className="w-4 h-4 text-amber-500" /> Thang mốc thưởng
          </span>
          <span className="text-[11px] font-semibold text-slate-400">
            An toàn: {safeFallbackScore}đ
          </span>
        </div>

        <div className="space-y-1.5">
          {[...PRIZE_LADDER].reverse().map((step) => {
            const stepIdx = step.level - 1;
            const isCurrent = stepIdx === currentIndex;
            const isPassed = stepIdx < currentIndex;

            let rowClass = 'bg-slate-50 text-slate-600 border-transparent';
            if (isCurrent) {
              rowClass =
                'bg-amber-400 text-indigo-950 border-amber-500 font-extrabold shadow-2xs scale-[1.01]';
            } else if (isPassed) {
              rowClass = 'bg-emerald-50 text-emerald-800 border-emerald-200 font-bold';
            } else if (step.safe) {
              rowClass = 'bg-indigo-50/70 text-indigo-900 border-indigo-200 font-bold';
            }

            return (
              <div
                key={step.level}
                className={`px-3.5 py-2 rounded-xl border text-xs flex items-center justify-between transition ${rowClass}`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-5 text-right font-mono">{step.level}.</span>
                  <span>{step.safe ? 'Mốc an toàn' : step.tierLabel}</span>
                  {step.safe && <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />}
                </div>
                <span className="font-extrabold">{step.points} đ</span>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}