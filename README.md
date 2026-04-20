# Classicmodels Dashboard

Simple FastAPI + SQLAlchemy dashboard for the Classicmodels sample database.

Features:

- REST endpoints for customers, products
- Aggregation (pivot-style) sales endpoint
- Minimal frontend with Chart.js to visualize aggregated sales

Quick start (Windows PowerShell):

1. Create and activate a virtualenv (optional):

   python -m venv .venv; .\.venv\Scripts\Activate.ps1

2. Install dependencies:

   pip install -r requirements.txt

3. Run the app:

   uvicorn main:app --reload

By default the app uses SQLite file `classicmodels.db`. To use an existing Classicmodels
MySQL database, set the DATABASE_URL environment variable, for example:

$env:DATABASE_URL = 'mysql+pymysql://user:pass@localhost/classicmodels'

Then restart the server.

Notes:

- This is a small demo. For production use configure connection pooling, CORS, auth, and
  don't call create_all against a production DB unless you know what you're doing.
