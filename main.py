"""FastAPI app that exposes REST endpoints and serves a small frontend.

Endpoints (examples):
 - GET /api/customers?search=foo
 - GET /api/products?search=widget
 - GET /api/stats/sales?group_by=customer,month&start_date=2020-01-01&end_date=2021-12-31

"""
from fastapi import FastAPI, Depends, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from sqlalchemy import func
from database import engine, Base, get_db
import models
from typing import List, Optional
from datetime import datetime


app = FastAPI(title="Classicmodels Dashboard API")

# Ensure tables exist when using SQLite demo; when connecting to an existing DB, don't overwrite
Base.metadata.create_all(bind=engine)

# Serve static frontend
app.mount("/static", StaticFiles(directory="static"), name="static")


@app.get("/", response_class=FileResponse)
def index():
    return FileResponse("static/index.html")


@app.get("/api/customers")
def list_customers(
    search: Optional[str] = None,
    city: Optional[str] = None,
    country: Optional[str] = None,
    limit: int = 50,
    db: Session = Depends(get_db),
):
    q = db.query(models.Customer)
    if search:
        q = q.filter(models.Customer.customerName.ilike(f"%{search}%"))
    if city:
        q = q.filter(models.Customer.city.ilike(f"%{city}%"))
    if country:
        q = q.filter(models.Customer.country.ilike(f"%{country}%"))
    return q.order_by(models.Customer.customerName).limit(limit).all()


@app.get("/api/customers/stats")
def customers_stats(
    search: Optional[str] = None,
    city: Optional[str] = None,
    country: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Return simple aggregates for customers (count, total creditLimit).
    Accepts optional filters (search, city, country) and applies them to the aggregation.
    """
    q = db.query(models.Customer)
    if search:
        q = q.filter(models.Customer.customerName.ilike(f"%{search}%"))
    if city:
        q = q.filter(models.Customer.city.ilike(f"%{city}%"))
    if country:
        q = q.filter(models.Customer.country.ilike(f"%{country}%"))

    cnt = q.with_entities(func.count(models.Customer.customerNumber)).scalar() or 0
    total_credit = q.with_entities(func.sum(models.Customer.creditLimit)).scalar() or 0
    try:
        total_credit = float(total_credit)
    except Exception:
        total_credit = None
    return {"count": int(cnt), "total_credit_limit": total_credit}


@app.get("/api/products")
def list_products(
    search: Optional[str] = None,
    line: Optional[str] = None,
    limit: int = 50,
    db: Session = Depends(get_db),
):
    q = db.query(models.Product)
    if search:
        q = q.filter(models.Product.productName.ilike(f"%{search}%"))
    if line:
        q = q.filter(models.Product.productLine.ilike(f"%{line}%"))
    return q.order_by(models.Product.productName).limit(limit).all()


@app.get("/api/products/stats")
def products_stats(
    search: Optional[str] = None,
    line: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Return simple aggregates for products (count, total inventory value = buyPrice * quantityInStock).
    Accepts optional filters (search, line) and applies them to the aggregation.
    """
    q = db.query(models.Product)
    if search:
        q = q.filter(models.Product.productName.ilike(f"%{search}%"))
    if line:
        q = q.filter(models.Product.productLine.ilike(f"%{line}%"))

    cnt = q.with_entities(func.count(models.Product.productCode)).scalar() or 0
    inv_value = q.with_entities(func.sum(models.Product.buyPrice * models.Product.quantityInStock)).scalar() or 0
    try:
        inv_value = float(inv_value)
    except Exception:
        inv_value = None
    return {"count": int(cnt), "total_inventory_value": inv_value}


@app.get("/api/stats/sales")
def sales_stats(
    group_by: Optional[str] = "month",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    customer: Optional[int] = None,
    product: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Return aggregated sales (priceEach * quantityOrdered) grouped by requested dimensions.

    group_by is a comma-separated list of dimensions: customer, product, month, year
    """
    groups = [g.strip().lower() for g in group_by.split(",")] if group_by else ["month"]

    # Build base query
    q = db.query()
    # Join required tables
    q = q.select_from(models.OrderDetail).join(models.Order).join(models.Customer).join(models.Product)

    aggregates = []
    labels = []

    # Use dialect-aware date formatting so grouping works across SQLite/MySQL/Postgres
    dialect = engine.dialect.name if hasattr(engine, "dialect") else "sqlite"

    for g in groups:
        if g == "customer":
            aggregates.append(models.Customer.customerName.label("customer"))
            labels.append("customer")
        elif g == "product":
            aggregates.append(models.Product.productName.label("product"))
            labels.append("product")
        elif g == "year":
            if dialect == "sqlite":
                aggregates.append(func.strftime("%Y", models.Order.orderDate).label("year"))
            elif dialect in ("mysql", "mariadb"):
                aggregates.append(func.date_format(models.Order.orderDate, "%Y").label("year"))
            elif dialect == "postgresql":
                aggregates.append(func.to_char(models.Order.orderDate, "YYYY").label("year"))
            else:
                aggregates.append(func.extract("year", models.Order.orderDate).label("year"))
            labels.append("year")
        elif g == "month":
            if dialect == "sqlite":
                aggregates.append(func.strftime("%Y-%m", models.Order.orderDate).label("month"))
            elif dialect in ("mysql", "mariadb"):
                aggregates.append(func.date_format(models.Order.orderDate, "%Y-%m").label("month"))
            elif dialect == "postgresql":
                aggregates.append(func.to_char(models.Order.orderDate, "YYYY-MM").label("month"))
            else:
                # fallback: concat year and month
                aggregates.append(func.concat(func.extract("year", models.Order.orderDate), "-", func.extract("month", models.Order.orderDate)).label("month"))
            labels.append("month")
        else:
            raise HTTPException(status_code=400, detail=f"Unsupported group: {g}")

    total_sales = func.sum(models.OrderDetail.quantityOrdered * models.OrderDetail.priceEach).label("total_sales")
    q = q.with_entities(*aggregates, total_sales)

    # Filters
    if start_date:
        sd = datetime.fromisoformat(start_date)
        q = q.filter(models.Order.orderDate >= sd)
    if end_date:
        ed = datetime.fromisoformat(end_date)
        q = q.filter(models.Order.orderDate <= ed)
    if customer:
        q = q.filter(models.Customer.customerNumber == customer)
    if product:
        q = q.filter(models.Product.productCode == product)

    # Group by the requested expressions
    q = q.group_by(*aggregates).order_by(*aggregates)

    rows = q.all()

    # Build list of dicts
    results = []
    for row in rows:
        d = {labels[i]: row[i] for i in range(len(labels))}
        d["total_sales"] = float(row[-1]) if row[-1] is not None else 0.0
        results.append(d)

    return {"group_by": labels, "data": results}
