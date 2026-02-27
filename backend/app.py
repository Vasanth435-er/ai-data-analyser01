import hashlib
# ----------------------------------------------------------------------
# In-memory cache for summaries and DataFrames (per file hash)
# ----------------------------------------------------------------------
SUMMARY_CACHE = {}

def get_csv_hash(csv_data):
    return hashlib.sha256(csv_data.encode('utf-8')).hexdigest()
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


# --- Gemini summary cleaning ---
import re
def clean_gemini_summary(text):
    if not text:
        return "No summary available."
    # Remove unwanted symbols and repeated lines
    lines = text.splitlines()
    cleaned = []
    seen = set()
    for line in lines:
        # Remove lines with only symbols or boilerplate
        l = line.strip()
        if not l or l.lower() in {"summary:", "in summary:", "here's a summary:", "here is a summary:", "key points:", "conclusion:", "insights:", "overall:", "in conclusion:"}:
            continue
        # Remove lines with only symbols or emojis
        if re.fullmatch(r"[\W_]+", l):
            continue
        # Remove lines with inappropriate or non-informative symbols
        if re.search(r"[★☆◆■●♦•◦→←↑↓↔✓✔✗❌🚀💡🔥]", l):
            continue
        # Remove duplicate lines
        if l in seen:
            continue
        seen.add(l)
        cleaned.append(l)
    # Remove excessive whitespace and join
    result = "\n".join(cleaned).strip()
    # Remove double newlines
    result = re.sub(r"\n{2,}", "\n", result)
    return result or "No summary available."

def get_gemini_response(prompt):
    ensure_vertexai()
    model = gemini.GenerativeModel("gemini-2.5-pro")
    response = model.generate_content(prompt)
    raw = getattr(response, "text", "No response")
    return clean_gemini_summary(raw)

# Gemini chat with full data context
def get_gemini_chat_response(question, csv_data, row_count, col_count, persona=None):
    from backend.persona_utils import get_persona_prompt
    base_instruction = (
        "Given the following campaign data in CSV format, answer the user's question in a highly professional, concise, and insightful way. "
        "Do NOT just list values. Instead, analyze trends, patterns, and provide actionable insights with clear explanations. "
        "If the question is about summary, trends, or metrics, provide a high-level answer with key numbers and insights. "
        "If the question is about a specific metric, campaign, or period, analyze and answer accordingly. "
        "Use bullet points or short paragraphs for clarity. Avoid unnecessary repetition, generic statements, or filler. "
        "IMPORTANT: Only use exact values present in the data. Do NOT invent, estimate, or hallucinate any numbers. If a value is not present, say 'Data not available'. "
        "Do NOT use any emojis, special symbols, or decorative characters. Only use standard punctuation."
    )
    persona_instruction = get_persona_prompt(persona or "General", base_instruction)
    prompt = (
        f"{persona_instruction}\n\n"
        f"Full data (all {row_count} rows):\n{csv_data}\n\nRows: {row_count}, Columns: {col_count}\n\n"
        f"User question: {question}"
    )
    return get_gemini_response(prompt)
# ----------------------------------------------------------------------
# Gemini Vertex AI chat endpoint
# ----------------------------------------------------------------------
@app.route("/api/gemini/chat", methods=["POST"])
def gemini_vertexai_chat():
    data = request.get_json() or {}
    question = data.get("question", "")
    csv_data = data.get("csv_data", "")
    row_count = data.get("row_count", 0)
    col_count = data.get("col_count", 0)
    if not question or not csv_data:
        return jsonify({"error": "Missing question or data"}), 400
    persona = data.get("persona", "General")
    print("[Gemini Chat] Received row_count:", row_count, "col_count:", col_count)
    print("[Gemini Chat] First 500 chars of CSV data:", csv_data[:500])
    import re
    import pandas as pd
    import io
    # Use hash of csv_data for cache key
    csv_hash = get_csv_hash(csv_data)
    cache = SUMMARY_CACHE.get(csv_hash, {})
    # Detect direct metric questions (e.g., 'what is the total cost?')
    direct_metric_patterns = {
        r"total cost": ("cost", "sum"),
        r"total impressions": ("impressions", "sum"),
        r"total clicks": ("clicks", "sum"),
        r"total conversions?": ("Conversion", "sum"),
        r"total conversion value": ("Conversion Value", "sum"),
        r"average cost": ("cost", "mean"),
        r"average impressions": ("impressions", "mean"),
        r"average clicks": ("clicks", "mean"),
        r"average conversions?": ("Conversion", "mean"),
        r"average conversion value": ("Conversion Value", "mean"),
    }
    matched = False
    for pat, (col, agg) in direct_metric_patterns.items():
        if re.search(pat, question, re.IGNORECASE):
            try:
                # Use cached DataFrame if available
                if 'df' in cache:
                    df = cache['df']
                else:
                    df = pd.read_csv(io.StringIO(csv_data))
                    cache['df'] = df
                    SUMMARY_CACHE[csv_hash] = cache
                if col in df.columns:
                    if agg == "sum":
                        value = float(df[col].sum())
                    else:
                        value = float(df[col].mean())
                    answer = f"Exact {pat.replace('?', '')}: {value:,.2f}"
                    matched = True
                    return jsonify({"text": answer})
                else:
                    answer = f"Column '{col}' not found in data."
                    matched = True
                    return jsonify({"text": answer})
            except Exception as e:
                answer = f"Error calculating {pat.replace('?', '')}: {str(e)}"
                matched = True
                return jsonify({"text": answer})
    if not matched:
        # If the question is a summary-type, return cached summary if available
        if 'gemini_summary' in cache and re.search(r'summary|summarize|overview|insight', question, re.IGNORECASE):
            return jsonify({"text": cache['gemini_summary']})
        # For summary/insight/overview questions, aggregate data first
        if re.search(r'summary|summarize|overview|insight', question, re.IGNORECASE):
            try:
                # Use cached DataFrame if available
                if 'df' in cache:
                    df = cache['df']
                else:
                    df = pd.read_csv(io.StringIO(csv_data))
                    cache['df'] = df
                    SUMMARY_CACHE[csv_hash] = cache
                # Aggregate numeric columns
                numeric_cols = df.select_dtypes(include='number').columns.tolist()
                summary_lines = []
                for col in numeric_cols:
                    total = df[col].sum()
                    avg = df[col].mean()
                    summary_lines.append(f"- {col}: Total = {total:,.2f}, Average = {avg:,.2f}")
                summary_text = "\n".join(summary_lines)
                # Optionally add row/column count
                summary_text = f"Rows: {len(df)}, Columns: {len(df.columns)}\n" + summary_text
                # Send only the summary to Gemini
                answer = get_gemini_chat_response(question, summary_text, len(df), len(df.columns), persona)
                # Cache Gemini summary
                cache['gemini_summary'] = answer
                SUMMARY_CACHE[csv_hash] = cache
                return jsonify({"text": clean_gemini_summary(answer)})
            except Exception as e:
                logger.error("Gemini Vertex AI error: %s", e, exc_info=True)
                return jsonify({"error": str(e)}), 500
        # For other questions, fallback to original logic
        try:
            answer = get_gemini_chat_response(question, csv_data, row_count, col_count, persona)
            return jsonify({"text": clean_gemini_summary(answer)})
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

        # Send preview as CSV for perfect frontend parsing
        preview_text = df.head(100).to_csv(index=False)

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

        preview_text = df.head(100).to_csv(index=False)
        # Calculate exact totals/averages for key metrics
        metrics = {}
        def safe_sum(col):
            try:
                return float(df[col].sum())
            except Exception:
                return None
        def safe_mean(col):
            try:
                return float(df[col].mean())
            except Exception:
                return None
        for col in ["cost", "impressions", "clicks", "Conversion", "Conversion Value"]:
            if col in df.columns:
                metrics[f"total_{col}"] = safe_sum(col)
                metrics[f"avg_{col}"] = safe_mean(col)
        metrics["row_count"] = df.shape[0]
        metrics["col_count"] = df.shape[1]
        summary_text = f"Rows: {df.shape[0]}, Columns: {df.shape[1]}\n" + \
            " | ".join([f"{k}: {v}" for k, v in metrics.items()])

        # Gemini summary via Vertex AI (use full data, but warn if very large)
        csv_data = df.to_csv(index=False)
        prompt = (
            "You are a marketing analytics expert. "
            "Given the following campaign data in CSV format, provide a high-level executive summary and key insights. "
            "Do NOT just list values. Instead, analyze trends, patterns, anomalies, and overall performance. "
            "Summarize the date range, campaign names, and highlight any significant changes, spikes, or drops in metrics. "
            "If possible, mention the best and worst performing periods, and any actionable recommendations. "
            "After the summary and insights, add a short section with the most important summary values (such as total cost, total impressions, total clicks, total conversions, and averages for these metrics). "
            "Use bullet points for insights, but keep the summary concise and focused on what a marketing manager would want to know.\n\n"
            f"Verified Metrics (calculated): {metrics}\n\n"
            f"Full data (all {df.shape[0]} rows):\n{csv_data}\n\nRows: {df.shape[0]}, Columns: {df.shape[1]}"
        )
        try:
            gemini_summary = get_gemini_response(prompt)
        except Exception as ge:
            gemini_summary = f"Gemini error: {str(ge)}"

        return jsonify({
            "filename": file_obj.filename,
            "preview_text": preview_text,
            "summary": summary_text,
            "gemini_summary": gemini_summary,
            "verified_metrics": metrics,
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

    import time
    try:
        route_start = time.time()
        if mcc_id:
            ads_client = build_ads_client(ads_creds, login_customer_id=mcc_id)
        else:
            ads_client = build_ads_client(ads_creds)

        all_results = []
        for cid in customer_ids:
            cid_start = time.time()
            try:
                rows = fetch_report_util(ads_client, cid, report_type, start_date, end_date)
                for r in rows:
                    r["customer_id"] = cid
                all_results.extend(rows)
                print(f"[PROFILE] Customer {cid} fetch time: {time.time() - cid_start:.2f}s")
            except Exception as e:
                all_results.append({
                    "customer_id": cid,
                    "error": "fetch_failed",
                    "details": str(e)
                })

        print(f"[PROFILE] Total fetch_report route time: {time.time() - route_start:.2f}s")
        return jsonify({"results": all_results})

    except Exception as e:
        return jsonify({"error": "ads_api_error", "details": str(e)}), 500


# ----------------------------------------------------------------------
# Gemini: Summaries for Ads data
# ----------------------------------------------------------------------
@app.route("/api/googleads/ads_summary", methods=["POST"])
def ads_summary():
    from backend.persona_utils import get_persona_prompt
    import pandas as pd

    data = request.get_json() or {}
    ads_data = data.get("ads_data")
    persona = data.get("persona", "General")

    if not ads_data:
        return jsonify({"error": "missing_ads_data"}), 400

    # Convert ads_data to DataFrame
    try:
        df = pd.DataFrame(ads_data)
    except Exception as e:
        return jsonify({"error": "invalid_ads_data", "details": str(e)}), 400

    # Calculate verified metrics for the full date range
    metrics = {}
    def safe_sum(col):
        try:
            return float(df[col].sum())
        except Exception:
            return None
    def safe_mean(col):
        try:
            return float(df[col].mean())
        except Exception:
            return None
    for col in ["cost", "impressions", "clicks", "Conversion", "Conversion Value", "all_conversions"]:
        if col in df.columns:
            metrics[f"total_{col}"] = safe_sum(col)
            metrics[f"avg_{col}"] = safe_mean(col)
    metrics["row_count"] = df.shape[0]
    metrics["col_count"] = df.shape[1]

    # Get min/max date for summary
    date_col = None
    for candidate in ["date", "Date", "day"]:
        if candidate in df.columns:
            date_col = candidate
            break
    if date_col:
        try:
            df[date_col] = pd.to_datetime(df[date_col], errors='coerce')
            min_date = str(df[date_col].min().date()) if not pd.isnull(df[date_col].min()) else None
            max_date = str(df[date_col].max().date()) if not pd.isnull(df[date_col].max()) else None
        except Exception:
            min_date = max_date = None
    else:
        min_date = max_date = None

    # Persona prompt
    persona_instruction = get_persona_prompt(
        persona,
        "You are an advanced marketing analytics expert. Summarize the following Google Ads data for the full date range. Your summary MUST be highly advanced, point-wise, and actionable. Use only the verified metrics provided for all numbers."
    )

    # If negative keyword reporting, pre-filter and limit rows for summarization
    NEGATIVE_KEYWORD_COLS = [
        "campaign_id", "campaign_name", "ad_group_id", "ad_group_name", "criterion_id", "keyword_text", "status", "ad_group_criterion.negative"
    ]
    is_negative_keyword = False
    if "ad_group_criterion.negative" in df.columns or ("keyword_text" in df.columns and "ad_group_name" in df.columns and "campaign_name" in df.columns):
        # Heuristic: negative keyword report
        is_negative_keyword = True

    if is_negative_keyword:
        # Only keep relevant columns and limit to 100 rows for summary
        keep_cols = [c for c in NEGATIVE_KEYWORD_COLS if c in df.columns]
        df_summary = df[keep_cols].copy() if keep_cols else df.copy()
        if df_summary.shape[0] > 100:
            df_summary = df_summary.head(100)
        csv_data = df_summary.to_csv(index=False)
        row_info = f"(showing first 100 of {df.shape[0]} rows)"
    else:
        csv_data = df.to_csv(index=False)
        row_info = f"(all {df.shape[0]} rows)"

    prompt = (
        f"{persona_instruction}\n"
        f"Date range: {min_date} to {max_date}\n"
        f"Verified Metrics (calculated): {metrics}\n"
        f"Full data {row_info}:\n{csv_data}\n"
        f"Rows: {df.shape[0]}, Columns: {df.shape[1]}\n"
        "---\n"
        "Format your response in advanced markdown as follows (strictly follow this structure):\n"
        "# Executive Summary\n"
        "- 2-4 bullet points, each one a key insight, with bolded numbers and campaign names where relevant.\n"
        "- No generic intro or repeated text.\n"
        "\n"
        "# Key Performance Metrics (Verified)\n"
        "- Present a markdown table with all key totals and averages (from verified metrics), bolding the most important numbers.\n"
        "\n"
        "# Advanced Trends & Insights\n"
        "- Bullet points only. Each point must be advanced, specific, and actionable.\n"
        "- Highlight best/worst campaigns, spikes/drops, and any anomalies.\n"
        "- Use bold for campaign names, metrics, and important numbers.\n"
        "\n"
        "# Strategic Recommendations\n"
        "- Bullet points only. Each point must be actionable, advanced, and tailored to the data.\n"
        "- No generic advice.\n"
        "\n"
        "Do NOT include any unnecessary explanations, disclaimers, or repeated information.\n"
        "Do NOT invent or estimate numbers; use only the verified metrics.\n"
    )
    try:
        summary = get_gemini_response(prompt)
        return jsonify({
            "summary": summary or "No summary generated.",
            "verified_metrics": metrics,
            "date_range": {"start": min_date, "end": max_date}
        })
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
    full = data.get("full", False)
    date_column = data.get("date_column")
    start_date = data.get("start_date")
    end_date = data.get("end_date")

    if not bucket or not filename:
        return jsonify({"error": "missing_bucket_or_filename"}), 400

    try:
        df = fetch_file_as_dataframe(bucket, filename)

        # Date range filtering if requested
        if date_column and start_date and end_date and date_column in df.columns:
            try:
                df[date_column] = pd.to_datetime(df[date_column], errors='coerce')
                mask = (df[date_column] >= pd.to_datetime(start_date)) & (df[date_column] <= pd.to_datetime(end_date))
                df = df.loc[mask]
            except Exception as e:
                return jsonify({"error": "date_filter_failed", "details": str(e)}), 400

        # Calculate metrics
        metrics = {}
        def safe_sum(col):
            try:
                return float(df[col].sum())
            except Exception:
                return None
        def safe_mean(col):
            try:
                return float(df[col].mean())
            except Exception:
                return None
        for col in ["cost", "impressions", "clicks", "Conversion", "Conversion Value", "all_conversions"]:
            if col in df.columns:
                metrics[f"total_{col}"] = safe_sum(col)
                metrics[f"avg_{col}"] = safe_mean(col)
        metrics["row_count"] = df.shape[0]
        metrics["col_count"] = df.shape[1]

        # Get min/max date for summary
        date_col = date_column if date_column in df.columns else None
        if not date_col:
            for candidate in ["date", "Date", "day"]:
                if candidate in df.columns:
                    date_col = candidate
                    break
        if date_col:
            try:
                df[date_col] = pd.to_datetime(df[date_col], errors='coerce')
                min_date = str(df[date_col].min().date()) if not pd.isnull(df[date_col].min()) else None
                max_date = str(df[date_col].max().date()) if not pd.isnull(df[date_col].max()) else None
            except Exception:
                min_date = max_date = None
        else:
            min_date = max_date = None

        # Always use full data for summary and chat
        preview_text = df.to_csv(index=False)
        columns = list(df.columns)
        rows = df.to_dict(orient="records")

        # Gemini summary (advanced, markdown, metrics, date range)
        gemini_prompt = (
            f"You are an advanced analytics expert. Summarize the following data for the full date range. Your summary MUST be advanced, point-wise, and actionable.\n"
            f"Date range: {min_date} to {max_date}\n"
            f"Verified Metrics (calculated): {metrics}\n"
            f"Columns: {columns}\nRows: {df.shape[0]}\n"
            f"Sample data (first 100 rows):\n{preview_text}\n"
            "---\n"
            "Format your response in advanced markdown as follows (strictly follow this structure):\n"
            "# Executive Summary\n"
            "- 2-4 bullet points, each one a key insight, with bolded numbers and column names where relevant.\n"
            "- No generic intro or repeated text.\n"
            "\n"
            "# Key Performance Metrics (Verified)\n"
            "- Present a markdown table with all key totals and averages (from verified metrics), bolding the most important numbers.\n"
            "\n"
            "# Advanced Trends & Insights\n"
            "- Bullet points only. Each point must be advanced, specific, and actionable.\n"
            "- Highlight best/worst periods, spikes/drops, and any anomalies.\n"
            "- Use bold for column names, metrics, and important numbers.\n"
            "\n"
            "# Strategic Recommendations\n"
            "- Bullet points only. Each point must be actionable, advanced, and tailored to the data.\n"
            "- No generic advice.\n"
            "\n"
            "Do NOT include any unnecessary explanations, disclaimers, or repeated information.\n"
            "Do NOT invent or estimate numbers; use only the verified metrics.\n"
        )
        try:
            gemini_summary = get_gemini_response(gemini_prompt)
        except Exception as ge:
            gemini_summary = f"Gemini error: {str(ge)}"

        return jsonify({
            "filename": filename,
            "columns": columns,
            "rows": rows,
            "summary": f"Rows: {df.shape[0]}, Columns: {df.shape[1]}",
            "gemini_summary": gemini_summary,
            "verified_metrics": metrics,
            "date_range": {"start": min_date, "end": max_date},
            "preview_text": preview_text,
            "date_column": date_col,
            "start_date": min_date,
            "end_date": max_date,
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
