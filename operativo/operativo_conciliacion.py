"""Cotejo local de abonos. Nunca crea, liquida ni revierte un cobro."""
import base64
import csv
import hashlib
import io
import re
import zipfile
import zlib
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from decimal import Decimal
from xml.etree import ElementTree

from . import operativo_store as store
from .operativo_orders import folio


def excel(raw):
    """Plantilla de tres columnas, primera hoja sin macros ni fórmulas."""
    with zipfile.ZipFile(io.BytesIO(raw)) as book:
        if len(book.infolist()) > 100 or sum(f.file_size for f in book.infolist()) > 2_000_000:
            raise ValueError

        def xml(name):
            data = book.read(name)
            if b"<!" in data or b"\0" in data:
                raise ValueError
            return ElementTree.fromstring(data)

        strings = []
        if "xl/sharedStrings.xml" in book.namelist():
            strings = ["".join(t.text or "" for t in s.iterfind(".//{*}t"))
                       for s in xml("xl/sharedStrings.xml").findall("{*}si")]
        props = xml("xl/workbook.xml").find("{*}workbookPr")
        if props is not None and props.get("date1904", "0").lower() in ("true", "1"):
            raise ValueError
        rows = []
        for r in xml("xl/worksheets/sheet1.xml").iterfind(".//{*}row"):
            row = ["", "", ""]
            for c in r.findall("{*}c"):
                ref = c.get("r", "")
                if not re.fullmatch("[ABC][0-9]+", ref) or c.find("{*}f") is not None:
                    raise ValueError
                value = c.findtext("{*}v") or ""
                if c.get("t") == "s":
                    if not value.isdecimal():
                        raise ValueError
                    value = strings[int(value)]
                elif c.get("t") == "inlineStr":
                    value = "".join(t.text or "" for t in c.iterfind(".//{*}t"))
                if ref.startswith("A") and value.isdecimal():
                    value = (date(1899, 12, 30)+timedelta(days=int(value))).isoformat()
                if (ref.startswith("B") and c.get("t", "n") == "n" and
                        re.fullmatch(r"[0-9]{1,7}\.[0-9]{3,20}", value)):
                    # Solo tolerar residuos de representación de Excel, nunca fracciones de centavo.
                    amount = Decimal(value)
                    rounded = amount.quantize(Decimal("0.01"))
                    if abs(amount-rounded) <= Decimal("0.000000001"):
                        value = str(rounded)
                row[ord(ref[0])-65] = value
            rows.append(row)
        return rows


def read_rows(data):
    try:
        if data.get("xlsx"):
            raw = base64.b64decode(store.text(data["xlsx"], "Excel", 60000), validate=True)
            rows = excel(raw)
        else:
            content = store.text(data.get("csv"), "archivo", 60000).lstrip("\ufeff")
            header = content.splitlines()[0]
            sep = "\t" if "\t" in header else ";" if ";" in header else ","
            rows = list(csv.reader(io.StringIO(content), delimiter=sep, strict=True))
        if [x.strip().lower() for x in rows[0]] != ["fecha","importe","referencia"]:
            raise ValueError
        parsed = []
        for row in rows[1:]:
            if not any(x.strip() for x in row):
                continue
            day, amount, reference = (x.strip() for x in row)
            if "/" in day:
                day = datetime.strptime(day, "%d/%m/%Y").date().isoformat()
            d = store.business_day(day)
            if not 2000 <= d.year <= 2100 or not re.fullmatch(r"[0-9]{1,7}(\.[0-9]{1,2})?", amount):
                raise ValueError
            whole, _, fraction = amount.partition(".")
            cents = store.number(int(whole)*100+int(fraction.ljust(2, "0")), "abono")
            parsed.append((day, cents, store.text(reference, "referencia", 120, required=False).casefold()))
        if not 1 <= len(parsed) <= 300:
            raise ValueError
        return parsed
    except (ValueError, csv.Error, TypeError, IndexError, KeyError, RuntimeError, OverflowError,
            zipfile.BadZipFile, zlib.error, ElementTree.ParseError, LookupError, OSError) as error:
        raise store.OperativoError(400, "Usa Fecha, Importe, Referencia en ese orden. De 1 a 300 abonos positivos con punto decimal.") from error


def reconcile(db, data, saved):
    incoming = read_rows(data)
    counts = Counter(incoming)
    days = [store.business_day(x[0]) for x in incoming]
    start, end = store.day_bounds(min(days), max(days)+timedelta(days=1))
    candidates = defaultdict(list)
    seen = set(saved.values())
    for p in store.rows(db, """SELECT id,order_id,amount_minor,reference,received_at FROM payments
                           WHERE method='transfer' AND received_at>=? AND received_at<? AND reversed_at IS NULL""",
                        (start,end)):
        day = datetime.fromisoformat(p["received_at"]).astimezone(store.business_zone()).date().isoformat()
        candidates[(day,p["amount_minor"],(p["reference"] or "").strip().casefold())].append(p)
    lines = []
    for key in incoming:
        day, amount, ref = key
        fingerprint = hashlib.sha256(f"{day}|{amount}|{ref}".encode()).hexdigest()
        options = candidates[key]
        match = None
        if not ref:
            status = "Sin referencia"
        elif counts[key] > 1 or len(options) > 1:
            status = "Ambigua"
        elif fingerprint in saved:
            status = "Conciliada" if options and options[0]["id"] == saved[fingerprint] else "Revisar reversión"
        elif not options:
            status = "Sin coincidencia"
        elif options[0]["id"] in seen:
            status = "Ya vinculado"
        else:
            match = options[0]
            status = "Por confirmar"
        lines.append({"day":day, "amount_minor":amount, "status":status, "fingerprint":fingerprint,
                      "payment":match["id"] if match else None, "folio":folio(match["order_id"]) if match else None})
    return lines
