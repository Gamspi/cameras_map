def normalize_email(email: str) -> str:
    """Normalize email address for case-insensitive lookup and storage."""
    return email.strip().lower()


def format_short_name(full_name: str) -> str:
    """Format full Russian/multi-part name as 'Surname N. P.'.

    Examples:
        "Михайлов Иван Иванович" -> "Михайлов И. И."
        "Иванов Пётр" -> "Иванов П."
        "Оператор" -> "Оператор"
    """
    parts = full_name.split()
    if not parts:
        return ""
    if len(parts) == 1:
        return parts[0]
    surname = parts[0]
    initials = " ".join(f"{part[0]}." for part in parts[1:])
    return f"{surname} {initials}"
