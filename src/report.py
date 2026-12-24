"""Everything the web page needs for parts 2 to 4, as plain JSON-ready dicts.

Same calculations as the notebooks (src/analysis.py, src/correlation.py, src/portfolio.py):
this module only packages the results. NaN is not valid JSON, so every missing value becomes None.
"""

import pandas as pd

from src.analysis import build_summary, compute_drawdown, compute_n_years, compute_returns, normalise_prices
from src.correlation import (EXTREME_SHARE, REFERENCE_TICKER, ROLLING_WINDOW, compute_average_correlation,
                             compute_correlation, compute_extreme_days, compute_portfolio_average_correlation,
                             compute_rolling_correlation, compute_weekly_returns, correlation_pairs)
from src.data import DataError
from src.portfolio import compare_with_equal_weights, compute_equal_weights, compute_weights

MIN_ASSETS = 2

SUMMARY_KEYS = ["total_return_pct", "annual_return_pct", "annual_volatility_pct", "ratio", "max_drawdown_pct"]


def _num(value):
    """A rounded float, or None when the value is missing."""
    return None if pd.isna(value) else round(float(value), 6)


def _series(frame):
    """{column: [values]} for a DataFrame."""
    return {col: [_num(v) for v in frame[col]] for col in frame.columns}


def _dates(index):
    return index.strftime("%Y-%m-%d").tolist()


def _matrix(frame):
    return {"labels": list(frame.columns), "values": [[_num(v) for v in row] for row in frame.to_numpy()]}


def _pairs(matrix):
    """Every pair once, as a list of {a, b, value}."""
    return [{"a": a, "b": b, "value": _num(value)} for (a, b), value in correlation_pairs(matrix).items()]


def build_portfolio(prices, amounts=None):
    """Weights, growth, statistics and diversification gain: my portfolio vs equal weights."""
    if amounts is None:
        weights = compute_equal_weights(prices.columns)
    else:
        weights = compute_weights(amounts)
    values, summary, gains = compare_with_equal_weights(prices, weights)
    summary.columns = SUMMARY_KEYS
    rows = []
    for name, row in summary.iterrows():
        gain, _, weighted_average = gains[name]
        rows.append({"name": name, **{key: _num(row[key]) for key in SUMMARY_KEYS},
                     "diversification_gain_pct": _num(gain * 100),
                     "weighted_average_volatility_pct": _num(weighted_average * 100)})
    return {
        "weights": [{"ticker": ticker, "weight": _num(w)} for ticker, w in weights.sort_values(ascending=False).items()],
        "value": _series(values),
        "summary": rows,
    }


def build_report(prices, names, reference=None, amounts=None):
    """Return the summary, growth, drawdown, correlation and portfolio results for the given prices.

    reference: ticker used as "the market" (rolling and stress analysis). Defaults to the
    MSCI World when it is in the portfolio, otherwise to the first asset.
    amounts: {ticker: amount or weight} of my portfolio. Defaults to equal weights.
    """
    if prices.shape[1] < MIN_ASSETS:
        raise DataError(f"Add at least {MIN_ASSETS} assets to compare them.")
    if reference is None:
        reference = REFERENCE_TICKER if REFERENCE_TICKER in prices.columns else prices.columns[0]
    if reference not in prices.columns:
        raise DataError(f"The reference asset {reference} is not in the portfolio.")

    # --- Part 2: statistics by asset
    summary = build_summary(prices)
    summary.columns = SUMMARY_KEYS
    summary_rows = [{"ticker": ticker, **{key: _num(row[key]) for key in SUMMARY_KEYS}}
                    for ticker, row in summary.iterrows()]

    # --- Part 3: correlations
    returns = compute_returns(prices)
    daily = compute_correlation(returns)
    weekly = compute_correlation(compute_weekly_returns(prices))
    average = compute_average_correlation(weekly)

    rolling = None
    if len(returns) >= ROLLING_WINDOW * 2:
        rolling_corr = compute_rolling_correlation(returns, reference)
        rolling = {"window": ROLLING_WINDOW, "dates": _dates(rolling_corr.index), "series": _series(rolling_corr)}

    extreme = compute_extreme_days(returns, reference)

    return {
        "reference": reference,
        "names": names,
        "n_years": _num(compute_n_years(prices)),
        "dates": _dates(prices.index),
        "normalised": _series(normalise_prices(prices)),
        "drawdown": _series(compute_drawdown(prices)),
        "summary": summary_rows,
        "portfolio": build_portfolio(prices, amounts),
        "correlation": {
            "daily": _matrix(daily),
            "weekly": _matrix(weekly),
            "weekly_pairs": _pairs(weekly),
            "weekly_average": [{"ticker": ticker, "value": _num(value)} for ticker, value in average.items()],
            "portfolio_average": _num(compute_portfolio_average_correlation(weekly)),
        },
        "rolling": rolling,
        "stress": {
            "share": EXTREME_SHARE,
            "worst_threshold": _num(extreme["worst_threshold"]),
            "best_threshold": _num(extreme["best_threshold"]),
            "n_worst": extreme["n_worst"],
            "n_best": extreme["n_best"],
            "worst_corr": _matrix(extreme["worst_corr"]),
            "best_corr": _matrix(extreme["best_corr"]),
            "worst_minus_best": _matrix(extreme["worst_minus_best"]),
            "pairs": _pairs(extreme["worst_minus_best"]),
        },
    }
