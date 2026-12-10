import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  Eye,
  EyeOff,
  RotateCcw,
  AlertTriangle,
  Flame,
  SkipForward,
  CheckCircle2,
  Wrench,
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

function collectCandidateWords(sentencePool, vocabPool, allVocab) {
  const words = [];
  const seen = new Set();

  const addWord = (raw) => {
    const clean = toReadableText(raw);
    if (!clean) return;
    if (/^[，。！？、,.!?；;：:"]+$/.test(clean)) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      words.push(clean);
    }
  };

  for (const v of [...(vocabPool || []), ...(allVocab || [])]) {
    addWord(v?.hanzi ?? v);
  }

  for (const item of sentencePool || []) {
    const segs = extractSentenceSegments(item);
    for (const s of segs) {
      addWord(s?.text ?? s);
    }
  }

  const fallbackBank = [
    '我', '你', '他', '她', '们', '吃', '喝', '去', '来', '看',
    '听', '说', '学', '喜欢', '今天', '明天', '水', '茶', '饭', '书',
  ];
  for (const w of fallbackBank) {
    addWord(w);
  }

  return words;
}

function buildErrorSentenceQueue(sentenceList, vocabPool, allVocab, limit, allowRepeatIfShort) {
  const basePool =
    Array.isArray(sentenceList) && sentenceList.length > 0
      ? sentenceList
      : INITIAL_SENTENCES;

  if (!Array.isArray(basePool) || basePool.length === 0) return [];

  const validItems = basePool.filter((item) => extractSentenceSegments(item).length >= 2);
  const poolToUse = validItems.length > 0 ? validItems : basePool;
  const candidateBank = collectCandidateWords(poolToUse, vocabPool, allVocab);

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

      const errorCandidates = segments
        .map((seg, idx) => ({ seg: seg.text, idx }))
        .filter(({ seg }) => !/^[，。！？、,.!?；;：:"]+$/.test(seg));

      const poolIndices =
        errorCandidates.length > 0
          ? errorCandidates.map((x) => x.idx)
          : segments.map((_, idx) => idx);

      const errorIndex = poolIndices[Math.floor(Math.random() * poolIndices.length)];
      const originalSeg = segments[errorIndex];
      const originalWord = toReadableText(originalSeg?.text);
      if (!originalWord) continue;

      const forbiddenSet = new Set(
        segments.map((s) => toReadableText(s?.text).toLowerCase()).filter(Boolean)
      );
      forbiddenSet.add(originalWord.toLowerCase());

      const possibleCorruptions = candidateBank.filter(
        (w) => !forbiddenSet.has(w.toLowerCase())
      );
      const corruptedWord =
        possibleCorruptions.length > 0
          ? possibleCorruptions[Math.floor(Math.random() * possibleCorruptions.length)]
          : originalWord === '错'
            ? '对'
            : '错';

      const displayedSegments = segments.map((seg, idx) =>
        idx === errorIndex
          ? {
              text: corruptedWord,
              pinyin: '',
              isCorruptedSlot: true,
            }
          : {
              ...seg,
              isCorruptedSlot: false,
            }
      );

      const fullCorrectChinese =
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
        id: toReadableText(item.id) || `err-${queue.length}`,
        roundKey: `${toReadableText(item.id) || 'err'}-${queue.length}`,
        displayedSegments,
        errorIndex,
        originalWord,
        originalPinyin: toReadableText(originalSeg?.pinyin),
        corruptedWord,
        fullCorrectChinese,
        meaningText,
        pinyinText,
        candidateBank,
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
    if (q.originalWord && q.originalPinyin) {
      register(q.originalWord, q.originalPinyin);
    }
    for (const seg of q.displayedSegments || []) {
      if (!seg?.isCorruptedSlot) {
        register(seg?.text, seg?.pinyin);
      }
    }
  }

  return map;
}

function buildFixOptions(question, pinyinMap) {
  if (!question) return [];
  const correctWord = toReadableText(question.originalWord);
  if (!correctWord) return [];

  const excluded = new Set([
    correctWord.toLowerCase(),
    toReadableText(question.corruptedWord).toLowerCase(),
  ]);

  const distractors = [];
  for (const word of shuffleArray(question.candidateBank || [])) {
    const clean = toReadableText(word);
    if (clean && !excluded.has(clean.toLowerCase())) {
      excluded.add(clean.toLowerCase());
      distractors.push(clean);
      if (distractors.length >= 3) break;
    }
  }

  return shuffleArray([correctWord, ...distractors.slice(0, 3)]).map((text) => ({
    text,
    pinyin:
      text.toLowerCase() === correctWord.toLowerCase() && question.originalPinyin
        ? question.originalPinyin
        : pinyinMap.get(text.toLowerCase()) || '',
  }));
}

export default function SpotErrorSentenceGame({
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
  const [step, setStep] = useState('find_error'); // 'find_error' | 'fix_error' | 'solved'
  const [wrongTokenIndices, setWrongTokenIndices] = useState([]);
  const [wrongFixChoices, setWrongFixChoices] = useState([]);
  const [fixedWord, setFixedWord] = useState('');
  const [hidePinyin, setHidePinyin] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusType, setStatusType] = useState('neutral'); // 'neutral' | 'success' | 'error'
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
        setStep('find_error');
        setWrongTokenIndices([]);
        setWrongFixChoices([]);
        setFixedWord('');
        setStatusMessage('');
        setStatusType('neutral');
        setCurrentIndex(nextIdx);
      }
    },
    [clearAllTimers, questions.length]
  );

  const startNewRound = useCallback(() => {
    clearAllTimers();
    const nextQueue = buildErrorSentenceQueue(
      sentenceList,
      vocabPool,
      allVocab,
      questionLimit,
      allowRepeatIfShort
    );
    setQuestions(nextQueue);
    setCurrentIndex(0);
    setStep('find_error');
    setWrongTokenIndices([]);
    setWrongFixChoices([]);
    setFixedWord('');
    setStatusMessage('');
    setStatusType('neutral');
    setCorrectCount(0);
    setSessionScore(0);
    setStreakCount(0);
    setIsFinished(false);
  }, [allowRepeatIfShort, allVocab, clearAllTimers, questionLimit, sentenceList, vocabPool]);

  useEffect(() => {
    startNewRound();
    return () => clearAllTimers();
  }, [startNewRound, clearAllTimers]);

  const pinyinMap = useMemo(
    () => buildPinyinLookup(questions, vocabPool, allVocab),
    [allVocab, questions, vocabPool]
  );

  const fixOptions = useMemo(() => {
    if (!currentQuestion) return [];
    return buildFixOptions(currentQuestion, pinyinMap);
  }, [currentQuestion, pinyinMap]);

  const handleSelectToken = (idx) => {
    if (!currentQuestion || isFinished || step !== 'find_error') return;
    if (wrongTokenIndices.includes(idx)) return;

    if (idx === currentQuestion.errorIndex) {
      const spotBonus = 5;
      playSfx('correct');
      setStep('fix_error');
      setSessionScore((s) => s + spotBonus);
      if (typeof onAddScore === 'function') {
        onAddScore(spotBonus);
      }
      setStatusType('success');
      setStatusMessage(
        `Đã phát hiện từ sai "${currentQuestion.corruptedWord}" (+${spotBonus} điểm). Hãy chọn từ đúng để sửa!`
      );
    } else {
      playSfx('wrong');
      setStreakCount(0);
      setWrongTokenIndices((prev) => [...prev, idx]);
      setStatusType('error');
      setStatusMessage('Từ này chưa phải lỗi sai của câu. Hãy đối chiếu với nghĩa tiếng Việt và bấm lại!');
    }
  };

  const handleSelectFixWord = (choiceText) => {
    const cleanChoice = toReadableText(choiceText);
    const cleanOriginal = toReadableText(currentQuestion?.originalWord);
    if (!currentQuestion || isFinished || step !== 'fix_error' || !cleanChoice) return;
    if (wrongFixChoices.includes(cleanChoice)) return;

    if (cleanChoice.toLowerCase() === cleanOriginal.toLowerCase()) {
      const nextStreak = streakCount + 1;
      const earned = 15 + Math.min(15, (nextStreak - 1) * 5);

      playSfx('correct');
      if (currentQuestion.fullCorrectChinese) {
        speakChinese(currentQuestion.fullCorrectChinese);
      }
      setFixedWord(cleanOriginal);
      setStep('solved');
      setStreakCount(nextStreak);
      setCorrectCount((c) => c + 1);
      setSessionScore((s) => s + earned);
      if (typeof onAddScore === 'function') {
        onAddScore(earned);
      }
      setStatusType('success');
      setStatusMessage(
        `Sửa thành công "${currentQuestion.corruptedWord}" → "${cleanOriginal}" (+${earned} điểm)!`
      );

      scheduleTimeout(() => {
        advanceToNextOrFinish(currentIndex + 1);
      }, 900);
    } else {
      playSfx('wrong');
      setStreakCount(0);
      setWrongFixChoices((prev) => [...prev, cleanChoice]);
      setStatusType('error');
      setStatusMessage(`"${cleanChoice}" chưa đúng với nghĩa câu. Hãy chọn từ sửa khác!`);
    }
  };

  if (!currentQuestion && !isFinished) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-indigo-100 shadow-sm text-center space-y-3">
        <p className="text-base font-bold text-indigo-950">Chưa có dữ liệu câu để bắt đầu</p>
        <p className="text-sm text-slate-500">
          Hãy kiểm tra kho câu mẫu hoặc thêm câu mới để luyện sửa lỗi sai trong câu.
        </p>
      </div>
    );
  }

  if (isFinished) {
    return (
      <GameSummaryModal
        title="Hoàn thành Sửa Lỗi Sai Trong Câu!"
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
  const displayOriginal = toReadableText(currentQuestion.originalWord);

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
      {/* Thanh trạng thái & điều khiển */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-500">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            <span>
              Câu {currentIndex + 1} / {questions.length} • Sửa đúng {correctCount} câu
            </span>
            {streakCount > 1 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                <Flame className="w-3 h-3 text-amber-600" /> {streakCount}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">
            {step === 'find_error'
              ? 'Bước 1: Bấm vào từ bị sai nghĩa/ngữ cảnh trong câu tiếng Trung.'
              : step === 'fix_error'
                ? 'Bước 2: Chọn từ đúng phía dưới để thay thế từ bị lỗi.'
                : 'Đã sửa lỗi hoàn chỉnh câu!'}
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

      {/* Thẻ nghĩa chuẩn của câu */}
      <div className="rounded-2xl bg-linear-to-r from-indigo-50 via-sky-50 to-amber-50 border border-indigo-100 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-indigo-600">
            Nghĩa chuẩn của câu
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-indigo-950">
            {displayMeaning}
          </h2>
          {!hidePinyin && displayPinyin && (
            <p className="text-xs sm:text-sm font-semibold text-sky-700">
              Pinyin chuẩn: {displayPinyin}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => speakChinese(currentQuestion.fullCorrectChinese)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-2xs transition cursor-pointer"
        >
          <Volume2 className="w-4 h-4" />
          <span>Nghe câu chuẩn</span>
        </button>
      </div>

      {/* Câu đang có lỗi để bấm chọn */}
      <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-center gap-2.5 text-indigo-950 leading-relaxed">
          {currentQuestion.displayedSegments.map((seg, idx) => {
            const isErrorSlot = idx === currentQuestion.errorIndex;
            const segText =
              isErrorSlot && step === 'solved'
                ? fixedWord || displayOriginal
                : toReadableText(seg?.text ?? seg);

            if (!segText) return null;

            const segPinyin =
              isErrorSlot && step === 'solved'
                ? currentQuestion.originalPinyin ||
                  pinyinMap.get(segText.toLowerCase()) ||
                  ''
                : isErrorSlot
                  ? ''
                  : toReadableText(seg?.pinyin) || pinyinMap.get(segText.toLowerCase()) || '';

            const isWrongClick = wrongTokenIndices.includes(idx);

            let tokenStyle =
              'bg-white border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 text-indigo-950';
            if (isErrorSlot && step === 'solved') {
              tokenStyle = 'bg-emerald-50 border-emerald-500 text-emerald-900';
            } else if (isErrorSlot && step === 'fix_error') {
              tokenStyle = 'bg-amber-50 border-amber-500 text-amber-900 ring-2 ring-amber-200';
            } else if (isWrongClick) {
              tokenStyle = 'bg-rose-50/70 border-rose-200 text-rose-400 opacity-75';
            }

            return (
              <button
                key={`${currentQuestion.roundKey}-tok-${idx}`}
                type="button"
                disabled={step !== 'find_error' || isWrongClick}
                onClick={() => handleSelectToken(idx)}
                className={`px-3.5 py-2 rounded-2xl border-2 shadow-2xs flex flex-col items-center justify-center transition cursor-pointer ${tokenStyle}`}
              >
                <span className="text-xl sm:text-2xl font-black">{segText}</span>
                {!hidePinyin && segPinyin && (
                  <span className="text-[11px] font-semibold text-sky-600 mt-0.5">
                    {segPinyin}
                  </span>
                )}
              </button>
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

      {/* Bước 2: Chọn từ đúng để thay thế từ bị lỗi */}
      {step !== 'find_error' && (
        <div className="space-y-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
            <Wrench className="w-3.5 h-3.5" />
            <span>Chọn từ đúng để thay cho &ldquo;{currentQuestion.corruptedWord}&rdquo;</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {fixOptions.map((opt, idx) => {
              const optText = toReadableText(opt?.text ?? opt);
              if (!optText) return null;

              const optPinyin = toReadableText(opt?.pinyin);
              const isWrongFix = wrongFixChoices.includes(optText);
              const isCorrectFix =
                step === 'solved' && optText.toLowerCase() === displayOriginal.toLowerCase();

              let btnStyle =
                'bg-white hover:bg-indigo-50/70 border-indigo-200 hover:border-indigo-400 text-indigo-950';
              if (isCorrectFix) {
                btnStyle = 'bg-emerald-50 border-emerald-500 text-emerald-900';
              } else if (isWrongFix) {
                btnStyle =
                  'bg-rose-50/80 border-rose-300 text-rose-500 opacity-70 cursor-not-allowed';
              }

              return (
                <button
                  key={`${currentQuestion.roundKey}-fix-${idx}`}
                  type="button"
                  disabled={step === 'solved' || isWrongFix}
                  onClick={() => handleSelectFixWord(optText)}
                  className={`rounded-2xl border-2 px-5 py-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer ${btnStyle}`}
                >
                  <div>
                    <div className="text-xl sm:text-2xl font-black leading-tight">{optText}</div>
                    {!hidePinyin && optPinyin && (
                      <div className="text-xs font-semibold text-sky-600 mt-0.5">
                        {optPinyin}
                      </div>
                    )}
                  </div>
                  {isCorrectFix && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}