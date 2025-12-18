# backend/config.py
"""
Central config used by backend/app.py, ads_utils.py, etc.

Reads values from backend/.env using python-dotenv.
Any relative paths are resolved relative to this file's folder (backend/).
"""

from pathlib import Path
import os
from dotenv import load_dotenv

# ------------------------------------------------------------------------------
# Base folder and .env
# ------------------------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"

# Load backend/.env if present
if ENV_PATH.exists():
    load_dotenv(ENV_PATH)

# ------------------------------------------------------------------------------
# Helpers
# ------------------------------------------------------------------------------
def to_bool(val: str | bool | None, default: bool = False) -> bool:
    if val is None:
        return default
    if isinstance(val, bool):
        return val
    return str(val).strip().lower() in ("1", "true", "yes", "on")

def resolve_path(p: str) -> str:
    """
    Return absolute path for p. If p is relative, resolve relative to backend/.
    """
    if not p:
        return ""
    pt = Path(p)
    if not pt.is_absolute():
        pt = (BASE_DIR / pt).resolve()
    return str(pt)

# ------------------------------------------------------------------------------
# Google Ads / OAuth
# ------------------------------------------------------------------------------
# Developer token (required for Google Ads API)
DEVELOPER_TOKEN = os.getenv("GOOGLE_ADS_DEV_TOKEN", "").strip()

# OAuth client secret JSON file (path can be relative to backend/)
CLIENT_SECRET_FILE = resolve_path(os.getenv("CLIENT_SECRET_FILE", "client_secret.json").strip())

# Optional: service account file (if used for other GCP calls)
SERVICE_ACCOUNT_FILE = resolve_path(os.getenv("SERVICE_ACCOUNT_FILE", "service_account.json").strip())

# OAuth redirect URI (must match allowed URIs in Google Cloud Console)
REDIRECT_URI = os.getenv("OAUTH_REDIRECT_URI", "").strip() or "http://localhost:5000/oauth2callback"

# Frontend origin for CORS (explicit origin, e.g., http://localhost:5173)
# Fallback to FRONTEND_DIST (not ideal), else default localhost:5173
FRONTEND_DIST = os.getenv("FRONTEND_DIST", "").strip()
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", FRONTEND_DIST or "http://localhost:5173").strip()

# ------------------------------------------------------------------------------
# Flask runtime settings
# ------------------------------------------------------------------------------
SECRET_KEY = os.getenv("FLASK_SECRET_KEY", os.getenv("SECRET_KEY", "dev-secret-key"))

FLASK_RUN_HOST = os.getenv("FLASK_RUN_HOST", "localhost")
FLASK_RUN_PORT = os.getenv("FLASK_RUN_PORT", "5000")

# Debug flag
FLASK_DEBUG = to_bool(os.getenv("FLASK_DEBUG", "True"), default=True)

# Session cookie settings
# Note: For local dev, Samesite=Lax helps with popup OAuth flows; for production prefer Secure=True with HTTPS.
SESSION_COOKIE_SAMESITE = os.getenv("SESSION_COOKIE_SAMESITE", "Lax")
SESSION_COOKIE_SECURE = to_bool(os.getenv("SESSION_COOKIE_SECURE", "False"))
SESSION_COOKIE_HTTPONLY = to_bool(os.getenv("SESSION_COOKIE_HTTPONLY", "True"))

# ------------------------------------------------------------------------------
# Google Cloud (optional)
# ------------------------------------------------------------------------------
GCS_BUCKET_NAME = os.getenv("GCS_BUCKET_NAME", "").strip()
PROJECT_ID = os.getenv("GCP_PROJECT_ID", "").strip()
LOCATION = os.getenv("LOCATION", "").strip()

# ------------------------------------------------------------------------------
# Export convenience
# ------------------------------------------------------------------------------
__all__ = [
    "BASE_DIR",
    "DEVELOPER_TOKEN",
    "CLIENT_SECRET_FILE",
    "SERVICE_ACCOUNT_FILE",
    "REDIRECT_URI",
    "FRONTEND_DIST",
    "FRONTEND_ORIGIN",
    "SECRET_KEY",
    "FLASK_RUN_HOST",
    "FLASK_RUN_PORT",
    "FLASK_DEBUG",
    "SESSION_COOKIE_SAMESITE",
    "SESSION_COOKIE_SECURE",
    "SESSION_COOKIE_HTTPONLY",
    "GCS_BUCKET_NAME",
    "PROJECT_ID",
    "LOCATION",
    "resolve_path",
    "to_bool",
]
