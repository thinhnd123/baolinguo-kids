import { pinyin } from 'pinyin-pro';

const PUNCTUATION_REGEX = /[，。！？、,.!?；;：:"“”‘’()（）【】\s]+/g;

export function toReadableText(value) {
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

export function normalizeLookupKey(raw) {
  return toReadableText(raw)
    .replace(PUNCTUATION_REGEX, '')
    .toLowerCase();
}

export function splitPinyinSyllables(rawPinyin) {
  const clean = toReadableText(rawPinyin);
  if (!clean) return [];
  return clean
    .replace(/[|/]+/g, ' ')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Xây dựng bảng tra cứu biến thể từ vựng & câu:
 * - wordPinyinMap: lưu cả bản gốc (lowercase) và bản đã bỏ dấu câu/khoảng trắng
 * - charPinyinMap: lưu từng chữ đơn khi số chữ Hán khớp số âm tiết Pinyin
 */
export function buildPinyinLookup({ sentences = [], questions = [], vocabPool = [], allVocab = [] } = {}) {
  const wordPinyinMap = new Map();
  const charPinyinMap = new Map();

  const registerWord = (word, py) => {
    const cleanWord = toReadableText(word);
    const cleanPy = toReadableText(py);
    if (!cleanWord || !cleanPy) return;

    const exactKey = cleanWord.toLowerCase();
    if (!wordPinyinMap.has(exactKey)) {
      wordPinyinMap.set(exactKey, cleanPy);
    }

    const normKey = normalizeLookupKey(cleanWord);
    if (normKey && !wordPinyinMap.has(normKey)) {
      wordPinyinMap.set(normKey, cleanPy);
    }

    const chars = Array.from(cleanWord.replace(PUNCTUATION_REGEX, ''));
    const syllables = splitPinyinSyllables(cleanPy);
    if (chars.length > 0 && chars.length === syllables.length) {
      chars.forEach((ch, idx) => {
        if (!charPinyinMap.has(ch) && syllables[idx]) {
          charPinyinMap.set(ch, syllables[idx]);
        }
      });
    }
  };

  for (const v of [...(vocabPool || []), ...(allVocab || [])]) {
    registerWord(v?.hanzi ?? v, v?.pinyin);
  }

  for (const s of sentences || []) {
    const tokens = s?.tokens || s?.segments || s?.words || [];
    for (const tok of tokens) {
      registerWord(tok?.hanzi ?? tok?.text ?? tok, tok?.pinyin);
    }

    const fullHanzi = toReadableText(s?.hanzi ?? s?.chinese ?? s?.sentence ?? '');
    const syllables = splitPinyinSyllables(s?.pinyin ?? s?.pinyinText ?? '');
    if (fullHanzi && syllables.length > 0 && Array.isArray(tokens) && tokens.length > 0) {
      const cleanHanziChars = Array.from(fullHanzi.replace(PUNCTUATION_REGEX, ''));
      if (cleanHanziChars.length === syllables.length) {
        let cursor = 0;
        for (const tok of tokens) {
          const segText = tok?.hanzi ?? tok?.text ?? tok;
          const segChars = Array.from(toReadableText(segText).replace(PUNCTUATION_REGEX, ''));
          if (segChars.length > 0 && cursor + segChars.length <= syllables.length) {
            const slicePy = syllables.slice(cursor, cursor + segChars.length).join(' ');
            registerWord(segText, slicePy);
            cursor += segChars.length;
          }
        }
      }
    }
  }

  for (const q of questions || []) {
    if (q?.originalWord && q?.originalPinyin) {
      registerWord(q.originalWord, q.originalPinyin);
    }

    for (const seg of q?.displayedSegments || []) {
      if (!seg?.isCorruptedSlot) {
        registerWord(seg?.text, seg?.pinyin);
      }
    }

    const fullHanzi = toReadableText(q?.fullCorrectChinese);
    const syllables = splitPinyinSyllables(q?.pinyinText);
    if (fullHanzi && syllables.length > 0) {
      const cleanHanziChars = Array.from(fullHanzi.replace(PUNCTUATION_REGEX, ''));
      if (cleanHanziChars.length === syllables.length) {
        let cursor = 0;
        for (const seg of q?.displayedSegments || []) {
          const segChars = Array.from(toReadableText(seg?.text).replace(PUNCTUATION_REGEX, ''));
          if (segChars.length > 0 && cursor + segChars.length <= syllables.length) {
            const slicePy = syllables.slice(cursor, cursor + segChars.length).join(' ');
            registerWord(seg?.text, slicePy);
            cursor += segChars.length;
          }
        }
      }
    }
  }

  return { wordPinyinMap, charPinyinMap };
}

/**
 * Tra cứu theo các biến thể có sẵn trong dữ liệu (không gọi thư viện ngoài)
 */
export function resolveWordPinyinByVariants(word, pinyinLookup) {
  const cleanWord = toReadableText(word);
  if (!cleanWord || !pinyinLookup) return '';

  const { wordPinyinMap, charPinyinMap } = pinyinLookup;

  // 1. Khớp trực tiếp
  const exactKey = cleanWord.toLowerCase();
  if (wordPinyinMap?.has(exactKey)) {
    return wordPinyinMap.get(exactKey);
  }

  // 2. Khớp biến thể bỏ dấu câu / khoảng trắng
  const normKey = normalizeLookupKey(cleanWord);
  if (normKey && wordPinyinMap?.has(normKey)) {
    return wordPinyinMap.get(normKey);
  }

  // 3. Ghép từng ký tự đơn từ bảng ánh xạ tự động
  const chars = Array.from(cleanWord.replace(PUNCTUATION_REGEX, ''));
  if (chars.length > 0 && charPinyinMap && chars.every((ch) => charPinyinMap.has(ch))) {
    return chars.map((ch) => charPinyinMap.get(ch)).join(' ');
  }

  return '';
}

/**
 * Tự động nhận diện Pinyin cho mọi chữ Hán:
 * ưu tiên biến thể trong dữ liệu, sau đó dùng pinyin-pro làm fallback tự động.
 */
export function autoDetectHanziPinyin(hanziText, pinyinLookup, options = {}) {
  const clean = toReadableText(hanziText);
  if (!clean) return '';

  const fromVariants = resolveWordPinyinByVariants(clean, pinyinLookup);
  if (fromVariants) return fromVariants;

  try {
    const detected = pinyin(clean, {
      toneType: options.toneType || 'symbol',
      type: 'string',
    });
    return toReadableText(detected);
  } catch {
    return '';
  }
}