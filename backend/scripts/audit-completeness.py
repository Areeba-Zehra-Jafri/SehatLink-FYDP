import csv
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SQL = ROOT / "sehatlink_backup.sql"
OUT = ROOT / "backend" / "data" / "facility-completeness-audit.csv"


def copy_tables(path):
    tables = {}
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.startswith("COPY sehatlink.") and " FROM stdin;" in line:
            head = line[len("COPY sehatlink."):].split(" FROM stdin;")[0]
            table, cols = head.split(" (", 1)
            cols = cols.rstrip(")")
            columns = [c.strip() for c in cols.split(",")]
            rows = []
            i += 1
            while i < len(lines) and lines[i] != r"\.":
                values = lines[i].split("\t")
                rows.append(dict(zip(columns, [None if v == r"\N" else v for v in values])))
                i += 1
            tables[table] = rows
        i += 1
    return tables


def missing(row, fields):
    return [field for field in fields if row.get(field) is None or not str(row[field]).strip()]


def main():
    tables = copy_tables(SQL)
    facilities = [f for f in tables["healthcare_facility"] if f.get("is_mock") == "f"]
    doctors = [d for d in tables.get("doctor", []) if d.get("is_mock") == "f"]
    specialties = [s for s in tables.get("facility_specialty", []) if s.get("is_mock") == "f"]
    services = [s for s in tables.get("facility_service", []) if s.get("is_mock") == "f"]
    operations = [o for o in tables.get("hospital_operational_info", []) if o.get("is_mock") == "f"]
    by_facility = lambda items: _group(items)
    docs_by = by_facility(doctors)
    spec_by = by_facility(specialties)
    service_by = by_facility(services)
    ops_by = by_facility(operations)

    field_labels = {
        "facility_type": "facility type", "ownership": "ownership", "area": "area",
        "address": "address", "phone": "phone", "email": "email",
        "website": "website", "latitude": "latitude", "longitude": "longitude",
        "published_emergency": "published emergency info", "published_timings": "published timings",
        "source_url": "facility source URL", "source_document_date": "source document date",
        "last_checked": "last checked date",
    }
    rows = []
    for f in facilities:
        fid = f["facility_id"]
        absent = missing(f, list(field_labels))
        doc_rows = docs_by.get(fid, [])
        fee_missing = sum(not d.get("consultation_fee") for d in doc_rows)
        doc_info_missing = sum(bool(missing(d, ["qualification", "experience_years", "consultation_fee", "opd_days", "opd_timings", "source_url"])) for d in doc_rows)
        extras = []
        if not spec_by.get(fid): extras.append("no specialty links")
        if not service_by.get(fid): extras.append("no service links")
        if not ops_by.get(fid): extras.append("no operational status reports")
        if not doc_rows: extras.append("no doctor records")
        elif fee_missing: extras.append(f"{fee_missing}/{len(doc_rows)} doctor fees missing")
        if doc_info_missing: extras.append(f"{doc_info_missing}/{len(doc_rows)} doctor records have incomplete qualification/experience/fee/OPD/source data")
        rows.append({
            "facility_id": fid, "facility_name": f.get("facility_name"), "area": f.get("area"),
            "missing_facility_fields": "; ".join(field_labels[x] for x in absent) or "None",
            "missing_field_count": len(absent), "doctor_count": len(doc_rows),
            "specialty_count": len(spec_by.get(fid, [])), "service_count": len(service_by.get(fid, [])),
            "operational_report_count": len(ops_by.get(fid, [])),
            "related_data_gaps": "; ".join(extras) or "None",
        })
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="", encoding="utf-8-sig") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)

    print(f"Source: {SQL.name} (checked-in backup snapshot)")
    print(f"Facilities: {len(facilities)}")
    for field, label in field_labels.items():
        count = sum(not f.get(field) or not str(f.get(field)).strip() for f in facilities)
        print(f"Missing {label}: {count}")
    print(f"No doctor records: {sum(not docs_by.get(f['facility_id']) for f in facilities)}")
    print(f"No specialty links: {sum(not spec_by.get(f['facility_id']) for f in facilities)}")
    print(f"No service links: {sum(not service_by.get(f['facility_id']) for f in facilities)}")
    print(f"No operational reports: {sum(not ops_by.get(f['facility_id']) for f in facilities)}")
    print(f"Report: {OUT}")
    print("Most incomplete facility records:")
    for row in sorted(rows, key=lambda r: (-r["missing_field_count"], r["facility_name"]))[:25]:
        if row["missing_field_count"]:
            print(f"{row['facility_id']} | {row['facility_name']} | {row['missing_facility_fields']}")


def _group(rows):
    grouped = {}
    for row in rows:
        grouped.setdefault(row["facility_id"], []).append(row)
    return grouped


if __name__ == "__main__":
    main()
