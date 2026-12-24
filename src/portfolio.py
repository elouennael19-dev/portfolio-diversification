"""Part 4 – Portfolio construction (logic of notebook 04)."""

import math

import pandas as pd

from src.analysis import build_summary, compute_annual_volatility, compute_n_years, compute_returns
from src.data import DataError

PORTFOLIO = "My portfolio"
EQUAL_WEIGHTED = "Equal-weighted"


def compute_weights(amounts):
    """Divide each amount by the total, so that the weights sum to 1."""
    amounts = pd.Series(amounts, dtype=float)
    if not all(math.isfinite(a) and a >= 0 for a in amounts) or amounts.sum() <= 0:
        raise DataError("The amounts must be positive numbers.")
    return amounts / amounts.sum()


def compute_equal_weights(tickers):
    """Same weight for every asset."""
    return pd.Series(1 / len(tickers), index=list(tickers))


def compute_portfolio_value(returns, weights, start_date):
    """Value of a portfolio starting at 100, with constant weights (rebalanced at each row)."""
    portfolio_returns = (returns * weights).sum(axis=1)
    value = (1 + portfolio_returns).cumprod() * 100
    value.loc[start_date] = 100.0
    return value.sort_index()


def compute_diversification_gain(prices, weights):
    """Share of the volatility removed by mixing the assets.

    Returns the gain, the portfolio volatility and the weighted average of the asset volatilities.
    """
    rows_per_year = len(prices) / compute_n_years(prices)
    returns = compute_returns(prices)
    weighted_average = (weights * compute_annual_volatility(returns, rows_per_year)).sum()
    volatility = compute_annual_volatility((returns * weights).sum(axis=1), rows_per_year)
    return 1 - volatility / weighted_average, volatility, weighted_average


def compare_with_equal_weights(prices, weights):
    """Run the notebook 04 pipeline: my portfolio next to the equal-weighted one.

    Returns the base 100 values, the summary table and the diversification gain of each portfolio.
    """
    returns = compute_returns(prices)
    portfolios = {PORTFOLIO: weights.reindex(prices.columns), EQUAL_WEIGHTED: compute_equal_weights(prices.columns)}
    values = pd.DataFrame({name: compute_portfolio_value(returns, w, prices.index[0]) for name, w in portfolios.items()})
    gains = {name: compute_diversification_gain(prices, w) for name, w in portfolios.items()}
    return values, build_summary(values).loc[list(portfolios)], gains
