"""Database setup for Classicmodels dashboard.

Provides SQLAlchemy engine, session factory and declarative base.

By default this will use a local SQLite file named `classicmodels.db` so the
project runs out-of-the-box. To connect to a running Classicmodels MySQL
instance, set the environment variable `DATABASE_URL`, for example:

    mysql+pymysql://user:pass@localhost/classicmodels
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///classicmodels.db")
"""
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
import os

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///classicmodels.db")

# Create engine with simple args; for production you'd tune pooling/encoding
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    """Yield a SQLAlchemy session; intended for FastAPI dependency injection."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
