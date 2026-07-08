# Mira: A Faithfulness-First Pipeline for Pre-Visit Health Intake

Technical report, NLP module project.

Live demo: https://medical.aher.dev
Repository: this repo (FlareWise / Mira).

## Abstract

Mira turns messy, free-text patient intake notes into a structured timeline and a
doctor-ready brief, and then checks its own work before showing anything. The
system layers a rule-based safety gate, a from-scratch classical classifier, a
fine-tuned neural classifier, and a prompted large language model, and it treats
faithfulness as the primary success criterion rather than a single accuracy
number. On the held-out split, the classical TF-IDF logistic regression reaches
97.6 percent domain accuracy and the fine-tuned DistilBERT reaches 99.5 percent,
against a majority-class baseline of 18.1 percent. This report covers the problem,
the data, related work, the evaluation strategy, all three required modeling
approaches, results, a five-case error analysis with mitigations, a training-set
size sensitivity experiment, and statements on commercial viability and ethics.

## 1. Problem Statement

People with chronic illness often wait months for an appointment, and when it
finally arrives the visit is short and their history is scattered across notes,
apps, and memory. The patient walks in with a jumble of symptoms, dates, and
half-remembered medication changes, and a lot of useful signal never makes it
into the conversation.

A model can tidy that up, but on real patient text three specific mistakes change
everything:

1. Missed negation, where "no chest pain" gets read as chest pain.
2. Invented symptoms that were never in the note.
3. Events placed in the wrong order.

These are exactly the errors a clinician cannot afford. So the goal here is not
just to summarize text well. It is to organize a patient's own notes into a form
they can bring to an appointment, while being honest and defensive about where the
language handling breaks. The whole system is built around catching those three
error classes rather than chasing a single leaderboard metric.

To keep the scope concrete, Mira solves three tractable sub-problems:

- Classify an intake note into a broad clinical domain (seven domains plus a
  no-clear-domain class), so the note can be routed and so two independent models
  can be compared.
- Assign an appointment priority (routine tracking, clinician discussion, or
  priority review) as a soft signal.
- Extract a source-anchored timeline and a cautious brief, then self-audit that
  output for unsupported claims, missed details, negation slips, and temporal
  slips.

## 2. Data Sources

The classical and neural classifiers are trained on the public
`gretelai/symptom_to_diagnosis` dataset on the Hugging Face Hub
(https://huggingface.co/datasets/gretelai/symptom_to_diagnosis). It contains
short free-text symptom descriptions labeled with one of 22 conditions such as
migraine, diabetes, and urinary tract infection.

Two design decisions shape how that raw data is used:

1. **Domain remapping.** The 22 fine-grained conditions are collapsed into seven
   broad clinical domains (for example allergy, asthma, and the common cold all
   map to `respiratory_or_immune`). The mapping lives in
   `scripts/train-local-nlp.mjs`. Broad domains are the right granularity for a
   non-diagnostic intake tool: predicting "respiratory or immune" is defensible,
   while predicting a specific disease would overstate what the system can safely
   claim.

2. **Synthetic augmentation for realism.** Raw symptom sentences do not look like
   real intake notes, which also contain meta statements ("tried ibuprofen", "my
   appointment is next week"), multi-symptom paragraphs, and typos. I add three
   synthetic families, all generated deterministically in the training script:
   - Intake-meta templates that produce a `no_clear_domain` class, so the model
     learns that "I took Advil and rested" is not a symptom domain.
   - Multi-symptom compositions that stitch two same-domain notes together with a
     meta clause, mirroring how patients actually write.
   - Short domain anchor sentences, upsampled three times, to stabilize the
     smaller domains.

   Each raw and synthetic row is then lightly augmented (contraction swaps, a
   "Today note:" prefix, punctuation stripping) to reduce brittleness to surface
   form.

After augmentation the domain task has 5,993 training rows and 332 test rows. The
test split is the dataset's own held-out split plus held-out synthetic examples,
so the reported numbers are not measured on data the model trained on.

Data provenance and licensing are respected: the dataset is public and pulled at
train time from the Hub rather than re-hosted. No real patient data is used, and
the app never stores what a user types beyond the request that processes it.

## 3. Related Work

**Symptom-to-diagnosis text classification.** The `symptom_to_diagnosis` family
of datasets has been used in a number of public notebooks and small projects that
train a classifier to predict a single disease label from a symptom sentence,
typically with a bag-of-words or TF-IDF feature set feeding logistic regression,
Naive Bayes, or a small transformer. Those efforts optimize for top-1 disease
accuracy on the 22-way task. Mira deliberately does not reuse that framing. It
collapses to seven broad, non-diagnostic domains, adds a no-clear-domain class
that the original dataset does not contain, and treats the classifier as one
opinion inside a larger faithfulness pipeline rather than as the end product.

**Classical text features.** TF-IDF weighting (Sparck Jones, 1972) with linear
models remains a strong, cheap, and interpretable baseline for short-text
classification, which is why it is the classical arm here.

**Transformers and distillation.** DistilBERT (Sanh et al., 2019) is a distilled
version of BERT (Devlin et al., 2019) that keeps most of the accuracy at roughly
40 percent of the size, which makes it practical to fine-tune and to run through
an ONNX runtime in a Node process. Clinical adaptations such as ClinicalBERT
(Alsentzer et al., 2019) show that domain fine-tuning helps on medical text; here
I fine-tune the general base rather than a clinical checkpoint because the input
is lay patient language, not clinician notes.

**Negation in clinical NLP.** Detecting negated findings is a long-standing
clinical NLP problem; NegEx (Chapman et al., 2001) established the simple but
effective idea of scanning a bounded window around a term for negation triggers.
Mira's safety and triage layers use a negation guard in that spirit rather than
relying on the language model to get negation right on its own.

**Faithfulness and hallucination in summarization.** Abstractive summarizers are
known to produce content unsupported by the source (Maynez et al., 2020). The
standard mitigation is to measure faithfulness explicitly. Mira operationalizes
this with a source-quote requirement on every extracted event and a self-audit
step that scores unsupported claims, missed details, and negation and temporal
errors.

**In-browser and in-process transformer inference.** Transformers.js with an ONNX
runtime lets a fine-tuned model run without a separate model server, which is the
deployment path used here.

**What is new relative to prior work.** Because I use an existing dataset, the
contribution is not the dataset. It is the system around it:

1. A live head-to-head **agreement panel** between an independent classical model
   and an independent neural model on the same input. When they disagree, the note
   is flagged as ambiguous for a human rather than one model being silently wrong.
   Prior projects on this dataset report a single model's accuracy; they do not
   surface classical-versus-neural disagreement as a first-class reliability
   signal.
2. A deterministic, **negation-aware red-flag triage gate** that sits underneath
   the models, so urgency never depends on generated text and a confident model
   cannot override a safety rule.
3. A built-in **faithfulness self-audit** with a schema that forces a source quote
   on every event, turning "did it hallucinate" into a measured output rather than
   an assumption.

The novelty is therefore in explainability and safety engineering, not in a new
state-of-the-art accuracy number. That is a deliberate choice for a medical-adjacent
tool where being wrong quietly is worse than being slightly less accurate.

## 4. Evaluation Strategy and Metrics

Metric selection is the part that matters most here, because a model can pick the
right symptom area and still invent a detail. I evaluate through two complementary
lenses.

**Lens A, did it pick the right label.** For the domain and priority classifiers I
report:

- **Accuracy**, as the headline comparison against the naive baselines.
- **Macro-F1**, because the classes are imbalanced (the domains range from 25 to
  60 test rows, and the priority classes are heavily skewed toward routine).
  Macro-F1 weights every class equally, so a model cannot look good by only
  getting the majority class right. This is the metric I trust more than accuracy.
- **Per-class precision and recall**, so I can see which specific domain is weak
  rather than hiding it in an average.
- **A confusion matrix** for the domain task, which is what actually tells you
  which pairs of domains get confused (see `data/outputs/confusion_domain.svg`).

**Lens B, is the generated summary faithful.** For the extraction and summary I
track:

- **Hallucination rate**, the fraction of output claims not supported by the note.
- **Negation accuracy**, whether negated findings stay negated.
- **Temporal accuracy**, whether events keep the right order and causation is not
  overstated.

These run across seven stress categories (clean, typo heavy, vague timing,
negation heavy, contradictory, urgent symptom, and long messy paragraph).

**Why two lenses.** A single accuracy number would let a fluent but unfaithful
summary pass. In this domain the faithfulness metrics are the ones that map to
real harm, so they are treated as primary and the classification metrics as
supporting evidence about routing quality.

**Honesty about the numbers.** The classifier metrics are real held-out results
computed by `npm run evaluate`. The stress-test faithfulness metrics inside the app
are still model-estimated. However, faithfulness is no longer only estimated: a
deterministic auditor now measures grounding and negation on a hand-labeled gold
set and runs live on every analysis (Section 8b.1), and the safety gate is measured
against its own labeled gold set (Section 8b.2). I call out what is measured versus
estimated rather than presenting estimates as ground truth, and a fuller
human-labeled faithfulness gold set remains future work.

## 5. Modeling Approach

Mira runs five layers, and the ordering rule is that the deterministic safety
rules sit underneath the statistical models so a confident model cannot override
them.

1. **Triage rules** (`src/lib/triage.ts`, `src/lib/safety.ts`) drive the urgency
   score. They are deterministic and negation-aware.
2. **TF-IDF + multinomial logistic regression** (`src/lib/ml/model.json`, trained
   by `scripts/train-local-nlp.mjs`) reads the symptom domain. This is the
   classical arm.
3. **Fine-tuned DistilBERT** (`src/lib/transformerModel.ts`) reads the same domain
   as a neural second opinion, running in process through Transformers.js on an
   ONNX runtime.
4. **A prompted large language model** (Gemini, `src/lib/gemini.ts`) handles
   extraction, the summary, and the self-audit in one pass, with a schema that
   forces a source quote on every event.
5. **An agreement panel** (`src/lib/agreement.ts`) compares the classical and
   neural domain reads head to head.

### 5.1 Data Processing Pipeline (with rationale)

The pipeline is implemented in `scripts/train-local-nlp.mjs` and shared with the
evaluator. Each step exists for a reason:

- **Fetch and remap** the raw dataset to seven broad domains. Rationale: broad,
  non-diagnostic labels are what the product can safely claim.
- **Synthesize meta, multi-symptom, and anchor rows.** Rationale: raw single-symptom
  sentences do not resemble real intake notes, and without a `no_clear_domain`
  class the model would force a domain onto "I took Advil".
- **Light text augmentation** (contraction swaps, prefix, punctuation stripping).
  Rationale: reduce brittleness to surface form and typos.
- **Tokenize and build unigram plus bigram features.** Rationale: bigrams capture
  short clinical phrases such as "chest pain" and "blood pressure" that unigrams
  split apart.
- **TF-IDF weighting with a minimum document frequency of 2.** Rationale: drop
  hapax terms that are noise, and downweight common words so distinctive symptom
  terms carry the signal. The final vocabulary is 6,976 terms.
- **L2-normalize each vector.** Rationale: keep long and short notes comparable so
  length does not dominate the dot product.

Preprocessing is identical at train and inference time, which avoids train-serve
skew.

### 5.2 Hyperparameter Tuning Strategy

The classical model is trained with multinomial logistic regression using
mini-batch stochastic gradient descent (`trainLR` in `train-local-nlp.mjs`). The
knobs and how they were set:

- **Epochs.** 35 for the domain head, 30 for the priority head. Training loss and
  train accuracy are logged every ten epochs, and the counts were chosen where the
  loss curve flattened without the train-test gap widening.
- **Learning rate.** A base of 0.6 for domain and 0.5 for priority, with a decay
  schedule of `lr / (1 + epoch * 0.05)` so early epochs move fast and late epochs
  settle. Decay was added because a flat rate oscillated near convergence.
- **L2 regularization.** 5e-5, small because TF-IDF features are already sparse and
  normalized; larger values underfit the smaller domains.
- **Feature threshold.** Minimum document frequency of 2, tuned against vocabulary
  size and test accuracy so the model was not memorizing rare tokens.

The neural model is fine-tuned in `notebooks/finetune_distilbert.ipynb` from the
DistilBERT base, with class weighting to handle the domain imbalance and early
stopping on the held-out split, then exported to a quantized ONNX artifact for
in-process inference. Class weighting and early stopping are the two levers that
mattered most: without weighting the smaller domains lost recall, and without early
stopping the model started to overfit the augmented training data.

The prompted model (Gemini) is not retrained. It is steered with a schema and a low
temperature of 0.2 for stable, low-variance extraction, plus explicit rules that
force a source quote per event, track negations as their own event type, and
forbid invented symptoms, medications, or vitals.

### 5.3 Models Evaluated

**Naive baseline (required).** Two baselines, both computed at evaluation time in
`scripts/evaluate-models.mjs`:

- Majority-class predictor, which always predicts the most common training label.
- Random-by-prior, whose expected accuracy is computed analytically from the class
  priors.

Rationale: these set the floor. Any real model has to clearly beat "always guess
the common class" before its accuracy means anything.

**Classical model (required).** TF-IDF multinomial logistic regression, written
from scratch in JavaScript so it can be inspected end to end and so it shares its
exact preprocessing with the app. Rationale: it is fast, interpretable, needs no
model server, and gives the transformer an honest opponent instead of a strawman.
It is also the model that ships inside `model.json`.

**Deep learning model (required).** DistilBERT fine-tuned on the same seven-domain
task. Rationale: a transformer captures word order and context that a bag-of-bigrams
misses, and fine-tuning a distilled model keeps it small enough (about 64MB
quantized) to run in process. It serves as the neural second opinion in the
agreement panel.

**Prompted large language model (supporting).** Gemini handles the generative work
(timeline, brief, self-audit). It is adapted by prompting, not fine-tuning, and is
constrained by a strict output schema.

Any one of these could be the deployed model. Mira deploys all of them together
because the contribution is the pipeline, but the required three approaches
(naive, classical, neural) are each fully implemented and independently evaluated.

## 6. Results

All classifier numbers come from the held-out test split via `npm run evaluate`
and are stored in `data/outputs/model_comparison.json`.

### 6.1 Domain classification, three approaches

| Model | Type | Accuracy | Macro-F1 |
| --- | --- | --- | --- |
| Majority class (no_clear_domain) | naive baseline | 18.1% | 0.038 |
| Random by prior | naive baseline | 13.0% | n/a |
| TF-IDF logistic regression | classical | 97.6% | 0.974 |
| DistilBERT (fine-tuned) | neural | 99.5% | 0.994 |

Both trained models beat the naive floor by a wide margin. The neural model wins,
but only by about 2 points of accuracy and 2 points of macro-F1, which is the
finding that justifies keeping the cheaper classical model in production and using
the transformer as a second opinion rather than a replacement.

Per-class F1 for the classical model ranges from 0.947 (gastrointestinal or
urinary) to 1.000 (cardiovascular or neurologic), so no single domain collapses.
The domain confusion matrix is in `data/outputs/confusion_domain.svg`.

### 6.2 Priority classification, naive baseline versus classical

| Model | Type | Accuracy | Macro-F1 |
| --- | --- | --- | --- |
| Majority class (routine_tracking) | naive baseline | 59.0% | 0.247 |
| Random by prior | naive baseline | 42.8% | n/a |
| TF-IDF logistic regression | classical | 92.8% | 0.907 |

The priority task has a strong majority class (59 percent routine), which is
exactly why macro-F1 matters: the majority baseline looks acceptable on accuracy
but scores only 0.247 on macro-F1, while the classical model reaches 0.907. In the
running app this trained priority head is only a soft nudge; the hard urgency
decision is made by the deterministic triage rules.

### 6.3 Visualizations

- `data/outputs/confusion_domain.svg`, the domain confusion matrix for the
  classical model.
- `data/outputs/sensitivity_training_size.svg`, accuracy and macro-F1 versus
  training set size for the experiment in Section 8.

## 7. Error Analysis

Below are five real mispredictions from the classical domain model on the held-out
split (source: `data/outputs/mispredictions.json`), each with a root cause and a
concrete mitigation. The pattern across all five is that the errors are on notes
that genuinely span two body systems, which is a labeling and feature limitation
more than a model failure.

**1. Actual `metabolic_or_systemic`, predicted `gastrointestinal_or_urinary`.**
Note: itching, nausea, fatigue, fever, weight loss, dark urine, yellow rash, and
stomach pain (a jaundice presentation).
Root cause: the note is dominated by GI-surface tokens ("nausea", "stomach hurts",
"pee") while the true systemic signal ("losing weight", "yellow", "black urine")
is rarer in the training data and carries less TF-IDF weight. The bag-of-bigrams
model has no notion that dark urine plus yellowing points systemic.
Mitigation: add jaundice and metabolic anchor phrases ("dark urine", "yellowing of
the eyes and skin") to the anchor set so those bigrams gain weight, and let the
DistilBERT second opinion break the tie through the agreement panel, since the
transformer handles this co-occurrence better.

**2. Actual `metabolic_or_systemic`, predicted `gastrointestinal_or_urinary`.**
Note: frequent urination with strong urges, dizziness, confusion, and lost sight.
Root cause: "urinate" and "urges" are strong GI-or-urinary features, and the
diabetic reading (frequent urination plus vision and confusion) needs the model to
weigh a combination it rarely saw. Confusion and vision loss are also emergency-ish
tokens that the domain model is not trained to route.
Mitigation: strengthen metabolic anchors that pair polyuria with vision and
confusion, and, more importantly, let the triage safety gate catch "confusion" and
"lost my sight" as urgent regardless of the domain label, which it already does.

**3. Actual `gastrointestinal_or_urinary`, predicted `respiratory_or_immune`.**
Note: sore throat, scratchy voice every morning, constant throat pain, bad breath,
and frequent burping (a reflux presentation).
Root cause: "sore throat" and "scratchy voice" are near-perfect respiratory
features, and the model does not know that morning throat symptoms plus burping is
reflux. The reflux-defining token "burp" is low frequency.
Mitigation: add reflux anchor phrases ("sour taste", "heartburn after meals",
"burping") and consider a small feature for "morning" co-occurring with throat
terms; again, the agreement panel flags this note as ambiguous when the two models
split.

**4. Actual `respiratory_or_immune`, predicted `skin_or_medication_reaction`.**
Note: itchy red flaking skin, facial and lip swelling, watery eyes, and headaches
(an allergic reaction).
Root cause: this note truly spans skin and immune systems, and the dataset's label
mapping puts allergy under respiratory-or-immune while the surface tokens ("itchy",
"red skin", "flakes") are textbook skin features. The label boundary itself is
fuzzy here.
Mitigation: this is a label-granularity problem more than a model bug. The honest
fix is to allow multi-label output for notes that cross systems, and in the
meantime the agreement panel and the no-clear-domain fallback keep the system from
asserting a single confident wrong domain.

**5. Actual `skin_or_medication_reaction`, predicted `infection_or_fever`.**
Note: peeling skin, rashes on the arms, and severe itching.
Root cause: "rashes" and peeling overlap with infectious presentations (for example
impetigo or chicken pox) that also live near fever tokens, and this note has no
medication or reaction cue to pull it toward the correct class.
Mitigation: add reaction-context features (for example "after starting a new
medication") to the skin anchors so the model can separate a drug reaction from an
infection, and keep the transformer opinion visible so the reader sees both reads.

Across all five, three mitigations recur and are the concrete action items:
(a) enrich the anchor phrases for the under-represented cross-system presentations,
(b) move toward multi-label domains for notes that genuinely span systems, and
(c) lean on the agreement panel and the deterministic safety gate so that an
ambiguous domain never turns into a confident, unflagged error.

## 8. Experiment Write-Up: Training Set Size Sensitivity

**Plan.** The question is how much labeled data the classical model actually needs,
which matters because labeled clinical intake text is expensive. I retrain the
TF-IDF logistic regression on 10, 25, 50, 75, and 100 percent of the training rows,
evaluate every model on the same fixed test split, and average over two random
seeds so the subset draw does not swing the result. The sweep is implemented in
`sensitivitySweep` in `scripts/evaluate-models.mjs`.

**Results.**

| Fraction | Train rows | Accuracy | Macro-F1 |
| --- | --- | --- | --- |
| 10% | 599 | 93.8% | 0.930 |
| 25% | 1498 | 96.7% | 0.963 |
| 50% | 2997 | 97.3% | 0.971 |
| 75% | 4495 | 97.4% | 0.971 |
| 100% | 5993 | 97.6% | 0.974 |

The plotted curve is in `data/outputs/sensitivity_training_size.svg`.

**Interpretation.** The curve is steep then flat. Going from 10 to 25 percent of
the data buys almost 3 points of accuracy and 3 points of macro-F1, but going from
50 to 100 percent buys only about 0.3 points. The model is essentially saturated
by roughly half the data. In other words, the classical model is not data-starved,
and its remaining error (the cross-system confusions in Section 7) will not be
fixed by simply collecting more of the same kind of examples. That is a useful
negative result: it points effort toward better-targeted data and better features
rather than raw volume.

**Recommendations.** For the classical arm, stop scaling raw volume and instead add
targeted anchor examples for the under-represented cross-system presentations, and
consider multi-label handling. For the neural arm, the same saturation suggests
that its 2-point edge comes from representation quality, not data quantity, so it
is worth keeping as the second opinion. If a labeling budget exists, spend it on a
human-labeled faithfulness gold set (Lens B) rather than on more domain labels,
because that is where the system currently reports estimated rather than measured
numbers.

## 8b. Second Experiment: Auditing the Auditors

Two additions turn claims the earlier report could only assert into claims it can
measure. Both are deterministic, model-free, and reproducible offline, and both
run over hand-labeled gold sets in `data/gold/`.

### 8b.1 An automated faithfulness auditor

The stress-test faithfulness numbers in Section 4 are estimated by the language
model grading itself, which is the project's weakest claim. To replace estimation
with measurement I built a deterministic faithfulness auditor
(`src/lib/faithfulness.ts`) that never calls a model. It checks two of the three
error classes the project cares about:

- **Invented content.** Every extracted event must carry a source quote that is
  actually present in the note. A quote that is not grounded (verbatim, or by a
  high content-word overlap that tolerates the light edits the schema allows) is a
  fabricated anchor.
- **Missed negation.** A symptom asserted as present must not be negated in the
  source. The auditor reuses the same negation-window logic as the safety gate, so
  "no chest pain" can never surface as a present chest-pain symptom.

Plan: on a labeled gold set of 18 notes (`data/gold/faithfulness_gold.json`,
spanning clean, typo-heavy, vague-timing, negation-heavy, contradictory, urgent,
and long-messy categories), build a faithful extraction and an error-injected
extraction from the labels, then measure whether the auditor catches the injected
hallucination and negation slip without flagging the clean extraction.

Results (`npm run evaluate:faithfulness`, written to
`data/outputs/faithfulness_eval.json` and `FAITHFULNESS_EVAL.md`):

| Error type | Detection recall | Clean-note specificity |
| --- | --- | --- |
| Hallucinated event (ungrounded quote) | 100.0% | 100.0% |
| Negation slip (negated symptom asserted) | 100.0% | 100.0% |

Mean grounding score was 100.0/100 on faithful extractions and 66.3/100 on
error-injected ones. A detection bar chart is in
`data/outputs/faithfulness_detection.svg`.

Interpretation: on this gold set the auditor perfectly separates faithful output
from corrupted output. This is a deliberately in-distribution test (the errors are
injected in known forms), so the honest reading is that it validates the auditor's
mechanics rather than proving robustness to every real hallucination. Its value in
production is that it now runs live on every analysis and shows a measured
grounding score next to the language model's lenient self-audit, so a fabricated
quote is caught by a check that cannot be talked out of its finding.

### 8b.2 Evaluating the safety gate as a safety system

The project's central safety claim is that a deterministic, negation-aware gate
sits underneath the models so urgency never depends on generated text. Nothing
previously measured that. `scripts/evaluate-safety.ts` runs the shipped gate
(`src/lib/safety.ts` and `src/lib/triage.ts`) over a labeled gold set of 24 notes
(`data/gold/triage_gold.json`) covering emergencies, urgent presentations,
high-severity wording, routine complaints, and negation traps. It measures the
metrics that matter for triage, where a missed emergency is the real harm.

This experiment found a real defect, which is the point of running it. The first
pass scored 91.7 percent overall accuracy but only **83.3 percent emergency
sensitivity**, missing two cases:

- "My throat is closing up after a bee sting" was not escalated, because the
  emergency term list held the clinical phrase "throat closing" and exact substring
  matching does not see "throat is closing up".
- "Some blood in my stool yesterday" was not escalated, because the term was
  "blood in stool" and the note said "blood in my stool".

Root cause: surface exact-phrase matching misses the natural phrasings patients
actually write. Mitigation: I added the common variants to the term lists (a small,
safe change since missing an emergency is exactly the harm the gate exists to
prevent). Re-running the same evaluation after the fix:

| Metric | Before fix | After fix |
| --- | --- | --- |
| Emergency sensitivity | 83.3% | 100.0% |
| Routine specificity | 100.0% | 100.0% |
| Negation-trap accuracy | 100.0% | 100.0% |
| Overall level accuracy | 91.7% | 100.0% |

The confusion matrix is in `data/outputs/safety_confusion.svg`.

Recommendations: exact-phrase matching remains inherently brittle, so the residual
risk is a phrasing not in the term list. The right longer-term fix is a light
normalization or lemmatization pass (and possibly a small learned red-flag model as
a third opinion) rather than an ever-growing list of string variants. Two honest
caveats: this evaluates the text-only rule gate in isolation, since numeric
per-symptom severity depends on the extraction layer, and 100 percent on a
24-case gold set means the gate handles the labeled cases, not that it is perfect.

## 9. Conclusions

The engineering result is that all three required approaches clear the naive floor
comfortably, the neural model leads the classical model only narrowly, and the real
value of the project is the pipeline that wraps them: a deterministic safety gate
underneath the models, a live classical-versus-neural agreement check, and a
faithfulness self-audit with source quotes. The sensitivity experiment shows the
classical model is already data-saturated, which reframes the remaining errors as a
feature and labeling problem rather than a data-volume problem. Two follow-on
experiments (Section 8b) close the honesty gaps the earlier draft admitted: a
deterministic faithfulness auditor now measures grounding and negation instead of
letting the model score itself, and evaluating the safety gate against a labeled
gold set caught a real emergency-detection miss that was then fixed, taking
emergency sensitivity from 83 to 100 percent on that set.

## 10. Future Work

With another semester I would:

- Build a human-labeled faithfulness gold set so Lens B reports measured rather than
  estimated hallucination, negation, and temporal accuracy.
- Move the domain task to multi-label output, since several of the hardest notes
  genuinely span two systems and the single-label framing forces an artificial
  choice.
- Fine-tune or few-shot the extraction model against that gold set and compare it
  to the current prompt-only approach.
- Add a clinical-checkpoint transformer (for example a ClinicalBERT-style model) to
  the agreement panel as a third independent opinion.
- Run a small user study with real intake writers to test whether the timeline and
  brief actually shorten or improve the appointment, which is the outcome that
  matters.

## 11. Commercial Viability Statement

There is a real market: patient-intake and pre-visit summarization is an active
area, and a tool that reliably organizes a patient's own notes into a clinician-ready
brief has clear value to both patients and short-staffed practices. Mira's
differentiators (the agreement panel, the deterministic safety gate, and the
faithfulness self-audit) are exactly the properties a buyer in a regulated space
would ask for.

That said, it is not commercially deployable as-is. To be a real product it would
need: measured rather than estimated faithfulness on a clinical gold set; a
regulatory pathway assessment, since anything that touches triage risks being
treated as a medical device; formal privacy and security controls (HIPAA-grade
handling, at-rest and in-transit protection, auditability); clinical validation
with real notes and clinician sign-off; and human-in-the-loop guarantees so the
system stays an organizer, never a decision-maker. The honest read is that this is
a credible proof of concept and a defensible starting architecture, but a product
would require significant clinical, legal, and safety investment before it could be
sold.

## 12. Ethics Statement

Mira is not a medical device and does not diagnose or give treatment advice. It
organizes user-provided notes, checks its own work, and can still make mistakes.
Several ethical risks are explicit and are addressed in the design:

- **Harm from a missed emergency.** The deterministic, negation-aware safety gate
  runs underneath the models so urgency never depends on generated text, and the
  app always tells users to contact emergency services or a clinician for urgent
  symptoms.
- **Harm from hallucination.** Every extracted event must carry a source quote, and
  the self-audit surfaces unsupported claims rather than hiding them.
- **Overtrust and automation bias.** The system is framed as an organizer and a
  second opinion, disagreements between models are shown rather than resolved
  silently, and the product never presents a diagnosis.
- **Privacy.** No real patient data was used in training, the training dataset is
  public, and the app does not persist user input beyond processing the request.
- **Bias and coverage.** The training data is a public symptom dataset that may not
  represent all populations or writing styles, and the error analysis shows the
  model is weakest on cross-system presentations. Those limitations are documented
  rather than papered over.

For urgent symptoms or a medical emergency, contact emergency services or a
qualified clinician.

## References

- Alsentzer, E., et al. (2019). Publicly Available Clinical BERT Embeddings.
  Clinical NLP Workshop.
- Chapman, W. W., et al. (2001). A Simple Algorithm for Identifying Negated
  Findings and Diseases in Discharge Summaries (NegEx). Journal of Biomedical
  Informatics.
- Devlin, J., et al. (2019). BERT: Pre-training of Deep Bidirectional Transformers
  for Language Understanding. NAACL.
- Maynez, J., et al. (2020). On Faithfulness and Factuality in Abstractive
  Summarization. ACL.
- Sanh, V., et al. (2019). DistilBERT, a distilled version of BERT: smaller,
  faster, cheaper and lighter. NeurIPS EMC^2 Workshop.
- Sparck Jones, K. (1972). A Statistical Interpretation of Term Specificity and Its
  Application in Retrieval. Journal of Documentation.
- Gretel AI. symptom_to_diagnosis dataset.
  https://huggingface.co/datasets/gretelai/symptom_to_diagnosis
- Hugging Face. Transformers.js and the ONNX runtime.
