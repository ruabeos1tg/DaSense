import numpy as np


def high_risk_recall(truth, preds, classes, high_risk_labels=("akiec", "bcc", "mel")):
    """Share of high-risk samples classified into any high-risk class."""
    risky = {classes.index(label) for label in high_risk_labels}
    truth = np.asarray(truth)
    preds = np.asarray(preds)
    actual_risky = np.isin(truth, list(risky))
    predicted_risky = np.isin(preds, list(risky))
    return float(predicted_risky[actual_risky].mean()) if actual_risky.any() else 0.0
