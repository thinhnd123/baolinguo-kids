const SEEN_STORAGE_KEY = 'baolinguo_kids_seen_questions_v1';

function readSeenStore() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSeenStore(store) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Bỏ qua nếu bộ nhớ đầy hoặc bị chặn
  }
}

export function getSeenIdsByMode(modeKey) {
  if (!modeKey) return [];
  const store = readSeenStore();
  const list = store[modeKey];
  return Array.isArray(list) ? list.map(String) : [];
}

export function markQuestionsAsSeen(modeKey, items = []) {
  if (!modeKey || !Array.isArray(items) || items.length === 0) return [];
  const store = readSeenStore();
  const currentSet = new Set(Array.isArray(store[modeKey]) ? store[modeKey].map(String) : []);

  for (const item of items) {
    if (item && item.id !== undefined && item.id !== null) {
      currentSet.add(String(item.id));
    }
  }

  const nextList = Array.from(currentSet);
  store[modeKey] = nextList;
  writeSeenStore(store);
  return nextList;
}

export function clearSeenByMode(modeKey) {
  if (!modeKey) return;
  const store = readSeenStore();
  delete store[modeKey];
  writeSeenStore(store);
}

export function clearAllSeenQuestions() {
  writeSeenStore({});
}

/**
 * Ưu tiên chọn câu chưa xuất hiện cho lượt chơi mới.
 * Trả về { queue, didAutoReset }.
 */
export function pickUnseenQuestions({
  modeKey,
  pool = [],
  fallbackPool = [],
  limit = 10,
  allowRepeatIfShort = true,
  shuffleArray,
}) {
  const basePool =
    Array.isArray(pool) && pool.length > 0
      ? pool
      : Array.isArray(fallbackPool)
        ? fallbackPool
        : [];

  if (!basePool.length) {
    return { queue: [], didAutoReset: false };
  }

  const targetCount = Math.max(1, Number(limit) || 10);
  const seenSet = new Set(getSeenIdsByMode(modeKey));

  // Lọc các item chưa từng hiện ở lượt trước
  let unseenPool = basePool.filter(
    (item) => item && item.id !== undefined && !seenSet.has(String(item.id))
  );

  let didAutoReset = false;

  // Nếu số câu chưa từng hiện ít hơn số câu cần cho lượt mới -> reset lịch sử mode này để có đủ câu mới
  if (unseenPool.length < targetCount && basePool.length >= targetCount) {
    clearSeenByMode(modeKey);
    unseenPool = [...basePool];
    didAutoReset = true;
  } else if (unseenPool.length === 0) {
    clearSeenByMode(modeKey);
    unseenPool = [...basePool];
    didAutoReset = true;
  }

  const sourcePool = unseenPool.length > 0 ? unseenPool : basePool;
  const queue = [];

  while (queue.length < targetCount) {
    const chunk = typeof shuffleArray === 'function' ? shuffleArray(sourcePool) : [...sourcePool];
    for (const item of chunk) {
      queue.push({
        ...item,
        roundKey: `${item.id}-${queue.length}`,
      });
      if (queue.length >= targetCount) break;
    }
    if (!allowRepeatIfShort && sourcePool.length >= targetCount) {
      break;
    }
    // Nếu pool hiện tại ít hơn targetCount nhưng vẫn còn từ khác trong basePool
    if (sourcePool.length < targetCount && queue.length < targetCount) {
      const remaining = basePool.filter(
        (item) => !queue.some((q) => String(q.id) === String(item.id))
      );
      if (!remaining.length) break;
    }
  }

  // Ghi nhận ngay các ID câu hỏi xuất hiện trong lượt này để lượt sau tránh lặp lại
  markQuestionsAsSeen(modeKey, queue);

  return { queue, didAutoReset };
}