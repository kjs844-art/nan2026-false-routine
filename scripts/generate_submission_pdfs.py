"""Render the two NAN 2026 submission Markdown documents as Korean A4 PDFs.

This intentionally uses only locally installed ReportLab and Windows' Malgun
Gothic font so the final submission documents do not rely on a web service.
"""

from __future__ import annotations

import html
import re
from pathlib import Path

from pypdf import PdfReader
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


ROOT = Path(__file__).resolve().parents[1]
SUBMISSION = ROOT / "submission"
FONT_REGULAR = "NanMalgun"
FONT_BOLD = "NanMalgunBold"


def register_fonts() -> None:
    pdfmetrics.registerFont(TTFont(FONT_REGULAR, r"C:\Windows\Fonts\malgun.ttf"))
    pdfmetrics.registerFont(TTFont(FONT_BOLD, r"C:\Windows\Fonts\malgunbd.ttf"))


def styles() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    return {
        "title": ParagraphStyle(
            "title",
            parent=base["Title"],
            fontName=FONT_BOLD,
            fontSize=22,
            leading=31,
            textColor=colors.HexColor("#102640"),
            spaceAfter=12,
            alignment=TA_CENTER,
        ),
        "subtitle": ParagraphStyle(
            "subtitle",
            parent=base["Heading1"],
            fontName=FONT_BOLD,
            fontSize=15,
            leading=23,
            textColor=colors.HexColor("#1B4C70"),
            spaceBefore=14,
            spaceAfter=8,
            keepWithNext=True,
        ),
        "section": ParagraphStyle(
            "section",
            parent=base["Heading2"],
            fontName=FONT_BOLD,
            fontSize=12,
            leading=19,
            textColor=colors.HexColor("#1B4C70"),
            spaceBefore=11,
            spaceAfter=6,
            keepWithNext=True,
        ),
        "body": ParagraphStyle(
            "body",
            parent=base["BodyText"],
            fontName=FONT_REGULAR,
            fontSize=9.4,
            leading=15,
            textColor=colors.HexColor("#222B35"),
            alignment=TA_LEFT,
            spaceAfter=5,
        ),
        "bullet": ParagraphStyle(
            "bullet",
            parent=base["BodyText"],
            fontName=FONT_REGULAR,
            fontSize=9.2,
            leading=14.5,
            leftIndent=13,
            firstLineIndent=-9,
            textColor=colors.HexColor("#222B35"),
            spaceAfter=3,
        ),
        "quote": ParagraphStyle(
            "quote",
            parent=base["BodyText"],
            fontName=FONT_REGULAR,
            fontSize=9.0,
            leading=14.5,
            textColor=colors.HexColor("#143D5E"),
            leftIndent=7,
            rightIndent=7,
            spaceBefore=2,
            spaceAfter=7,
        ),
        "table": ParagraphStyle(
            "table",
            parent=base["BodyText"],
            fontName=FONT_REGULAR,
            fontSize=8.1,
            leading=11.5,
            textColor=colors.HexColor("#202830"),
        ),
        "table_head": ParagraphStyle(
            "table_head",
            parent=base["BodyText"],
            fontName=FONT_BOLD,
            fontSize=8.1,
            leading=11.5,
            textColor=colors.white,
        ),
    }


def inline_markdown(text: str) -> str:
    """Convert the tiny, trusted Markdown subset used in our documents."""
    escaped = html.escape(text.strip())
    escaped = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", escaped)
    escaped = re.sub(r"`(.+?)`", r'<font color="#0C5A86">\1</font>', escaped)
    escaped = re.sub(
        r"\[([^\]]+)\]\((https?://[^)]+)\)",
        r'<a href="\2" color="#0C5A86">\1</a>',
        escaped,
    )
    escaped = escaped.replace("  ", " ")
    return escaped


def is_table_row(line: str) -> bool:
    return line.strip().startswith("|") and line.strip().endswith("|")


def table_cells(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip()[1:-1].split("|")]


def is_table_separator(line: str) -> bool:
    return bool(re.fullmatch(r"\|[\s:|\-]+\|", line.strip()))


def markdown_story(markdown_text: str, s: dict[str, ParagraphStyle]) -> list[object]:
    lines = markdown_text.replace("\r\n", "\n").split("\n")
    story: list[object] = []
    index = 0

    while index < len(lines):
        line = lines[index]
        stripped = line.strip()
        if not stripped:
            story.append(Spacer(1, 3.5))
            index += 1
            continue

        if stripped.startswith("# "):
            story.append(Paragraph(inline_markdown(stripped[2:]), s["title"]))
            index += 1
            continue
        if stripped.startswith("## "):
            story.append(Paragraph(inline_markdown(stripped[3:]), s["subtitle"]))
            index += 1
            continue
        if stripped.startswith("### "):
            story.append(Paragraph(inline_markdown(stripped[4:]), s["section"]))
            index += 1
            continue

        if is_table_row(line) and index + 1 < len(lines) and is_table_separator(lines[index + 1]):
            rows: list[list[Paragraph]] = []
            cells = table_cells(line)
            rows.append([Paragraph(inline_markdown(cell), s["table_head"]) for cell in cells])
            index += 2
            while index < len(lines) and is_table_row(lines[index]):
                cells = table_cells(lines[index])
                rows.append([Paragraph(inline_markdown(cell), s["table"]) for cell in cells])
                index += 1
            column_count = len(rows[0])
            usable = A4[0] - 36 * mm
            if column_count == 2:
                widths = [usable * 0.30, usable * 0.70]
            elif column_count == 3:
                widths = [usable * 0.25, usable * 0.45, usable * 0.30]
            else:
                widths = [usable / column_count] * column_count
            table = Table(rows, colWidths=widths, repeatRows=1, hAlign="LEFT")
            table.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1B4C70")),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#B7C9D8")),
                        ("BACKGROUND", (0, 1), (-1, -1), colors.HexColor("#F6FAFD")),
                        ("LEFTPADDING", (0, 0), (-1, -1), 6),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                        ("TOPPADDING", (0, 0), (-1, -1), 5),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ]
                )
            )
            story.extend([table, Spacer(1, 7)])
            continue

        if stripped.startswith("> "):
            quote = Paragraph(inline_markdown(stripped[2:]), s["quote"])
            panel = Table([[quote]], colWidths=[A4[0] - 36 * mm], hAlign="LEFT")
            panel.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#EDF6FB")),
                        ("LINEBEFORE", (0, 0), (0, -1), 3, colors.HexColor("#2A80A7")),
                        ("LEFTPADDING", (0, 0), (-1, -1), 8),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                        ("TOPPADDING", (0, 0), (-1, -1), 6),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                    ]
                )
            )
            story.extend([panel, Spacer(1, 4)])
            index += 1
            continue

        if stripped.startswith("- "):
            story.append(Paragraph("• " + inline_markdown(stripped[2:]), s["bullet"]))
            index += 1
            continue

        paragraph_lines = [stripped]
        index += 1
        while index < len(lines):
            next_line = lines[index].strip()
            if (
                not next_line
                or next_line.startswith("#")
                or next_line.startswith("> ")
                or next_line.startswith("- ")
                or (is_table_row(lines[index]) and index + 1 < len(lines) and is_table_separator(lines[index + 1]))
            ):
                break
            paragraph_lines.append(next_line)
            index += 1
        story.append(Paragraph(inline_markdown(" ".join(paragraph_lines)), s["body"]))

    return story


def page_chrome(title: str):
    def draw(canvas, doc) -> None:
        canvas.saveState()
        width, height = A4
        canvas.setStrokeColor(colors.HexColor("#A9BFCE"))
        canvas.setLineWidth(0.5)
        canvas.line(18 * mm, height - 14 * mm, width - 18 * mm, height - 14 * mm)
        canvas.setFont(FONT_BOLD, 7.5)
        canvas.setFillColor(colors.HexColor("#476477"))
        canvas.drawString(18 * mm, height - 10.5 * mm, "NAN 2026 사전과제 제출 문서")
        canvas.drawRightString(width - 18 * mm, height - 10.5 * mm, title)
        canvas.line(18 * mm, 13 * mm, width - 18 * mm, 13 * mm)
        canvas.setFont(FONT_REGULAR, 7.5)
        canvas.drawCentredString(width / 2, 8.5 * mm, f"2026.08.10  |  {doc.page}")
        canvas.restoreState()

    return draw


class NumberedCanvasMixin:
    """Unused placeholder retained to make page number intent explicit."""


def build_pdf(markdown_name: str, pdf_name: str, running_title: str) -> Path:
    source = SUBMISSION / markdown_name
    output = SUBMISSION / pdf_name
    s = styles()
    story = markdown_story(source.read_text(encoding="utf-8"), s)
    doc = SimpleDocTemplate(
        str(output),
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=20 * mm,
        bottomMargin=19 * mm,
        title=running_title,
        author="NAN 2026 applicant",
    )
    doc.build(story, onFirstPage=page_chrome(running_title), onLaterPages=page_chrome(running_title))
    return output


def validate(path: Path, expected: str) -> str:
    reader = PdfReader(str(path))
    extracted = "".join(page.extract_text() or "" for page in reader.pages)
    if expected not in extracted:
        raise RuntimeError(f"Expected title not found in {path.name}")
    return f"{path.name}: {len(reader.pages)} pages, {path.stat().st_size} bytes, title verified"


def main() -> None:
    register_fonts()
    intro = build_pdf(
        "01_GAME_INTRODUCTION.md",
        "NAN2026_Second_Statement_Game_Introduction.pdf",
        "두 번째 진술 | 게임 소개 및 설명",
    )
    ai = build_pdf(
        "02_AI_USAGE_TECHNICAL_DOCUMENT.md",
        "NAN2026_Second_Statement_AI_Technical.pdf",
        "두 번째 진술 | AI 활용 기술 문서",
    )
    print(validate(intro, "두 번째 진술"))
    print(validate(ai, "AI 활용 기술 문서"))


if __name__ == "__main__":
    main()
