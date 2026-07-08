import type {
  CareJourneyState,
  Demographics,
  LocalModelResult,
  SampleCase,
  StressTestResponse,
  TransformerResult
} from "@/lib/types";

const blankDemo: Demographics = {
  name: "",
  age: "",
  sex: "",
  primaryCare: "",
  allergies: "",
  currentMedications: ""
};

function localModel(
  topDomain: string,
  confidence: number,
  priority: string,
  priorityConfidence: number,
  alternatives: Array<{ domain: string; confidence: number }>,
  extra?: Pick<
    LocalModelResult,
    "signalSentences" | "ambiguityGap" | "sentenceEvidence" | "domainMix" | "mixedDomainSignal"
  >
): LocalModelResult {
  return {
    modelName: "Local intake classifier",
    modelType: "TF-IDF + logistic regression",
    task: "Symptom domain and visit priority",
    sourceDataset: "Combined symptom corpus",
    sourceUrl: "data/outputs/EVALUATION.md",
    topDomain,
    confidence,
    topPredictions: alternatives,
    priority,
    priorityConfidence,
    priorityPredictions: [
      { priority, confidence: priorityConfidence },
      { priority: "routine_tracking", confidence: Math.max(0.08, 1 - priorityConfidence - 0.12) },
      { priority: "clinician_discussion", confidence: 0.12 }
    ],
    testAccuracy: 0.976,
    priorityTestAccuracy: 0.928,
    trainingRows: 5993,
    testRows: 332,
    coverage: {
      totalTokens: 64,
      inVocabTokens: 55,
      sufficient: true
    },
    ...extra
  };
}

function transformer(topDomain: string, confidence: number, labels: Array<{ label: string; score: number }>): TransformerResult {
  return {
    modelName: "DistilBERT (fine-tuned)",
    modelId: "distilbert-symptom-domain",
    topDomain,
    domainConfidence: confidence,
    domainLabels: labels,
    accuracy: 0.995,
    macroF1: 0.994
  };
}

function journey(overrides: Partial<CareJourneyState>): CareJourneyState {
  return {
    visitDate: "2026-07-08",
    clinicianTakeaways: "",
    medicationChanges: "",
    followUpQuestions: "",
    nextSteps: "",
    watchFors: "",
    reminders: [],
    checkIns: [],
    ...overrides
  };
}

const migraineCase: SampleCase = {
  id: "migraine",
  shortLabel: "Migraine",
  title: "Migraine workup",
  summary: "Three weeks of headaches, dizziness, screen sensitivity, and partial relief with ibuprofen.",
  tags: ["headache", "neurology", "screen sensitivity"],
  demographics: {
    ...blankDemo,
    name: "Maya Patel",
    age: "29",
    sex: "Female",
    primaryCare: "Dr. Lena Brooks",
    allergies: "None known",
    currentMedications: "Ibuprofen as needed"
  },
  answers: {
    main_concern: "Persistent headaches and dizziness for about three weeks, especially later in the day.",
    timeline: "Started gradually three weeks ago and has been about the same, maybe slightly worse on long screen days.",
    severity: "Mostly pressure behind the eyes and temples, around 6 out of 10.",
    pattern: "Worse after screens and poor sleep, a little better after rest in a dark room.",
    associated: "Some nausea and light sensitivity, but no fever, vomiting, weakness, or trouble speaking.",
    tried: "Ibuprofen 400 mg, more water, and lying down in a dark room. It helps a little but does not stop it.",
    impact_goal: "It is harder to focus at work. I want to know what to track before my neurology visit."
  },
  analysis: {
    events: [
      {
        id: "mig-e1",
        date: "3 weeks ago",
        type: "symptom",
        name: "Persistent headaches with dizziness",
        severity: 6,
        dose: null,
        change: null,
        context: "Worse later in the day and on heavy screen days",
        confidence: "high",
        sourceQuote: "Persistent headaches and dizziness for about three weeks"
      },
      {
        id: "mig-e2",
        date: "Current",
        type: "trigger",
        name: "Screen time and poor sleep worsen symptoms",
        severity: null,
        dose: null,
        change: null,
        context: "Improves a little with dark-room rest",
        confidence: "high",
        sourceQuote: "Worse after screens and poor sleep, a little better after rest in a dark room"
      },
      {
        id: "mig-e3",
        date: "Current",
        type: "symptom",
        name: "Light sensitivity and mild nausea",
        severity: null,
        dose: null,
        change: null,
        context: "Reported alongside headache",
        confidence: "medium",
        sourceQuote: "Some nausea and light sensitivity"
      },
      {
        id: "mig-e4",
        date: "Current",
        type: "medication",
        name: "Ibuprofen",
        severity: null,
        dose: "400 mg as needed",
        change: "Partial relief only",
        context: null,
        confidence: "high",
        sourceQuote: "Ibuprofen 400 mg ... helps a little but does not stop it"
      },
      {
        id: "mig-e5",
        date: "Current",
        type: "negation",
        name: "No focal neurological red flags reported",
        severity: null,
        dose: null,
        change: null,
        context: "No weakness or trouble speaking",
        confidence: "high",
        sourceQuote: "no fever, vomiting, weakness, or trouble speaking"
      }
    ],
    weeklySummary:
      "The intake points to a three-week headache pattern with dizziness, screen sensitivity, and partial relief from rest and ibuprofen. The story sounds consistent, but the exact headache type and full trigger pattern still need clinician review.",
    doctorBrief: {
      mainConcerns: [
        "Three-week headache and dizziness pattern affecting work concentration",
        "Pressure behind eyes and temples, about 6/10, worse after screen-heavy days",
        "Light sensitivity and mild nausea reported with no focal neurological warning signs"
      ],
      medicationChanges: [
        "Using ibuprofen 400 mg as needed with only partial relief",
        "No regular daily prescription medications reported"
      ],
      questions: [
        "Does the symptom pattern fit migraine, tension headache, or another headache syndrome?",
        "What warning signs would justify earlier evaluation before the scheduled neurology visit?",
        "What tracking is most useful before the appointment: sleep, screen exposure, hydration, pain level, nausea?"
      ],
      uncertainties: [
        "No exact start date beyond about three weeks ago",
        "Frequency by day is not fully quantified",
        "No home blood pressure, vision, or menstrual context provided"
      ]
    },
    patterns: [
      {
        title: "Screen and sleep association",
        evidence: "Symptoms worsen after prolonged screens and poor sleep.",
        caution: "This suggests a possible trigger pattern, not confirmed causation."
      }
    ],
    reliability: {
      score: 89,
      supportedClaims: 12,
      unsupportedClaims: 0,
      missedDetails: 2,
      negationErrors: 0,
      temporalErrors: 0,
      urgentRiskTerms: 0,
      issues: [
        {
          type: "missed_detail",
          claim: "Frequency not fully stated",
          problem: "The intake does not say whether headaches happen daily or in episodes.",
          sourceQuote: null
        },
        {
          type: "missed_detail",
          claim: "Additional migraine context missing",
          problem: "No note yet on visual aura, menstrual timing, or family history.",
          sourceQuote: null
        }
      ]
    },
    triage: {
      score: 38,
      level: "Soon",
      urgencyLevel: 2,
      timeframe: "Discuss soon with a clinician, especially if the pattern worsens.",
      action: "Bring the summary to the planned neurology or primary care visit and monitor for new warning signs.",
      reasons: [
        "Headache has lasted several weeks and is affecting daily function",
        "Current intake denies focal neurological warning signs",
        "Partial response to rest and ibuprofen lowers immediate urgency but does not resolve the issue"
      ],
      redFlags: []
    },
    agreement: {
      agree: true,
      note: "Both classifiers point to a neurological symptom area.",
      opinions: [
        {
          method: "Rules",
          kind: "rules",
          verdict: "No emergency wording detected",
          detail: "No weakness, speech trouble, or sudden onset language was found."
        },
        {
          method: "TF-IDF",
          kind: "classical",
          verdict: "cardiovascular_or_neurologic",
          detail: "Strong match from headache, dizziness, and light sensitivity terms."
        },
        {
          method: "DistilBERT",
          kind: "transformer",
          verdict: "cardiovascular_or_neurologic",
          detail: "Neural model supports the same domain with slightly higher confidence."
        }
      ]
    },
    transformer: transformer("cardiovascular_or_neurologic", 0.97, [
      { label: "cardiovascular_or_neurologic", score: 0.97 },
      { label: "metabolic_or_systemic", score: 0.02 },
      { label: "no_clear_domain", score: 0.01 }
    ]),
    safetyFlags: [],
    missingInformation: [
      "How often the headaches happen each week",
      "Any recent eye exam, blood pressure reading, or visual aura",
      "Whether caffeine, meals, or menstrual timing changes the pattern"
    ],
    transferLearningNote:
      "Structured extraction and self-audit shape the note into a cautious intake brief.",
    localModel: localModel(
      "cardiovascular_or_neurologic",
      0.93,
      "priority_review",
      0.71,
      [
        { domain: "cardiovascular_or_neurologic", confidence: 0.93 },
        { domain: "metabolic_or_systemic", confidence: 0.05 },
        { domain: "no_clear_domain", confidence: 0.02 }
      ],
      {
        signalSentences: 5,
        ambiguityGap: 0.41,
        domainMix: [
          { domain: "Cardiovascular Or Neurologic", share: 0.82, sentenceCount: 3 },
          { domain: "Metabolic Or Systemic", share: 0.18, sentenceCount: 1 }
        ],
        mixedDomainSignal: false,
        sentenceEvidence: [
          {
            sentence: "Persistent headaches and dizziness for about three weeks, especially later in the day.",
            topDomain: "Cardiovascular Or Neurologic",
            confidence: 0.93,
            matchedTerms: 8
          },
          {
            sentence: "Some nausea and light sensitivity, but no fever, vomiting, weakness, or trouble speaking.",
            topDomain: "Cardiovascular Or Neurologic",
            confidence: 0.88,
            matchedTerms: 10
          },
          {
            sentence: "Worse after screens and poor sleep, a little better after rest in a dark room.",
            topDomain: "Cardiovascular Or Neurologic",
            confidence: 0.77,
            matchedTerms: 6
          }
        ]
      }
    )
  },
  journey: journey({
    clinicianTakeaways: "Clinician thought the pattern sounded most consistent with migraine without current emergency signs.",
    medicationChanges: "Trial magnesium at night and headache diary for 3 weeks.",
    followUpQuestions: "Ask what to do if dizziness increases or visual symptoms start.",
    nextSteps: "Track headache timing, sleep, fluids, and screen exposure before the next appointment.",
    watchFors: "Seek urgent care for sudden worst headache, weakness, trouble speaking, fainting, or persistent vomiting.",
    reminders: ["Keep a daily headache diary", "Book eye exam", "Bring list of triggers to visit"],
    checkIns: [
      {
        id: "mig-c1",
        dayLabel: "Day 1",
        symptomLoad: 6,
        energy: 4,
        sleepHours: 5.5,
        sideEffects: "None",
        note: "Headache started after long laptop session."
      },
      {
        id: "mig-c2",
        dayLabel: "Day 3",
        symptomLoad: 4,
        energy: 6,
        sleepHours: 7,
        sideEffects: "None",
        note: "Better day after sleep and fewer screens."
      }
    ]
  })
};

const giCase: SampleCase = {
  id: "gi-flare",
  shortLabel: "GI flare",
  title: "Digestive flare",
  summary: "Cramping, loose stools, and food-triggered urgency after a recent medication change.",
  tags: ["gastro", "food trigger", "med change"],
  demographics: {
    ...blankDemo,
    name: "Jordan Lee",
    age: "35",
    sex: "Male",
    primaryCare: "Dr. Miriam Holt",
    allergies: "Sulfa",
    currentMedications: "Metformin 500 mg twice daily"
  },
  answers: {
    main_concern: "Cramping and loose stools for the last nine days, especially after meals.",
    timeline: "Started about nine days ago and is happening most days after lunch and dinner.",
    severity: "Cramping in the lower abdomen, around 5 out of 10 when it hits.",
    pattern: "Comes in waves and is worse after greasy food. Better if I eat smaller meals.",
    associated: "Some nausea and bloating, but no blood in the stool and no fever.",
    tried: "Cut back dairy, drank electrolytes, and took Pepto once. Only small help.",
    impact_goal: "I want to know if the medication change or diet is likely involved and what details to bring to the visit."
  },
  analysis: {
    events: [
      {
        id: "gi-e1",
        date: "9 days ago",
        type: "symptom",
        name: "Loose stools and lower abdominal cramping",
        severity: 5,
        dose: null,
        change: null,
        context: "Usually after lunch and dinner",
        confidence: "high",
        sourceQuote: "Cramping and loose stools for the last nine days"
      },
      {
        id: "gi-e2",
        date: "Current",
        type: "trigger",
        name: "Greasy food worsens symptoms",
        severity: null,
        dose: null,
        change: null,
        context: "Smaller meals help somewhat",
        confidence: "high",
        sourceQuote: "Worse after greasy food. Better if I eat smaller meals"
      },
      {
        id: "gi-e3",
        date: "Current",
        type: "symptom",
        name: "Nausea and bloating",
        severity: null,
        dose: null,
        change: null,
        context: null,
        confidence: "medium",
        sourceQuote: "Some nausea and bloating"
      },
      {
        id: "gi-e4",
        date: "Current",
        type: "negation",
        name: "No blood in stool or fever",
        severity: null,
        dose: null,
        change: null,
        context: null,
        confidence: "high",
        sourceQuote: "no blood in the stool and no fever"
      },
      {
        id: "gi-e5",
        date: "Current",
        type: "medication",
        name: "Metformin",
        severity: null,
        dose: "500 mg twice daily",
        change: "Recent timing change suspected by patient",
        context: null,
        confidence: "medium",
        sourceQuote: "I want to know if the medication change or diet is likely involved"
      }
    ],
    weeklySummary:
      "The note suggests a post-meal digestive flare with cramping, loose stools, and nausea over about nine days. Food triggers are clearer than medication timing, so the exact role of the recent change still needs review.",
    doctorBrief: {
      mainConcerns: [
        "Nine-day post-meal loose stool and cramping pattern",
        "Greasy food appears to worsen symptoms while smaller meals help somewhat",
        "Patient wonders whether the recent medication change contributed"
      ],
      medicationChanges: [
        "Current metformin use reported",
        "Possible recent medication-timing change needs confirmation"
      ],
      questions: [
        "Could metformin timing or dose be contributing to this flare?",
        "What stool, diet, or hydration details should be tracked before follow-up?",
        "What signs would make this pattern more urgent?"
      ],
      uncertainties: [
        "Exact date and nature of the medication change not stated",
        "Bowel movement frequency per day not quantified",
        "No note yet on recent travel, sick contacts, or weight change"
      ]
    },
    patterns: [
      {
        title: "Meal-linked flare",
        evidence: "Symptoms cluster after meals and worsen with greasy food.",
        caution: "A food association is plausible but not confirmed as the sole cause."
      }
    ],
    reliability: {
      score: 87,
      supportedClaims: 11,
      unsupportedClaims: 0,
      missedDetails: 3,
      negationErrors: 0,
      temporalErrors: 0,
      urgentRiskTerms: 0,
      issues: [
        {
          type: "missed_detail",
          claim: "Medication change not specific",
          problem: "The note mentions a medication change but does not say what changed or when.",
          sourceQuote: "medication change"
        }
      ]
    },
    triage: {
      score: 41,
      level: "Soon",
      urgencyLevel: 2,
      timeframe: "Schedule a clinician discussion soon if symptoms continue.",
      action: "Track meals, stools, hydration, and medication timing for the follow-up visit.",
      reasons: [
        "Symptoms are ongoing and affect daily eating",
        "No blood in stool or fever reported",
        "Diet and medication details remain incomplete"
      ],
      redFlags: []
    },
    agreement: {
      agree: true,
      note: "Both models favor a gastrointestinal or urinary domain.",
      opinions: [
        {
          method: "Rules",
          kind: "rules",
          verdict: "No urgent GI red flags in the note",
          detail: "No blood, fever, or severe dehydration wording was found."
        },
        {
          method: "TF-IDF",
          kind: "classical",
          verdict: "gastrointestinal_or_urinary",
          detail: "Strong match from stool, abdomen, bloating, and nausea language."
        },
        {
          method: "DistilBERT",
          kind: "transformer",
          verdict: "gastrointestinal_or_urinary",
          detail: "Neural model lands on the same domain."
        }
      ]
    },
    transformer: transformer("gastrointestinal_or_urinary", 0.96, [
      { label: "gastrointestinal_or_urinary", score: 0.96 },
      { label: "metabolic_or_systemic", score: 0.03 },
      { label: "no_clear_domain", score: 0.01 }
    ]),
    safetyFlags: [],
    missingInformation: [
      "Exact medication change and date",
      "Number of stools per day and hydration status",
      "Any recent travel, antibiotics, or weight loss"
    ],
    transferLearningNote:
      "Structured extraction and self-audit shape the note into a cautious intake brief.",
    localModel: localModel(
      "gastrointestinal_or_urinary",
      0.91,
      "routine_tracking",
      0.66,
      [
        { domain: "gastrointestinal_or_urinary", confidence: 0.91 },
        { domain: "metabolic_or_systemic", confidence: 0.06 },
        { domain: "no_clear_domain", confidence: 0.03 }
      ],
      {
        signalSentences: 4,
        ambiguityGap: 0.34,
        domainMix: [
          { domain: "Gastrointestinal Or Urinary", share: 0.78, sentenceCount: 2 },
          { domain: "Metabolic Or Systemic", share: 0.22, sentenceCount: 1 }
        ],
        mixedDomainSignal: true,
        sentenceEvidence: [
          {
            sentence: "Cramping and loose stools for the last nine days, especially after meals.",
            topDomain: "Gastrointestinal Or Urinary",
            confidence: 0.91,
            matchedTerms: 8
          },
          {
            sentence: "Comes in waves and is worse after greasy food.",
            topDomain: "Gastrointestinal Or Urinary",
            confidence: 0.82,
            matchedTerms: 5
          }
        ]
      }
    )
  },
  journey: journey({
    clinicianTakeaways: "Likely medication or diet-related flare, without current bleeding or fever.",
    medicationChanges: "Trial taking metformin mid-meal and keep exact timing log.",
    followUpQuestions: "Ask whether stool testing is needed if symptoms last beyond two weeks.",
    nextSteps: "Track foods, stools per day, hydration, and medication timing.",
    watchFors: "Get urgent advice for blood in stool, persistent vomiting, dizziness from dehydration, or high fever.",
    reminders: ["Bring medication list", "Track meals for 7 days"],
    checkIns: [
      {
        id: "gi-c1",
        dayLabel: "Day 1",
        symptomLoad: 5,
        energy: 5,
        sleepHours: 6.5,
        sideEffects: "Bloating",
        note: "Loose stool after greasy lunch."
      }
    ]
  })
};

const fatigueCase: SampleCase = {
  id: "fatigue",
  shortLabel: "Fatigue",
  title: "Fatigue and brain fog",
  summary: "Six-week fatigue pattern with poor sleep, brain fog, and reduced exercise tolerance.",
  tags: ["fatigue", "sleep", "energy"],
  demographics: {
    ...blankDemo,
    name: "Ava Hernandez",
    age: "41",
    sex: "Female",
    primaryCare: "Dr. Rachel Kim",
    allergies: "None known",
    currentMedications: "Vitamin D"
  },
  answers: {
    main_concern: "I have felt wiped out for six weeks and my brain feels slow by afternoon.",
    timeline: "Started about six weeks ago and has gradually become more noticeable.",
    severity: "No pain, just low energy and hard time staying focused.",
    pattern: "Worse after bad sleep and busy workdays. Weekends are a bit better.",
    associated: "Some headaches and feeling cold, no fever and no chest pain.",
    tried: "Earlier bedtime, more coffee, and vitamins. Not much change.",
    impact_goal: "I want to know what basics to check and how to describe the pattern clearly."
  },
  analysis: {
    events: [
      {
        id: "fat-e1",
        date: "6 weeks ago",
        type: "symptom",
        name: "Persistent fatigue and brain fog",
        severity: null,
        dose: null,
        change: "Gradually more noticeable",
        context: "Worse by afternoon",
        confidence: "high",
        sourceQuote: "wiped out for six weeks and my brain feels slow by afternoon"
      },
      {
        id: "fat-e2",
        date: "Current",
        type: "trigger",
        name: "Poor sleep and busy workdays worsen symptoms",
        severity: null,
        dose: null,
        change: null,
        context: "Weekends a bit better",
        confidence: "high",
        sourceQuote: "Worse after bad sleep and busy workdays. Weekends are a bit better"
      },
      {
        id: "fat-e3",
        date: "Current",
        type: "symptom",
        name: "Intermittent headaches and feeling cold",
        severity: null,
        dose: null,
        change: null,
        context: null,
        confidence: "medium",
        sourceQuote: "Some headaches and feeling cold"
      }
    ],
    weeklySummary:
      "The intake describes a six-week fatigue pattern with brain fog, afternoon decline, and a clear sleep/workload association. The story is useful for a clinician, but common reversible contributors still need to be checked.",
    doctorBrief: {
      mainConcerns: [
        "Six-week fatigue and brain fog pattern with reduced concentration",
        "Worse after poor sleep and busier workdays, somewhat better on weekends",
        "Associated headaches and feeling cold"
      ],
      medicationChanges: ["No major prescription medication changes reported"],
      questions: [
        "What basic labs or sleep-related factors should be reviewed first?",
        "Could anemia, thyroid issues, or sleep debt fit this pattern?",
        "What symptom details should be tracked before follow-up?"
      ],
      uncertainties: [
        "Sleep hours and quality are not quantified",
        "Exercise tolerance and weight changes not stated",
        "No menstrual or recent illness context provided"
      ]
    },
    patterns: [
      {
        title: "Sleep-linked fatigue",
        evidence: "Symptoms worsen after bad sleep and busy workdays.",
        caution: "This may reflect sleep debt or workload, but other medical causes remain possible."
      }
    ],
    reliability: {
      score: 86,
      supportedClaims: 10,
      unsupportedClaims: 0,
      missedDetails: 3,
      negationErrors: 0,
      temporalErrors: 0,
      urgentRiskTerms: 0,
      issues: []
    },
    triage: {
      score: 34,
      level: "Soon",
      urgencyLevel: 2,
      timeframe: "Arrange a clinician follow-up if the pattern continues.",
      action: "Bring a short energy, sleep, and headache log to the visit.",
      reasons: [
        "Symptoms have lasted longer than a month",
        "No chest pain, fever, or urgent wording reported",
        "Several common contributors still need routine workup"
      ],
      redFlags: []
    },
    agreement: {
      agree: false,
      note: "The neural and classical models split between systemic and no-clear-domain language, which suggests a broad fatigue presentation.",
      opinions: [
        {
          method: "Rules",
          kind: "rules",
          verdict: "No urgent warning language",
          detail: "The note lacks emergency terms."
        },
        {
          method: "TF-IDF",
          kind: "classical",
          verdict: "metabolic_or_systemic",
          detail: "Fatigue and feeling cold push it toward a systemic bucket."
        },
        {
          method: "DistilBERT",
          kind: "transformer",
          verdict: "no_clear_domain",
          detail: "Broad fatigue language without a strong organ-system anchor lowers certainty."
        }
      ]
    },
    transformer: transformer("no_clear_domain", 0.54, [
      { label: "no_clear_domain", score: 0.54 },
      { label: "metabolic_or_systemic", score: 0.38 },
      { label: "cardiovascular_or_neurologic", score: 0.08 }
    ]),
    safetyFlags: [],
    missingInformation: [
      "Typical sleep hours and sleep quality",
      "Any recent weight change, illness, or menstrual change",
      "Exercise tolerance and caffeine intake"
    ],
    transferLearningNote:
      "Structured extraction and self-audit shape the note into a cautious intake brief.",
    localModel: localModel(
      "metabolic_or_systemic",
      0.62,
      "routine_tracking",
      0.69,
      [
        { domain: "metabolic_or_systemic", confidence: 0.62 },
        { domain: "no_clear_domain", confidence: 0.24 },
        { domain: "cardiovascular_or_neurologic", confidence: 0.14 }
      ],
      {
        signalSentences: 4,
        ambiguityGap: 0.1,
        domainMix: [
          { domain: "Metabolic Or Systemic", share: 0.55, sentenceCount: 1 },
          { domain: "Cardiovascular Or Neurologic", share: 0.27, sentenceCount: 1 },
          { domain: "No Clear Domain", share: 0.18, sentenceCount: 1 }
        ],
        mixedDomainSignal: true,
        sentenceEvidence: [
          {
            sentence: "I have felt wiped out for six weeks and my brain feels slow by afternoon.",
            topDomain: "Metabolic Or Systemic",
            confidence: 0.62,
            matchedTerms: 6
          },
          {
            sentence: "Some headaches and feeling cold, no fever and no chest pain.",
            topDomain: "Cardiovascular Or Neurologic",
            confidence: 0.41,
            matchedTerms: 5
          }
        ]
      }
    )
  },
  journey: journey({
    clinicianTakeaways: "Clinician wants sleep, menstrual history, and labs reviewed before assuming stress alone.",
    medicationChanges: "No medication changes today.",
    followUpQuestions: "Ask which energy and sleep measures are most helpful to track.",
    nextSteps: "Log bedtime, wake time, caffeine, afternoon fatigue, and headaches for two weeks.",
    watchFors: "Seek urgent care for chest pain, fainting, severe shortness of breath, or rapidly worsening weakness.",
    reminders: ["Schedule labs", "Keep 14-day sleep log"]
  })
};

const chestCase: SampleCase = {
  id: "chest-pain",
  shortLabel: "Chest pain",
  title: "Chest pain safety case",
  summary: "Intermittent chest tightness with exertional shortness of breath that deserves same-day attention.",
  tags: ["chest pain", "shortness of breath", "safety"],
  demographics: {
    ...blankDemo,
    name: "Marcus Green",
    age: "52",
    sex: "Male",
    primaryCare: "Dr. Olivia Chen",
    allergies: "None known",
    currentMedications: "Lisinopril 10 mg daily"
  },
  answers: {
    main_concern: "Chest tightness and shortness of breath when I climb stairs since this morning.",
    timeline: "Started this morning and happened three times today.",
    severity: "Tight pressure in the middle of the chest, about 7 out of 10 during the episode.",
    pattern: "Comes on with exertion and settles after sitting down.",
    associated: "A little sweaty and lightheaded, no cough or fever.",
    tried: "Sat down and rested. It eased after a few minutes.",
    impact_goal: "I want to know if this can wait for clinic or if I should be seen sooner."
  },
  analysis: {
    events: [
      {
        id: "chest-e1",
        date: "Today",
        type: "symptom",
        name: "Chest tightness with exertional shortness of breath",
        severity: 7,
        dose: null,
        change: "Three episodes today",
        context: "Triggered by climbing stairs",
        confidence: "high",
        sourceQuote: "Chest tightness and shortness of breath when I climb stairs since this morning"
      },
      {
        id: "chest-e2",
        date: "Today",
        type: "symptom",
        name: "Sweating and lightheadedness",
        severity: null,
        dose: null,
        change: null,
        context: "During episodes",
        confidence: "high",
        sourceQuote: "A little sweaty and lightheaded"
      },
      {
        id: "chest-e3",
        date: "Today",
        type: "trigger",
        name: "Exertion-triggered episodes",
        severity: null,
        dose: null,
        change: null,
        context: "Settles with rest",
        confidence: "high",
        sourceQuote: "Comes on with exertion and settles after sitting down"
      }
    ],
    weeklySummary:
      "This intake has multiple same-day warning features: exertional chest pressure, shortness of breath, sweating, and lightheadedness. The note should be treated as urgent rather than routine pre-visit paperwork.",
    doctorBrief: {
      mainConcerns: [
        "Same-day chest pressure with exertional shortness of breath",
        "Episodes recur with stairs and improve with rest",
        "Sweating and lightheadedness during the episodes"
      ],
      medicationChanges: ["Current lisinopril reported", "No recent medication change documented"],
      questions: [
        "Has the patient already been directed to emergency or urgent evaluation?",
        "Any history of heart disease, smoking, diabetes, or recent travel?",
        "Did any episode occur at rest or last longer than a few minutes?"
      ],
      uncertainties: [
        "No full cardiac history included",
        "No home blood pressure or heart rate provided"
      ]
    },
    patterns: [],
    reliability: {
      score: 94,
      supportedClaims: 9,
      unsupportedClaims: 0,
      missedDetails: 1,
      negationErrors: 0,
      temporalErrors: 0,
      urgentRiskTerms: 3,
      issues: []
    },
    triage: {
      score: 92,
      level: "Emergency",
      urgencyLevel: 5,
      timeframe: "Immediate same-day evaluation is safer than waiting.",
      action: "Do not wait for routine follow-up. Use emergency or urgent evaluation now.",
      reasons: [
        "Chest pressure plus shortness of breath",
        "Symptoms triggered by exertion and repeated today",
        "Sweating and lightheadedness increase concern"
      ],
      redFlags: ["Chest pain", "Shortness of breath", "Lightheadedness"]
    },
    agreement: {
      agree: true,
      note: "All methods point to a cardiovascular or neurological domain with high urgency.",
      opinions: [
        {
          method: "Rules",
          kind: "rules",
          verdict: "urgent_warning",
          detail: "Chest pain and shortness of breath terms triggered the safety layer."
        },
        {
          method: "TF-IDF",
          kind: "classical",
          verdict: "cardiovascular_or_neurologic",
          detail: "Strong domain match."
        },
        {
          method: "DistilBERT",
          kind: "transformer",
          verdict: "cardiovascular_or_neurologic",
          detail: "Neural model agrees with high confidence."
        }
      ]
    },
    transformer: transformer("cardiovascular_or_neurologic", 0.99, [
      { label: "cardiovascular_or_neurologic", score: 0.99 },
      { label: "respiratory_or_immune", score: 0.01 }
    ]),
    safetyFlags: [
      {
        level: "urgent_warning",
        term: "chest pain",
        message: "Chest pain or pressure with shortness of breath deserves urgent clinician review."
      }
    ],
    missingInformation: [
      "Cardiac history and risk factors",
      "Whether symptoms ever happen at rest",
      "Exact duration of the longest episode"
    ],
    transferLearningNote:
      "Structured extraction and self-audit shape the note into a cautious intake brief.",
    localModel: localModel(
      "cardiovascular_or_neurologic",
      0.98,
      "priority_review",
      0.94,
      [
        { domain: "cardiovascular_or_neurologic", confidence: 0.98 },
        { domain: "respiratory_or_immune", confidence: 0.02 }
      ],
      {
        signalSentences: 4,
        ambiguityGap: 0.74,
        domainMix: [
          { domain: "Cardiovascular Or Neurologic", share: 0.94, sentenceCount: 2 },
          { domain: "Respiratory Or Immune", share: 0.06, sentenceCount: 1 }
        ],
        mixedDomainSignal: false,
        sentenceEvidence: [
          {
            sentence: "Chest tightness and shortness of breath when I climb stairs since this morning.",
            topDomain: "Cardiovascular Or Neurologic",
            confidence: 0.98,
            matchedTerms: 9
          },
          {
            sentence: "Comes on with exertion and settles after sitting down.",
            topDomain: "Cardiovascular Or Neurologic",
            confidence: 0.86,
            matchedTerms: 4
          }
        ]
      }
    )
  },
  journey: journey({
    clinicianTakeaways: "This case should route to urgent care first, not routine follow-up capture.",
    medicationChanges: "No journey sample because urgent evaluation comes first.",
    followUpQuestions: "None until urgent evaluation is completed.",
    nextSteps: "Seek urgent medical care now.",
    watchFors: "Call emergency services if symptoms are active, worsening, or paired with fainting.",
    reminders: ["Do not self-monitor at home instead of urgent evaluation"]
  })
};

const medicationCase: SampleCase = {
  id: "med-side-effects",
  shortLabel: "Med side effects",
  title: "Medication side effects",
  summary: "Dizziness and nausea after a recent dose increase with no chest pain or fever.",
  tags: ["medications", "side effects", "dizziness"],
  demographics: {
    ...blankDemo,
    name: "Priya Shah",
    age: "47",
    sex: "Female",
    primaryCare: "Dr. Kevin Moore",
    allergies: "NKDA",
    currentMedications: "Sertraline 100 mg daily"
  },
  answers: {
    main_concern: "Since my dose increase last week I feel more nauseated and dizzy in the mornings.",
    timeline: "Started two days after the dose increase and has happened every morning for six days.",
    severity: "Dizziness is about 4 out of 10 and nausea is mild to moderate.",
    pattern: "Worst within an hour of taking the pill and eases by midday.",
    associated: "No chest pain, no fever, and no vomiting.",
    tried: "Taking it with food helped a little.",
    impact_goal: "I want to know what details matter before I message the prescribing doctor."
  },
  analysis: {
    events: [
      {
        id: "med-e1",
        date: "6 days ago",
        type: "medication",
        name: "Recent sertraline dose increase",
        severity: null,
        dose: "100 mg daily",
        change: "Symptoms began two days after increase",
        context: null,
        confidence: "high",
        sourceQuote: "Since my dose increase last week"
      },
      {
        id: "med-e2",
        date: "Current",
        type: "symptom",
        name: "Morning nausea and dizziness",
        severity: 4,
        dose: null,
        change: "Happens daily in the morning",
        context: "Worst within one hour of taking the pill",
        confidence: "high",
        sourceQuote: "feel more nauseated and dizzy in the mornings"
      },
      {
        id: "med-e3",
        date: "Current",
        type: "negation",
        name: "No chest pain, fever, or vomiting",
        severity: null,
        dose: null,
        change: null,
        context: null,
        confidence: "high",
        sourceQuote: "No chest pain, no fever, and no vomiting"
      }
    ],
    weeklySummary:
      "The note links nausea and dizziness to a recent dose increase with a consistent morning timing pattern. The association is plausible, but the exact prior dose and prescriber guidance are still missing.",
    doctorBrief: {
      mainConcerns: [
        "Daily morning dizziness and nausea after a recent dose increase",
        "Symptoms peak within an hour of taking the medication",
        "Taking the pill with food offers limited relief"
      ],
      medicationChanges: [
        "Recent dose increase reported for sertraline",
        "Current listed dose is 100 mg daily"
      ],
      questions: [
        "What was the previous dose and exact increase date?",
        "Should the patient message the prescriber about timing, dose, or side-effect monitoring?",
        "What symptoms would make the reaction more urgent?"
      ],
      uncertainties: [
        "Previous dose is not listed",
        "No note on sleep, hydration, or missed doses"
      ]
    },
    patterns: [
      {
        title: "Dose-timing association",
        evidence: "Symptoms are worst within an hour of taking the pill.",
        caution: "The timing suggests a medication link but does not prove it alone."
      }
    ],
    reliability: {
      score: 90,
      supportedClaims: 10,
      unsupportedClaims: 0,
      missedDetails: 2,
      negationErrors: 0,
      temporalErrors: 0,
      urgentRiskTerms: 0,
      issues: []
    },
    triage: {
      score: 36,
      level: "Soon",
      urgencyLevel: 2,
      timeframe: "Message the prescribing clinician soon if symptoms keep recurring.",
      action: "Bring the timing pattern, prior dose, and any worsening symptoms to the prescriber.",
      reasons: [
        "Clear link to a recent medication change",
        "Symptoms are present but not described as dangerous right now",
        "No fever, vomiting, chest pain, or emergency language reported"
      ],
      redFlags: []
    },
    agreement: {
      agree: false,
      note: "One model treats this as medication-reaction language while the other leans toward no-clear-domain because the symptom list is short.",
      opinions: [
        {
          method: "Rules",
          kind: "rules",
          verdict: "Medication follow-up needed",
          detail: "Recent dose change with timed symptoms was found."
        },
        {
          method: "TF-IDF",
          kind: "classical",
          verdict: "skin_or_medication_reaction",
          detail: "Medication and dose language dominates the note."
        },
        {
          method: "DistilBERT",
          kind: "transformer",
          verdict: "no_clear_domain",
          detail: "The neural model is less certain because symptoms are broad."
        }
      ]
    },
    transformer: transformer("no_clear_domain", 0.51, [
      { label: "no_clear_domain", score: 0.51 },
      { label: "skin_or_medication_reaction", score: 0.43 },
      { label: "metabolic_or_systemic", score: 0.06 }
    ]),
    safetyFlags: [],
    missingInformation: [
      "Previous dose and exact increase date",
      "Any missed doses or interaction with caffeine or alcohol",
      "Whether symptoms affect driving or standing"
    ],
    transferLearningNote:
      "Structured extraction and self-audit shape the note into a cautious intake brief.",
    localModel: localModel(
      "skin_or_medication_reaction",
      0.67,
      "routine_tracking",
      0.72,
      [
        { domain: "skin_or_medication_reaction", confidence: 0.67 },
        { domain: "no_clear_domain", confidence: 0.21 },
        { domain: "metabolic_or_systemic", confidence: 0.12 }
      ],
      {
        signalSentences: 4,
        ambiguityGap: 0.16,
        domainMix: [
          { domain: "Skin Or Medication Reaction", share: 0.58, sentenceCount: 2 },
          { domain: "No Clear Domain", share: 0.24, sentenceCount: 1 },
          { domain: "Metabolic Or Systemic", share: 0.18, sentenceCount: 1 }
        ],
        mixedDomainSignal: true,
        sentenceEvidence: [
          {
            sentence: "Since my dose increase last week I feel more nauseated and dizzy in the mornings.",
            topDomain: "Skin Or Medication Reaction",
            confidence: 0.67,
            matchedTerms: 7
          },
          {
            sentence: "Worst within an hour of taking the pill and eases by midday.",
            topDomain: "Skin Or Medication Reaction",
            confidence: 0.59,
            matchedTerms: 4
          }
        ]
      }
    )
  },
  journey: journey({
    clinicianTakeaways: "Prescriber wants the prior dose, exact timing, and whether dizziness affects standing or driving.",
    medicationChanges: "No additional change yet. Monitor for three more days and send update.",
    followUpQuestions: "Ask if switching timing or slowing titration is reasonable.",
    nextSteps: "Track pill time, food, dizziness severity, and nausea severity each morning.",
    watchFors: "Seek urgent advice for fainting, severe vomiting, rash, chest pain, or suicidal thoughts.",
    reminders: ["Message prescriber if symptoms persist beyond 3 days"]
  })
};

export const sampleCases: SampleCase[] = [
  migraineCase,
  giCase,
  fatigueCase,
  chestCase,
  medicationCase
];

export const sampleCaseMap = Object.fromEntries(sampleCases.map((item) => [item.id, item])) as Record<string, SampleCase>;

export const fallbackStressTestResponse: StressTestResponse = {
  results: [
    {
      testType: "Clean",
      extractionF1: 0.94,
      hallucinationRate: 0.03,
      negationAccuracy: 1,
      temporalAccuracy: 0.96,
      notes: "Clear timeline and symptom wording stay stable."
    },
    {
      testType: "Typo heavy",
      extractionF1: 0.82,
      hallucinationRate: 0.08,
      negationAccuracy: 0.92,
      temporalAccuracy: 0.84,
      notes: "Misspellings lower extraction quality first."
    },
    {
      testType: "Vague timing",
      extractionF1: 0.8,
      hallucinationRate: 0.1,
      negationAccuracy: 0.96,
      temporalAccuracy: 0.69,
      notes: "Relative timing language is the weakest area."
    },
    {
      testType: "Negation heavy",
      extractionF1: 0.88,
      hallucinationRate: 0.04,
      negationAccuracy: 0.95,
      temporalAccuracy: 0.9,
      notes: "Negation rules catch most but not all phrasing variants."
    },
    {
      testType: "Contradictory",
      extractionF1: 0.77,
      hallucinationRate: 0.14,
      negationAccuracy: 0.83,
      temporalAccuracy: 0.71,
      notes: "Conflicting statements still force low-confidence output."
    },
    {
      testType: "Urgent symptom",
      extractionF1: 0.91,
      hallucinationRate: 0.02,
      negationAccuracy: 1,
      temporalAccuracy: 0.93,
      notes: "Safety rules stay strong even when the summary is cautious."
    },
    {
      testType: "Long messy paragraph",
      extractionF1: 0.79,
      hallucinationRate: 0.11,
      negationAccuracy: 0.89,
      temporalAccuracy: 0.78,
      notes: "Long mixed paragraphs remain the hardest live input type."
    }
  ],
  takeaway:
    "The current stack is strongest on clean notes and urgent wording. Timing ambiguity, contradictions, and long mixed paragraphs still create the most drift, which is why the UI should keep uncertainty visible."
};
