import type { TransformerResult } from "@/lib/types";

const MODEL_ID = "jaydeep123423/mira-symptom-domain";
const FINETUNE_ACCURACY = 0.995;
const FINETUNE_MACRO_F1 = 0.994;

type ClsOutput = Array<{ label: string; score: number }>;
type Classifier = (text: string, options?: Record<string, unknown>) => Promise<ClsOutput>;

let classifierPromise: Promise<Classifier> | null = null;

function getClassifier(): Promise<Classifier> {
  if (!classifierPromise) {
    classifierPromise = (async () => {
      const { env, pipeline } = await import("@huggingface/transformers");
      env.allowRemoteModels = true;
      env.allowLocalModels = false;
      return pipeline("text-classification", MODEL_ID, {
        dtype: "q8"
      }) as unknown as Classifier;
    })();
  }
  return classifierPromise;
}

function readable(label: string): string {
  return label
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export async function classifyWithTransformer(text: string): Promise<TransformerResult | null> {
  const trimmed = text.trim();
  if (trimmed.length < 8) return null;

  try {
    const classifier = await getClassifier();
    const out = await classifier(trimmed, { top_k: 7 });
    const ranked = (Array.isArray(out) ? out : [out])
      .map((r) => ({ label: readable(r.label), score: r.score }))
      .sort((a, b) => b.score - a.score);
    if (ranked.length === 0) return null;

    return {
      modelName: "DistilBERT (fine-tuned)",
      modelId: MODEL_ID,
      topDomain: ranked[0].label,
      domainConfidence: ranked[0].score,
      domainLabels: ranked.slice(0, 4),
      accuracy: FINETUNE_ACCURACY,
      macroF1: FINETUNE_MACRO_F1
    };
  } catch {
    classifierPromise = null;
    return null;
  }
}
