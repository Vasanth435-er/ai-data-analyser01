
import logging
from typing import List, Dict











try:
    from google.cloud import storage
except Exception:
    storage = None

from .config import SERVICE_ACCOUNT_FILE

logger = logging.getLogger("gcs_utils")


def list_buckets() -> List[Dict[str, str]]:
    """



    List GCS buckets accessible to the environment.
    Returns a list of dicts with 'name' keys so frontend can use b.name.
    Requires GOOGLE_APPLICATION_CREDENTIALS env or default creds set up.
    """
    if storage is None:
        raise RuntimeError("google-cloud-storage not installed (pip install google-cloud-storage)")
    try:
        client = storage.Client.from_service_account_json(SERVICE_ACCOUNT_FILE)



        buckets = [{"name": b.name} for b in client.list_buckets()]
        logger.info("Listed %d buckets", len(buckets))
        return buckets
    except Exception as e:
        logger.exception("Failed to list buckets: %s", e)
        raise



def list_files(bucket_name: str) -> List[Dict[str, str]]:
    """


    List files in a GCS bucket.
    Returns a list of dicts with 'name' and 'size' keys.
    """
    if storage is None:
        raise RuntimeError("google-cloud-storage not installed (pip install google-cloud-storage)")
    try:
        client = storage.Client.from_service_account_json(SERVICE_ACCOUNT_FILE)
        bucket = client.bucket(bucket_name)




        blobs = bucket.list_blobs()
        files = [{"name": blob.name, "size": blob.size} for blob in blobs]
        logger.info("Listed %d files in bucket %s", len(files), bucket_name)
        return files
    except Exception as e:
        logger.exception("Failed to list files in bucket %s: %s", bucket_name, e)
        raise













def fetch_file_as_dataframe(bucket_name: str, filename: str):
    """
    Fetch a file from GCS and return as pandas DataFrame (CSV/XLS/XLSX).
    """
    if storage is None:
        raise RuntimeError("google-cloud-storage not installed (pip install google-cloud-storage)")
    try:
        client = storage.Client.from_service_account_json(SERVICE_ACCOUNT_FILE)
        bucket = client.bucket(bucket_name)
        blob = bucket.blob(filename)
        data = blob.download_as_bytes()

































        import io
        import pandas as pd

        fname = filename.lower()
        buf = io.BytesIO(data)

        if fname.endswith(".csv"):
            df = pd.read_csv(buf)
        elif fname.endswith(".xls"):
            df = pd.read_excel(buf, engine="xlrd")
        elif fname.endswith(".xlsx"):
            df = pd.read_excel(buf, engine="openpyxl")
        else:
            raise ValueError("Unsupported file extension")

        logger.info("Fetched file %s from bucket %s with shape %s", filename, bucket_name, df.shape)
        return df
    except Exception as e:
        logger.exception("Failed to fetch file %s from bucket %s: %s", filename, bucket_name, e)
        raise

