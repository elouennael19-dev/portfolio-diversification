# Portfolio Diversification Analysis

Analysis of the effect of diversification on a portfolio of nine assets,
from data collection to portfolio optimisation.

**Live app: [portfolio-diversification-pi.vercel.app](https://portfolio-diversification-pi.vercel.app)**

> Work in progress: the data preparation, the individual asset analysis, the correlation analysis and the portfolio construction are done; the Markowitz optimisation is next.

## Objective
This project analyses how diversification affects the risk and return of an investment portfolio.

It has three goals:
- Build a complete data analysis project, from data collection to final conclusions
- Practise working with real financial data
- Get a data-driven view of a personal investment portfolio

## Assets
These nine assets are the ones held in the personal portfolio studied in this project.

| Ticker | Asset | Category |
|---|---|---|
| GLD | SPDR Gold Shares | Gold |
| BTC-USD | Bitcoin | Cryptocurrency |
| ASML.AS | ASML | European equity |
| TTE.PA | TotalEnergies | European equity |
| AI.PA | Air Liquide | European equity |
| MC.PA | LVMH | European equity |
| IWDA.AS | iShares Core MSCI World | Global equity ETF |
| EXS1.DE | iShares Core DAX | German equity ETF |
| NVDA | NVIDIA | US equity |

## Method
- Data from Yahoo Finance, via `yfinance`
- Rolling 5-year period
- Adjusted closing prices, converted to one currency (USD in the notebooks, EUR by default in the app)
- Only the days when all assets have a price are kept
- Conversion checked by hand on several portfolios, and tested with a stock quoted in CNY

## Project structure
```text
notebooks/
├── 01_data_collection.ipynb       Download, clean and convert the data
├── 02_asset_analysis.ipynb        Returns, volatility and drawdown by asset
├── 03_correlation_analysis.ipynb  Correlations: daily, weekly, rolling and during market stress
└── 04_portfolio_construction.ipynb  Portfolio weights, diversification gain and equal-weighted comparison
src/
├── data.py                        Data collection and preparation, as functions (notebook 01)
├── analysis.py                    Descriptive statistics by asset, as functions (notebook 02)
├── correlation.py                 Correlations between assets, as functions (notebook 03)
├── portfolio.py                   Portfolio vs equal weights, as functions (notebook 04)
└── report.py                      Packages the results as JSON for the web app
api/
└── index.py                       Web API (FastAPI, served by Vercel)
public/                            Web page (HTML, CSS, JavaScript)
requirements.txt                   Python dependencies of the notebooks
```

## Getting started
```bash
git clone https://github.com/elouennael19-dev/portfolio-diversification.git
cd portfolio-diversification
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Then run the notebooks in order. Notebook 01 downloads the data and creates
`Data/Processed/dataset_clean.csv`, which the following notebooks use.

## Web interface
**Try it online: [portfolio-diversification-pi.vercel.app](https://portfolio-diversification-pi.vercel.app)**

The web app (hosted on Vercel: a small FastAPI API in `api/` and a static page in `public/`) runs parts 1 to 4 with your own parameters, on three screens:
0. **Project**: a timeline of the project steps and the approach behind each notebook.
1. **Portfolio**: search assets by name (or pick popular ones), enter how much you hold of each one, choose the currency and the period.
2. **Report**: key figures, return vs risk, growth of 100, drawdowns, correlations (matrix, rolling, market stress), your portfolio against an equal-weighted one, and the full table — the same indicators as notebooks 01 to 04.

The parameters are stored in the page URL, so a link reopens the same report. It contains the weights in %, never the amounts.

The calculations are the ones of `src/`, shared with the notebooks; `src/report.py` only packages them as JSON for the page.

## Roadmap
- [x] Data collection and preparation
- [x] Individual asset analysis
- [x] Correlations between assets
- [x] Portfolio construction
- [ ] Markowitz optimisation
- [ ] Conclusion and user interface

### Ideas for improvement
Out of scope for now, but natural next steps:
- Risk analysis: VaR, CVaR / Expected Shortfall, contribution of each asset to portfolio risk
- Robustness: in-sample / out-of-sample split to test the optimised portfolios on unseen data

## Disclaimer
This project is for educational purposes only and is not investment advice.
