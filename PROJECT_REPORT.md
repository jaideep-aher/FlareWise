# Mira project report

## What this project is

Mira is a pre-visit intake and note-understanding system for chronic-illness style patient text. The app turns free-text intake answers into a structured brief, a timeline, a reliability check, and a care-priority signal.

This project was developed specifically for this course and was not reused from prior coursework, research, or employment.

Live app: `https://medical.aher.dev`

## Problem

Patients often arrive with scattered symptom notes, partial memory, and short appointment windows. A model can help organize that story, but it becomes unsafe fast if it misses negation, invents a symptom, or gets the order of events wrong. That is why Mira is framed less as a diagnosis system and more as a note-organization and reliability system.

## Models used

### Naive baseline

The repo includes majority-class and random-by-prior baselines. These are in `data/outputs/EVALUATION.md` and `data/outputs/model_comparison.json`.

### Classical model

The main local baseline is a TF-IDF multinomial logistic regression classifier written from scratch in JavaScript. It is implemented in `src/lib/localModel.ts` and stored in `src/lib/ml/model.json`.

### Neural model

The neural second opinion is a fine-tuned DistilBERT model run locally through Transformers.js and ONNX. The fine-tuning notebook is `notebooks/finetune_distilbert.ipynb`, and runtime inference is in `src/lib/transformerModel.ts`.

### Additional custom local feature model

The repo now includes a second local TF-IDF logistic model for note completeness. It predicts whether a note already includes timeline, severity, location, triggers, meds tried, daily impact, and prior-care context, then converts low-confidence slots into follow-up prompts. The artifact lives at `src/lib/ml/coverage-model.json`, runtime inference is in `src/lib/coverageModel.ts`, and the feature is shown in `src/components/ResultsPage.tsx`.

## Transfer learning

Transfer learning appears in two places:

1. DistilBERT is fine-tuned on symptom-domain text rather than trained from scratch.
2. A general text-generation model is adapted through prompting and schema constraints for extraction, summary writing, and self-audit.

## Related work

There is a large body of prior work on symptom classification, diagnosis prediction from text, and medical note summarization. Public symptom corpora already exist, and DistilBERT is a standard starting point for text classification. Systems that summarize notes with a large language model also already exist.

What Mira adds is not a brand-new foundation model or a brand-new dataset. The new work is the way these pieces are combined around one narrow use case: pre-visit chronic-illness intake. In particular:

- the output is anchored to source quotes for every extracted event
- the classical and neural models are compared live inside the product
- the product treats disagreement as a visible ambiguity signal
- the evaluation is centered on negation, unsupported claims, temporal order, and urgency routing rather than label accuracy alone
- the app exposes sentence-level evidence from the local TF-IDF model so the domain read is inspectable
- the app uses the local TF-IDF model to detect when one patient note spans multiple symptom domains
- the app uses a second local coverage model to flag likely missing detail categories and generate better next-question prompts

That combination is the novelty claim of this project.

## Official focused experiment

The official experiment is the training-set-size sensitivity study for the classical TF-IDF model.

### Motivation

I wanted to know whether the classical model was still bottlenecked by data volume or whether the remaining mistakes were more about class overlap and ambiguous wording.

### Setup

The TF-IDF logistic regression model was retrained on 10%, 25%, 50%, 75%, and 100% of the training split and evaluated on the same fixed held-out test split. The raw outputs are in `data/outputs/sensitivity_training_size.json`.

### Result

Accuracy rises from 94.7% at 10% of the training data to 97.0% at 25%, then to 97.9% at full data. Macro-F1 follows the same pattern and flattens after the midpoint.

### Takeaway

The biggest gains come early. After the model sees enough examples, more data still helps but the returns shrink. That suggests the next improvements are more likely to come from better handling ambiguous multi-system notes than from simply adding more rows.

## Coverage-model note

The note-coverage detector is evaluated on a synthetic held-out completeness set rather than on the symptom-domain corpus. That makes its reported accuracy optimistic. I kept it anyway because it enables a real app feature and is clearly documented as a synthetic support model rather than as the main course benchmark.

## Error analysis

The repo already contains mispredictions, but the important part is what they mean.

### Pattern 1: cross-system symptoms collapse into the wrong organ bucket

Examples with itching, weight loss, dark urine, rash, and stomach pain were misread as gastrointestinal or urinary instead of metabolic or systemic. The pattern is that strong local cues like `pee`, `stomach`, or `nausea` can overpower broader systemic context.

### Pattern 2: shared vocabulary creates overlap

A note with sore throat, bad breath, and burping was predicted as respiratory or immune instead of gastrointestinal or urinary. The pattern is that some symptoms live on the border between domains, so a bag-of-words model can overcommit to the most surface-visible cue.

### Pattern 3: allergy and skin symptoms overlap

A note with itchy skin, lip puffiness, watery eyes, and headaches was predicted as skin or medication reaction instead of respiratory or immune. The pattern is that allergic and dermatologic language shares many cues.

### What these failures changed

- I kept the fine-tuned transformer as a second opinion rather than relying on the classical model alone.
- I added the agreement panel so a model split is surfaced to the user.
- I added a sentence-level local-model evidence panel so the user can see which fragments drove the classical model.
- I added a multi-system note detector so the local model can show when a note is split across domains instead of hiding that ambiguity behind one top label.
- I kept the summary layer cautious and separated from the local classifier, so the domain estimate does not silently become a diagnosis claim.

## Live system

The deployed app is available at `https://medical.aher.dev`. The Railway deploy config is checked in as `railway.json`. For submission, the app should remain live for at least one week after submission. The repo cannot prove uptime by itself, but the deployment configuration and live URL are both included.

## Files a grader should open first

- `RUBRIC.md`
- `README.md`
- `data/outputs/EVALUATION.md`
- `src/app/method/page.tsx`
- `src/lib/localModel.ts`
- `src/lib/transformerModel.ts`
- `railway.json`
