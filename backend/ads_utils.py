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
            SELECT campaign.id, campaign.name, metrics.impressions, metrics.clicks, metrics.cost_micros,
            metrics.conversions, metrics.conversions_value, metrics.search_impression_share,
            metrics.all_conversions, metrics.all_conversions_value, metrics.revenue_micros,
            metrics.average_order_value_micros, metrics.lead_revenue_micros, segments.date
            FROM campaign
            WHERE segments.date BETWEEN '{start}' AND '{end}'
            ORDER BY segments.date
        """

    if report_type == "ad_group":
        return f"""
            SELECT ad_group.id, ad_group.name,ad_group.status, ad_group.type,campaign.id, campaign.name,
            metrics.impressions, metrics.clicks, metrics.cost_micros,metrics.conversions, metrics.conversions_value, metrics.search_impression_share,
            metrics.all_conversions, metrics.all_conversions_value, metrics.revenue_micros,
            metrics.average_order_value_micros, metrics.lead_revenue_micros, segments.date,
            metrics.interactions,metrics.engagements,metrics.search_rank_lost_impression_share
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
            SELECT ad_group_criterion.keyword.text, ad_group.id, ad_group.name,
            campaign.id, campaign.name, metrics.impressions, metrics.clicks,
            metrics.cost_micros,metrics.conversions, metrics.conversions_value, metrics.search_impression_share,
            metrics.all_conversions, metrics.all_conversions_value, metrics.revenue_micros,
            metrics.average_order_value_micros, metrics.lead_revenue_micros, segments.date,
            metrics.historical_creative_quality_score,
            metrics.historical_landing_page_quality_score,metrics.interactions,
            ad_group_criterion.keyword.match_type,ad_group.name,ad_group.id,ad_group_criterion.type,
            ad_group_criterion.status,metrics.search_rank_lost_impression_share
            FROM keyword_view
            WHERE segments.date BETWEEN '{start}' AND '{end}'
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
                metrics.impressions,
                metrics.clicks,
                metrics.cost_micros,
                metrics.conversions,
                metrics.conversions_value,
                metrics.all_conversions,
                metrics.all_conversions_value,
                metrics.ctr,
                metrics.average_cpc,
                segments.date,
                segments.keyword.info.match_type,
                segments.keyword.info.text,
                segments.search_term_match_source,
                metrics.conversions_from_interactions_rate,metrics.engagements,metrics.interactions,metrics.top_impression_percentage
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
                metrics.average_cpc,
                metrics.ctr,
                metrics.conversions,
                metrics.conversions_value,
                metrics.all_conversions,
                metrics.all_conversions_value,
                segments.device,
                metrics.speed_score,
                metrics.conversions_from_interactions_rate,metrics.mobile_friendly_clicks_percentage,metrics.engagements,metrics.interactions,
                metrics.valid_accelerated_mobile_pages_clicks_percentage,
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
                ad_group_criterion.negative,
                ad_group_criterion.keyword.text,
                ad_group_criterion.keyword.match_type,
                ad_group_criterion.status,
                ad_group_criterion.resource_name
            FROM ad_group_criterion
            WHERE ad_group_criterion.negative = TRUE
        """

    raise ValueError(f"Unsupported report_type '{report_type}'.")


def fetch_report(ads_client, customer_id: str, report_type: str, start_date: str, end_date: str):
    """
    Fetch a GAQL report for given customer_id.
    Returns a list of dict rows mapped per report_type.
    """
    import time
    query = build_gaql_query(report_type, start_date, end_date)
    ga_service = ads_client.get_service("GoogleAdsService")
    results: List[Dict[str, Any]] = []

    logger.info("Running GAQL for customer_id=%s type=%s", customer_id, report_type)
    logger.debug("GAQL Query:\n%s", query)

    start_time = time.time()
    try:
        stream = ga_service.search_stream(customer_id=customer_id, query=query)
    except Exception as e:
        logger.exception("GAQL query error for customer_id=%s: %s", customer_id, e)
        raise
    logger.info("GAQL query execution time: %.2fs", time.time() - start_time)

    parse_start = time.time()
    # Define expected columns for each report type
    expected_columns = {
        "campaign": [
            "date", "campaign_id", "campaign_name", "impressions", "clicks", "cost", "conversions", "conversions_value", "ctr", "average_cpc", "average_cpm", "engagements", "interactions", "top_impression_percentage", "value_per_conversion", "value_per_all_conversions", "conversions_from_interactions_rate", "cost_per_conversion", "cost_per_all_conversions"
        ],
        "ad_group": [
            "date", "ad_group_id", "ad_group_name", "ad_group_status", "ad_group_type", "campaign_id", "campaign_name", "impressions", "clicks", "cost", "conversions", "conversions_value", "ctr", "average_cpc", "average_cpm", "engagements", "interactions", "top_impression_percentage", "value_per_conversion", "value_per_all_conversions", "conversions_from_interactions_rate", "cost_per_conversion", "cost_per_all_conversions"
        ],
        "ad": [
            "date", "ad_id", "ad_name", "ad_group_id", "ad_group_name", "campaign_id", "campaign_name", "impressions", "clicks", "cost", "conversions"
        ],
        "keyword": [
            "date", "campaign_id", "campaign_name", "ad_group_id", "ad_group_name", "keyword_text", "match_type", "status", "type", "impressions", "clicks", "cost", "conversions", "conversions_value", "ctr", "average_cpc", "average_cpm", "engagements", "interactions", "top_impression_percentage", "value_per_conversion", "value_per_all_conversions", "conversions_from_interactions_rate", "cost_per_conversion", "cost_per_all_conversions"
        ],
        "search_terms": [
            "date", "campaign_id", "campaign_name", "ad_group_id", "ad_group_name", "search_term", "impressions", "clicks", "cost", "conversions", "conversions_value", "ctr", "average_cpc", "engagements", "interactions", "top_impression_percentage", "conversions_from_interactions_rate", "keyword_match_type", "keyword_text", "search_term_match_source"
        ],
        "landing_page": [
            "date", "campaign_id", "campaign_name", "landing_page_url", "impressions", "clicks", "cost", "average_cpc", "ctr", "conversions", "conversions_value", "engagements", "interactions", "conversions_from_interactions_rate", "device"
        ],
        "negative_keywords": [
            "campaign_id", "campaign_name", "ad_group_id", "ad_group_name", "criterion_id", "keyword_text", "status", "negative"
        ]
    }

    for batch in stream:
        for row in getattr(batch, "results", []):
            try:
                # ...existing code for each report_type...
                if report_type == "campaign":
                    record = {
                        "date": str(getattr(row.segments, "date", None)),
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "impressions": getattr(row.metrics, "impressions", None),
                        "clicks": getattr(row.metrics, "clicks", None),
                        "cost": getattr(row.metrics, "cost_micros", None) / 1e6 if getattr(row.metrics, "cost_micros", None) is not None else None,
                        "conversions": getattr(row.metrics, "conversions", None),
                        "conversions_value": getattr(row.metrics, "conversions_value", None),
                        "ctr": getattr(row.metrics, "ctr", None),
                        "average_cpc": getattr(row.metrics, "average_cpc", None) / 1e6 if getattr(row.metrics, "average_cpc", None) is not None else None,
                        "average_cpm": getattr(row.metrics, "average_cpm", None) / 1e6 if getattr(row.metrics, "average_cpm", None) is not None else None,
                        "engagements": getattr(row.metrics, "engagements", None),
                        "interactions": getattr(row.metrics, "interactions", None),
                        "top_impression_percentage": getattr(row.metrics, "top_impression_percentage", None),
                        "value_per_conversion": getattr(row.metrics, "value_per_conversion", None),
                        "value_per_all_conversions": getattr(row.metrics, "value_per_all_conversions", None),
                        "conversions_from_interactions_rate": getattr(row.metrics, "conversions_from_interactions_rate", None),
                        "cost_per_conversion": getattr(row.metrics, "cost_per_conversion", None) / 1e6 if getattr(row.metrics, "cost_per_conversion", None) is not None else None,
                        "cost_per_all_conversions": getattr(row.metrics, "cost_per_all_conversions", None) / 1e6 if getattr(row.metrics, "cost_per_all_conversions", None) is not None else None,
                    }
                elif report_type == "ad_group":
                    record = {
                        "date": str(getattr(row.segments, "date", None)),
                        "ad_group_id": getattr(row.ad_group, "id", None),
                        "ad_group_name": getattr(row.ad_group, "name", None),
                        "ad_group_status": getattr(row.ad_group, "status", None),
                        "ad_group_type": getattr(row.ad_group, "type", None),
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "impressions": getattr(row.metrics, "impressions", None),
                        "clicks": getattr(row.metrics, "clicks", None),
                        "cost": getattr(row.metrics, "cost_micros", None) / 1e6 if getattr(row.metrics, "cost_micros", None) is not None else None,
                        "conversions": getattr(row.metrics, "conversions", None),
                        "conversions_value": getattr(row.metrics, "conversions_value", None),
                        "ctr": getattr(row.metrics, "ctr", None),
                        "average_cpc": getattr(row.metrics, "average_cpc", None) / 1e6 if getattr(row.metrics, "average_cpc", None) is not None else None,
                        "average_cpm": getattr(row.metrics, "average_cpm", None) / 1e6 if getattr(row.metrics, "average_cpm", None) is not None else None,
                        "engagements": getattr(row.metrics, "engagements", None),
                        "interactions": getattr(row.metrics, "interactions", None),
                        "top_impression_percentage": getattr(row.metrics, "top_impression_percentage", None),
                        "value_per_conversion": getattr(row.metrics, "value_per_conversion", None),
                        "value_per_all_conversions": getattr(row.metrics, "value_per_all_conversions", None),
                        "conversions_from_interactions_rate": getattr(row.metrics, "conversions_from_interactions_rate", None),
                        "cost_per_conversion": getattr(row.metrics, "cost_per_conversion", None) / 1e6 if getattr(row.metrics, "cost_per_conversion", None) is not None else None,
                        "cost_per_all_conversions": getattr(row.metrics, "cost_per_all_conversions", None) / 1e6 if getattr(row.metrics, "cost_per_all_conversions", None) is not None else None,
                    }
                elif report_type == "ad":
                    record = {
                        "date": str(getattr(row.segments, "date", None)),
                        "ad_id": getattr(getattr(row, "ad_group_ad", None), "ad", None) and getattr(getattr(row.ad_group_ad, "ad", None), "id", None),
                        "ad_name": getattr(getattr(row, "ad_group_ad", None), "ad", None) and getattr(getattr(row.ad_group_ad, "ad", None), "name", None),
                        "ad_group_id": getattr(row.ad_group, "id", None),
                        "ad_group_name": getattr(row.ad_group, "name", None),
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "impressions": getattr(row.metrics, "impressions", None),
                        "clicks": getattr(row.metrics, "clicks", None),
                        "cost": getattr(row.metrics, "cost_micros", None) / 1e6 if getattr(row.metrics, "cost_micros", None) is not None else None,
                        "conversions": getattr(row.metrics, "conversions", None),
                    }
                elif report_type == "keyword":
                    record = {
                        "date": str(getattr(row.segments, "date", None)),
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "ad_group_id": getattr(row.ad_group, "id", None),
                        "ad_group_name": getattr(row.ad_group, "name", None),
                        "keyword_text": getattr(getattr(row.ad_group_criterion, "keyword", None), "text", None),
                        "match_type": getattr(getattr(row.ad_group_criterion, "keyword", None), "match_type", None),
                        "status": getattr(row.ad_group_criterion, "status", None),
                        "type": getattr(row.ad_group_criterion, "type", None),
                        "impressions": getattr(row.metrics, "impressions", None),
                        "clicks": getattr(row.metrics, "clicks", None),
                        "cost": getattr(row.metrics, "cost_micros", None) / 1e6 if getattr(row.metrics, "cost_micros", None) is not None else None,
                        "conversions": getattr(row.metrics, "conversions", None),
                        "conversions_value": getattr(row.metrics, "conversions_value", None),
                        "ctr": getattr(row.metrics, "ctr", None),
                        "average_cpc": getattr(row.metrics, "average_cpc", None) / 1e6 if getattr(row.metrics, "average_cpc", None) is not None else None,
                        "average_cpm": getattr(row.metrics, "average_cpm", None) / 1e6 if getattr(row.metrics, "average_cpm", None) is not None else None,
                        "engagements": getattr(row.metrics, "engagements", None),
                        "interactions": getattr(row.metrics, "interactions", None),
                        "top_impression_percentage": getattr(row.metrics, "top_impression_percentage", None),
                        "value_per_conversion": getattr(row.metrics, "value_per_conversion", None),
                        "value_per_all_conversions": getattr(row.metrics, "value_per_all_conversions", None),
                        "conversions_from_interactions_rate": getattr(row.metrics, "conversions_from_interactions_rate", None),
                        "cost_per_conversion": getattr(row.metrics, "cost_per_conversion", None) / 1e6 if getattr(row.metrics, "cost_per_conversion", None) is not None else None,
                        "cost_per_all_conversions": getattr(row.metrics, "cost_per_all_conversions", None) / 1e6 if getattr(row.metrics, "cost_per_all_conversions", None) is not None else None,
                    }
                elif report_type == "search_terms":
                    record = {
                        "date": str(getattr(row.segments, "date", None)),
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "ad_group_id": getattr(row.ad_group, "id", None),
                        "ad_group_name": getattr(row.ad_group, "name", None),
                        "search_term": getattr(row.search_term_view, "search_term", None),
                        "impressions": getattr(row.metrics, "impressions", None),
                        "clicks": getattr(row.metrics, "clicks", None),
                        "cost": getattr(row.metrics, "cost_micros", None) / 1e6 if getattr(row.metrics, "cost_micros", None) is not None else None,
                        "conversions": getattr(row.metrics, "conversions", None),
                        "conversions_value": getattr(row.metrics, "conversions_value", None),
                        "ctr": getattr(row.metrics, "ctr", None),
                        "average_cpc": getattr(row.metrics, "average_cpc", None) / 1e6 if getattr(row.metrics, "average_cpc", None) is not None else None,
                        "engagements": getattr(row.metrics, "engagements", None),
                        "interactions": getattr(row.metrics, "interactions", None),
                        "top_impression_percentage": getattr(row.metrics, "top_impression_percentage", None),
                        "conversions_from_interactions_rate": getattr(row.metrics, "conversions_from_interactions_rate", None),
                        "keyword_match_type": getattr(getattr(row.segments, "keyword", None), "info", None) and getattr(getattr(getattr(row.segments, "keyword", None), "info", None), "match_type", None),
                        "keyword_text": getattr(getattr(row.segments, "keyword", None), "info", None) and getattr(getattr(getattr(row.segments, "keyword", None), "info", None), "text", None),
                        "search_term_match_source": getattr(row.segments, "search_term_match_source", None),
                    }
                elif report_type == "landing_page":
                    record = {
                        "date": str(getattr(row.segments, "date", None)),
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "landing_page_url": getattr(row.landing_page_view, "unexpanded_final_url", None),
                        "impressions": getattr(row.metrics, "impressions", None),
                        "clicks": getattr(row.metrics, "clicks", None),
                        "cost": getattr(row.metrics, "cost_micros", None) / 1e6 if getattr(row.metrics, "cost_micros", None) is not None else None,
                        "average_cpc": getattr(row.metrics, "average_cpc", None) / 1e6 if getattr(row.metrics, "average_cpc", None) is not None else None,
                        "ctr": getattr(row.metrics, "ctr", None),
                        "conversions": getattr(row.metrics, "conversions", None),
                        "conversions_value": getattr(row.metrics, "conversions_value", None),
                        "engagements": getattr(row.metrics, "engagements", None),
                        "interactions": getattr(row.metrics, "interactions", None),
                        "conversions_from_interactions_rate": getattr(row.metrics, "conversions_from_interactions_rate", None),
                        "device": getattr(row.segments, "device", None),
                    }
                elif report_type == "negative_keywords":
                    record = {
                        "campaign_id": getattr(row.campaign, "id", None),
                        "campaign_name": getattr(row.campaign, "name", None),
                        "ad_group_id": getattr(row.ad_group, "id", None),
                        "ad_group_name": getattr(row.ad_group, "name", None),
                        "criterion_id": getattr(row.ad_group_criterion, "criterion_id", None),
                        "keyword_text": getattr(getattr(row.ad_group_criterion, "keyword", None), "text", None),
                        "status": getattr(row.ad_group_criterion, "status", None),
                        "negative": getattr(row.ad_group_criterion, "negative", None),
                    }
                else:
                    continue
                # Fill missing columns with None
                for col in expected_columns.get(report_type, []):
                    if col not in record:
                        record[col] = None
                results.append(record)
            except Exception as parse_err:
                logger.debug("Row parse skipped: %s", parse_err)
                continue

    logger.info("Report rows returned: %d for customer_id=%s type=%s", len(results), customer_id, report_type)
    logger.info("Report parsing time: %.2fs", time.time() - parse_start)
    return results
