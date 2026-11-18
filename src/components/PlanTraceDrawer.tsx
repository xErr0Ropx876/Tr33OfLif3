import React from 'react';
import { formatPaiseInr } from '../lib/money';

interface PlanTraceDrawerProps {
  title: string;
  traceEventIds: string[];
  allEvents: any[];
  onClose: () => void;
}

export const PlanTraceDrawer: React.FC<PlanTraceDrawerProps> = ({
  title,
  traceEventIds,
  allEvents,
  onClose
}) => {
  const idSet = new Set(traceEventIds);
  const matched = (allEvents || []).filter(e => idSet.has(e.ledgerEventId));

  return (
    <div className="fixed inset-0 z-50 bg-ink/60 flex items-end sm:items-center justify-center p-2">
      <div className="w-full max-w-[380px] max-h-[80vh] bg-white border-2 border-ink rounded-xl shadow-sticker flex flex-col overflow-hidden">
        <div className="p-3 bg-pastel-butter border-b-2 border-ink flex items-center justify-between font-mono text-xs">
          <div className="font-bold text-ink truncate pr-2">LEDGER_TRACE: {title}</div>
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 bg-white border border-ink rounded font-bold text-ink text-[10px]"
          >
            CLOSE
          </button>
        </div>
        <div className="p-3 overflow-y-auto space-y-2 font-mono text-[11px]">
          {matched.length === 0 ? (
            <div className="p-3 bg-cream border border-ink rounded text-[#555]">
              No ledger events linked to this bucket.
            </div>
          ) : (
            matched.map((ev: any) => (
              <div key={ev.ledgerEventId} className="p-2.5 bg-cream border border-ink rounded-lg space-y-1">
                <div className="flex items-center justify-between gap-2 font-bold text-ink">
                  <span>{ev.eventDate}</span>
                  <span className="px-1.5 py-0.5 bg-pastel-mint border border-ink rounded text-[9px]">
                    {ev.ledgerScope}
                  </span>
                </div>
                <div className="text-[10px] text-[#555]">
                  {ev.cashFlowCategory} · {ev.subtype}
                </div>
                <div className="font-body text-xs text-ink">{ev.description}</div>
                <div className="flex items-center justify-between pt-1 border-t border-ink/20 text-[10px]">
                  <span>Amount: {formatPaiseInr(ev.amountPaise)}</span>
                  <span className="font-bold">
                    Cash Delta: {formatPaiseInr(ev.signedCashDeltaPaise, { showPlus: true })}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
