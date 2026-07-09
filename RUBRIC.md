# Mira rubric map

This file maps the likely course rubric items to exact repo evidence so a grader does not have to hunt.

## Project identity

- Project name: `Mira`
- Live app: `https://medical.aher.dev`
- Course-specific statement: `README.md`
- Report: `Shared google drive link`

## Classical model

- Code: `src/lib/localModel.ts`
- Trained artifact: `src/lib/ml/model.json`
- Training script: `scripts/train-local-nlp.mjs`
- Evaluation numbers: `data/outputs/EVALUATION.md`

## Naive baseline

- Domain baseline and priority baseline tables: `data/outputs/EVALUATION.md`
- Raw comparison artifact: `data/outputs/model_comparison.json`

## Neural model

- Inference code: `src/lib/transformerModel.ts`
- Fine-tuning notebook: `notebooks/finetune_distilbert.ipynb`
- Model files: `models/distilbert-symptom-domain/`
- Held-out accuracy and macro-F1: `data/outputs/EVALUATION.md`

## Transfer learning

- Explanation of fine-tuned DistilBERT and prompted structured generation: `README.md`
- Inference wiring: `src/lib/transformerModel.ts`, `src/lib/gemini.ts`

## Focused experiment

- Official experiment: training-set-size sensitivity
- Summary table: `data/outputs/EVALUATION.md`
- Raw artifact: `data/outputs/sensitivity_training_size.json`
- Interpretation: `PROJECT_REPORT.md`

## Error analysis

- Misprediction examples: `data/outputs/EVALUATION.md`
- Raw examples: `data/outputs/mispredictions.json`
- Interpreted error analysis: `PROJECT_REPORT.md`

## Related work and novelty

- Related work and novelty statement: `PROJECT_REPORT.md`
- Cited references (prior approaches reviewed): `PROJECT_REPORT.md` References section
- Shorter version in README: `README.md`

## Live app and deployment

- Live URL: `README.md`
- Deployment config: `railway.json`
- Next config for standalone deploy: `next.config.ts`
- App routes and product surfaces: `src/app/`

## Novel NLP feature beyond the basic classifier

- Sentence-level local-model evidence panel: `src/lib/localModel.ts`, `src/components/ResultsPage.tsx`
- Multi-system note detector from the local TF-IDF model: `src/lib/localModel.ts`, `src/components/ResultsPage.tsx`
- Coverage-gap detector and follow-up question recommender from a second local TF-IDF model: `src/lib/coverageModel.ts`, `src/lib/ml/coverage-model.json`, `src/components/ResultsPage.tsx`
- Agreement panel between classical and neural models: `src/lib/agreement.ts`, `src/components/ResultsPage.tsx`

## Safety and evaluation framing

- Rule-based triage: `src/lib/triage.ts`
- Safety flags: `src/lib/safety.ts`
- Method page in the live app: `src/app/method/page.tsx`

## New work for this course

- Direct statement: `README.md`
- Report statement: `PROJECT_REPORT.md`
