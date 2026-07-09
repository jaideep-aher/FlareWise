# Mira project report

## What this project is

Mira is a health companion for the pre-visit moment, built to help the medical industry with its labour and doctor shortage. Clinicians are stretched thin and patients wait months to be seen, so Mira takes the repetitive pre-visit prep off the clinician to give that time back and help reduce the wait for the next patient.

It is more than a note-taker. From one intake note it extracts a source-anchored timeline, classifies the symptom domain with two models, writes a doctor-ready brief, runs a deterministic urgency triage, and audits its own output, turning free-text intake answers into a structured brief, a timeline, a reliability check, and a care-priority signal.

This project was developed specifically for this course and was not reused from prior coursework, research, or employment.

Live app: `https://medical.aher.dev`

## Problem

The motivating problem is a workforce one: there are not enough clinicians for the demand, and the shortage shows up as long waits for patients. Patients often arrive with scattered symptom notes, partial memory, and short appointment windows, so scarce clinician time goes to reconstructing the story instead of treating it. A model can help organize that story, but it becomes unsafe fast if it misses negation, invents a symptom, or gets the order of events wrong. That is why Mira is framed as a health companion built on a reliability spine, not as a diagnosis system.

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

Mira sits at the intersection of three lines of prior work that I reviewed before building it.

**Text classification backbones.** The classical model uses term-weighted bag-of-words features, the approach formalized by Salton and Buckley (1988) for information retrieval and still a strong baseline for short-text classification. The neural model fine-tunes DistilBERT (Sanh et al., 2019), a distilled version of BERT (Devlin et al., 2019), which is the standard transfer-learning starting point for text classification. In the clinical domain, ClinicalBERT (Alsentzer et al., 2019) showed that domain-adapted BERT variants outperform general ones on clinical text; I deliberately fine-tuned a general DistilBERT instead, trading some domain fit for a small, quantizable model that runs in-process with no inference server.

**Symptom checkers and triage.** Consumer symptom checkers have been studied and repeatedly found unreliable for diagnosis and only moderately safe for triage (Semigran et al., 2015). That finding directly shaped Mira's scope: it does not diagnose, and urgency is decided by deterministic red-flag rules rather than by a model, so the risky triage decision never depends on generated text.

**Faithfulness in clinical NLP.** Two failure modes dominate the literature. Abstractive summarizers hallucinate content not supported by the source (Maynez et al., 2020), and negation is a long-standing, well-documented trap in clinical text, going back to the NegEx algorithm (Chapman et al., 2001). Mira's evaluation and design are built around exactly these two problems: every extracted event must carry a source quote, and negation, unsupported claims, and temporal order are measured explicitly rather than folded into a single accuracy number.

### What is new here

This project uses an existing dataset (`gretelai/symptom_to_diagnosis`, Hugging Face), so under the course rubric it is an existing-problem project, and its contribution is greater insight and auditability rather than a new state-of-the-art accuracy number. Concretely:

- **Task reformulation.** The source dataset is labelled for text-to-diagnosis. I relabelled it into an eight-class symptom-*domain* taxonomy plus a three-level care-priority scheme aimed at pre-visit routing, not diagnosis. I did not find prior modeling work on this specific taxonomy, so the task itself is original to this project.
- **Every extracted event is anchored to a source quote** copied from the note, which makes the brief auditable instead of free-floating.
- **The classical and neural models are compared live inside the product,** and disagreement is surfaced as a visible ambiguity signal for the user rather than hidden behind one silent top label.
- **The evaluation targets the failure modes that matter in patient text** (negation, unsupported claims, temporal order, urgency routing) rather than label accuracy alone.
- **Sentence-level evidence from the local TF-IDF model is exposed** so the domain read is inspectable.
- **A second local TF-IDF coverage model** flags likely missing detail categories and generates better next-question prompts before the visit.

The contribution claim is explicitly on the insight and explainability axis, not on beating a published accuracy benchmark.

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

## References

- Alsentzer, E., Murphy, J., Boag, W., Weng, W.-H., Jin, D., Naumann, T., & McDermott, M. (2019). Publicly Available Clinical BERT Embeddings. Proceedings of the 2nd Clinical Natural Language Processing Workshop. arXiv:1904.03323.
- Chapman, W. W., Bridewell, W., Hanbury, P., Cooper, G. F., & Buchanan, B. G. (2001). A simple algorithm for identifying negated findings and diseases in discharge summaries. Journal of Biomedical Informatics, 34(5), 301-310.
- Devlin, J., Chang, M.-W., Lee, K., & Toutanova, K. (2019). BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding. NAACL-HLT. arXiv:1810.04805.
- Maynez, J., Narayan, S., Bohnet, B., & McDonald, R. (2020). On Faithfulness and Factuality in Abstractive Summarization. Proceedings of ACL 2020. arXiv:2005.00661.
- Salton, G., & Buckley, C. (1988). Term-weighting approaches in automatic text retrieval. Information Processing & Management, 24(5), 513-523.
- Sanh, V., Debut, L., Chaumond, J., & Wolf, T. (2019). DistilBERT, a distilled version of BERT: smaller, faster, cheaper and lighter. arXiv:1910.01108.
- Semigran, H. L., Linder, J. A., Gidengil, C., & Mehrotra, A. (2015). Evaluation of symptom checkers for self diagnosis and triage: audit study. BMJ, 351, h3480.
- Dataset: Gretel.ai. symptom_to_diagnosis. Hugging Face Datasets. https://huggingface.co/datasets/gretelai/symptom_to_diagnosis
