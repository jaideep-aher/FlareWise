import { NextResponse } from "next/server";
import { z } from "zod";
import { runAnalysis } from "@/lib/gemini";
import { classifyWithLocalModel } from "@/lib/localModel";
import { detectSafetyFlags } from "@/lib/safety";
import { scoreTriage } from "@/lib/triage";
import { compareDomains } from "@/lib/agreement";
import { classifyWithTransformer } from "@/lib/transformerModel";

const requestSchema = z.object({
  notes: z.string().min(20).max(12000),
  answersText: z.string().max(12000).optional()
});

function providerMessage(error: unknown) {
  if (!(error instanceof Error)) return "Analysis failed. Check the notes and try again.";

  if (error.message === "GEMINI_API_KEY is missing") {
    return "The analysis provider key is missing. Add it to .env.local and restart the dev server.";
  }

  if (error.message.includes("API key not valid")) {
    return "The analysis provider rejected the API key. Add a valid key to .env.local and restart the dev server.";
  }

  return "Analysis failed. Check the provider key, model access, and notes, then try again.";
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = requestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter at least a few symptom notes before analysis." },
        { status: 400 }
      );
    }

    const ruleText =
      parsed.data.answersText && parsed.data.answersText.trim().length >= 8
        ? parsed.data.answersText
        : parsed.data.notes;

    const safetyFlags = detectSafetyFlags(ruleText);
    const localModel = classifyWithLocalModel(ruleText);
    const [result, transformer] = await Promise.all([
      runAnalysis(parsed.data.notes, safetyFlags, localModel),
      classifyWithTransformer(ruleText)
    ]);
    const triage = scoreTriage({
      notes: ruleText,
      events: result.events,
      safetyFlags,
      localModel
    });
    const agreement = compareDomains(localModel, transformer);

    return NextResponse.json({ ...result, triage, agreement, transformer, localModel });
  } catch (error) {
    return NextResponse.json({ error: providerMessage(error) }, { status: 500 });
  }
}
