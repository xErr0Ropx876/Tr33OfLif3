import fs from 'fs';
import path from 'path';

export interface EvalSample {
  sampleId: string;
  plotGroupId: string;
  sourceCollection: string;
  consentedForEval: boolean;
  piiStripped: boolean;
  crop: string;
  variety: string;
  groundTruthLabel: string;
  predictedTop3: Array<{ label: string; modelConfidence: number }>;
}

export interface EvalReport {
  manifestVersion: string;
  evaluatedCount: number;
  rejectedGovernanceCount: number;
  leakageCheckPassed: boolean;
  top1Accuracy: number;
  top3Accuracy: number;
  macroF1: number;
  ece: number;
  brierScore: number;
  perClassMetrics: Record<
    string,
    { support: number; tp: number; fp: number; fn: number; precision: number; recall: number; f1: number }
  >;
  perCropAccuracy: Record<string, { total: number; top1Correct: number; accuracy: number }>;
  reliabilityBins: Array<{ bin: string; count: number; avgConfidence: number; empiricalAccuracy: number }>;
  confusionMatrix: Record<string, Record<string, number>>;
}

export function runEvaluation(manifestPath: string): EvalReport {
  const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const allSamples: EvalSample[] = raw.samples || [];

  // Governance Gate: strictly filter out any specimen lacking explicit consent or PII stripping
  const eligible = allSamples.filter(s => s.consentedForEval === true && s.piiStripped === true);
  const rejectedGovernanceCount = allSamples.length - eligible.length;

  // Leakage guard: ensure unique plotGroupId per split sample
  const seenPlots = new Set<string>();
  let leakageCheckPassed = true;
  for (const s of eligible) {
    if (seenPlots.has(s.plotGroupId)) {
      leakageCheckPassed = false;
    }
    seenPlots.add(s.plotGroupId);
  }

  let top1Correct = 0;
  let top3Correct = 0;
  let brierSum = 0;

  const classes = new Set<string>();
  const confusionMatrix: Record<string, Record<string, number>> = {};
  const perCropAccuracy: Record<string, { total: number; top1Correct: number; accuracy: number }> = {};

  // 5 uniform confidence bins for Expected Calibration Error (ECE)
  const bins = Array.from({ length: 5 }, (_, i) => ({
    min: i * 0.2,
    max: (i + 1) * 0.2,
    items: [] as Array<{ conf: number; correct: number }>
  }));

  for (const sample of eligible) {
    const truth = sample.groundTruthLabel;
    const pred1 = sample.predictedTop3[0]?.label || 'UNKNOWN';
    const conf1 = Math.max(0, Math.min(1, sample.predictedTop3[0]?.modelConfidence ?? 0));
    const isTop1 = pred1 === truth;
    const isTop3 = sample.predictedTop3.slice(0, 3).some(p => p.label === truth);

    if (isTop1) top1Correct++;
    if (isTop3) top3Correct++;
    brierSum += Math.pow(conf1 - (isTop1 ? 1 : 0), 2);

    classes.add(truth);
    classes.add(pred1);
    confusionMatrix[truth] = confusionMatrix[truth] || {};
    confusionMatrix[truth][pred1] = (confusionMatrix[truth][pred1] || 0) + 1;

    if (!perCropAccuracy[sample.crop]) {
      perCropAccuracy[sample.crop] = { total: 0, top1Correct: 0, accuracy: 0 };
    }
    perCropAccuracy[sample.crop].total += 1;
    if (isTop1) perCropAccuracy[sample.crop].top1Correct += 1;

    const binIdx = Math.min(4, Math.floor(conf1 * 5));
    bins[binIdx].items.push({ conf: conf1, correct: isTop1 ? 1 : 0 });
  }

  for (const cropStats of Object.values(perCropAccuracy)) {
    cropStats.accuracy = cropStats.total > 0 ? Number((cropStats.top1Correct / cropStats.total).toFixed(4)) : 0;
  }

  const perClassMetrics: EvalReport['perClassMetrics'] = {};
  let f1Sum = 0;
  let evaluatedClasses = 0;

  for (const cls of classes) {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    let support = 0;
    for (const [truth, row] of Object.entries(confusionMatrix)) {
      for (const [pred, count] of Object.entries(row)) {
        if (truth === cls) support += count;
        if (truth === cls && pred === cls) tp += count;
        else if (truth !== cls && pred === cls) fp += count;
        else if (truth === cls && pred !== cls) fn += count;
      }
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    perClassMetrics[cls] = {
      support,
      tp,
      fp,
      fn,
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1: Number(f1.toFixed(4))
    };
    if (support > 0) {
      f1Sum += f1;
      evaluatedClasses++;
    }
  }

  let ece = 0;
  const reliabilityBins = bins.map(b => {
    const count = b.items.length;
    const avgConfidence = count > 0 ? b.items.reduce((s, x) => s + x.conf, 0) / count : 0;
    const empiricalAccuracy = count > 0 ? b.items.reduce((s, x) => s + x.correct, 0) / count : 0;
    if (eligible.length > 0 && count > 0) {
      ece += (count / eligible.length) * Math.abs(avgConfidence - empiricalAccuracy);
    }
    return {
      bin: `${b.min.toFixed(1)}-${b.max.toFixed(1)}`,
      count,
      avgConfidence: Number(avgConfidence.toFixed(4)),
      empiricalAccuracy: Number(empiricalAccuracy.toFixed(4))
    };
  });

  const n = Math.max(1, eligible.length);
  return {
    manifestVersion: raw.manifestVersion,
    evaluatedCount: eligible.length,
    rejectedGovernanceCount,
    leakageCheckPassed,
    top1Accuracy: Number((top1Correct / n).toFixed(4)),
    top3Accuracy: Number((top3Correct / n).toFixed(4)),
    macroF1: Number((f1Sum / Math.max(1, evaluatedClasses)).toFixed(4)),
    ece: Number(ece.toFixed(4)),
    brierScore: Number((brierSum / n).toFixed(4)),
    perClassMetrics,
    perCropAccuracy,
    reliabilityBins,
    confusionMatrix
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const manifestPath = path.resolve(process.cwd(), 'eval/dataset.manifest.json');
  const report = runEvaluation(manifestPath);
  console.log(JSON.stringify(report, null, 2));
  if (!report.leakageCheckPassed || report.evaluatedCount === 0) {
    process.exit(1);
  }
}
