# File Upload + Preview Only (CSV/XLS/XLSX)
# ----------------------------------------------------------------------

import json
import logging
from pathlib import Path
from datetime import datetime
import io
import pandas as pd
import requests

# Gemini Vertex AI imports
from vertexai import init as vertexai_init
from vertexai.preview import generative_models as gemini

from flask import Flask, request, session, jsonify, redirect
from flask_cors import CORS

# Load config values
from backend.config import (
    CLIENT_SECRET_FILE,
    REDIRECT_URI,
    FRONTEND_ORIGIN,
    SECRET_KEY,
    FLASK_RUN_HOST,
    FLASK_RUN_PORT,
    FLASK_DEBUG,
    SESSION_COOKIE_SAMESITE,
    SESSION_COOKIE_SECURE,
    SESSION_COOKIE_HTTPONLY,
    PROJECT_ID,
    LOCATION,
)

# ----------------------------------------------------------------------
# Flask app MUST be defined before any @app.route is used
# ----------------------------------------------------------------------
app = Flask(__name__, static_folder=None)
app.secret_key = SECRET_KEY or "dev-secret-key"

app.config.update({
    "SESSION_COOKIE_SAMESITE": SESSION_COOKIE_SAMESITE,
    "SESSION_COOKIE_SECURE": SESSION_COOKIE_SECURE,
    "SESSION_COOKIE_HTTPONLY": SESSION_COOKIE_HTTPONLY,
})

CORS(app, supports_credentials=True, origins=[FRONTEND_ORIGIN])

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("backend")

# ----------------------------------------------------------------------
# Gemini Vertex AI initialization (only once)
# ----------------------------------------------------------------------
vertexai_initialized = False
def ensure_vertexai():
    global vertexai_initialized
    if not vertexai_initialized:
        vertexai_init(project=PROJECT_ID, location=LOCATION or "us-central1")
        vertexai_initialized = True

def get_gemini_response(prompt):
    ensure_vertexai()
    model = gemini.GenerativeModel("gemini-2.5-pro")
    response = model.generate_content(prompt)
    return getattr(response, "text", "No response")
# ----------------------------------------------------------------------
# Gemini Vertex AI chat endpoint
# ----------------------------------------------------------------------
@app.route("/api/gemini/chat", methods=["POST"])
def gemini_vertexai_chat():
    data = request.get_json() or {}
    prompt = data.get("prompt", "")
    if not prompt:
        return jsonify({"error": "Missing prompt"}), 400
    try:
        answer = get_gemini_response(prompt)
        return jsonify({"text": answer})
    except Exception as e:
        logger.error("Gemini Vertex AI error: %s", e, exc_info=True)
        return jsonify({"error": str(e)}), 500

# ----------------------------------------------------------------------
# After app creation, now import helpers
# ----------------------------------------------------------------------
from backend.ads_utils import (
    build_ads_client,
    list_accounts,
    fetch_report as fetch_report_util,
    list_child_accounts,
)
from backend.gcs_utils import list_buckets, list_files, fetch_file_as_dataframe

# ----------------------------------------------------------------------
# Load Google OAuth client secrets
# ----------------------------------------------------------------------
def load_client_secrets():
    cs_path = Path(CLIENT_SECRET_FILE)
    if not cs_path.is_absolute():
        cs_path = (Path(__file__).resolve().parent / cs_path).resolve()

    logger.info("Client secret path => %s", cs_path)

    if not cs_path.exists():
        logger.error("client_secret.json missing! Expected at %s", cs_path)
        return None

    try:
        with open(cs_path, "r", encoding="utf-8") as f:
            data = json.load(f)
            if "web" not in data and "installed" not in data:
                logger.error("Invalid client_secret.json structure. Expecting 'web' or 'installed'")
                return None
            return data
    except Exception as e:
        logger.exception("Failed loading client_secret.json: %s", e)
        return None


# ----------------------------------------------------------------------
# Health & diagnostics
@app.route("/api/upload/preview", methods=["POST"])
def upload_preview():
    try:
        file_list = request.files.getlist("file")
        if not file_list:
            return jsonify({"error": "no_file"}), 400

        file_obj = file_list[0]
        if not file_obj.filename:
            return jsonify({"error": "empty_file"}), 400

        filename = file_obj.filename.lower()
        buf = io.BytesIO(file_obj.read())

        if filename.endswith(".csv"):
            df = pd.read_csv(buf)
        elif filename.endswith(".xls"):
            df = pd.read_excel(buf, engine="xlrd")
        elif filename.endswith(".xlsx"):
            df = pd.read_excel(buf, engine="openpyxl")
        else:
            return jsonify({"error": "unsupported_extension"}), 400

        preview_text = df.head(100).to_string(index=False)

        return jsonify({
            "filename": file_obj.filename,
            "preview_text": preview_text
        })
    except Exception as e:
        logger.error("Upload preview failed: %s", e, exc_info=True)
        return jsonify({"error": "server_error", "details": str(e)}), 500
# ----------------------------------------------------------------------
@app.route("/healthz")
def healthz():
    return jsonify({"status": "ok", "time": datetime.utcnow().isoformat()})


@app.route("/debug/session")
def debug_session():
    if not FLASK_DEBUG:
        return jsonify({"error": "disabled"}), 403
    return jsonify(dict(session))


@app.route("/debug/echo_cookies")
def debug_echo_cookies():
    return jsonify({
        "raw_cookie_header": request.headers.get("Cookie"),
        "cookies": dict(request.cookies),
    })


# ----------------------------------------------------------------------
# Auth status
# ----------------------------------------------------------------------
@app.route("/api/auth/status")
def auth_status():
    return jsonify({
        "signed_in": "google_user" in session,
        "user": session.get("google_user")
    })


# ----------------------------------------------------------------------
# Start Google OAuth
# ----------------------------------------------------------------------
@app.route("/api/auth/google")
def google_oauth():
    secrets = load_client_secrets()
    if not secrets:
        return jsonify({"error": "missing_client_secret"}), 500

    web = secrets.get("web") or secrets.get("installed")
    client_id = web.get("client_id")
    redirect_uri = REDIRECT_URI or "http://localhost:5000/oauth2callback"

    scope = "openid email profile https://www.googleapis.com/auth/adwords"

    auth_url = (
        "https://accounts.google.com/o/oauth2/v2/auth"
        f"?response_type=code"
        f"&client_id={client_id}"
        f"&redirect_uri={redirect_uri}"
        f"&scope={requests.utils.quote(scope)}"
        f"&access_type=offline"
        f"&prompt=consent"
    )

    logger.info("Redirecting user to OAuth: %s", auth_url)
    return redirect(auth_url)


# ----------------------------------------------------------------------
# OAuth callback
# ----------------------------------------------------------------------
def handle_oauth_callback():
    code = request.args.get("code")
    if not code:
        return jsonify({"error": "no_code"}), 400

    secrets = load_client_secrets()
    if not secrets:
        return jsonify({"error": "missing_client_secret"}), 500

    web = secrets.get("web") or secrets.get("installed")
    token_uri = web.get("token_uri") or "https://oauth2.googleapis.com/token"
    client_id = web.get("client_id")
    client_secret = web.get("client_secret")
    redirect_uri = REDIRECT_URI or "http://localhost:5000/oauth2callback"

    token_req = {
        "code": code,
        "client_id": client_id,
        "client_secret": client_secret,
        "redirect_uri": redirect_uri,
        "grant_type": "authorization_code",
    }

    try:
        resp = requests.post(token_uri, data=token_req, timeout=20)
        resp.raise_for_status()
        token_data = resp.json()
    except Exception as e:
        logger.exception("Token exchange failed: %s", e)
        return jsonify({"error": "token_failed", "details": str(e)}), 500

    try:
        access_token = token_data["access_token"]
        ui = requests.get(
            "https://openidconnect.googleapis.com/v1/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=15
        ).json()
    except Exception:
        return jsonify({"error": "userinfo_failed"}), 500

    session["google_user"] = {
        "email": ui.get("email"),
        "name": ui.get("name"),
        "picture": ui.get("picture"),
        "login_time": datetime.utcnow().isoformat()
    }
    session["credentials"] = token_data

    return """
    <script>
        window.opener.postMessage({type: 'oauth_success'}, '*');
        window.close();
    </script>
    """


@app.route("/oauth2callback")
def oauth2callback():
    return handle_oauth_callback()


# ----------------------------------------------------------------------
# Logout
# ----------------------------------------------------------------------
@app.route("/api/auth/signout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"message": "signed_out"})


# ----------------------------------------------------------------------
# Google Ads: Accounts
# ----------------------------------------------------------------------
@app.route("/api/googleads/accounts")
def accounts():
    if "google_user" not in session:
        return jsonify({"error": "not_signed_in"}), 401

    creds = session.get("credentials")
    secrets = load_client_secrets()
    if not secrets or not creds:
        return jsonify({"error": "missing_secrets_or_creds"}), 500

    web = secrets.get("web") or secrets.get("installed")
    ads_creds = {
        "client_id": web.get("client_id"),
        "client_secret": web.get("client_secret"),
        "refresh_token": creds.get("refresh_token"),
        "token_uri": web.get("token_uri"),
    }

    try:
        ads_client = build_ads_client(ads_creds)
        accs = list_accounts(ads_client)
        return jsonify(accs)
    except Exception as e:
        logger.exception("Google Ads account fetch error: %s", e)
        return jsonify({"error": "ads_api_error", "details": str(e)}), 500


# ----------------------------------------------------------------------
# File Upload + Summary (CSV/XLS/XLSX)
# ----------------------------------------------------------------------
@app.route("/api/upload/summary", methods=["POST"])
def upload_summary():
    try:
        file_list = request.files.getlist("file")
        if not file_list:
            return jsonify({"error": "no_file"}), 400

        file_obj = file_list[0]
        if not file_obj.filename:
            return jsonify({"error": "empty_file"}), 400

        filename = file_obj.filename.lower()
        buf = io.BytesIO(file_obj.read())

        if filename.endswith(".csv"):
            df = pd.read_csv(buf)
        elif filename.endswith(".xls"):
            df = pd.read_excel(buf, engine="xlrd")
        elif filename.endswith(".xlsx"):
            df = pd.read_excel(buf, engine="openpyxl")
        else:
            return jsonify({"error": "unsupported_extension"}), 400

        preview_text = df.head(100).to_string(index=False)
        summary_text = f"Rows: {df.shape[0]}, Columns: {df.shape[1]}"

        # Gemini summary via Vertex AI
        prompt = f"Summarize the following data:\n\n{preview_text}\n\nRows: {df.shape[0]}, Columns: {df.shape[1]}"
        try:
            gemini_summary = get_gemini_response(prompt)
        except Exception as ge:
            gemini_summary = f"Gemini error: {str(ge)}"

        return jsonify({
            "filename": file_obj.filename,
            "preview_text": preview_text,
            "summary": summary_text,
            "gemini_summary": gemini_summary,
        })
    except Exception as e:
        logger.error("Upload summary failed: %s", e, exc_info=True)
        return jsonify({"error": "server_error", "details": str(e)}), 500


# ----------------------------------------------------------------------
# Google Ads: Child accounts
# ----------------------------------------------------------------------
@app.route("/api/googleads/child_accounts")
def child_accounts():
    if "google_user" not in session:
        return jsonify({"error": "not_signed_in"}), 401

    mcc_id = request.args.get("mcc_id")
    if not mcc_id:
        return jsonify({"error": "missing_mcc_id"}), 400

    creds = session.get("credentials")
    secrets = load_client_secrets()
    if not secrets or not creds:
        return jsonify({"error": "missing_secrets_or_creds"}), 500

    web = secrets.get("web") or secrets.get("installed")
    ads_creds = {
        "client_id": web.get("client_id"),
        "client_secret": web.get("client_secret"),
        "refresh_token": creds.get("refresh_token"),
        "token_uri": web.get("token_uri"),
    }

    try:
        ads_client = build_ads_client(ads_creds, login_customer_id=mcc_id)
        children = list_child_accounts(ads_client, mcc_id)
        return jsonify({"child_accounts": children})
    except Exception as e:
        logger.error("child_accounts error: %s", e, exc_info=True)
        return jsonify({"error": "ads_api_error"}), 500


# ----------------------------------------------------------------------
# Google Ads: Fetch report
# ----------------------------------------------------------------------
@app.route("/api/googleads/fetch_report", methods=["POST"])
def fetch_report():
    if "google_user" not in session:
        return jsonify({"error": "not_signed_in"}), 401

    req = request.get_json() or {}
    customer_ids = req.get("customer_ids")
    if not customer_ids:
        cid = req.get("customer_id")
        customer_ids = [cid] if cid else []

    report_type = req.get("report_type", "campaign")
    start_date = req.get("start_date")
    end_date = req.get("end_date")
    mcc_id = req.get("mcc_id")

    if not customer_ids:
        return jsonify({"error": "missing_customer_ids"}), 400
    if not start_date or not end_date:
        return jsonify({"error": "missing_date_range"}), 400

    creds = session.get("credentials")
    secrets = load_client_secrets()
    if not secrets or not creds:
        return jsonify({"error": "missing_secrets_or_creds"}), 500

    web = secrets.get("web") or secrets.get("installed")
    ads_creds = {
        "client_id": web.get("client_id"),
        "client_secret": web.get("client_secret"),
        "refresh_token": creds.get("refresh_token"),
        "token_uri": web.get("token_uri"),
    }

    try:
        if mcc_id:
            ads_client = build_ads_client(ads_creds, login_customer_id=mcc_id)
        else:
            ads_client = build_ads_client(ads_creds)

        all_results = []
        for cid in customer_ids:
            try:
                rows = fetch_report_util(ads_client, cid, report_type, start_date, end_date)
                for r in rows:
                    r["customer_id"] = cid
                all_results.extend(rows)
            except Exception as e:
                all_results.append({
                    "customer_id": cid,
                    "error": "fetch_failed",
                    "details": str(e)
                })

        return jsonify({"results": all_results})

    except Exception as e:
        return jsonify({"error": "ads_api_error", "details": str(e)}), 500


# ----------------------------------------------------------------------
# Gemini: Summaries for Ads data
# ----------------------------------------------------------------------
@app.route("/api/googleads/ads_summary", methods=["POST"])
def ads_summary():
    from backend.persona_utils import get_persona_prompt

    data = request.get_json() or {}
    ads_data = data.get("ads_data")
    persona = data.get("persona", "General")

    if not ads_data:
        return jsonify({"error": "missing_ads_data"}), 400

    persona_instruction = get_persona_prompt(persona, "Summarize the following Google Ads data. Provide an overall summary, trends, and key insights for the entire selected date range, not just a single day. Highlight any changes, patterns, or anomalies across the range.")
    trimmed = ads_data if isinstance(ads_data, dict) else ads_data[:150]
    prompt = f"{persona_instruction}\n{json.dumps(trimmed)[:8000]}"
    try:
        summary = get_gemini_response(prompt)
        return jsonify({"summary": summary or "No summary generated."})
    except Exception as e:
        return jsonify({"error": "gemini_api_error", "details": str(e)}), 500


# ----------------------------------------------------------------------
# Google Cloud Storage: Buckets
# ----------------------------------------------------------------------
@app.route("/api/gcs/buckets")
def gcs_buckets():
    try:
        buckets = list_buckets()
        # Always wrap in { "buckets": [...] } for frontend
        return jsonify({"buckets": buckets})
    except Exception as e:
        logger.error("GCS bucket list error: %s", e, exc_info=True)
        return jsonify({"error": "gcs_error", "details": str(e)}), 500

# Google Cloud Storage: List files
# ----------------------------------------------------------------------
@app.route("/api/gcs/files")
def gcs_files():
    bucket = request.args.get("bucket")
    if not bucket:
        return jsonify({"error": "missing_bucket"}), 400
    try:
        files = list_files(bucket)
        return jsonify({"files": files})
    except Exception as e:
        return jsonify({"error": "gcs_error", "details": str(e)}), 500


# ----------------------------------------------------------------------
# Google Cloud Storage: Fetch file + Gemini summary
# ----------------------------------------------------------------------
@app.route("/api/gcs/fetch_and_summary", methods=["POST"])
def gcs_fetch_and_summary():
    data = request.get_json() or {}
    bucket = data.get("bucket")
    filename = data.get("filename")

    if not bucket or not filename:
        return jsonify({"error": "missing_bucket_or_filename"}), 400

    try:
        df = fetch_file_as_dataframe(bucket, filename)
        preview_text = df.head(100).to_string(index=False)
        summary_text = f"Rows: {df.shape[0]}, Columns: {df.shape[1]}"

        prompt = (
            f"Summarize the following data for insights.\n\n"
            f"{preview_text}\n\nRows: {df.shape[0]}, Columns: {df.shape[1]}"
        )
        try:
            gemini_summary = get_gemini_response(prompt)
        except Exception as ge:
            gemini_summary = f"Gemini error: {str(ge)}"

        return jsonify({
            "filename": filename,
            "preview_text": preview_text,
            "summary": summary_text,
            "gemini_summary": gemini_summary,
        })

    except Exception as e:
        return jsonify({"error": "server_error", "details": str(e)}), 500



# ----------------------------------------------------------------------
# Gemini Chat endpoint for frontend chat box
# ----------------------------------------------------------------------
@app.route("/api/vertex/chat", methods=["POST"])
def gemini_chat():
    data = request.get_json() or {}
    messages = data.get("messages", [])
    if not messages or not isinstance(messages, list):
        return jsonify({"error": "missing_messages"}), 400

    # Compose prompt from messages
    prompt = ""
    for m in messages:
        role = m.get("role", "user")
        content = m.get("content", "")
        if role == "system":
            prompt += f"[System]\n{content}\n"
        elif role == "user":
            prompt += f"[User]\n{content}\n"
        elif role == "assistant":
            prompt += f"[Assistant]\n{content}\n"
    try:
        text = get_gemini_response(prompt)
        return jsonify({"text": text or "No response generated."})
    except Exception as e:
        return jsonify({"error": "gemini_api_error", "details": str(e)}), 500

# ----------------------------------------------------------------------
# 404 handler
# ----------------------------------------------------------------------
@app.errorhandler(404)
def notfound(e):
    return jsonify({"error": "not_found"}), 404


# ----------------------------------------------------------------------
# Entry Point
# ----------------------------------------------------------------------
if __name__ == "__main__":
    load_client_secrets()
    logger.info("Starting backend on http://%s:%s", FLASK_RUN_HOST, FLASK_RUN_PORT)
    app.run(host=FLASK_RUN_HOST, port=int(FLASK_RUN_PORT), debug=FLASK_DEBUG)
