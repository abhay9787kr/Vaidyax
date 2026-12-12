import math
from typing import Dict, Iterable, List, Sequence

import numpy as np
from sklearn.metrics import (
    brier_score_loss,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)


def precision_at_k(
    groups: Sequence[int],
    y_true: Sequence[int],
    y_score: Sequence[float],
    k: int = 3,
) -> float:
    """Compute mean Precision@K across grouped recommendation scenarios."""
    by_group: Dict[int, List[tuple[float, int]]] = {}
    for g, yt, ys in zip(groups, y_true, y_score):
        by_group.setdefault(int(g), []).append((float(ys), int(yt)))

    precisions: List[float] = []
    for items in by_group.values():
        items.sort(key=lambda x: x[0], reverse=True)
        top_k = items[:k]
        if top_k:
            precisions.append(sum(label for _score, label in top_k) / len(top_k))
    return round(float(np.mean(precisions)) if precisions else 0.0, 4)


def ndcg_at_k(
    groups: Sequence[int],
    y_true: Sequence[int],
    y_score: Sequence[float],
    k: int = 5,
) -> float:
    """Compute mean NDCG@K across grouped recommendation scenarios."""
    by_group: Dict[int, List[tuple[float, int]]] = {}
    for g, yt, ys in zip(groups, y_true, y_score):
        by_group.setdefault(int(g), []).append((float(ys), int(yt)))

    ndcgs: List[float] = []
    for items in by_group.values():
        items.sort(key=lambda x: x[0], reverse=True)
        top_k = items[:k]
        dcg = sum((2**label - 1) / math.log2(idx + 2) for idx, (_s, label) in enumerate(top_k))
        ideal = sorted((label for _s, label in items), reverse=True)[:k]
        idcg = sum((2**label - 1) / math.log2(idx + 2) for idx, label in enumerate(ideal))
        ndcgs.append(dcg / idcg if idcg > 0 else 0.0)
    return round(float(np.mean(ndcgs)) if ndcgs else 0.0, 4)


def evaluate_predictions(
    *,
    y_true: Iterable[int],
    y_prob: Iterable[float],
    baseline_scores: Iterable[float],
    groups: Sequence[int],
) -> Dict[str, float]:
    """Evaluate calibrated ML probabilities against held-out test scenarios and baseline."""
    yt = np.asarray(list(y_true), dtype=int)
    yp = np.asarray(list(y_prob), dtype=float)
    bs = np.asarray(list(baseline_scores), dtype=float)

    y_pred = (yp >= 0.5).astype(int)
    b_pred = (bs >= 65.0).astype(int)

    return {
        "ml_precision": round(float(precision_score(yt, y_pred, zero_division=0)), 4),
        "ml_recall": round(float(recall_score(yt, y_pred, zero_division=0)), 4),
        "ml_f1": round(float(f1_score(yt, y_pred, zero_division=0)), 4),
        "ml_roc_auc": round(float(roc_auc_score(yt, yp)) if len(np.unique(yt)) > 1 else 0.5, 4),
        "ml_brier_score": round(float(brier_score_loss(yt, yp)), 4),
        "ml_precision_at_3": precision_at_k(groups, yt, yp, k=3),
        "ml_ndcg_at_5": ndcg_at_k(groups, yt, yp, k=5),
        "baseline_f1": round(float(f1_score(yt, b_pred, zero_division=0)), 4),
        "baseline_precision_at_3": precision_at_k(groups, yt, bs / 100.0, k=3),
        "baseline_ndcg_at_5": ndcg_at_k(groups, yt, bs / 100.0, k=5),
        "test_samples": int(len(yt)),
    }
