# backend/auth_utils.py
import json
import requests
from google_auth_oauthlib.flow import Flow
from google.oauth2.credentials import Credentials
from google.cloud import storage
from config import CLIENT_SECRET_FILE, OAUTH_REDIRECT_URI, SERVICE_ACCOUNT_FILE, GCS_BUCKET_NAME

SCOPES = [
    "https://www.googleapis.com/auth/adwords",
    "https://www.googleapis.com/auth/cloud-platform",
    "https://www.googleapis.com/auth/devstorage.read_write",
    "https://www.googleapis.com/auth/devstorage.read_only",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/userinfo.profile",
    "openid",
]

REFRESH_TOKEN_PREFIX = "refresh_token_"

def get_flow(state=None):
    return Flow.from_client_secrets_file(
        CLIENT_SECRET_FILE,
        scopes=SCOPES,
        redirect_uri=OAUTH_REDIRECT_URI,
        state=state
    )

def build_auth_url():
    flow = get_flow()
    auth_url, state = flow.authorization_url(
        access_type="offline",
        include_granted_scopes="true",
        prompt="consent"
    )
    return auth_url

def exchange_code_for_creds(code):
    flow = get_flow()
    flow.fetch_token(code=code)
    return flow.credentials

def get_user_email_from_creds(creds: Credentials) -> str:
    headers = {"Authorization": f"Bearer {creds.token}"}
    r = requests.get("https://www.googleapis.com/oauth2/v3/userinfo", headers=headers)
    r.raise_for_status()
    return r.json().get("email")

def save_refresh_token_to_gcs(email: str, refresh_token: str):
    client = storage.Client.from_service_account_json(SERVICE_ACCOUNT_FILE)
    bucket = client.bucket(GCS_BUCKET_NAME)
    blob = bucket.blob(f"{REFRESH_TOKEN_PREFIX}{email}.json")
    blob.upload_from_string(json.dumps({"refresh_token": refresh_token}), content_type="application/json")
