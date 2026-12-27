from sqlalchemy import or_

_TO_LATIN = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_TO_PERSIAN = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")
_TO_ARABIC = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")


def text_like(column, pattern: str, escape: str = None):
    """ILIKE for text that people write: its digits may be saved as 5, ۵ or ٥."""
    latin = pattern.translate(_TO_LATIN)
    forms = {
        pattern,
        latin,
        latin.translate(_TO_PERSIAN),
        latin.translate(_TO_ARABIC),
    }
    return or_(*(column.ilike(form, escape=escape) for form in sorted(forms)))
