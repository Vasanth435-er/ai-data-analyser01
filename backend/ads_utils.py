# backend/ads_utils.py
from __future__ import annotations
from typing import List, Dict, Any
from datetime import datetime
import logging

try:
    from google.ads.googleads.client import GoogleAdsClient
    from google.ads.googleads.errors import GoogleAdsException
except Exception:
    GoogleAdsClient = None
    GoogleAdsException = Exception

from backend.config import DEVELOPER_TOKEN

logger = logging.getLogger("ads_utils")


def build_ads_client(creds: Dict[str, Any], login_customer_id: str | None = None):
    """
    Build and return a GoogleAdsClient using OAuth credentials (refresh_token + client_id/secret).
    Optionally sets login_customer_id for MCC access to child accounts.
    """
    if not DEVELOPER_TOKEN:
        raise RuntimeError("Missing DEVELOPER_TOKEN in config.py")

    if GoogleAdsClient is None:
        raise RuntimeError("google-ads library not installed (pip install google-ads)")

    client_id = creds.get("client_id")
    client_secret = creds.get("client_secret")
    refresh_token = creds.get("refresh_token")

    if not (client_id and client_secret and refresh_token):
        raise RuntimeError("Missing client_id/client_secret/refresh_token in credentials")

    cfg: Dict[str, Any] = {
        "developer_token": DEVELOPER_TOKEN,
        "client_id": client_id,
        "client_secret": client_secret,
        "refresh_token": refresh_token,
        "use_proto_plus": True,
    }
    if login_customer_id:
        cfg["login_customer_id"] = login_customer_id

    client = GoogleAdsClient.load_from_dict(cfg)  # type: ignore
    logger.info("GoogleAdsClient built. login_customer_id=%s", login_customer_id or "None")
    return client


def list_accounts(ads_client) -> Dict[str, List[Dict[str, Any]]]:
    """
    Return {"accounts": [...], "mccs": [...]} of accessible customers.
    Uses CustomerService to enumerate resource_names; then queries customer attributes.
    """
    accounts: List[Dict[str, Any]] = []
    try:
        customer_service = ads_client.get_service("CustomerService")
        res = customer_service.list_accessible_customers()
        resource_names = getattr(res, "resource_names", []) or []
        logger.info("Accessible customer resource_names: %s", resource_names)
    except Exception as e:
        logger.exception("Error calling list_accessible_customers: %s", e)
        resource_names = []

    for rn in resource_names:
        try:
            customer_id = rn.split("/")[-1]
            ga_service = ads_client.get_service("GoogleAdsService")
            query = """
                SELECT
                  customer.id,
                  customer.descriptive_name,
                  customer.manager
                FROM customer
            """
            response = ga_service.search(customer_id=customer_id, query=query)
            for row in response:
                accounts.append(
                    {
                        "customer_id": str(getattr(row.customer, "id", None)),
                        "descriptive_name": getattr(row.customer, "descriptive_name", None),
                        "manager": bool(getattr(row.customer, "manager", False)),
                    }
                )
        except Exception as e:
            logger.warning("Skipping customer %s due to error: %s", rn, e)
            continue

    mccs = [a for a in accounts if a.get("manager")]
    return {"accounts": accounts, "mccs": mccs}


def list_child_accounts(ads_client, mcc_id: str) -> List[Dict[str, Any]]:
    """
    List all non-manager child accounts under a given MCC.
    """
    ga_service = ads_client.get_service("GoogleAdsService")
    query = """
        SELECT
          customer_client.id,
          customer_client.descriptive_name,
          customer_client.manager,
          customer_client.status
        FROM customer_client
        WHERE customer_client.manager = FALSE
    """
    results: List[Dict[str, Any]] = []
    try:
        response = ga_service.search(customer_id=mcc_id, query=query)
        for row in response:
            results.append({
                "customer_id": str(row.customer_client.id),
                "descriptive_name": row.customer_client.descriptive_name,
                "manager": bool(row.customer_client.manager),
                "status": str(row.customer_client.status),
            })
        logger.info("Found %d child accounts under MCC %s", len(results), mcc_id)
    except Exception as e:
        logger.exception("Error listing child accounts for MCC %s: %s", mcc_id, e)
    return results


def parse_date(date_str: str) -> str:
    if not date_str:
        raise ValueError("Empty date string")
    ds = date_str.replace("/", "-")
    datetime.strptime(ds, "%Y-%m-%d")
    return ds


def build_gaql_query(report_type: str, start_date: str, end_date: str) -> str:
    """
    Build GAQL for the given report_type and date range.
    Supported types: campaign, ad_group, ad, keyword, search_terms, landing_page, negative_keywords
    """
    start = parse_date(start_date)
    end = parse_date(end_date)

    if report_type == "campaign":
        return f"""
            SELECT
              campaign.id,
              campaign.name,
              metrics.impressions,
              metrics.clicks,
              metrics.cost_micros,
              metrics.conversions,
              metrics.all_conversions,
              segments.date
            FROM campaign
            WHERE segments.date BETWEEN '{start}' AND '{end}'
            ORDER BY segments.date
        """

    if report_type == "ad_group":
        return f"""
            SELECT
              ad_group.id,
              ad_group.name,
              campaign.id,
              campaign.name,
              metrics.impressions,
              metrics.clicks,
              metrics.cost_micros,
              metrics.conversions,
              segments.date
            FROM ad_group
            WHERE segments.date BETWEEN '{start}' AND '{end}'
            ORDER BY segments.date
        """

    if report_type == "ad":
        return f"""
            SELECT
              ad_group_ad.ad.id,
              ad_group_ad.ad.name,
              ad_group.id,
              ad_group.name,
              campaign.id,
              campaign.name,
              metrics.impressions,
              metrics.clicks,
              metrics.cost_micros,
              metrics.conversions,
              segments.date
            FROM ad_group_ad
            WHERE segments.date BETWEEN '{start}' AND '{end}'
            ORDER BY segments.date
        """

    if report_type == "keyword":
        return f"""
            SELECT
              ad_group.id,
              ad_group.name,
              campaign.id,
              campaign.name,
              ad_group_criterion.criterion_id,
              ad_group_criterion.keyword.text,
              ad_group_criterion.status,
              ad_group_criterion.negative,
              metrics.impressions,
              metrics.clicks,
              metrics.cost_micros,
              metrics.conversions,
              segments.date
            FROM ad_group_criterion
            WHERE segments.date BETWEEN '{start}' AND '{end}'
              AND ad_group_criterion.type = KEYWORD
            ORDER BY segments.date
        """

    if report_type == "search_terms":
        return f"""
            SELECT
              campaign.id,
              campaign.name,
              ad_group.id,
              ad_group.name,
              search_term_view.search_term,
              search_term_view.status,
              metrics.impressions,
              metrics.clicks,
              metrics.cost_micros,
              metrics.conversions,
              segments.date
            FROM search_term_view
            WHERE segments.date BETWEEN '{start}' AND '{end}'
            ORDER BY segments.date
        """

    if report_type == "landing_page":
        return f"""
            SELECT
              campaign.id,
              campaign.name,
              landing_page_view.unexpanded_final_url,
              metrics.impressions,
              metrics.clicks,
              metrics.cost_micros,
              metrics.conversions,
              segments.date
            FROM landing_page_view
            WHERE segments.date BETWEEN '{start}' AND '{end}'
            ORDER BY segments.date
        """

    if report_type == "negative_keywords":
        return f"""
            SELECT
              campaign.id,
              campaign.name,
              ad_group.id,
              ad_group.name,
              ad_group_criterion.criterion_id,
              ad_group_criterion.keyword.text,
              ad_group_criterion.status,
              ad_group_criterion.negative,
              segments.date
            FROM ad_group_criterion
            WHERE ad_group_criterion.negative = TRUE
              AND segments.date BETWEEN '{start}' AND '{end}'
            ORDER BY segments.date
        """

    raise ValueError(f"Unsupported report_type '{report_type}'.")


def fetch_report(ads_client, customer_id: str, report_type: str, start_date: str, end_date: str):
    """
    Fetch a GAQL report for given customer_id.
    Returns a list of dict rows mapped per report_type.
    """
    query = build_gaql_query(report_type, start_date, end_date)
    ga_service = ads_client.get_service("GoogleAdsService")
    results: List[Dict[str, Any]] = []

    logger.info("Running GAQL for customer_id=%s type=%s", customer_id, report_type)
    logger.debug("GAQL Query:\n%s", query)

    try:
        stream = ga_service.search_stream(customer_id=customer_id, query=query)
    except Exception as e:
        logger.exception("GAQL query error for customer_id=%s: %s", customer_id, e)
        raise

    for batch in stream:
        for row in getattr(batch, "results", []):
            try:
                if report_type == "campaign":
                    results.append({
                        "date": str(getattr(row.segments, "date", None)),
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "impressions": getattr(row.metrics, "impressions", None),
                        "clicks": getattr(row.metrics, "clicks", None),
                        "cost_micros": getattr(row.metrics, "cost_micros", None),
                        "conversions": getattr(row.metrics, "conversions", None),
                        "all_conversions": getattr(row.metrics, "all_conversions", None),
                    })

                elif report_type == "ad_group":
                    results.append({
                        "date": str(getattr(row.segments, "date", None)),
                        "ad_group_id": getattr(row.ad_group, "id", None),
                        "ad_group_name": getattr(row.ad_group, "name", None),
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "impressions": getattr(row.metrics, "impressions", None),
                        "clicks": getattr(row.metrics, "clicks", None),
                        "cost_micros": getattr(row.metrics, "cost_micros", None),
                        "conversions": getattr(row.metrics, "conversions", None),
                    })

                elif report_type == "ad":
                    ad_obj = getattr(getattr(row, "ad_group_ad", None), "ad", None)
                    results.append({
                        "date": str(getattr(row.segments, "date", None)),
                        "ad_id": getattr(ad_obj, "id", None),
                        "ad_name": getattr(ad_obj, "name", None),
                        "ad_group_id": getattr(row.ad_group, "id", None),
                        "ad_group_name": getattr(row.ad_group, "name", None),
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "impressions": getattr(row.metrics, "impressions", None),
                        "clicks": getattr(row.metrics, "clicks", None),
                        "cost_micros": getattr(row.metrics, "cost_micros", None),
                        "conversions": getattr(row.metrics, "conversions", None),
                    })

                elif report_type == "keyword":
                    results.append({
                        "date": str(getattr(row.segments, "date", None)),
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "ad_group_id": getattr(row.ad_group, "id", None),
                        "ad_group_name": getattr(row.ad_group, "name", None),
                        "criterion_id": getattr(row.ad_group_criterion, "criterion_id", None),
                        "keyword_text": getattr(getattr(row.ad_group_criterion, "keyword", None), "text", None),
                        "status": str(getattr(row.ad_group_criterion, "status", None)),
                        "negative": bool(getattr(row.ad_group_criterion, "negative", False)),
                        "impressions": getattr(row.metrics, "impressions", None),
                        "clicks": getattr(row.metrics, "clicks", None),
                        "cost_micros": getattr(row.metrics, "cost_micros", None),
                        "conversions": getattr(row.metrics, "conversions", None),
                    })

                elif report_type == "search_terms":
                    results.append({
                        "date": str(getattr(row.segments, "date", None)),
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "ad_group_id": getattr(row.ad_group, "id", None),
                        "ad_group_name": getattr(row.ad_group, "name", None),
                        "search_term": getattr(row.search_term_view, "search_term", None),
                        "status": str(getattr(row.search_term_view, "status", None)),
                        "impressions": getattr(row.metrics, "impressions", None),
                        "clicks": getattr(row.metrics, "clicks", None),
                        "cost_micros": getattr(row.metrics, "cost_micros", None),
                        "conversions": getattr(row.metrics, "conversions", None),
                    })

                elif report_type == "landing_page":
                    results.append({
                        "date": str(getattr(row.segments, "date", None)),
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "final_url": getattr(row.landing_page_view, "unexpanded_final_url", None),
                        "impressions": getattr(row.metrics, "impressions", None),
                        "clicks": getattr(row.metrics, "clicks", None),
                        "cost_micros": getattr(row.metrics, "cost_micros", None),
                        "conversions": getattr(row.metrics, "conversions", None),
                    })

                elif report_type == "negative_keywords":
                    results.append({
                        "date": str(getattr(row.segments, "date", None)),
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "ad_group_id": getattr(row.ad_group, "id", None),
                        "ad_group_name": getattr(row.ad_group, "name", None),
                        "criterion_id": getattr(row.ad_group_criterion, "criterion_id", None),
                        "keyword_text": getattr(getattr(row.ad_group_criterion, "keyword", None), "text", None),
                        "status": str(getattr(row.ad_group_criterion, "status", None)),
                        "negative": True,
                    })

                else:
                    continue
            except Exception as parse_err:
                logger.debug("Row parse skipped: %s", parse_err)
                continue

    logger.info("Report rows returned: %d for customer_id=%s type=%s", len(results), customer_id, report_type)
    return results
