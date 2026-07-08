import artifactJson from "@/lib/ml/coverage-model.json";

type BinaryHead = {
  title: string;
  question: string;
  labels: string[];
  bias: Record<string, number>;
  weights: Record<string, Record<string, number>>;
  metrics: {
    train: { accuracy: number; total: number };
    test: { accuracy: number; total: number };
  };
};

type CoverageArtifact = {
  name: string;
  modelType: string;
  sourceDataset: string;
  sourceUrl: string;
  vocabulary: string[];
  idf: Record<string, number>;
  models: Record<string, BinaryHead>;
};

type CoverageSignal = {
  id: string;
  title: string;
  question: string;
  presentConfidence: number;
  missingConfidence: number;
  status: "present" | "missing" | "unclear";
};

const ARTIFACT = artifactJson as unknown as CoverageArtifact;
const VOCAB = new Set(ARTIFACT.vocabulary);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2 && token.length < 24);
}

function featurize(text: string): string[] {
  const tokens = tokenize(text);
  const grams = [...tokens];
  for (let i = 0; i < tokens.length - 1; i += 1) {
    grams.push(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return grams;
}

function tfidfVector(text: string): Map<string, number> {
  const grams = featurize(text);
  const tf = new Map<string, number>();
  for (const gram of grams) {
    if (!VOCAB.has(gram)) continue;
    tf.set(gram, (tf.get(gram) || 0) + 1);
  }
  const total = grams.length || 1;
  let sumSq = 0;
  const vector = new Map<string, number>();
  for (const [gram, count] of tf) {
    const value = (count / total) * ARTIFACT.idf[gram];
    vector.set(gram, value);
    sumSq += value * value;
  }
  const norm = Math.sqrt(sumSq) || 1;
  for (const [gram, value] of vector) vector.set(gram, value / norm);
  return vector;
}

function softmax(scores: number[]) {
  const max = Math.max(...scores);
  const exps = scores.map((score) => Math.exp(score - max));
  const total = exps.reduce((sum, value) => sum + value, 0);
  return exps.map((value) => value / total);
}

function predictPresentProbability(head: BinaryHead, text: string) {
  const features = tfidfVector(text);
  const scores = head.labels.map((label) => {
    let score = head.bias[label] || 0;
    const weights = head.weights[label] || {};
    for (const [gram, value] of features) {
      const weight = weights[gram];
      if (weight !== undefined) score += weight * value;
    }
    return score;
  });
  const probs = softmax(scores);
  const labelIndex = Object.fromEntries(head.labels.map((label, index) => [label, index]));
  return probs[labelIndex.present] ?? 0.5;
}

export function detectCoverageSignals(text: string): {
  coverageSignals: CoverageSignal[];
  suggestedQuestions: string[];
  modelName: string;
  modelType: string;
} {
  const coverageSignals = Object.entries(ARTIFACT.models)
    .map(([id, head]) => {
      const presentConfidence = predictPresentProbability(head, text);
      const missingConfidence = 1 - presentConfidence;
      const status =
        presentConfidence >= 0.62
          ? "present"
          : missingConfidence >= 0.62
            ? "missing"
            : "unclear";
      return {
        id,
        title: head.title,
        question: head.question,
        presentConfidence,
        missingConfidence,
        status
      } satisfies CoverageSignal;
    })
    .sort((a, b) => b.missingConfidence - a.missingConfidence);

  const suggestedQuestions = coverageSignals
    .filter((item) => item.status !== "present")
    .slice(0, 3)
    .map((item) => item.question);

  return {
    coverageSignals,
    suggestedQuestions,
    modelName: ARTIFACT.name,
    modelType: ARTIFACT.modelType
  };
}
