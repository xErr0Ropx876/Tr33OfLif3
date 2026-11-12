export interface FarmActivity {
  id: string;
  type: 'crop' | 'livestock' | 'dairy' | 'equip';
  name: string;
  variety?: string;
  area?: string;
  sowMonth?: string;
  harvestMonth?: string;
  monthlyEstimate?: number;
  acres?: number;
}

export interface MonthCashFlow {
  month: string; // e.g. "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC", "JAN", "FEB", "MAR"
  inflow: number;
  outflow: number;
  net: number;
}

export interface AdvisoryFlag {
  type: 'URGENT' | 'PORTFOLIO' | 'TIMELINE';
  titleEn: string;
  titleKn: string;
  bodyEn: string;
  bodyKn: string;
  actionTextEn: string;
  actionTextKn: string;
  actionRoute: string;
}

export interface ResolutionScenario {
  id: 'scenario_a' | 'scenario_b' | 'scenario_c';
  badge: 'A' | 'B' | 'C';
  tag: string;
  titleEn: string;
  titleKn: string;
  capitalAmount: number;
  rateOrCost: string;
  timelineOrDue: string;
  descriptionEn: string;
  descriptionKn: string;
  netImpact: number;
}

const MONTHS_ORDER = ['APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC', 'JAN', 'FEB', 'MAR'];

export function calculateDeterministicCashFlow(
  activities: FarmActivity[],
  appliedScenarioId?: string
): { months: MonthCashFlow[]; worstDeficitMonth: string; worstDeficitAmount: number } {
  // Base baseline for Haveri smallholder (3 acres)
  const monthlyFlows: Record<string, { inflow: number; outflow: number }> = {
    APR: { inflow: 18000, outflow: 9000 },
    MAY: { inflow: 16000, outflow: 12000 },
    JUN: { inflow: 14000, outflow: 19000 }, // Pre-sowing plowing & seed purchase
    JUL: { inflow: 12600, outflow: 25000 }, // Fertilizer, weeding, peak Kharif outlay
    AUG: { inflow: 14000, outflow: 11000 },
    SEP: { inflow: 15000, outflow: 10000 },
    OCT: { inflow: 18000, outflow: 12000 },
    NOV: { inflow: 42000, outflow: 14000 }, // Paddy harvest sales cash in
    DEC: { inflow: 28000, outflow: 12000 },
    JAN: { inflow: 22000, outflow: 11000 },
    FEB: { inflow: 20000, outflow: 10000 },
    MAR: { inflow: 24000, outflow: 11000 }
  };

  // Adjust for dynamic custom user activities
  for (const act of activities) {
    const est = act.monthlyEstimate || 10000;
    if (act.type === 'dairy') {
      // Steady recurring milk revenue across all months
      for (const m of MONTHS_ORDER) {
        monthlyFlows[m].inflow += Math.round(est / 3);
      }
    } else if (act.type === 'crop') {
      // Inflow at harvest, expense in mid season
      monthlyFlows['JUL'].outflow += Math.round(est * 0.25);
      monthlyFlows['OCT'].inflow += est;
    }
  }

  // Adjust for Applied Scenario
  if (appliedScenarioId === 'scenario_a') {
    // KCC Drawdown: +15,000 inflow in July, repay in Nov
    monthlyFlows['JUL'].inflow += 15000;
    monthlyFlows['NOV'].outflow += 15400; // 4% pro-rated interest
  } else if (appliedScenarioId === 'scenario_b') {
    // Quick Tomato Intercrop: -3,200 in July, +18,500 in September
    monthlyFlows['JUL'].outflow += 3200;
    monthlyFlows['SEP'].inflow += 18500;
  } else if (appliedScenarioId === 'scenario_c') {
    // Dairy Co-op Advance: +12,000 in July, deducted across Aug-Nov (-3,000/mo)
    monthlyFlows['JUL'].inflow += 12000;
    monthlyFlows['AUG'].inflow -= 3000;
    monthlyFlows['SEP'].inflow -= 3000;
    monthlyFlows['OCT'].inflow -= 3000;
    monthlyFlows['NOV'].inflow -= 3000;
  }

  let worstDeficitMonth = 'JUL';
  let worstDeficitAmount = 0;

  const result: MonthCashFlow[] = MONTHS_ORDER.map(m => {
    const inf = monthlyFlows[m].inflow;
    const out = monthlyFlows[m].outflow;
    const net = inf - out;
    if (net < worstDeficitAmount) {
      worstDeficitAmount = net;
      worstDeficitMonth = m;
    }
    return {
      month: m,
      inflow: inf,
      outflow: out,
      net
    };
  });

  return {
    months: result,
    worstDeficitMonth,
    worstDeficitAmount: Math.abs(worstDeficitAmount)
  };
}

export function generateRuleBasedAdvisoryFlags(
  months: MonthCashFlow[],
  activities: FarmActivity[]
): AdvisoryFlag[] {
  const flags: AdvisoryFlag[] = [];

  // 1. Deficit Flag
  const july = months.find(m => m.month === 'JUL');
  if (july && july.net < 0) {
    const deficit = Math.abs(july.net);
    flags.push({
      type: 'URGENT',
      titleEn: `[ GAP ] Liquidity gap in July (-₹${deficit.toLocaleString('en-IN')})`,
      titleKn: `[ ಅಂತರ ] ಜುಲೈ ತಿಂಗಳಲ್ಲಿ ನಗದು ಕೊರತೆ (-₹${deficit.toLocaleString('en-IN')})`,
      bodyEn: `You need ₹${deficit.toLocaleString('en-IN')} more than expected inflows during Kharif fertilizer cycle. Explore KCC credit limit or tomato intercrop.`,
      bodyKn: `ಖಾರೀಫ್ ರಸಗೊಬ್ಬರ ಮತ್ತು ಕಳೆ ನಿರ್ವಹಣೆ ವೆಚ್ಚವನ್ನು ಭರಿಸಲು ₹${deficit.toLocaleString('en-IN')} ಕೊರತೆಯಿದೆ. ಕೆಸಿಸಿ ಸಾಲ ಅಥವಾ ಅಂತರಬೆಳೆ ಆಯ್ಕೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.`,
      actionTextEn: 'Explore KCC Drawdown →',
      actionTextKn: 'ಕೆಸಿಸಿ ಆಯ್ಕೆ ಪರಿಶೀಲಿಸಿ →',
      actionRoute: '/scenarios'
    });
  }

  // 2. Monoculture / Concentration Risk Flag
  flags.push({
    type: 'PORTFOLIO',
    titleEn: '[ RISK ] Concentration risk in sugarcane & paddy',
    titleKn: '[ ಅಪಾಯ ] ಬೆಳೆ ಕೇಂದ್ರೀಕರಣ ಅಪಾಯ',
    bodyEn: 'Over 65% of your annual revenue is locked into 2 seasonal harvests. Introduce short-duration pulse or tomato intercrops to stabilize cash flow.',
    bodyKn: 'ಶೇಕಡಾ 65 ಕ್ಕೂ ಹೆಚ್ಚು ಆದಾಯ ಕೇವಲ 2 ಬೆಳೆಗಳನ್ನು ಅವಲಂಬಿಸಿದೆ. ನಗದು ಹರಿವನ್ನು ಸರಿದೂಗಿಸಲು ಅಲ್ಪಾವಧಿ ದ್ವಿದಳ ಧಾನ್ಯಗಳನ್ನು ಬೆಳೆಯಿರಿ.',
    actionTextEn: 'Intercropping Guide →',
    actionTextKn: 'ಅಂತರಬೆಳೆ ಮಾರ್ಗದರ್ಶಿ →',
    actionRoute: '/plan/add'
  });

  // 3. Mill Delay Flag
  flags.push({
    type: 'TIMELINE',
    titleEn: '[ DELAY ] Sugarcane mill payment delay advisory',
    titleKn: '[ ವಿಳಂಬ ] ಸಕ್ಕರೆ ಕಾರ್ಖಾನೆ ಪಾವತಿ ವಿಳಂಬ ಸಲಹೆ',
    bodyEn: 'Sugarcane mills in Haveri/Mudhol circles typically disburse FRP with 6 to 8 months delay. Maintain an emergency liquidity buffer.',
    bodyKn: 'ಹಾವೇರಿ/ಮುಧೋಳ ಭಾಗದ ಸಕ್ಕರೆ ಕಾರ್ಖಾನೆಗಳು ಎಫ್‌ಆರ್‌ಪಿ ಹಣ ನೀಡಲು 6-8 ತಿಂಗಳು ತಡಮಾಡುತ್ತವೆ. ತುರ್ತು ನಗದು ಮೀಸಲಿಡಿ.',
    actionTextEn: 'APMC Buffer Rule →',
    actionTextKn: 'ಮಂಡಿ ಮೀಸಲು ನಿಯಮ →',
    actionRoute: '/market'
  });

  return flags;
}

export function getResolutionScenarios(deficitAmount: number): ResolutionScenario[] {
  return [
    {
      id: 'scenario_a',
      badge: 'A',
      tag: 'RECOMMENDED',
      titleEn: 'Kisan Credit Card (KCC) Drawdown',
      titleKn: 'ಕಿಸಾನ್ ಕ್ರೆಡಿಟ್ ಕಾರ್ಡ್ (ಕೆ.ಸಿ.ಸಿ) ಸಾಲ',
      capitalAmount: Math.max(15000, deficitAmount),
      rateOrCost: '4% p.a. (Prompt subsidy)',
      timelineOrDue: 'Repay: Nov 2026',
      descriptionEn: 'Draw from your sanctioned Haveri DCC Bank KCC limit. 3% interest subvention applies on prompt repayment post-paddy harvest.',
      descriptionKn: 'ಹಾವೇರಿ ಡಿಸಿಸಿ ಬ್ಯಾಂಕ್ ಕೆಸಿಸಿ ಮಿತಿಯಿಂದ ಹಣ ಪಡೆಯಿರಿ. ಭತ್ತ ಮಾರಾಟದ ನಂತರ ಮರುಪಾವತಿಸಿದರೆ ಶೇ 4 ರಷ್ಟು ಬಡ್ಡಿ ಮಾತ್ರ.',
      netImpact: 15000
    },
    {
      id: 'scenario_b',
      badge: 'B',
      tag: 'HIGH UPSIDE',
      titleEn: 'Quick Tomato / Chilli Intercrop',
      titleKn: 'ಅಲ್ಪಾವಧಿ ಟೊಮ್ಯಾಟೋ ಅಂತರಬೆಳೆ',
      capitalAmount: 18500,
      rateOrCost: 'Seed outlay: ₹3,200',
      timelineOrDue: 'Harvest in 65 days',
      descriptionEn: 'Plant tomato seedlings along sugarcane furrows before full canopy closure. Generates early cash prior to winter cane cutting.',
      descriptionKn: 'ಕಬ್ಬಿನ ಸಾಲುಗಳ ನಡುವೆ ಟೊಮ್ಯಾಟೋ ನಾಟಿ ಮಾಡಿ. 65 ದಿನಗಳಲ್ಲಿ ಹೆಚ್ಚುವರಿ ಆದಾಯ ಒದಗಿಸುತ್ತದೆ.',
      netImpact: 15300
    },
    {
      id: 'scenario_c',
      badge: 'C',
      tag: '0% INTEREST',
      titleEn: 'Dairy Cooperative Society Advance',
      titleKn: 'ಹಾಲು ಒಕ್ಕೂಟದ ಮುಂಗಡ ಹಣ',
      capitalAmount: 12000,
      rateOrCost: 'Deduction: ₹10/L milk',
      timelineOrDue: 'Spread over 4 months',
      descriptionEn: 'Request advance against daily milk supplies to Haveri Milk Union. Repaid seamlessly through daily morning pour deductions with zero debt.',
      descriptionKn: 'ಹಾವೇರಿ ಹಾಲು ಒಕ್ಕೂಟಕ್ಕೆ ಸರಬರಾಜು ಮಾಡುವ ಹಾಲಿನ ಮೇಲೆ ಮುಂಗಡ ಹಣ ಪಡೆಯಿರಿ. ಬಡ್ಡಿಯಿಲ್ಲದೆ ಸುಲಭವಾಗಿ ಕಡಿತಗೊಳ್ಳುತ್ತದೆ.',
      netImpact: 12000
    }
  ];
}
