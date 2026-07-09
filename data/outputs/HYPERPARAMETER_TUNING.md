# Hyperparameter tuning sweep

This local only experiment tests a small grid for the classical TF-IDF logistic regression domain model.

## Goal

Check whether a small tuning sweep over epochs, learning rate, and L2 regularization changes held out performance enough to justify the current default settings.

## Search space

Epochs: 20, 35, 50

Learning rate: 0.35, 0.5, 0.65

L2 regularization: 1e-4, 5e-5

| Rank | Epochs | Learning rate | L2 | Accuracy | Macro-F1 |
| --- | --- | --- | --- | --- | --- |
| 1 | 35 | 0.65 | 0.0001 | 98.5% | 0.983 |
| 2 | 20 | 0.65 | 0.0001 | 98.2% | 0.980 |
| 3 | 35 | 0.5 | 0.0001 | 98.2% | 0.980 |
| 4 | 35 | 0.65 | 0.00005 | 98.2% | 0.980 |
| 5 | 50 | 0.65 | 0.00005 | 98.2% | 0.980 |
| 6 | 20 | 0.35 | 0.0001 | 97.9% | 0.977 |
| 7 | 20 | 0.5 | 0.0001 | 97.9% | 0.977 |
| 8 | 35 | 0.35 | 0.0001 | 97.9% | 0.977 |
| 9 | 20 | 0.65 | 0.00005 | 97.9% | 0.977 |
| 10 | 35 | 0.35 | 0.00005 | 97.9% | 0.977 |
| 11 | 35 | 0.5 | 0.00005 | 97.9% | 0.977 |
| 12 | 50 | 0.35 | 0.00005 | 97.9% | 0.977 |
| 13 | 50 | 0.5 | 0.00005 | 97.9% | 0.977 |
| 14 | 20 | 0.35 | 0.00005 | 97.6% | 0.973 |
| 15 | 20 | 0.5 | 0.00005 | 97.6% | 0.973 |

## Best setting

The best held out result in this sweep used epochs=35, learning_rate=0.65, and l2=0.0001. It reached 98.5% accuracy and 0.983 macro-F1.

## Interpretation

The best and worst settings are close, which suggests the current classical model is fairly stable inside this small search space. Tuning still helps slightly, but it does not change the main story of the project. The larger modeling bottleneck still appears to be ambiguity in mixed symptom notes rather than extreme sensitivity to optimization settings.
