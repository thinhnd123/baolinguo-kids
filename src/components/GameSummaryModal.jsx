import React from 'react';
import { Trophy, RotateCcw, Sparkles, CheckCircle2, XCircle } from 'lucide-react';

export default function GameSummaryModal({
  title = 'Hoàn thành lượt chơi!',
  scoreEarned = 0,
  correctCount = 0,
  totalQuestions = 0,
  onRestart,
  onChooseOtherMode,
}) {
  const accuracy = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-indigo-200 shadow-sm max-w-2xl mx-auto text-center space-y-6">
      <div className="w-16 h-16 rounded-3xl bg-linear-to-tr from-amber-400 to-orange-500 text-white flex items-center justify-center mx-auto shadow">
        <Trophy className="w-8 h-8" />
      </div>

      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-500">
          <Sparkles className="w-3.5 h-3.5" /> Tổng kết lượt chơi
        </div>
        <h2 className="text-2xl font-extrabold text-indigo-950">{title}</h2>
        <p className="text-sm text-slate-500">
          Bé đã hoàn thành đủ {totalQuestions} câu hỏi trong lượt này.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3 max-w-lg mx-auto">
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5">
          <div className="text-xs font-semibold text-amber-700">Điểm lượt này</div>
          <div className="text-2xl font-black text-amber-900 mt-1">+{scoreEarned}</div>
        </div>

        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5">
          <div className="text-xs font-semibold text-emerald-700 flex items-center justify-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Đúng
          </div>
          <div className="text-2xl font-black text-emerald-900 mt-1">
            {correctCount}/{totalQuestions}
          </div>
        </div>

        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3.5">
          <div className="text-xs font-semibold text-indigo-700 flex items-center justify-center gap-1">
            <XCircle className="w-3.5 h-3.5" /> Độ chính xác
          </div>
          <div className="text-2xl font-black text-indigo-900 mt-1">{accuracy}%</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={onRestart}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow transition cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" /> Chơi lại lượt mới
        </button>

        {onChooseOtherMode && (
          <button
            type="button"
            onClick={onChooseOtherMode}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition cursor-pointer"
          >
            Đổi trò chơi khác
          </button>
        )}
      </div>
    </div>
  );
}