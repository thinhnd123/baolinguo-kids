import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScanSearch,
  Volume2,
  Eye,
  EyeOff,
  RotateCcw,
  Sparkles,
  Trophy,
  Play,
  SkipForward,
  Clock,
  CheckCircle2,
  XCircle,
  Radar,
} from 'lucide-react';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import { INITIAL_VOCAB } from '../data/vocabData';
import { fireCelebration, shuffleArray } from '../utils/gameHelpers';
import { playSfx, speakChinese } from '../utils/soundEffects';

const ROUND_SECONDS = 20;
const OPTION_LABELS = ['A', 'B', 'C', 'D'];

const RADICAL_CATALOG = [
  { char: '氵', name: 'Thủy (nước)', hint: 'Thường liên quan nước, chất lỏng' },
  { char: '口', name: 'Khẩu (miệng)', hint: 'Thường liên quan lời nói, ăn uống' },
  { char: '心', name: 'Tâm (tim)', hint: 'Thường liên quan cảm xúc, suy nghĩ' },
  { char: '忄', name: 'Tâm đứng', hint: 'Biến thể của bộ Tâm ở bên trái' },
  { char: '艹', name: 'Thảo (cỏ)', hint: 'Thường liên quan thực vật, hoa cỏ' },
  { char: '木', name: 'Mộc (cây/gỗ)', hint: 'Thường liên quan cây cối, đồ gỗ' },
  { char: '亻', name: 'Nhân đứng', hint: 'Biến thể của bộ Nhân, chỉ người/hành động' },
  { char: '扌', name: 'Thủ gảy', hint: 'Thường liên quan thao tác tay' },
  { char: '辶', name: 'Sước (đi lại)', hint: 'Thường liên quan di chuyển, đường đi' },
  { char: '女', name: 'Nữ', hint: 'Thường liên quan nữ giới, tính chất' },
  { char: '火', name: 'Hỏa (lửa)', hint: 'Thường liên quan lửa, nhiệt, ánh sáng' },
  { char: '灬', name: 'Hỏa bốn chấm', hint: 'Biến thể của bộ Hỏa ở đáy chữ' },
  { char: '土', name: 'Thổ (đất)', hint: 'Thường liên quan đất đai, vị trí, nền' },
  { char: '日', name: 'Nhật (mặt trời/ngày)', hint: 'Thường liên quan thời gian, ánh sáng' },
  { char: '月', name: 'Nguyệt (trăng/tháng)', hint: 'Thường liên quan thời gian hoặc cơ thể' },
  { char: '言', name: 'Ngôn (lời nói)', hint: 'Thường liên quan ngôn ngữ, giao tiếp' },
  { char: '讠', name: 'Ngôn giản thể', hint: 'Bộ Ngôn bên trái trong chữ giản thể' },
  { char: '食', name: 'Thực (ăn uống)', hint: 'Thường liên quan đồ ăn, bữa ăn' },
  { char: '饣', name: 'Thực giản thể', hint: 'Bộ Thực bên trái trong chữ giản thể' },
  { char: '宀', name: 'Miên (mái nhà)', hint: 'Thường liên quan nhà cửa, không gian trong nhà' },
  { char: '广', name: 'Nghiễm (mái hiên)', hint: 'Thường liên quan nơi chốn, kiến trúc' },
  { char: '彳', name: 'Xích (bước đi)', hint: 'Thường liên quan bước chân, hành trình' },
  { char: '目', name: 'Mục (mắt)', hint: 'Thường liên quan nhìn, ánh mắt' },
  { char: '金', name: 'Kim (kim loại)', hint: 'Kim loại, tiền bạc, đồ vật cứng' },
  { char: '钅', name: 'Kim giản thể', hint: 'Bộ Kim bên trái trong chữ giản thể' },
  { char: '糸', name: 'Mịch (tơ sợi)', hint: 'Sợi chỉ, lụa, sự liên kết' },
  { char: '纟', name: 'Mịch giản thể', hint: 'Bộ Mịch bên trái trong chữ giản thể' },
  { char: '子', name: 'Tử (con)', hint: 'Con cái, hạt giống, mầm non' },
  { char: '马', name: 'Mã (ngựa)', hint: 'Loài ngựa, gắn với tốc độ/sức kéo' },
  { char: '门', name: 'Môn (cửa)', hint: 'Cánh cửa, lối ra vào' },
  { char: '手', name: 'Thủ (tay)', hint: 'Bàn tay, hành động cầm nắm' },
  { char: '寸', name: 'Thốn', hint: 'Đơn vị đo lường, bàn tay/hành động' },
];

const CHAR_TO_RADICALS = {
  好: ['女', '子'],
  妈: ['女', '马'],
  姐: ['女', '且'],
  妹: ['女', '未'],
  她: ['女', '也'],
  喝: ['口', '日', '人'],
  吃: ['口', '乞'],
  唱: ['口', '日'],
  吗: ['口', '马'],
  呢: ['口', '尼'],
  吧: ['口', '巴'],
  叫: ['口', '丩'],
  听: ['口', '斤'],
  想: ['木', '目', '心'],
  忙: ['忄', '亡'],
  怕: ['忄', '白'],
  快: ['忄', '夬'],
  情: ['忄', '青'],
  懂: ['忄', '董'],
  爱: ['爫', '冖', '友'],
  水: ['水'],
  江: ['氵', '工'],
  河: ['氵', '可'],
  海: ['氵', '每'],
  洗: ['氵', '先'],
  清: ['氵', '青'],
  汗: ['氵', '干'],
  茶: ['艹', '人', '木'],
  花: ['艹', '化'],
  草: ['艹', '早'],
  菜: ['艹', '采'],
  树: ['木', '又', '寸'],
  休: ['亻', '木'],
  你: ['亻', '尔'],
  他: ['亻', '也'],
  们: ['亻', '门'],
  住: ['亻', '主'],
  做: ['亻', '古', '攵'],
  什: ['亻', '十'],
  打: ['扌', '丁'],
  找: ['扌', '戈'],
  拿: ['合', '手'],
  抓: ['扌', '爪'],
  拉: ['扌', '立'],
  推: ['扌', '隹'],
  这: ['辶', '文'],
  那: ['阝', '冉'],
  进: ['辶', '井'],
  还: ['辶', '不'],
  送: ['辶', '关'],
  过: ['辶', '寸'],
  饭: ['饣', '反'],
  饿: ['饣', '我'],
  馆: ['饣', '官'],
  家: ['宀', '豕'],
  学: ['子', '冖'],
  字: ['宀', '子'],
  客: ['宀', '各'],
  室: ['宀', '至'],
  书: ['书'],
  看: ['手', '目'],
  眼: ['目', '艮'],
  睡: ['目', '垂'],
  明: ['日', '月'],
  早: ['日', '十'],
  晚: ['日', '免'],
  时: ['日', '寸'],
  晴: ['日', '青'],
  说: ['讠', '兑'],
  话: ['讠', '舌'],
  请: ['讠', '青'],
  谢: ['讠', '身', '寸'],
  谁: ['讠', '隹'],
  课: ['讠', '果'],
  热: ['执', '灬'],
  照: ['日', '召', '灬'],
  点: ['占', '灬'],
  地: ['土', '也'],
  场: ['土', '易'],
  坐: ['亻', '土'],
  城: ['土', '成'],
  钱: ['钅', '浅'],
  钟: ['钅', '中'],
  铁: ['钅', '失'],
  红: ['纟', '工'],
  绿: ['纟', '录'],
  给: ['纟', '合'],
  纸: ['纟', '氏'],
};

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
      'label',
      'value',
      'meaning',
      'vietnamese',
      'translation',
      'pinyin',
      'category',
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

function isHanziChar(ch) {
  return /[\u4e00-\u9fff]/.test(ch);
}

function getItemUniqueKey(item, prefix, fallbackIdx) {
  const id = toReadableText(item?.id);
  const hz = toReadableText(item?.hanzi);
  return `${prefix}:${id || `${hz}-${fallbackIdx}`}`;
}

function pickUnseenItem(items, prefix, usedKeys) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const indexed = items.map((item, idx) => ({
    item,
    key: getItemUniqueKey(item, prefix, idx),
  }));
  const unseen = indexed.filter(({ key }) => !usedKeys.has(key));
  const pool = unseen.length > 0 ? unseen : indexed;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  usedKeys.add(picked.key);
  return picked.item;
}

function getRadicalsForSingleChar(ch) {
  if (!ch || !isHanziChar(ch)) return [];
  if (Array.isArray(CHAR_TO_RADICALS[ch]) && CHAR_TO_RADICALS[ch].length > 0) {
    return CHAR_TO_RADICALS[ch].slice(0, 3);
  }
  const matchedCatalog = RADICAL_CATALOG.filter((r) => r.char === ch).map((r) => r.char);
  if (matchedCatalog.length > 0) return matchedCatalog;
  return [ch];
}

function getRadicalMeta(char) {
  const exact = RADICAL_CATALOG.find((item) => item.char === char);
  if (exact) return exact;
  return {
    char,
    name: `Mảnh "${char}"`,
    hint: 'Thành phần cấu tạo chữ Hán',
  };
}

function buildRadarQuestion({ radarMode, vocabPool, allVocab, usedKeys }) {
  const activePool =
    Array.isArray(vocabPool) && vocabPool.length > 0
      ? vocabPool
      : Array.isArray(allVocab) && allVocab.length > 0
        ? allVocab
        : INITIAL_VOCAB;

  const fullBank =
    Array.isArray(allVocab) && allVocab.length > 0 ? allVocab : INITIAL_VOCAB;

  const validActive = activePool.filter((v) =>
    Array.from(toReadableText(v?.hanzi)).some(isHanziChar)
  );
  const validFull = fullBank.filter((v) =>
    Array.from(toReadableText(v?.hanzi)).some(isHanziChar)
  );

  // Gộp activePool trước, bổ sung thêm từ fullBank để pool luôn đa dạng và không lặp 1 từ
  const mergedCandidates = [];
  const seenWords = new Set();
  for (const item of [...validActive, ...validFull, ...INITIAL_VOCAB]) {
    const hz = toReadableText(item?.hanzi);
    if (hz && !seenWords.has(hz)) {
      seenWords.add(hz);
      mergedCandidates.push(item);
    }
  }
  const sourceItems = mergedCandidates.length > 0 ? mergedCandidates : INITIAL_VOCAB;

  if (radarMode === 'find_character') {
    const shuffledRads = shuffleArray(RADICAL_CATALOG);
    const unseenRad = shuffledRads.find((r) => !usedKeys.has(`rad-target:${r.char}`));
    const chosenRad = unseenRad || shuffledRads[0];
    usedKeys.add(`rad-target:${chosenRad.char}`);

    const matchingItems = sourceItems.filter((item) => {
      const hz = toReadableText(item?.hanzi);
      const chars = Array.from(hz).filter(isHanziChar);
      return (
        hz.includes(chosenRad.char) ||
        chars.some((ch) => getRadicalsForSingleChar(ch).includes(chosenRad.char))
      );
    });

    const correctItem =
      pickUnseenItem(matchingItems, `rad-match-${chosenRad.char}`, usedKeys) ||
      pickUnseenItem(sourceItems, 'rad-fallback', usedKeys) ||
      sourceItems[0];

    const correctHanzi = toReadableText(correctItem?.hanzi) || '你好';
    const choices = [
      {
        hanzi: correctHanzi,
        pinyin: toReadableText(correctItem?.pinyin),
        meaning: toReadableText(correctItem?.meaning),
        isCorrect: true,
      },
    ];
    const seenChoices = new Set([correctHanzi]);

    for (const item of shuffleArray(sourceItems)) {
      const hz = toReadableText(item?.hanzi);
      const chars = Array.from(hz).filter(isHanziChar);
      const hasTarget =
        hz.includes(chosenRad.char) ||
        chars.some((ch) => getRadicalsForSingleChar(ch).includes(chosenRad.char));
      if (hz && !seenChoices.has(hz) && !hasTarget) {
        seenChoices.add(hz);
        choices.push({
          hanzi: hz,
          pinyin: toReadableText(item?.pinyin),
          meaning: toReadableText(item?.meaning),
          isCorrect: false,
        });
        if (choices.length >= 4) break;
      }
    }

    for (const item of shuffleArray(sourceItems)) {
      if (choices.length >= 4) break;
      const hz = toReadableText(item?.hanzi);
      if (hz && !seenChoices.has(hz)) {
        seenChoices.add(hz);
        choices.push({
          hanzi: hz,
          pinyin: toReadableText(item?.pinyin),
          meaning: toReadableText(item?.meaning),
          isCorrect: false,
        });
      }
    }

    return {
      mode: 'find_character',
      targetRadical: chosenRad,
      hanzi: correctHanzi,
      pinyin: toReadableText(correctItem?.pinyin),
      meaning: toReadableText(correctItem?.meaning),
      category: toReadableText(correctItem?.category) || 'Kho từ vựng',
      choices: shuffleArray(choices).slice(0, 4),
    };
  }

  // Quét bộ thủ theo TỪNG CHỮ HÁN trên toàn bộ từ có chữ Hán
  const chosen = pickUnseenItem(sourceItems, 'rad-scan', usedKeys) || sourceItems[0];
  const hanzi = toReadableText(chosen?.hanzi) || '喝茶';

  const hanziChars = Array.from(hanzi).filter(isHanziChar);
  const charGroups = hanziChars.map((ch, charIdx) => {
    const targetRadicals = getRadicalsForSingleChar(ch);
    const targetSet = new Set(targetRadicals);

    const distractors = [];
    for (const radItem of shuffleArray(RADICAL_CATALOG)) {
      if (!targetSet.has(radItem.char) && !distractors.includes(radItem.char)) {
        distractors.push(radItem.char);
        if (distractors.length >= 4) break;
      }
    }

    const tiles = shuffleArray([...targetRadicals, ...distractors]).map((rChar, rIdx) => ({
      id: `c${charIdx}-r${rIdx}-${rChar}`,
      ...getRadicalMeta(rChar),
    }));

    return {
      charIndex: charIdx,
      char: ch,
      targetRadicals,
      tiles,
    };
  });

  return {
    mode: 'scan_radicals',
    hanzi,
    pinyin: toReadableText(chosen?.pinyin),
    meaning: toReadableText(chosen?.meaning),
    category: toReadableText(chosen?.category) || 'Kho từ vựng',
    charGroups,
  };
}

export default function RadicalRadarGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  onAddScore,
  onChooseOtherMode,
}) {
  const [radarMode, setRadarMode] = useState('scan_radicals');
  const [hidePinyin, setHidePinyin] = useState(true);
  const [hideMeaning, setHideMeaning] = useState(false);

  const [phase, setPhase] = useState('setup');
  const [roundIndex, setRoundIndex] = useState(0);
  const [question, setQuestion] = useState(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);

  const [pickedByChar, setPickedByChar] = useState({});
  const [selectedChoiceIdx, setSelectedChoiceIdx] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusTone, setStatusTone] = useState('neutral');

  const usedKeysRef = useRef(new Set());

  const totalRounds = Math.max(
    1,
    Number(questionLimit) || DEFAULT_GAME_CONFIG.questionLimits.listen || 8
  );

  const loadRound = useCallback(
    (nextIdx) => {
      const nextQ = buildRadarQuestion({
        radarMode,
        vocabPool,
        allVocab,
        usedKeys: usedKeysRef.current,
      });
      setRoundIndex(nextIdx);
      setQuestion(nextQ);
      setPickedByChar({});
      setSelectedChoiceIdx(null);
      setTimeLeft(ROUND_SECONDS);
      setPhase('playing');
      setStatusTone('neutral');
      setStatusMessage(
        nextQ.mode === 'find_character'
          ? `Câu ${nextIdx + 1}/${totalRounds}: Tìm từ/chữ Hán chứa bộ thủ "${nextQ.targetRadical.char}"!`
          : `Câu ${nextIdx + 1}/${totalRounds}: Quét bộ thủ cho từng chữ trong "${nextQ.hanzi}"!`
      );
    },
    [allVocab, radarMode, totalRounds, vocabPool]
  );

  const handleStart = () => {
    usedKeysRef.current = new Set();
    setScore(0);
    setStreak(0);
    setCorrectCount(0);
    loadRound(0);
  };

  const concludeRound = useCallback(
    (isCorrect, customMsg) => {
      if (phase !== 'playing' || !question) return;

      if (isCorrect) {
        const nextStreak = streak + 1;
        const earned = 120 + Math.min(4, nextStreak - 1) * 25;
        playSfx('correct');
        if (question.hanzi) {
          speakChinese(question.hanzi);
        }

        setScore((s) => s + earned);
        setStreak(nextStreak);
        setCorrectCount((c) => c + 1);
        if (typeof onAddScore === 'function') {
          onAddScore(earned);
        }

        setPhase('answered');
        setStatusTone('success');
        setStatusMessage(
          customMsg ||
            `Quét chính xác! ${question.hanzi} (${question.pinyin}) — ${question.meaning} (+${earned} điểm)`
        );
      } else {
        playSfx('wrong');
        setStreak(0);
        setPhase('answered');
        setStatusTone('error');
        setStatusMessage(
          customMsg ||
            `Chưa khớp bộ thủ! Đáp án: ${question.hanzi} (${question.pinyin}) — ${question.meaning}`
        );
      }
    },
    [onAddScore, phase, question, streak]
  );

  useEffect(() => {
    if (phase !== 'playing') return;
    const id = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'playing' || timeLeft > 0 || !question) return;
    concludeRound(
      false,
      `Hết giờ! Đáp án: ${question.hanzi} (${question.pinyin}) — ${question.meaning}`
    );
  }, [concludeRound, phase, question, timeLeft]);

  const handleToggleCharRadical = (charIndex, radChar) => {
    if (phase !== 'playing' || question?.mode !== 'scan_radicals') return;
    setPickedByChar((prev) => {
      const current = Array.isArray(prev[charIndex]) ? prev[charIndex] : [];
      const nextList = current.includes(radChar)
        ? current.filter((c) => c !== radChar)
        : [...current, radChar];
      return {
        ...prev,
        [charIndex]: nextList,
      };
    });
  };

  const handleConfirmScan = useCallback(() => {
    if (phase !== 'playing' || question?.mode !== 'scan_radicals') return;

    const groups = question.charGroups || [];
    const allCharsMatched = groups.every((grp) => {
      const expectedSet = new Set(grp.targetRadicals);
      const chosenSet = new Set(pickedByChar[grp.charIndex] || []);
      return (
        expectedSet.size === chosenSet.size &&
        Array.from(expectedSet).every((ch) => chosenSet.has(ch))
      );
    });

    const summaryText = groups
      .map((grp) => `${grp.char} [${grp.targetRadicals.join(' ')}]`)
      .join(' • ');

    if (allCharsMatched) {
      concludeRound(
        true,
        `Quét chuẩn xác từng chữ! ${summaryText} (${question.hanzi} — ${question.meaning})`
      );
    } else {
      concludeRound(
        false,
        `Chưa khớp hết các chữ! Đáp án từng chữ của "${question.hanzi}": ${summaryText}`
      );
    }
  }, [concludeRound, phase, pickedByChar, question]);

  const handlePickCharacterChoice = useCallback(
    (idx) => {
      if (phase !== 'playing' || question?.mode !== 'find_character') return;
      const opt = question?.choices?.[idx];
      if (!opt) return;
      setSelectedChoiceIdx(idx);
      concludeRound(
        Boolean(opt.isCorrect),
        opt.isCorrect
          ? `Chính xác! "${opt.hanzi}" (${opt.pinyin}) chứa bộ thủ "${question.targetRadical.char}" (${question.targetRadical.name})`
          : `Chưa đúng! "${question.hanzi}" (${question.pinyin}) là đáp án chứa bộ thủ "${question.targetRadical.char}"`
      );
    },
    [concludeRound, phase, question]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.repeat || phase !== 'playing' || !question) return;

      if (question.mode === 'scan_radicals' && e.key === 'Enter') {
        e.preventDefault();
        handleConfirmScan();
        return;
      }

      if (question.mode === 'find_character') {
        const pressed = String(e.key || '').toUpperCase();
        const idxA = OPTION_LABELS.indexOf(pressed);
        const idxN = ['1', '2', '3', '4'].indexOf(pressed);
        const targetIdx = idxA !== -1 ? idxA : idxN;
        if (targetIdx !== -1 && question.choices?.[targetIdx]) {
          e.preventDefault();
          handlePickCharacterChoice(targetIdx);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleConfirmScan, handlePickCharacterChoice, phase, question]);

  const handleNext = () => {
    const nextIdx = roundIndex + 1;
    if (nextIdx >= totalRounds) {
      playSfx('powerup');
      fireCelebration();
      setPhase('finished');
      return;
    }
    loadRound(nextIdx);
  };

  if (phase === 'setup') {
    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
            <Radar className="w-4 h-4 text-amber-500" />
            <span>Sân khấu trình chiếu • Máy Quét Bộ Thủ</span>
          </div>
          <h2 className="text-2xl font-black text-indigo-950">
            Mổ xẻ cấu tạo &amp; bộ thủ theo từng chữ Hán
          </h2>
          <p className="text-sm text-slate-500">
            Với từ có nhiều chữ Hán, mỗi chữ được tách riêng khu vực quét bộ thủ để học sinh nhận diện rõ từng chữ.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setRadarMode('scan_radicals')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              radarMode === 'scan_radicals'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div className="font-extrabold text-base">Quét bộ thủ từng chữ Hán</div>
            <div
              className={`text-xs mt-0.5 ${
                radarMode === 'scan_radicals' ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              Mỗi chữ trong từ có cụm mảnh bộ thủ riêng để chọn
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRadarMode('find_character')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              radarMode === 'find_character'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div className="font-extrabold text-base">Tìm từ chứa bộ thủ mục tiêu</div>
            <div
              className={`text-xs mt-0.5 ${
                radarMode === 'find_character' ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              Cho 1 bộ thủ, tìm từ Hán chứa bộ thủ đó (phím 1–4)
            </div>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setHideMeaning((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            {hideMeaning ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hideMeaning ? 'Đang ẩn nghĩa Việt' : 'Đang hiện nghĩa Việt'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHidePinyin((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            {hidePinyin ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hidePinyin ? 'Đang ẩn Pinyin' : 'Đang hiện Pinyin'}</span>
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Khởi động Máy Quét ({totalRounds} câu)</span>
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'finished') {
    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6 text-center">
        <div className="w-16 h-16 rounded-3xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
          <Trophy className="w-9 h-9" />
        </div>
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-600">
            Hoàn tất quét bộ thủ
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-indigo-950">
            Tổng điểm: {score} điểm
          </h2>
          <p className="text-sm text-slate-600">
            Quét đúng <strong>{correctCount}/{totalRounds}</strong> lượt
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Chơi lại</span>
          </button>

          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold transition cursor-pointer"
          >
            Đổi chế độ quét
          </button>

          {typeof onChooseOtherMode === 'function' && (
            <button
              type="button"
              onClick={onChooseOtherMode}
              className="px-5 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-sm font-bold transition cursor-pointer"
            >
              Chọn trò chơi khác
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 border border-indigo-100 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
          <ScanSearch className="w-4 h-4 text-amber-500" />
          <span>
            Câu {roundIndex + 1} / {totalRounds} • Điểm: {score} • Chuỗi đúng: {streak}
          </span>

          {phase === 'playing' && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-black ${
                timeLeft <= 5
                  ? 'bg-rose-100 text-rose-700 border-rose-300 animate-pulse'
                  : 'bg-sky-50 text-sky-700 border-sky-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{timeLeft}s</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHideMeaning((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {hideMeaning ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hideMeaning ? 'Hiện nghĩa' : 'Ẩn nghĩa'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHidePinyin((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {hidePinyin ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hidePinyin ? 'Hiện Pinyin' : 'Ẩn Pinyin'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Cài đặt</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-bold border ${
            statusTone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusTone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-indigo-50/70 border-indigo-100 text-indigo-900'
          }`}
        >
          {statusMessage}
        </div>
      )}

      <div className="rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 text-white p-6 flex flex-col items-center text-center space-y-2 shadow-xs">
        <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
          Chủ đề: {question?.category}
        </div>

        {question?.mode === 'find_character' ? (
          <>
            <div className="w-24 h-24 rounded-3xl bg-white/10 border-2 border-amber-400/70 flex items-center justify-center text-5xl font-black text-amber-300 my-1">
              {question?.targetRadical?.char}
            </div>
            <div className="text-lg font-black text-white">
              {question?.targetRadical?.name}
            </div>
            <div className="text-xs text-indigo-200">
              {question?.targetRadical?.hint}
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-center gap-3 py-1">
              {question?.charGroups?.map((grp) => (
                <div
                  key={`hero-ch-${grp.charIndex}`}
                  className="px-4 py-2 rounded-2xl bg-white/10 border border-amber-300/50 text-4xl sm:text-5xl font-black text-amber-300"
                >
                  {grp.char}
                </div>
              ))}
            </div>
            {(!hidePinyin || phase === 'answered') && question?.pinyin && (
              <div className="text-sm font-bold text-sky-300">{question.pinyin}</div>
            )}
            {(!hideMeaning || phase === 'answered') && question?.meaning && (
              <div className="text-base font-bold text-indigo-100">{question.meaning}</div>
            )}
          </>
        )}

        {question?.hanzi && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => speakChinese(question.hanzi)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>Nghe phát âm</span>
            </button>
          </div>
        )}
      </div>

      {question?.mode === 'scan_radicals' ? (
        <div className="space-y-4">
          <div
            className={`grid gap-4 ${
              (question?.charGroups?.length || 1) >= 2
                ? 'grid-cols-1 md:grid-cols-2'
                : 'grid-cols-1'
            }`}
          >
            {question?.charGroups?.map((grp) => {
              const currentPicked = pickedByChar[grp.charIndex] || [];
              return (
                <div
                  key={`grp-${grp.charIndex}`}
                  className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white text-lg font-black flex items-center justify-center">
                        {grp.char}
                      </span>
                      <div>
                        <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
                          Chữ thứ {grp.charIndex + 1}: &ldquo;{grp.char}&rdquo;
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500">
                          Đã chọn: {currentPicked.length > 0 ? currentPicked.join(', ') : 'chưa chọn'}
                        </div>
                      </div>
                    </div>

                    {phase === 'answered' && (
                      <span className="text-xs font-extrabold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg">
                        Đáp án: {grp.targetRadicals.join(' • ')}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {grp.tiles.map((tile) => {
                      const isPicked = currentPicked.includes(tile.char);
                      const isTarget = grp.targetRadicals.includes(tile.char);

                      let tileClass =
                        'bg-white hover:bg-indigo-50 border-slate-200 text-indigo-950';
                      if (phase === 'answered') {
                        if (isTarget) {
                          tileClass = 'bg-emerald-50 border-emerald-500 text-emerald-950';
                        } else if (isPicked) {
                          tileClass = 'bg-rose-50 border-rose-400 text-rose-900';
                        } else {
                          tileClass = 'bg-white border-slate-200 text-slate-400 opacity-70';
                        }
                      } else if (isPicked) {
                        tileClass = 'bg-indigo-600 border-indigo-600 text-white shadow-2xs';
                      }

                      return (
                        <button
                          key={tile.id}
                          type="button"
                          disabled={phase !== 'playing'}
                          onClick={() => handleToggleCharRadical(grp.charIndex, tile.char)}
                          className={`rounded-xl border-2 p-2.5 text-left transition ${
                            phase === 'playing' ? 'cursor-pointer' : 'cursor-default'
                          } ${tileClass}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xl font-black">{tile.char}</span>
                            {phase === 'answered' && isTarget && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            )}
                            {phase === 'answered' && isPicked && !isTarget && (
                              <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                            )}
                          </div>
                          <div
                            className={`text-[11px] font-bold mt-0.5 truncate ${
                              phase === 'playing' && isPicked ? 'text-indigo-100' : 'text-slate-600'
                            }`}
                          >
                            {tile.name}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {phase === 'playing' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleConfirmScan}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-extrabold shadow transition cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Xác nhận quét các chữ (Enter)</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {question?.choices?.map((opt, idx) => {
            const isChosen = selectedChoiceIdx === idx;
            let cardClass =
              'bg-slate-50 hover:bg-indigo-50 border-slate-200 text-indigo-950';

            if (phase === 'answered') {
              if (opt.isCorrect) {
                cardClass = 'bg-emerald-50 border-emerald-500 text-emerald-950';
              } else if (isChosen) {
                cardClass = 'bg-rose-50 border-rose-400 text-rose-900';
              } else {
                cardClass = 'bg-slate-50 border-slate-200 text-slate-400 opacity-70';
              }
            }

            return (
              <button
                key={`rad-choice-${idx}`}
                type="button"
                disabled={phase !== 'playing'}
                onClick={() => handlePickCharacterChoice(idx)}
                className={`rounded-2xl border-2 p-4 text-left transition flex items-center justify-between gap-3 ${
                  phase === 'playing' ? 'cursor-pointer' : 'cursor-default'
                } ${cardClass}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                    {OPTION_LABELS[idx]}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xl font-black truncate">{opt.hanzi}</div>
                    {(!hidePinyin || phase === 'answered') && opt.pinyin && (
                      <div className="text-xs font-bold text-sky-700 truncate">
                        {opt.pinyin}
                      </div>
                    )}
                    {(!hideMeaning || phase === 'answered') && opt.meaning && (
                      <div className="text-xs text-slate-600 truncate">{opt.meaning}</div>
                    )}
                  </div>
                </div>

                {phase === 'answered' && opt.isCorrect && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                )}
                {phase === 'answered' && isChosen && !opt.isCorrect && (
                  <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {phase === 'answered' && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
            <span>
              {roundIndex + 1 >= totalRounds
                ? 'Xem kết quả chung cuộc'
                : 'Câu hỏi tiếp theo'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}