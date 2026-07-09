# Mira

Mira is a health companion for the pre-visit moment. My goal is to help the medical industry with its labour and doctor shortage: clinicians are stretched thin and patients wait months to be seen, so Mira takes the repetitive pre-visit prep off the clinician to give that time back and help shorten the wait for the next patient. A patient answers a short intake, and Mira turns the messy free text into a timeline and a doctor-ready brief, then checks its own work before showing anything.

Mira is more than a note-taker. From one intake note it runs five NLP jobs and makes each one inspectable: it extracts a source-anchored timeline, classifies the symptom domain with two independent models, writes a cautious doctor brief, runs a deterministic urgency triage, and audits its own output for unsupported or missed detail. I built it as an NLP course project, so the focus is less on a polished product and more on getting the language handling right and being honest about where it breaks.

This project was developed specifically for this course and was not reused from prior coursework, research, or employment.

Live demo: https://medical.aher.dev

Submission guide:

- Rubric map: `RUBRIC.md`
- Short project report: `PROJECT_REPORT.md`
- Evaluation artifacts: `data/outputs/EVALUATION.md`

## Repository structure

```
├── README.md                       project overview and how to run it
├── PROJECT_REPORT.md               short written report
├── RUBRIC.md                       map from rubric items to repo evidence
├── requirements.txt                Python deps for the training notebook
├── package.json                    Node deps for the web app (the app's manifest)
├── next.config.ts                  Next.js build config (standalone output)
├── railway.json                    deployment config for Railway
├── .env.example                    required environment variables
├── src/                            Next.js app: interface, API routes, NLP pipeline
│   ├── app/                        pages (home, workspace, results, timeline, brief) and API routes
│   └── lib/                        model and pipeline code (localModel, transformerModel, triage, agreement)
│       └── ml/                     trained classical artifacts (model.json, coverage-model.json)
├── scripts/                        pipeline and utility scripts
│   ├── train-local-nlp.mjs         train the classical TF-IDF logistic regression model
│   ├── evaluate-models.mjs         naive vs classical vs neural evaluation and the sensitivity experiment
│   └── hyperparameter-sweep.mjs    classical model hyperparameter grid search
├── models/                         trained deep learning model
│   └── distilbert-symptom-domain/  fine-tuned DistilBERT (quantized ONNX plus tokenizer)
├── data/                           project data
│   └── outputs/                    evaluation artifacts (metrics, confusion matrix, charts)
├── notebooks/                      research and exploration
│   └── finetune_distilbert.ipynb   DistilBERT fine-tuning notebook
├── public/                         static assets
└── .gitignore                      git ignore file
```

This is a Next.js and TypeScript app rather than a Python project, so it deviates from the suggested layout in a few expected ways. `package.json` is the app's dependency manifest, the Node equivalent of `requirements.txt`, while `requirements.txt` covers the Python training notebook. There is no `main.py` because the user interface is the deployed web app: run `npm run dev` and open the app, whose entry point is `src/app/page.tsx`. All required components are present: a README with setup, dependency manifests, helper scripts, trained models, data, and notebooks.

## The problem I cared about

The deeper problem is a workforce one. There are not enough clinicians for the demand, and the shortage shows up as long waits. People with chronic illness often wait months to be seen, and then the appointment is short and their history is scattered across notes, apps, and memory, so scarce clinician time goes to reconstructing the story instead of treating it. A model can tidy that up, but on real patient text three mistakes change everything:

- Missed negation, where "no chest pain" gets read as chest pain
- Invented symptoms that were never in the note
- Events placed in the wrong order

Those are exactly the errors a clinician cannot afford, so the whole evaluation is built around catching them rather than around a single accuracy number.

## What it does

- Collects symptom notes through a short guided intake
- Extracts a timeline where every event carries a quote copied straight from the note, so nothing is free floating
- Writes a cautious doctor brief with concerns, medication changes, questions, and open uncertainties
- Classifies the note into a symptom domain with two independent models and compares them side by side
- Detects when the note looks multi-system instead of pretending every patient story belongs to one clean domain
- Runs a second local NLP model that checks whether the note already includes timeline, severity, location, triggers, meds tried, daily impact, and prior-care detail
- Runs a deterministic urgency triage with negation-aware red-flag rules before anything is displayed
- Audits the generated text for unsupported claims, missed details, negation slips, and temporal slips
- Ships stress tests for typo-heavy, vague, negated, contradictory, and urgent notes

## How the pipeline is layered

Mira runs five layers, classical through neural, and the rule is that the safety rules sit underneath the models so a confident model cannot override them.

1. **Triage rules** drive the urgency score. These are deterministic and negation-aware, so urgency never depends on generated text.
2. **TF-IDF + multinomial logistic regression**, written from scratch in JavaScript, reads the symptom domain. Bundled in `src/lib/ml/model.json`.
3. **Fine-tuned DistilBERT** reads the same domain as a neural second opinion, running in process through Transformers.js (ONNX runtime).
4. **A local note-coverage model** checks whether the note already contains timeline, severity, body location, triggers, meds tried, daily impact, and prior-care detail, then turns low-confidence slots into follow-up prompts.
5. **A structured generation layer** handles extraction, the summary, and the self-audit in one pass, with a schema that forces a source quote on every event.
6. **An agreement panel** compares the classical and neural models head to head. When they disagree, the note's domain is ambiguous and gets flagged for a human instead of one model being silently wrong.

## Transfer learning

I use two pre-trained models in two different ways.

- **DistilBERT, fine-tuned.** I take the general base model and train the weights on the symptom corpus with class weighting and early stopping, then run it locally. The training notebook is `notebooks/finetune_distilbert.ipynb`. The fine-tuned model is published on the Hugging Face Hub as [`jaydeep123423/mira-symptom-domain`](https://huggingface.co/jaydeep123423/mira-symptom-domain) (around 64MB quantized ONNX, public, no token needed at runtime) and is loaded in `src/lib/transformerModel.ts`.
- **Structured generation, adapted by prompting.** I do not retrain it. I steer it with a schema that requires a source quote for every extracted event, so the summary stays anchored to the note.

The from-scratch TF-IDF model exists so the transformer has an honest classical opponent rather than a strawman.

## Related work and novelty

The starting point is not a new dataset. The classical and neural models build on the public `gretelai/symptom_to_diagnosis` corpus, and the transformer starts from a standard DistilBERT base model (Sanh et al., 2019; Devlin et al., 2019). I reviewed three lines of prior work first: term-weighted text classification (Salton and Buckley, 1988) and domain-adapted clinical BERT variants (Alsentzer et al., 2019) for the modeling; studies showing consumer symptom checkers are unreliable for diagnosis and only moderate for triage (Semigran et al., 2015) for the scope; and work on summarization hallucination (Maynez et al., 2020) and clinical negation (Chapman et al., 2001) for the evaluation. Full citations are in `PROJECT_REPORT.md`.

Because this reuses an existing dataset, the contribution is greater insight and auditability, not a new accuracy benchmark. What is new here is the task reformulation, the product framing, and the evaluation target:

- I relabelled the diagnosis dataset into an eight-class symptom-domain taxonomy plus a three-level care-priority scheme for pre-visit routing. I did not find prior modeling on this specific taxonomy, so the task itself is original to this project.
- The system is built around pre-visit chronic-illness intake, not generic diagnosis prediction.
- Every extracted event must carry a source quote copied from the note, which makes the brief auditable instead of free-floating.
- The classical model and the fine-tuned transformer are compared live inside the product, so disagreement becomes a visible ambiguity signal instead of a hidden failure.
- The evaluation focus is not only label accuracy. It explicitly measures unsupported claims, negation handling, temporal order, and red-flag routing because those are the failure modes that matter in patient text.
- The app now exposes sentence-level evidence from the local TF-IDF model, so the user can see which note fragments pushed the domain decision.
- The app uses the local TF-IDF model as a multi-system note detector, so mixed notes can stay mixed instead of being flattened into one label.
- The app now uses a second local TF-IDF coverage detector to flag likely missing detail categories and suggest better follow-up questions before the visit.

Prior work often stops at a label or a summary. Mira tries to make the route from raw note to structured brief inspectable.

## Local setup

Install dependencies:

```bash
npm install
```

Create `.env.local`:

```bash
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-2.5-flash
```

Run the app:

```bash
npm run dev
```

Open `http://localhost:3000`. The fine-tuned DistilBERT model is pulled from the Hugging Face Hub on first use and cached on disk, so the first analyze request after a cold start is slower than the rest.

## The local TF-IDF model

The checked-in classical model is trained from the public `gretelai/symptom_to_diagnosis` dataset on Hugging Face, plus synthetic intake-style examples for meta notes ("tried ibuprofen") and multi-symptom notes. The script trains a TF-IDF multinomial logistic regression model and writes the artifact to `src/lib/ml/model.json`.

Current checked-in model:

- Model type: TF-IDF multinomial logistic regression
- Vocabulary size: 6,994 terms
- Training rows: 5,993
- Test rows: 332
- Domain test accuracy: 97.9 percent
- Priority test accuracy: 92.2 percent

For comparison, the fine-tuned DistilBERT reaches around 99.5 percent accuracy and 0.994 macro-F1 on the held-out split.

There is also a second checked-in local artifact at `src/lib/ml/coverage-model.json`. It is a TF-IDF binary logistic stack trained on synthetic intake-completeness notes, and it powers the follow-up coverage panel on the Results page. Its held-out numbers are intentionally documented as synthetic and optimistic, because that task is easier than real symptom-domain routing.

Retrain the classical model:

```bash
npm run train:local-nlp
```

## Evaluation

I evaluate with two complementary lenses, because a model can pick the right symptom area and still invent a detail.

- **Lens A, did it pick the right label:** accuracy, macro-F1, per-class recall, and the live agreement check between the two domain models.
- **Lens B, is the summary faithful:** unsupported-claim rate, negation accuracy, and temporal accuracy, across seven stress categories.

Evaluation also drove the fixes. Negation-heavy notes were misread, so I added negated-symptom events and a negation-error count. Causation was implied too freely, so I forced cautious phrasing. Urgency could not safely depend on generated text, so I added the rule-based gate. To stay honest: the classifier numbers are real held-out results, while the stress-test metrics are estimated today, and the next step is a human-labelled gold set.

The official focused experiment for the course is the training-set-size sensitivity study in `data/outputs/EVALUATION.md`. The question was simple: how much value comes from more training data for the classical model? The result was that the biggest jump happens early, from 10% to 25% of the training set, while gains flatten after 50%. That matters because it shows the current bottleneck is no longer only data volume. Class overlap and ambiguity matter more than brute-force scale once the model has enough examples.

## Pages

- `Home`: project entry point
- `Why`: the framing, the problem, and the motivation
- `Workspace`: the guided intake
- `Results`: summary, reliability score, the rules-vs-model panel, and next steps
- `Timeline`: extracted events with their source quotes
- `Brief`: appointment-ready summary
- `Reliability`: the self-audit for unsupported or missed information
- `Stress Tests`: evaluation cases for difficult notes
- `Method`: training approach, metrics, and pitch summary

## Deployment

The app deploys to Railway from `railway.json` and is live at https://medical.aher.dev. Railway builds with:

```bash
npm ci && npm run build
```

and starts with:

```bash
npm run start
```

Required Railway variables:

```bash
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-2.5-flash
```

Next.js runs in standalone output mode. The transformer runtime ships native ONNX binaries that are copied into the standalone build explicitly (see `next.config.ts`), since the trace does not pick them up on its own. One build gotcha worth knowing: `onnxruntime-node` downloads its runtime during `npm ci` and occasionally fails with `ECONNRESET`. A redeploy usually clears it.

For submission, I plan to keep the deployment live for at least one week after submission. The app has been live since June 2026 and the current deployment config is checked into the repo.

## Scope

Mira is not a medical device and does not diagnose or give treatment advice. It organizes user-provided notes, checks its own work, and can still make mistakes. For urgent symptoms or a medical emergency, contact emergency services or a qualified clinician.
