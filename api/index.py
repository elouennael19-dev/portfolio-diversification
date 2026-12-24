"""Web API for the portfolio diversification project (served by Vercel).

It reuses the same logic as the notebooks (src/) and exposes it as JSON.
No secret or API key is needed: Yahoo Finance is queried anonymously.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi import FastAPI, HTTPException, Query  # noqa: E402

from src.data import DataError, build_dataset, get_asset_names, search_assets  # noqa: E402
from src.report import build_report  # noqa: E402

MAX_TICKERS = 15
MAX_YEARS = 20

app = FastAPI(title="Portfolio Diversification API", docs_url=None, redoc_url=None)


def _parse_tickers(raw):
    tickers = [t.strip().upper() for t in raw.split(",") if t.strip()]
    if not tickers:
        raise HTTPException(status_code=400, detail="Enter at least one ticker.")
    if len(tickers) > MAX_TICKERS:
        raise HTTPException(status_code=400, detail=f"At most {MAX_TICKERS} tickers.")
    return tickers


def _parse_weights(raw, tickers):
    """{ticker: weight} from "35,10,5", in the same order as the tickers. None when not given."""
    if not raw:
        return None
    try:
        values = [float(w) for w in raw.split(",")]
    except ValueError:
        raise HTTPException(status_code=400, detail="The weights must be numbers.")
    if len(values) != len(tickers):
        raise HTTPException(status_code=400, detail="Give one weight per asset.")
    weights = dict.fromkeys(tickers, 0.0)
    for ticker, value in zip(tickers, values):  # a ticker given twice adds up
        weights[ticker] += value
    return weights


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/search")
def search(q: str = Query(..., max_length=60)):
    try:
        return {"results": search_assets(q)}
    except Exception:
        raise HTTPException(status_code=502, detail="Yahoo Finance search is unavailable. Try again.")


@app.get("/api/names")
def names(tickers: str = Query(..., max_length=200)):
    return {"names": get_asset_names(_parse_tickers(tickers))}


def _load(tickers, base_currency, n_years):
    """Build the dataset, turning data problems into clean HTTP errors."""
    try:
        return build_dataset(_parse_tickers(tickers), base_currency.upper(), n_years)
    except DataError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=502, detail="Yahoo Finance is unavailable. Try again.")


@app.get("/api/report")
def report(
    tickers: str = Query(..., max_length=200),
    base_currency: str = Query("USD", min_length=3, max_length=3),
    n_years: float = Query(5, ge=0.5, le=MAX_YEARS),
    reference: str | None = Query(None, max_length=20),
    weights: str | None = Query(None, max_length=300),
):
    amounts = _parse_weights(weights, _parse_tickers(tickers))
    prices, info = _load(tickers, base_currency, n_years)
    try:
        result = build_report(prices, get_asset_names(list(prices.columns)),
                              reference.strip().upper() if reference else None, amounts)
    except DataError as error:
        raise HTTPException(status_code=400, detail=str(error))
    result["info"] = {
        "currency_by_ticker": info["currency_by_ticker"],
        "fx_tickers": info["fx_tickers"],
        "start": info["start"].isoformat(),
        "end": info["end"].isoformat(),
        "rows_before": info["rows_before"],
        "rows_after": info["rows_after"],
    }
    return result


@app.get("/api/dataset")
def dataset(
    tickers: str = Query(..., max_length=200),
    base_currency: str = Query("USD", min_length=3, max_length=3),
    n_years: float = Query(5, ge=0.5, le=MAX_YEARS),
):
    prices, info = _load(tickers, base_currency, n_years)

    return {
        "dates": prices.index.strftime("%Y-%m-%d").tolist(),
        "prices": {ticker: prices[ticker].round(6).tolist() for ticker in prices.columns},
        "info": {
            "currency_by_ticker": info["currency_by_ticker"],
            "fx_tickers": info["fx_tickers"],
            "start": info["start"].isoformat(),
            "end": info["end"].isoformat(),
            "rows_before": info["rows_before"],
            "rows_after": info["rows_after"],
        },
    }
