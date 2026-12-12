# Intelligent Care Engine — Model Training & Evaluation

## Target Definition

- **Target**: `satisfies_operational_request` (`0` or `1`, synthetic).
- **Meaning**: Whether a synthetic hospital candidate satisfies a simulated service, bed-capacity, and proximity request.
- **Boundary**: This model does **not** predict patient recovery, treatment outcomes, or medical diagnosis.

## Training Setup

- **Dataset**: 450 synthetic grouped scenarios × 10 candidates = 4,500 rows (`seed=42`).
- **Train/Test Split**: `GroupShuffleSplit(test_size=0.25, random_state=42)` grouped by `scenario_id` (3,370 train / 1,130 test rows) to prevent scenario leakage.
- **Model**: `CalibratedClassifierCV(Pipeline(StandardScaler, LogisticRegression), cv=3, method="sigmoid")`.

## Held-Out Test Evaluation (`test_samples = 1,130`)

| Metric | Calibrated ML Model | Deterministic Baseline (`>= 65.0`) |
|---|---:|---:|
| Precision | `0.8575` | — |
| Recall | `0.9146` | — |
| F1 Score | `0.8851` | `0.8342` |
| ROC-AUC | `0.8479` | — |
| Brier Score (Calibration) | `0.1238` | — |
| Precision@3 | `0.9646` | `0.9587` |
| NDCG@5 | `0.9474` | `0.9439` |

## Limitations

1. Trained on synthetic grouped scenarios rather than real-world hospital outcome logs.
2. Hospital accessibility features are not yet modeled in the database schema (`limitations` surfaces this explicitly).
3. Does not replace emergency medical triage or clinical judgment.
