import { NextResponse } from "next/server";
import { runStressTests } from "@/lib/gemini";
import { fallbackStressTestResponse } from "@/lib/demoCases";

function providerMessage(error: unknown) {
  if (!(error instanceof Error)) return "Stress test failed. Try again after checking the API key.";

  if (error.message === "GEMINI_API_KEY is missing") {
    return "The analysis provider key is missing. Add it to .env.local and restart the dev server.";
  }

  if (error.message.includes("API key not valid")) {
    return "The analysis provider rejected the API key. Add a valid key to .env.local and restart the dev server.";
  }

  return "Stress test failed. Check the provider key and model access, then try again.";
}

export async function POST() {
  try {
    const result = await runStressTests();
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "GEMINI_API_KEY is missing") {
      return NextResponse.json(fallbackStressTestResponse);
    }
    return NextResponse.json({ error: providerMessage(error) }, { status: 500 });
  }
}
