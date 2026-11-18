import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { rupeesInputToPaiseStr } from '../lib/money';

type EntryTab = 'CROP_CYCLE' | 'ENTERPRISE' | 'EXPENSE' | 'INPUT_PURCHASE' | 'HARVEST';

export const AddActivityScreen: React.FC = () => {
  const { lang, planRequest, savePlanGenerate, commitPlanMutation } = useApp();
  const navigate = useNavigate();

  const todayIso = new Date().toISOString().slice(0, 10);
  const [entryTab, setEntryTab] = useState<EntryTab>('CROP_CYCLE');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Crop Cycle fields
  const [cropName, setCropName] = useState<string>('Paddy');
  const [variety, setVariety] = useState<string>('BPT-5204');
  const [acres, setAcres] = useState<string>('2.0');
  const [sowingDate, setSowingDate] = useState<string>(todayIso);
  const [harvestDate, setHarvestDate] = useState<string>(todayIso);
  const [grossYield, setGrossYield] = useState<string>('40');
  const [postLoss, setPostLoss] = useState<string>('2');
  const [homeUse, setHomeUse] = useState<string>('3');
  const [seedRetained, setSeedRetained] = useState<string>('1');
  const [expectedSaleQty, setExpectedSaleQty] = useState<string>('34');
  const [expectedUnitPriceInr, setExpectedUnitPriceInr] = useState<string>('');

  // Enterprise activity (Dairy / Livestock / CAPEX / Household)
  const [entType, setEntType] = useState<
    'DAIRY' | 'LIVESTOCK' | 'OFF_FARM_INCOME' | 'CAPITAL_INVESTMENT' | 'HOUSEHOLD_WITHDRAWAL'
  >('DAIRY');
  const [entName, setEntName] = useState<string>('Dairy Buffalo Enterprise');
  const [entDate, setEntDate] = useState<string>(todayIso);
  const [entRecurrence, setEntRecurrence] = useState<'ONE_TIME' | 'MONTHLY'>('MONTHLY');
  const [entInflowInr, setEntInflowInr] = useState<string>('12000');
  const [entOutflowInr, setEntOutflowInr] = useState<string>('4500');

  // Direct Expense
  const existingCycles: any[] = planRequest?.cropCycles || [];
  const [expCategory, setExpCategory] = useState<
    'DIRECT_LABOUR' | 'HARVEST_COST' | 'OTHER_DIRECT_CROP_EXPENSE' | 'CAPITAL_INVESTMENT' | 'HOUSEHOLD_WITHDRAWAL' | 'LOAN_REPAYMENT'
  >('DIRECT_LABOUR');
  const [expCycleId, setExpCycleId] = useState<string>(existingCycles[0]?.cropCycleId || '');
  const [expDesc, setExpDesc] = useState<string>('Weeding & transplanting labour');
  const [expDate, setExpDate] = useState<string>(todayIso);
  const [expAmountInr, setExpAmountInr] = useState<string>('4500');

  // Input Purchase
  const [inpItemName, setInpItemName] = useState<string>('Urea Fertilizer');
  const [inpCategory, setInpCategory] = useState<'SEED' | 'FERTILIZER' | 'PESTICIDE' | 'FEED'>('FERTILIZER');
  const [inpLotId, setInpLotId] = useState<string>(`lot_${Date.now().toString().slice(-4)}`);
  const [inpUnit, setInpUnit] = useState<'kg' | 'l' | 'g' | 'ml' | 'quintal'>('kg');
  const [inpQty, setInpQty] = useState<string>('50');
  const [inpCostInr, setInpCostInr] = useState<string>('1500');
  const [inpSupplier, setInpSupplier] = useState<string>('Haveri Agro Kendra');
  const [inpPayType, setInpPayType] = useState<'CASH' | 'CREDIT'>('CASH');
  const [inpExpiryDate, setInpExpiryDate] = useState<string>('');
  const [inpDueDate, setInpDueDate] = useState<string>(todayIso);

  // Harvest Event
  const [harvCycleId, setHarvCycleId] = useState<string>(existingCycles[0]?.cropCycleId || '');
  const [harvUnit, setHarvUnit] = useState<'quintal' | 'kg'>('quintal');
  const [harvTotal, setHarvTotal] = useState<string>('25');
  const [harvSoldNow, setHarvSoldNow] = useState<string>('10');
  const [harvStored, setHarvStored] = useState<string>('12');
  const [harvHome, setHarvHome] = useState<string>('2');
  const [harvLoss, setHarvLoss] = useState<string>('1');
  const [harvEstPriceInr, setHarvEstPriceInr] = useState<string>('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (entryTab === 'CROP_CYCLE') {
        const priceStr = expectedUnitPriceInr.trim()
          ? rupeesInputToPaiseStr(expectedUnitPriceInr)
          : null;
        const cid = `cyc_${Date.now()}`;
        const newCycle = {
          cropCycleId: cid,
          cropName: cropName.trim(),
          variety: variety.trim() || null,
          parcelIds: [],
          acres: Number(acres) > 0 ? Number(acres) : null,
          sowingDate,
          expectedHarvestStartDate: harvestDate || null,
          expectedHarvestEndDate: harvestDate || null,
          disposition: {
            cropCycleId: cid,
            cropName: cropName.trim(),
            unit: 'quintal',
            grossExpectedYield: grossYield ? Number(grossYield) : null,
            postHarvestLoss: postLoss ? Number(postLoss) : 0,
            homeConsumption: homeUse ? Number(homeUse) : 0,
            retainedSeed: seedRetained ? Number(seedRetained) : 0,
            expectedSaleQty: expectedSaleQty ? Number(expectedSaleQty) : null,
            expectedUnitPricePaise: priceStr
          }
        };
        await savePlanGenerate({
          ...planRequest,
          cropCycles: [...(planRequest?.cropCycles || []), newCycle]
        });
      } else if (entryTab === 'ENTERPRISE') {
        const inflowPaise = entInflowInr.trim() ? rupeesInputToPaiseStr(entInflowInr) : '0';
        const outflowPaise = entOutflowInr.trim() ? rupeesInputToPaiseStr(entOutflowInr) : '0';
        const newAct = {
          id: `act_${Date.now()}`,
          type: entType,
          name: entName.trim(),
          startDate: entDate,
          recurrence: entRecurrence,
          expectedInflowPaise: inflowPaise || '0',
          expectedOutflowPaise: outflowPaise || '0'
        };
        await savePlanGenerate({
          ...planRequest,
          activities: [...(planRequest?.activities || []), newAct]
        });
      } else if (entryTab === 'EXPENSE') {
        const paise = rupeesInputToPaiseStr(expAmountInr);
        if (!paise) throw new Error('Enter valid positive rupee expense amount.');
        await commitPlanMutation('/api/plan/expenses/upsert', {
          expense: {
            expenseId: `exp_${Date.now()}`,
            cropCycleId: expCycleId || null,
            category: expCategory,
            description: expDesc.trim(),
            expenseDate: expDate,
            paymentDate: expDate,
            amountPaise: paise
          }
        });
      } else if (entryTab === 'INPUT_PURCHASE') {
        const paise = rupeesInputToPaiseStr(inpCostInr);
        const qty = Number(inpQty);
        if (!paise || !Number.isFinite(qty) || qty <= 0) {
          throw new Error('Enter valid quantity and cost in rupees.');
        }
        await commitPlanMutation('/api/plan/inventory/purchase', {
          purchase: {
            purchaseId: `pur_${Date.now()}`,
            itemId: `item_${inpItemName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
            itemName: inpItemName.trim(),
            itemCategory: inpCategory,
            batchLotId: inpLotId.trim(),
            purchaseDate: todayIso,
            expiryDate: inpExpiryDate || null,
            unit: inpUnit,
            quantity: qty,
            totalCostPaise: paise,
            supplier: inpSupplier.trim(),
            paymentType: inpPayType,
            dueDate: inpPayType === 'CREDIT' ? inpDueDate : null
          }
        });
      } else if (entryTab === 'HARVEST') {
        const targetCycle =
          existingCycles.find(c => c.cropCycleId === harvCycleId) || existingCycles[0];
        if (!targetCycle) {
          throw new Error('Add a Crop Cycle first before recording a harvest event.');
        }
        const estPricePaise = harvEstPriceInr.trim()
          ? rupeesInputToPaiseStr(harvEstPriceInr)
          : null;
        const ev = {
          harvestEventId: `harv_${Date.now()}`,
          cropCycleId: targetCycle.cropCycleId,
          cropName: targetCycle.cropName,
          harvestDate: todayIso,
          unit: harvUnit,
          harvestedQuantity: Number(harvTotal),
          soldImmediatelyQuantity: Number(harvSoldNow) || 0,
          transferredToStorageQuantity: Number(harvStored) || 0,
          retainedHouseholdQuantity: Number(harvHome) || 0,
          harvestLossQuantity: Number(harvLoss) || 0,
          storageLocation: 'Farm Godown',
          estimatedStoredUnitPricePaise: estPricePaise
        };
        await savePlanGenerate({
          ...planRequest,
          harvestEvents: [...(planRequest?.harvestEvents || []), ev]
        });
      }

      navigate('/plan');
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save entry');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-cream overflow-hidden font-mono select-none">
      {/* HEADER */}
      <div className="p-3 bg-pastel-butter border-b-2 border-ink flex items-center justify-between shadow-sticker-sm">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/plan')}
            className="w-8 h-8 rounded bg-white border border-ink flex items-center justify-center text-ink shadow-sticker-sm"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-bold text-xs text-ink">
              {lang === 'kn' ? 'ಕೃಷಿ ದಾಖಲೆ ಸೇರಿಸಿ' : 'Record Farm Activity'}
            </h1>
            <p className="text-[10px] text-[#666]">Real ISO dates · BigInt exact ₹ paise</p>
          </div>
        </div>
        <span className="px-2 py-0.5 bg-white border border-ink text-ink text-[10px] font-bold rounded">
          CANONICAL
        </span>
      </div>

      {/* ENTRY TYPE TABS */}
      <div className="p-2.5 bg-white border-b-2 border-ink grid grid-cols-5 gap-1 text-[9px] font-bold text-center">
        {(
          [
            ['CROP_CYCLE', 'CROP'],
            ['ENTERPRISE', 'DAIRY/CAP'],
            ['EXPENSE', 'EXPENSE'],
            ['INPUT_PURCHASE', 'INPUT LOT'],
            ['HARVEST', 'HARVEST']
          ] as const
        ).map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            onClick={() => setEntryTab(tab)}
            className={`py-2 px-1 rounded border ${
              entryTab === tab
                ? 'bg-pastel-mint border-2 border-ink text-ink'
                : 'bg-cream border-ink text-[#555]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
        {formError && (
          <div className="p-2.5 bg-pastel-pink border-2 border-ink rounded-lg text-[11px] font-bold text-ink">
            {formError}
          </div>
        )}

        <section className="border-2 border-ink rounded-xl bg-white shadow-sticker p-3.5 space-y-3">
          {entryTab === 'CROP_CYCLE' && (
            <>
              <div>
                <label className="block font-bold mb-1 text-[11px]">Crop Name</label>
                <input
                  type="text"
                  value={cropName}
                  onChange={e => setCropName(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-cream border border-ink rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Variety</label>
                  <input
                    type="text"
                    value={variety}
                    onChange={e => setVariety(e.target.value)}
                    className="w-full px-2.5 py-2 bg-cream border border-ink rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Acres</label>
                  <input
                    type="number"
                    step="any"
                    value={acres}
                    onChange={e => setAcres(e.target.value)}
                    className="w-full px-2.5 py-2 bg-cream border border-ink rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Sowing Date</label>
                  <input
                    type="date"
                    value={sowingDate}
                    onChange={e => setSowingDate(e.target.value)}
                    required
                    className="w-full px-2 py-2 bg-cream border border-ink rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Expected Harvest</label>
                  <input
                    type="date"
                    value={harvestDate}
                    onChange={e => setHarvestDate(e.target.value)}
                    className="w-full px-2 py-2 bg-cream border border-ink rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                <div>
                  <label className="block font-bold mb-0.5">Gross Qty (qtl)</label>
                  <input
                    type="number"
                    step="any"
                    value={grossYield}
                    onChange={e => setGrossYield(e.target.value)}
                    className="w-full px-2 py-1.5 bg-cream border border-ink rounded"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-0.5">Home Use</label>
                  <input
                    type="number"
                    step="any"
                    value={homeUse}
                    onChange={e => setHomeUse(e.target.value)}
                    className="w-full px-2 py-1.5 bg-cream border border-ink rounded"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-0.5">Sale Qty</label>
                  <input
                    type="number"
                    step="any"
                    value={expectedSaleQty}
                    onChange={e => setExpectedSaleQty(e.target.value)}
                    className="w-full px-2 py-1.5 bg-cream border border-ink rounded"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div>
                  <label className="block font-bold mb-0.5">Loss + Retained Seed</label>
                  <input
                    type="number"
                    step="any"
                    value={postLoss}
                    onChange={e => {
                      setPostLoss(e.target.value);
                      setSeedRetained('0');
                    }}
                    className="w-full px-2 py-1.5 bg-cream border border-ink rounded"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-0.5">Est. Price ₹/qtl (Optional)</label>
                  <input
                    type="text"
                    value={expectedUnitPriceInr}
                    onChange={e => setExpectedUnitPriceInr(e.target.value)}
                    placeholder="Blank = PARTIAL"
                    className="w-full px-2 py-1.5 bg-cream border border-ink rounded"
                  />
                </div>
              </div>
            </>
          )}

          {entryTab === 'ENTERPRISE' && (
            <>
              <div>
                <label className="block font-bold mb-1 text-[11px]">Enterprise Category</label>
                <select
                  value={entType}
                  onChange={e => setEntType(e.target.value as any)}
                  className="w-full px-3 py-2 bg-cream border border-ink rounded-lg"
                >
                  <option value="DAIRY">Dairy Enterprise</option>
                  <option value="LIVESTOCK">Livestock / Small Ruminants</option>
                  <option value="OFF_FARM_INCOME">Off-Farm Income</option>
                  <option value="CAPITAL_INVESTMENT">CAPEX (Excluded from Crop Margin)</option>
                  <option value="HOUSEHOLD_WITHDRAWAL">Household Draw (Excluded from Crop Margin)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1 text-[11px]">Name / Description</label>
                <input
                  type="text"
                  value={entName}
                  onChange={e => setEntName(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-cream border border-ink rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Start Date</label>
                  <input
                    type="date"
                    value={entDate}
                    onChange={e => setEntDate(e.target.value)}
                    className="w-full px-2 py-2 bg-cream border border-ink rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Schedule</label>
                  <select
                    value={entRecurrence}
                    onChange={e => setEntRecurrence(e.target.value as any)}
                    className="w-full px-2 py-2 bg-cream border border-ink rounded-lg"
                  >
                    <option value="MONTHLY">Monthly Recurring</option>
                    <option value="ONE_TIME">One-Time Date</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Expected Inflow (₹)</label>
                  <input
                    type="text"
                    value={entInflowInr}
                    onChange={e => setEntInflowInr(e.target.value)}
                    className="w-full px-2.5 py-2 bg-cream border border-ink rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Expected Outflow (₹)</label>
                  <input
                    type="text"
                    value={entOutflowInr}
                    onChange={e => setEntOutflowInr(e.target.value)}
                    className="w-full px-2.5 py-2 bg-cream border border-ink rounded-lg"
                  />
                </div>
              </div>
            </>
          )}

          {entryTab === 'EXPENSE' && (
            <>
              <div>
                <label className="block font-bold mb-1 text-[11px]">Expense Category</label>
                <select
                  value={expCategory}
                  onChange={e => setExpCategory(e.target.value as any)}
                  className="w-full px-3 py-2 bg-cream border border-ink rounded-lg"
                >
                  <option value="DIRECT_LABOUR">Direct Labour (in crop cycle)</option>
                  <option value="HARVEST_COST">Harvest Cost (in crop cycle)</option>
                  <option value="OTHER_DIRECT_CROP_EXPENSE">Other Direct Crop Expense</option>
                  <option value="CAPITAL_INVESTMENT">Capital Investment CAPEX (Excluded from Crop Margin)</option>
                  <option value="HOUSEHOLD_WITHDRAWAL">Household Withdrawal (Excluded from Crop Margin)</option>
                  <option value="LOAN_REPAYMENT">Loan Principal Repayment (Excluded from Crop Margin)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1 text-[11px]">Link Crop Cycle (Optional)</label>
                <select
                  value={expCycleId}
                  onChange={e => setExpCycleId(e.target.value)}
                  className="w-full px-3 py-2 bg-cream border border-ink rounded-lg"
                >
                  <option value="">Whole Farm / None</option>
                  {existingCycles.map(c => (
                    <option key={c.cropCycleId} value={c.cropCycleId}>
                      {c.cropName} ({c.cropCycleId})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1 text-[11px]">Description</label>
                <input
                  type="text"
                  value={expDesc}
                  onChange={e => setExpDesc(e.target.value)}
                  required
                  className="w-full px-3 py-2 bg-cream border border-ink rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Date</label>
                  <input
                    type="date"
                    value={expDate}
                    onChange={e => setExpDate(e.target.value)}
                    required
                    className="w-full px-2 py-2 bg-cream border border-ink rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Amount (₹)</label>
                  <input
                    type="text"
                    value={expAmountInr}
                    onChange={e => setExpAmountInr(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 bg-cream border border-ink rounded-lg"
                  />
                </div>
              </div>
            </>
          )}

          {entryTab === 'INPUT_PURCHASE' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Item Name</label>
                  <input
                    type="text"
                    value={inpItemName}
                    onChange={e => setInpItemName(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 bg-cream border border-ink rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Category</label>
                  <select
                    value={inpCategory}
                    onChange={e => setInpCategory(e.target.value as any)}
                    className="w-full px-2 py-2 bg-cream border border-ink rounded-lg"
                  >
                    <option value="SEED">Seed</option>
                    <option value="FERTILIZER">Fertilizer</option>
                    <option value="PESTICIDE">Pesticide</option>
                    <option value="FEED">Dairy Feed</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="block font-bold mb-1 text-[10px]">Batch Lot ID</label>
                  <input
                    type="text"
                    value={inpLotId}
                    onChange={e => setInpLotId(e.target.value)}
                    required
                    className="w-full px-2 py-1.5 bg-cream border border-ink rounded"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-[10px]">Quantity</label>
                  <input
                    type="number"
                    step="any"
                    value={inpQty}
                    onChange={e => setInpQty(e.target.value)}
                    required
                    className="w-full px-2 py-1.5 bg-cream border border-ink rounded"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-[10px]">Unit</label>
                  <select
                    value={inpUnit}
                    onChange={e => setInpUnit(e.target.value as any)}
                    className="w-full px-2 py-1.5 bg-cream border border-ink rounded"
                  >
                    <option value="kg">kg</option>
                    <option value="g">g</option>
                    <option value="l">L</option>
                    <option value="ml">ml</option>
                    <option value="quintal">quintal</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Total Cost (₹)</label>
                  <input
                    type="text"
                    value={inpCostInr}
                    onChange={e => setInpCostInr(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 bg-cream border border-ink rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Payment</label>
                  <select
                    value={inpPayType}
                    onChange={e => setInpPayType(e.target.value as any)}
                    className="w-full px-2 py-2 bg-cream border border-ink rounded-lg"
                  >
                    <option value="CASH">Cash (Immediate Outflow)</option>
                    <option value="CREDIT">Supplier Credit (Payable)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Supplier</label>
                  <input
                    type="text"
                    value={inpSupplier}
                    onChange={e => setInpSupplier(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 bg-cream border border-ink rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-[11px]">
                    {inpPayType === 'CREDIT' ? 'Supplier Due Date' : 'Expiry Date (Optional)'}
                  </label>
                  {inpPayType === 'CREDIT' ? (
                    <input
                      type="date"
                      value={inpDueDate}
                      onChange={e => setInpDueDate(e.target.value)}
                      className="w-full px-2 py-2 bg-cream border border-ink rounded-lg"
                    />
                  ) : (
                    <input
                      type="date"
                      value={inpExpiryDate}
                      onChange={e => setInpExpiryDate(e.target.value)}
                      className="w-full px-2 py-2 bg-cream border border-ink rounded-lg"
                    />
                  )}
                </div>
              </div>
            </>
          )}

          {entryTab === 'HARVEST' && (
            <>
              <div>
                <label className="block font-bold mb-1 text-[11px]">Target Crop Cycle</label>
                <select
                  value={harvCycleId}
                  onChange={e => setHarvCycleId(e.target.value)}
                  className="w-full px-3 py-2 bg-cream border border-ink rounded-lg"
                >
                  {existingCycles.map(c => (
                    <option key={c.cropCycleId} value={c.cropCycleId}>
                      {c.cropName} ({c.cropCycleId})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Harvested Total</label>
                  <input
                    type="number"
                    step="any"
                    value={harvTotal}
                    onChange={e => setHarvTotal(e.target.value)}
                    className="w-full px-2.5 py-2 bg-cream border border-ink rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1 text-[11px]">Unit</label>
                  <select
                    value={harvUnit}
                    onChange={e => setHarvUnit(e.target.value as any)}
                    className="w-full px-2 py-2 bg-cream border border-ink rounded-lg"
                  >
                    <option value="quintal">quintal</option>
                    <option value="kg">kg</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div>
                  <label className="block font-bold mb-0.5">Sold Immediately</label>
                  <input
                    type="number"
                    step="any"
                    value={harvSoldNow}
                    onChange={e => setHarvSoldNow(e.target.value)}
                    className="w-full px-2 py-1.5 bg-cream border border-ink rounded"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-0.5">Transferred to Storage</label>
                  <input
                    type="number"
                    step="any"
                    value={harvStored}
                    onChange={e => setHarvStored(e.target.value)}
                    className="w-full px-2 py-1.5 bg-cream border border-ink rounded"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-0.5">Household Retained</label>
                  <input
                    type="number"
                    step="any"
                    value={harvHome}
                    onChange={e => setHarvHome(e.target.value)}
                    className="w-full px-2 py-1.5 bg-cream border border-ink rounded"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-0.5">Harvest Loss</label>
                  <input
                    type="number"
                    step="any"
                    value={harvLoss}
                    onChange={e => setHarvLoss(e.target.value)}
                    className="w-full px-2 py-1.5 bg-cream border border-ink rounded"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1 text-[11px]">Est. Stored Valuation ₹/{harvUnit} (Optional)</label>
                <input
                  type="text"
                  value={harvEstPriceInr}
                  onChange={e => setHarvEstPriceInr(e.target.value)}
                  placeholder="Blank = Physical qty only (UNAVAILABLE valuation)"
                  className="w-full px-3 py-2 bg-cream border border-ink rounded-lg"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 bg-hot-coral text-cream border-2 border-ink rounded-lg font-headline font-bold text-xs flex items-center justify-center gap-2 shadow-sticker mt-2"
          >
            <span className="material-symbols-outlined text-[16px]">save</span>
            <span>{submitting ? 'Saving Authoritatively...' : 'Save & Recalculate Canonical Plan'}</span>
          </button>
        </section>
      </form>
    </div>
  );
};
