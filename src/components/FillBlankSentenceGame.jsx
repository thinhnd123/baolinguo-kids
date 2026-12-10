import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  Eye,
  EyeOff,
  RotateCcw,
  FileText,
  Flame,
  SkipForward,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import { INITIAL_SENTENCES } from '../data/sentenceData';
import { fireCelebration, shuffleArray } from '../utils/gameHelpers';
import { playSfx, speakChinese } from '../utils/soundEffects';
import GameSummaryModal from './GameSummaryModal';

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
      'sentence',
      'label',
      'value',
      'meaning',
      'vietnamese',
      'translation',
      'pinyin',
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

function extractSegmentPinyin(rawSeg, index, sentencePinyinText, segmentCount) {
  if (rawSeg && typeof rawSeg === 'object') {
    const directPinyin = toReadableText(rawSeg.pinyin ?? rawSeg.pinyinText ?? '');
    if (directPinyin) return directPinyin;
  }

  const pyStr = toReadableText(sentencePinyinText);
  if (!pyStr) return '';

  const parts = pyStr.split(/\s+/).filter(Boolean);
  if (parts.length === segmentCount) {
    return parts[index] || '';
  }
  return '';
}

function extractSentenceSegments(sentenceItem) {
  if (!sentenceItem || typeof sentenceItem !== 'object') return [];

  const sentencePinyinText = toReadableText(sentenceItem.pinyin ?? sentenceItem.pinyinText ?? '');
  const arraySources = [sentenceItem.segments, sentenceItem.words, sentenceItem.tokens];

  for (const arr of arraySources) {
    if (Array.isArray(arr) && arr.length > 0) {
      const mapped = arr
        .map((s, idx) => {
          const text = toReadableText(s);
          if (!text) return null;
          return {
            text,
            pinyin: extractSegmentPinyin(s, idx, sentencePinyinText, arr.length),
          };
        })
        .filter(Boolean);

      if (mapped.length > 0) return mapped;
    }
  }

  const rawText = toReadableText(
    sentenceItem.hanzi ??
      sentenceItem.chinese ??
      sentenceItem.sentence ??
      sentenceItem.text ??
      ''
  );

  if (!rawText) return [];

  let rawParts = [];
  if (/[|/]| {2,}/.test(rawText)) {
    rawParts = rawText
      .split(/[|/]+| {2,}/)
      .map((part) => part.trim())
      .filter(Boolean);
  } else {
    const spaceSplit = rawText.split(/\s+/).filter(Boolean);
    if (spaceSplit.length >= 2) {
      rawParts = spaceSplit;
    } else {
      const chars = Array.from(rawText).filter((ch) => !/\s/.test(ch));
      const meaningfulChars = chars.filter((ch) => !/[，。！？、,.!?；;：:"]/.test(ch));
      rawParts = meaningfulChars.length >= 2 ? meaningfulChars : chars;
    }
  }

  return rawParts.map((text, idx) => ({
    text,
    pinyin: extractSegmentPinyin(null, idx, sentencePinyinText, rawParts.length),
  }));
}

function buildSentenceQueue(sentenceList, limit, allowRepeatIfShort) {
  const basePool =
    Array.isArray(sentenceList) && sentenceList.length > 0
      ? sentenceList
      : INITIAL_SENTENCES;

  if (!Array.isArray(basePool) || basePool.length === 0) return [];

  const validItems = basePool.filter((item) => extractSentenceSegments(item).length >= 2);
  const poolToUse = validItems.length > 0 ? validItems : basePool;

  const targetCount = Math.max(
    1,
    Number(limit) || DEFAULT_GAME_CONFIG.questionLimits.sentence || 8
  );
  const queue = [];

  while (queue.length < targetCount) {
    const chunk = shuffleArray(poolToUse);
    for (const item of chunk) {
      const segments = extractSentenceSegments(item);
      if (segments.length < 2) continue;

      const candidateIndices = segments
        .map((seg, idx) => ({ seg: seg.text, idx }))
        .filter(({ seg }) => !/^[，。！？、,.!?；;：:"]+$/.test(seg));

      const poolIndices =
        candidateIndices.length > 0
          ? candidateIndices.map((x) => x.idx)
          : segments.map((_, idx) => idx);

      const blankIndex = poolIndices[Math.floor(Math.random() * poolIndices.length)];
      const targetSeg = segments[blankIndex];
      const answerText = toReadableText(targetSeg?.text);
      if (!answerText) continue;

      const fullChinese =
        toReadableText(
          item.hanzi ?? item.chinese ?? item.sentence ?? item.text ?? ''
        ) || segments.map((s) => s.text).join('');

      const meaningText =
        toReadableText(
          item.meaning ?? item.vietnamese ?? item.translation ?? ''
        ) || 'Dịch nghĩa câu tiếng Trung';

      const pinyinText = toReadableText(item.pinyin ?? item.pinyinText ?? '');

      queue.push({
        ...item,
        id: toReadableText(item.id) || `s-${queue.length}`,
        roundKey: `${toReadableText(item.id) || 's'}-${queue.length}`,
        segments,
        blankIndex,
        answerText,
        answerPinyin: toReadableText(targetSeg?.pinyin),
        fullChinese,
        meaningText,
        pinyinText,
      });

      if (queue.length >= targetCount) break;
    }

    if (!allowRepeatIfShort && poolToUse.length >= targetCount) {
      break;
    }
  }

  return queue;
}

function buildPinyinLookup(allQuestions, vocabPool, allVocab) {
  const map = new Map();

  const register = (word, py) => {
    const cleanWord = toReadableText(word).toLowerCase();
    const cleanPy = toReadableText(py);
    if (cleanWord && cleanPy && !map.has(cleanWord)) {
      map.set(cleanWord, cleanPy);
    }
  };

  for (const v of [...(vocabPool || []), ...(allVocab || [])]) {
    register(v?.hanzi ?? v, v?.pinyin);
  }

  for (const q of allQuestions || []) {
    for (const seg of q.segments || []) {
      register(seg?.text, seg?.pinyin);
    }
  }

  return map;
}

function buildChoicesForQuestion(question, allQuestions, vocabPool, allVocab, pinyinMap) {
  const correctAnswer = toReadableText(question?.answerText);
  if (!correctAnswer) return [];

  const distractors = [];
  const seen = new Set([correctAnswer.toLowerCase()]);

  for (const q of shuffleArray(allQuestions || [])) {
    if (q.roundKey === question.roundKey) continue;
    for (const seg of shuffleArray(q.segments || [])) {
      const clean = toReadableText(seg?.text ?? seg);
      if (
        clean &&
        !/^[，。！？、,.!?；;：:"]+$/.test(clean) &&
        !seen.has(clean.toLowerCase())
      ) {
        seen.add(clean.toLowerCase());
        distractors.push(clean);
        if (distractors.length >= 3) break;
      }
    }
    if (distractors.length >= 3) break;
  }

  if (distractors.length < 3) {
    const combinedVocab = [...(vocabPool || []), ...(allVocab || [])];
    for (const v of shuffleArray(combinedVocab)) {
      const hanzi = toReadableText(v?.hanzi ?? v);
      if (hanzi && !seen.has(hanzi.toLowerCase())) {
        seen.add(hanzi.toLowerCase());
        distractors.push(hanzi);
        if (distractors.length >= 3) break;
      }
    }
  }

  return shuffleArray([correctAnswer, ...distractors.slice(0, 3)]).map((text) => ({
    text,
    pinyin:
      text.toLowerCase() === correctAnswer.toLowerCase() && question.answerPinyin
        ? question.answerPinyin
        : pinyinMap.get(text.toLowerCase()) || '',
  }));
}

export default function FillBlankSentenceGame({
  sentenceList = INITIAL_SENTENCES,
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.sentence,
  allowRepeatIfShort = DEFAULT_GAME_CONFIG.allowRepeatIfShort,
  onAddScore,
  onChooseOtherMode,
}) {
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState(null);
  const [wrongChoices, setWrongChoices] = useState([]);
  const [isSolved, setIsSolved] = useState(false);
  const [hidePinyin, setHidePinyin] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusType, setStatusType] = useState('neutral');
  const [correctCount, setCorrectCount] = useState(0);
  const [sessionScore, setSessionScore] = useState(0);
  const [streakCount, setStreakCount] = useState(0);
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

  const advanceToNextOrFinish = useCallback(
    (nextIdx) => {
      clearAllTimers();
      if (nextIdx >= questions.length) {
        playSfx('powerup');
        fireCelebration();
        setIsFinished(true);
      } else {
        setSelectedChoice(null);
        setWrongChoices([]);
        setIsSolved(false);
        setStatusMessage('');
        setStatusType('neutral');
        setCurrentIndex(nextIdx);
      }
    },
    [clearAllTimers, questions.length]
  );

  const startNewRound = useCallback(() => {
    clearAllTimers();
    const nextQueue = buildSentenceQueue(
      sentenceList,
      questionLimit,
      allowRepeatIfShort
    );
    setQuestions(nextQueue);
    setCurrentIndex(0);
    setSelectedChoice(null);
    setWrongChoices([]);
    setIsSolved(false);
    setStatusMessage('');
    setStatusType('neutral');
    setCorrectCount(0);
    setSessionScore(0);
    setStreakCount(0);
    setIsFinished(false);
  }, [allowRepeatIfShort, clearAllTimers, questionLimit, sentenceList]);

  useEffect(() => {
    startNewRound();
    return () => clearAllTimers();
  }, [startNewRound, clearAllTimers]);

  const pinyinMap = useMemo(
    () => buildPinyinLookup(questions, vocabPool, allVocab),
    [allVocab, questions, vocabPool]
  );

  const choices = useMemo(() => {
    if (!currentQuestion) return [];
    return buildChoicesForQuestion(
      currentQuestion,
      questions,
      vocabPool,
      allVocab,
      pinyinMap
    );
  }, [allVocab, currentQuestion, pinyinMap, questions, vocabPool]);

  const handleSelectChoice = (choiceText) => {
    const cleanChoice = toReadableText(choiceText);
    const cleanAnswer = toReadableText(currentQuestion?.answerText);
    if (!currentQuestion || isSolved || isFinished || !cleanChoice) return;
    if (wrongChoices.includes(cleanChoice)) return;

    const isCorrect = cleanChoice.toLowerCase() === cleanAnswer.toLowerCase();

    if (isCorrect) {
      const nextStreak = streakCount + 1;
      const earned = 15 + Math.min(15, (nextStreak - 1) * 5);

      playSfx('correct');
      if (currentQuestion.fullChinese) {
        speakChinese(currentQuestion.fullChinese);
      }
      setSelectedChoice(cleanChoice);
      setIsSolved(true);
      setStreakCount(nextStreak);
      setCorrectCount((c) => c + 1);
      setSessionScore((s) => s + earned);
      if (typeof onAddScore === 'function') {
        onAddScore(earned);
      }
      setStatusType('success');
      setStatusMessage(
        `Chính xác! Điền "${cleanAnswer}" hoàn chỉnh câu (+${earned} điểm).`
      );

      scheduleTimeout(() => {
        advanceToNextOrFinish(currentIndex + 1);
      }, 850);
    } else {
      playSfx('wrong');
      setStreakCount(0);
      setWrongChoices((prev) => [...prev, cleanChoice]);
      setStatusType('error');
      setStatusMessage(
        `"${cleanChoice}" chưa phù hợp với chỗ trống. Hãy thử chọn lại!`
      );
    }
  };

  if (!currentQuestion && !isFinished) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-indigo-100 shadow-sm text-center space-y-3">
        <p className="text-base font-bold text-indigo-950">Chưa có dữ liệu câu để bắt đầu</p>
        <p className="text-sm text-slate-500">
          Hãy kiểm tra kho câu mẫu hoặc thêm câu mới để luyện điền từ vào chỗ trống.
        </p>
      </div>
    );
  }

  if (isFinished) {
    return (
      <GameSummaryModal
        title="Hoàn thành Điền Từ Vào Chỗ Trống!"
        scoreEarned={sessionScore}
        correctCount={correctCount}
        totalQuestions={questions.length}
        onRestart={startNewRound}
        onChooseOtherMode={onChooseOtherMode}
      />
    );
  }

  const displayMeaning = toReadableText(currentQuestion.meaningText) || 'Dịch nghĩa câu tiếng Trung';
  const displayPinyin = toReadableText(currentQuestion.pinyinText);
  const displayAnswer = toReadableText(currentQuestion.answerText);
  const blankHintPinyin =
    currentQuestion.answerPinyin || pinyinMap.get(displayAnswer.toLowerCase()) || '';

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
      {/* Thanh trạng thái & điều khiển */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-500">
            <FileText className="w-3.5 h-3.5" />
            <span>
              Câu {currentIndex + 1} / {questions.length} • Đúng {correctCount} câu
            </span>
            {streakCount > 1 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                <Flame className="w-3 h-3 text-amber-600" /> {streakCount}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Đọc nghĩa tiếng Việt và chọn từ thích hợp điền vào ô <strong>[ ___ ]</strong> trong câu.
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
            onClick={() => advanceToNextOrFinish(currentIndex + 1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold transition cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
            <span>Câu tiếp theo</span>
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

      {/* Thẻ gợi ý nghĩa & phát âm câu */}
      <div className="rounded-2xl bg-linear-to-r from-indigo-50 via-sky-50 to-amber-50 border border-indigo-100 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-indigo-600">
            Nghĩa tiếng Việt của câu
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-indigo-950">
            {displayMeaning}
          </h2>
          {!hidePinyin && displayPinyin && (
            <p className="text-xs sm:text-sm font-semibold text-sky-700">
              Pinyin câu: {displayPinyin}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => speakChinese(currentQuestion.fullChinese)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-2xs transition cursor-pointer"
        >
          <Volume2 className="w-4 h-4" />
          <span>Nghe câu mẫu</span>
        </button>
      </div>

      {/* Câu chứa chỗ trống */}
      <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-center gap-2.5 text-indigo-950 leading-relaxed">
          {currentQuestion.segments.map((seg, idx) => {
            const segText = toReadableText(seg?.text ?? seg);
            if (!segText) return null;

            const segPinyin =
              toReadableText(seg?.pinyin) || pinyinMap.get(segText.toLowerCase()) || '';
            const isBlank = idx === currentQuestion.blankIndex;

            if (!isBlank) {
              return (
                <div
                  key={`${currentQuestion.roundKey}-seg-${idx}`}
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 shadow-2xs flex flex-col items-center justify-center"
                >
                  <span className="text-xl sm:text-2xl font-black">{segText}</span>
                  {!hidePinyin && segPinyin && (
                    <span className="text-[11px] font-semibold text-sky-600 mt-0.5">
                      {segPinyin}
                    </span>
                  )}
                </div>
              );
            }

            return (
              <div
                key={`${currentQuestion.roundKey}-blank-${idx}`}
                className={`min-w-24 px-4 py-1.5 rounded-2xl border-2 flex flex-col items-center justify-center transition ${
                  isSolved
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                    : 'bg-amber-50 border-dashed border-amber-400 text-amber-800'
                }`}
              >
                <span className="text-xl sm:text-2xl font-black">
                  {isSolved ? toReadableText(selectedChoice) || displayAnswer : '___'}
                </span>
                {!hidePinyin && (isSolved ? blankHintPinyin : blankHintPinyin || 'gợi ý') && (
                  <span className="text-[11px] font-semibold text-amber-700 mt-0.5">
                    {isSolved ? blankHintPinyin : blankHintPinyin ? `(${blankHintPinyin})` : ''}
                  </span>
                )}
              </div>
            );
          })}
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

      {/* 4 phương án điền từ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {choices.map((choiceObj, idx) => {
          const choiceText = toReadableText(choiceObj?.text ?? choiceObj);
          if (!choiceText) return null;

          const choicePinyin = toReadableText(choiceObj?.pinyin);
          const isWrong = wrongChoices.includes(choiceText);
          const isRightChoice =
            isSolved && choiceText.toLowerCase() === displayAnswer.toLowerCase();

          let btnStyle =
            'bg-white hover:bg-indigo-50/70 border-indigo-200 hover:border-indigo-400 text-indigo-950';
          if (isRightChoice) {
            btnStyle = 'bg-emerald-50 border-emerald-500 text-emerald-900';
          } else if (isWrong) {
            btnStyle =
              'bg-rose-50/80 border-rose-300 text-rose-500 opacity-70 cursor-not-allowed';
          }

          return (
            <button
              key={`${currentQuestion.roundKey}-choice-${idx}`}
              type="button"
              disabled={isSolved || isWrong}
              onClick={() => handleSelectChoice(choiceText)}
              className={`rounded-2xl border-2 px-5 py-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer ${btnStyle}`}
            >
              <div>
                <div className="text-xl sm:text-2xl font-black leading-tight">{choiceText}</div>
                {!hidePinyin && choicePinyin && (
                  <div className="text-xs font-semibold text-sky-600 mt-0.5">
                    {choicePinyin}
                  </div>
                )}
              </div>
              {isRightChoice && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
              {isWrong && <XCircle className="w-5 h-5 text-rose-500 shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}