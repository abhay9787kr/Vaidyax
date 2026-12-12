from io import BytesIO
from typing import Optional
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.modules.healthvault.models import HealthVaultDocument, Prescription


def generate_prescription_pdf(
    prescription: Prescription,
    patient_name: str,
    doctor_name: str,
    doctor_qualifications: str,
    doctor_specialization: str,
    hospital_name: Optional[str],
) -> bytes:
    """Generate a structured prescription PDF using trusted database records only."""
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, title=f"Prescription {prescription.prescription_code}")
    styles = getSampleStyleSheet()
    elements = []

    elements.append(Paragraph("VaidyaX — The Health Bridge (HealthVault)", styles["Title"]))
    elements.append(
        Paragraph(
            f"<b>Digital Prescription</b> · Code: {prescription.prescription_code} · Status: {prescription.status}",
            styles["Heading2"],
        )
    )
    elements.append(
        Paragraph(
            "<i>Synthetic Demonstration Record: Generated from VaidyaX demonstration data. "
            "Not a legally certified medical document. No handwritten signature is implied.</i>",
            styles["Normal"],
        )
    )
    elements.append(Spacer(1, 12))

    issued_str = (
        prescription.issued_at.strftime("%Y-%m-%d %H:%M UTC")
        if prescription.issued_at
        else "Draft (Not Yet Issued)"
    )

    meta_rows = [
        ["Patient", patient_name],
        ["Issuing Doctor", f"{doctor_name} ({doctor_specialization}, {doctor_qualifications})"],
        ["Hospital", hospital_name or "Independent / Not Specified"],
        ["Source & Verification", "DOCTOR_ISSUED · VERIFIED_HEALTHCARE_RECORD"],
        ["Issued Timestamp", issued_str],
    ]
    meta_table = Table(meta_rows, colWidths=[140, 340])
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f5f9")),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#0f172a")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(meta_table)
    elements.append(Spacer(1, 14))

    elements.append(Paragraph("Prescribed Medications", styles["Heading3"]))
    med_rows = [["Medication", "Strength", "Dosage", "Frequency", "Duration", "Notes"]]
    for med in prescription.medications:
        med_rows.append(
            [
                med.medication_name,
                med.strength or "—",
                f"{med.dosage}" + (f" ({med.route})" if med.route else ""),
                med.frequency,
                med.duration + (f" (Qty: {med.quantity})" if med.quantity else ""),
                med.instructions or "—",
            ]
        )

    med_table = Table(med_rows, colWidths=[105, 65, 80, 75, 75, 80])
    med_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f766e")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(med_table)
    elements.append(Spacer(1, 12))

    if prescription.clinical_instructions:
        elements.append(Paragraph("Clinical Instructions", styles["Heading3"]))
        elements.append(Paragraph(escape(prescription.clinical_instructions), styles["Normal"]))
        elements.append(Spacer(1, 12))

    elements.append(
        Paragraph(
            f"Issued via authenticated doctor workflow by {escape(doctor_name)} (Doctor ID #{prescription.doctor_id}).",
            styles["Italic"],
        )
    )

    doc.build(elements)
    return buffer.getvalue()


def generate_document_summary_pdf(
    document: HealthVaultDocument,
    patient_name: str,
    doctor_name: Optional[str],
    hospital_name: Optional[str],
) -> bytes:
    """Generate a structured metadata summary PDF for a HealthVault document."""
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, title=f"HealthVault Summary #{document.id}")
    styles = getSampleStyleSheet()
    elements = [
        Paragraph("VaidyaX HealthVault — Document Summary", styles["Title"]),
        Paragraph(
            "<i>Synthetic Demonstration Summary. Not a legally certified medical document.</i>",
            styles["Normal"],
        ),
        Spacer(1, 12),
    ]

    rows = [
        ["Document ID", str(document.id)],
        ["Title", document.title],
        ["Category", document.category],
        ["Patient", patient_name],
        ["Source", document.source],
        ["Verification Status", document.verification_status],
        ["Original Filename", document.original_filename],
        ["Record Date", document.record_date.isoformat()],
        ["Doctor", doctor_name or "Not specified"],
        ["Hospital", hospital_name or "Not specified"],
        ["SHA-256 Checksum", document.sha256_checksum],
        ["Description", document.description or "—"],
    ]
    table = Table(rows, colWidths=[140, 340])
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1f5f9")),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(table)
    doc.build(elements)
    return buffer.getvalue()
