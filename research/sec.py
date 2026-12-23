"""Export annual SEC figures for NVIDIA and Microsoft as a source-linked snapshot."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
from dataclasses import dataclass, replace
from datetime import date
from decimal import Decimal
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode


@dataclass(frozen=True)
class Filing:
    slug: str
    cik: str
    accession: str
    start: str
    end: str
    document: str
    revenue_tag: str
    investment_tag: str
    investment_label: str

    @property
    def filing_url(self) -> str:
        directory = self.accession.replace("-", "")
        return f"https://www.sec.gov/Archives/edgar/data/{int(self.cik)}/{directory}/{self.document}"


FILINGS = (
    Filing(
        "nvidia", "0001045810", "0001045810-26-000021", "2025-01-27", "2026-01-25",
        "nvda-20260125.htm", "Revenues", "PaymentsToAcquireProductiveAssets",
        "Sachanlagen und immaterielle Vermögenswerte",
    ),
    Filing(
        "microsoft", "0000789019", "0001193125-26-323660", "2025-07-01", "2026-06-30",
        "msft-20260630.htm", "RevenueFromContractWithCustomerExcludingAssessedTax",
        "PaymentsToAcquirePropertyPlantAndEquipment", "Sachanlagen",
    ),
)


def filing_facts(payload: dict, filing: Filing) -> dict:
    if int(payload["cik"]) != int(filing.cik):
        raise ValueError(f"{filing.slug}: unexpected issuer")
    tags = {
        "revenue": filing.revenue_tag,
        "operating_income": "OperatingIncomeLoss",
        "investment_cash_outflow": filing.investment_tag,
    }
    observations = {}
    for metric, tag in tags.items():
        usd = payload["facts"]["us-gaap"].get(tag, {}).get("units", {}).get("USD", [])
        matches = {
            (fact["val"], fact["filed"])
            for fact in usd
            if fact.get("accn") == filing.accession
            and fact.get("form") == "10-K"
            and fact.get("start") == filing.start
            and fact.get("end") == filing.end
        }
        if len(matches) != 1:
            raise ValueError(f"{filing.slug}: expected one value for {tag}, found {len(matches)}")
        amount, filed_on = matches.pop()
        observations[metric] = {
            "amount_usd": amount,
            "taxonomy": "us-gaap",
            "tag": tag,
            "filed_on": filed_on,
        }
    observations["investment_cash_outflow"]["reported_scope_de"] = filing.investment_label
    revenue = observations["revenue"]["amount_usd"]
    if revenue <= 0:
        raise ValueError(f"{filing.slug}: operating margin requires positive revenue")
    margin = Decimal(observations["operating_income"]["amount_usd"]) / revenue * 100
    return {
        "company": filing.slug,
        "cik": filing.cik,
        "accession": filing.accession,
        "period_start": filing.start,
        "period_end": filing.end,
        "filing_url": filing.filing_url,
        "facts": observations,
        "operating_margin_pct": str(margin.quantize(Decimal("0.01"))),
    }


def load_companyfacts(filing: Filing, input_dir: Path | None, user_agent: str) -> dict:
    if input_dir is not None:
        return json.loads((input_dir / f"abdigital-sec-{filing.slug}.json").read_bytes())
    url = f"https://data.sec.gov/api/xbrl/companyfacts/CIK{filing.cik}.json"
    with urlopen(Request(url, headers={"User-Agent": user_agent}), timeout=20) as response:
        return json.load(response)


def latest_filing(baseline: Filing, submissions: dict, payload: dict) -> Filing:
    if int(submissions["cik"]) != int(baseline.cik) or int(payload["cik"]) != int(baseline.cik):
        raise ValueError(f"{baseline.slug}: unexpected issuer")
    recent = submissions["filings"]["recent"]
    columns = [recent[key] for key in ("form", "reportDate", "filingDate", "accessionNumber", "primaryDocument")]
    if len({len(column) for column in columns}) != 1:
        raise ValueError(f"{baseline.slug}: malformed SEC filing index")
    reports = [
        (end, filed, accession, document)
        for form, end, filed, accession, document in zip(*columns)
        if form == "10-K" and end >= baseline.end
    ]
    if not reports:
        raise ValueError(f"{baseline.slug}: no annual report at or after {baseline.end}")
    end, _, accession, document = max(reports)
    if not re.fullmatch(r"[0-9]{10}-[0-9]{2}-[0-9]{6}", accession):
        raise ValueError(f"{baseline.slug}: invalid filing accession")
    if not re.fullmatch(r"[a-zA-Z0-9._-]+\.html?", document):
        raise ValueError(f"{baseline.slug}: invalid annual report document name")
    end_date = date.fromisoformat(end)
    income = payload["facts"]["us-gaap"]["OperatingIncomeLoss"]["units"]["USD"]
    starts = {
        fact["start"] for fact in income
        if fact.get("accn") == accession
        and fact.get("form") == "10-K"
        and fact.get("end") == end
        and fact.get("start")
        and 350 <= (end_date - date.fromisoformat(fact["start"])).days <= 380
    }
    if len(starts) != 1:
        raise ValueError(f"{baseline.slug}: expected one full-year period in {accession}")
    return replace(baseline, accession=accession, start=starts.pop(), end=end, document=document)


def load_submissions(filing: Filing, input_dir: Path | None, user_agent: str) -> dict:
    if input_dir is not None:
        return json.loads((input_dir / f"abdigital-sec-{filing.slug}-submissions.json").read_bytes())
    url = f"https://data.sec.gov/submissions/CIK{filing.cik}.json"
    with urlopen(Request(url, headers={"User-Agent": user_agent}), timeout=20) as response:
        return json.load(response)


def company_snapshot(baseline: Filing, args: argparse.Namespace) -> dict:
    # Read the filing index first so Company Facts has the best chance to include
    # the same filing. If the SEC feeds are out of sync, fail without archiving.
    submissions = load_submissions(baseline, args.input_dir, args.user_agent) if args.latest else None
    payload = load_companyfacts(baseline, args.input_dir, args.user_agent)
    filing = latest_filing(baseline, submissions, payload) if submissions is not None else baseline
    current=filing_facts(payload, filing)
    history=[]
    # Only use original annual reports, with a matching full fiscal year.
    facts=payload["facts"]["us-gaap"]
    for row in facts["OperatingIncomeLoss"]["units"]["USD"]:
        if row.get("form")!="10-K" or not row.get("start") or row["end"]>filing.end: continue
        if not 350 <= (date.fromisoformat(row["end"])-date.fromisoformat(row["start"])).days <= 380:continue
        if row.get("fy")!=int(row["end"][:4]) or row.get("fp")!="FY":continue
        entry={"end":row["end"],"accession":row["accn"],"operating_income":row["val"]}
        for key,tag in [("investment",filing.investment_tag),("revenue",filing.revenue_tag),("research","ResearchAndDevelopmentExpense")]:
            vals={x["val"] for x in facts.get(tag,{}).get("units",{}).get("USD",[]) if x.get("accn")==row["accn"] and x.get("start")==row["start"] and x.get("end")==row["end"]}
            entry[key]=vals.pop() if len(vals)==1 else None
        if entry["revenue"] and entry not in history:history.append(entry)
    current["history"]=sorted(history,key=lambda r:r["end"])[-6:]
    if len(current["history"])<3 or current["history"][-1]["end"]!=filing.end:raise ValueError("Incomplete history")
    return current


def archive_snapshot(bucket: str, payload: bytes) -> str:
    if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]", bucket):
        raise ValueError("Invalid Cloud Storage bucket name")
    object_name = f"sec/pilot/{hashlib.sha256(payload).hexdigest()}.json"
    token_request = Request(
        "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
        headers={"Metadata-Flavor": "Google"},
    )
    with urlopen(token_request, timeout=5) as response:
        token = json.load(response)["access_token"]
    query = urlencode({"uploadType": "media", "name": object_name, "ifGenerationMatch": 0})
    upload = Request(
        f"https://storage.googleapis.com/upload/storage/v1/b/{bucket}/o?{query}",
        data=payload,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    )
    try:
        with urlopen(upload, timeout=20) as response:
            response.read()
    except HTTPError as error:
        if error.code != 412:
            raise
    return f"gs://{bucket}/{object_name}"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input-dir", type=Path, help="Reuse saved SEC Company Facts responses")
    parser.add_argument("--user-agent", default=os.environ.get("SEC_USER_AGENT", ""), help="Organization and contact email for SEC")
    parser.add_argument("--bucket", default=os.environ.get("SEC_ARCHIVE_BUCKET"), help="Archive the snapshot using the Cloud Run job identity")
    parser.add_argument("--latest", action="store_true", help="Discover the latest original 10-K for each company")
    args = parser.parse_args()
    if args.input_dir is None and not re.search(r"[^\s@]+@[^\s@]+\.[^\s@]+", args.user_agent):
        parser.error("--user-agent needs a contact email for live SEC requests")
    try:
        companies = [company_snapshot(filing, args) for filing in FILINGS]
    except (OSError, KeyError, ValueError) as error:
        parser.exit(1, f"SEC import failed: {error}\n")
    snapshot = json.dumps(
        {"schema_version": 1, "source": "SEC EDGAR Company Facts", "companies": companies},
        ensure_ascii=False,
        indent=2,
    ) + "\n"
    if args.bucket:
        try:
            uri = archive_snapshot(args.bucket, snapshot.encode("utf-8"))
        except (URLError, KeyError, ValueError) as error:
            parser.exit(1, f"Cloud Storage archive failed: {error}\n")
        print(uri)
    else:
        sys.stdout.write(snapshot)


if __name__ == "__main__":
    main()
