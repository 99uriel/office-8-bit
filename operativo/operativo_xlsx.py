"""Build the sales spreadsheet in memory using the standard library."""

from decimal import Decimal
from io import BytesIO
from xml.etree.ElementTree import Element, SubElement, tostring
from zipfile import ZIP_DEFLATED, ZipFile


SPREADSHEET = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
PACKAGING = "http://schemas.openxmlformats.org/package/2006"
RELATIONSHIP = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
CONTENT = "application/vnd.openxmlformats-officedocument.spreadsheetml"

WORKBOOK_PARTS = {
    "[Content_Types].xml": f"""<Types xmlns="{PACKAGING}/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="{CONTENT}.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="{CONTENT}.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="{CONTENT}.styles+xml"/>
</Types>""",
    "_rels/.rels": f"""<Relationships xmlns="{PACKAGING}/relationships">
  <Relationship Id="rId1" Type="{RELATIONSHIP}/officeDocument" Target="xl/workbook.xml"/>
</Relationships>""",
    "xl/workbook.xml": f"""<workbook xmlns="{SPREADSHEET}" xmlns:r="{RELATIONSHIP}">
  <sheets><sheet name="Ventas" sheetId="1" r:id="rId1"/></sheets>
</workbook>""",
    "xl/_rels/workbook.xml.rels": f"""<Relationships xmlns="{PACKAGING}/relationships">
  <Relationship Id="rId1" Type="{RELATIONSHIP}/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="{RELATIONSHIP}/styles" Target="styles.xml"/>
</Relationships>""",
    "xl/styles.xml": f"""<styleSheet xmlns="{SPREADSHEET}">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="2">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>""",
}


def append_row(sheet_data, row_number, values, styles=()):
    row = SubElement(sheet_data, "row", r=str(row_number))
    for index, (column, value) in enumerate(zip("ABCDEF", values, strict=False)):
        cell = SubElement(row, "c", r=f"{column}{row_number}")
        if index < len(styles) and styles[index]:
            cell.set("s", str(styles[index]))
        if isinstance(value, str):
            cell.set("t", "inlineStr")
            SubElement(SubElement(cell, "is"), "t").text = value
        else:
            SubElement(cell, "v").text = str(value)


def report_amounts(row):
    return (row["new_orders"], *(Decimal(row[key]).scaleb(-2)
                                for key in ("contracted_minor", "received_minor", "expense_minor", "profit_minor")))


def sales_workbook(report):
    worksheet = Element("worksheet", xmlns=SPREADSHEET)
    columns = SubElement(worksheet, "cols")
    for index, width in enumerate((27, 18, 29, 18, 22, 22), start=1):
        SubElement(columns, "col", min=str(index), max=str(index), width=str(width), customWidth="1")

    sheet_data = SubElement(worksheet, "sheetData")
    append_row(sheet_data, 1, ("Ventas de NC Operativo",), (1,))
    append_row(sheet_data, 2, ("Desde", report["from"], "Hasta", report["to"]), (1, 0, 1))
    append_row(sheet_data, 3, ("Total", *report_amounts(report)), (1, 1, 2, 2, 2, 2))
    append_row(sheet_data, 4, ("Día", "Pedidos nuevos", "Importe contratado (MXN)", "Cobrado (MXN)", "Gastos (MXN)",
                               "Ganancia sobre lo cobrado (MXN)"), (1, 1, 1, 1, 1, 1))
    for number, day in enumerate(report["days"], start=5):
        append_row(sheet_data, number, (day["day"], *report_amounts(day)), (0, 0, 2, 2, 2, 2))

    output = BytesIO()
    with ZipFile(output, "w", compression=ZIP_DEFLATED) as workbook:
        for path, markup in WORKBOOK_PARTS.items():
            workbook.writestr(path, markup)
        workbook.writestr("xl/worksheets/sheet1.xml", tostring(worksheet, encoding="utf-8", xml_declaration=True))
    return output.getvalue()
