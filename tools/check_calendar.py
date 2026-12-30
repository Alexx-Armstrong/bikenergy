"""Проверка календаря Bikenergy. Без --online работает без сети, файлы не меняет."""

import argparse
import json
import re
import sys
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen

DATA = Path(__file__).resolve().parents[1] / "js" / "races-2027.js"
FEED = "https://fatracing.ru/events/calendars/road.ics"


def check():
    text = DATA.read_text(encoding="utf-8").split("const raceCalendar = ", 1)[1]
    calendar = json.loads(text.strip().removesuffix(";"))
    date.fromisoformat(calendar["updated"])
    ids, keys, fat = set(), set(), {}
    pending = 0
    for row in calendar["events"]:
        slug, start = row["id"], row["start"]
        if not re.fullmatch(r"[a-z0-9-]+", slug) or slug in ids:
            raise ValueError(f"Некорректный или повторный id {slug}")
        ids.add(slug)
        if any(not row[k].strip() for k in ("title", "discipline", "place", "series")):
            raise ValueError(f"{slug} — пустое поле")
        if not re.fullmatch(r"\d{4}-\d{2}(-\d{2})?", start):
            raise ValueError(f"{slug} — формат даты")
        month_only = len(start) == 7
        pending += month_only
        day = date.fromisoformat(start + ("-01" if month_only else ""))
        if day.year != calendar["year"]:
            raise ValueError(f"{slug} — другой сезон")
        if "end" in row:
            end = date.fromisoformat(row["end"])
            if month_only or end.year != day.year or end <= day or end.isoformat() != row["end"]:
                raise ValueError(f"{slug} — неверный период")
        key = (start, *(re.sub(r"\W", "", row[k].casefold().replace("ё", "е"))
                        for k in ("title", "place", "discipline")))
        if key in keys:
            raise ValueError(f"{slug} — повтор гонки в том же месте и в тот же день")
        keys.add(key)
        if row["level"] not in {"Любительские", "Официальные", "Смешанные"}:
            raise ValueError(f"{slug} — проверьте тип соревнований")
        if not isinstance(row["regions"], list) or not row["links"]:
            raise ValueError(f"{slug} — нет списка регионов или источников")
        for flag in ("team", "cancelled"):
            if flag in row and not isinstance(row[flag], bool):
                raise ValueError(f"{slug} — {flag} должно быть логическим значением")
        for name, format_name, ages in row.get("program", []):
            if not (name and format_name and ages):
                raise ValueError(f"{slug} — неполный зачёт")
        for name, link in row["links"]:
            url = urlsplit(link)
            if not name or not link.startswith("https://") or not url.hostname or url.username:
                raise ValueError(f"{slug} — неверная ссылка")
            if url.hostname == "fatracing.ru" and re.fullmatch(r"/events/\d+", url.path):
                number = url.path.split("/")[-1]
                if number in fat:
                    raise ValueError(f"{slug} — повтор ссылки FATRACING {number}")
                fat[number] = row

    print(f"Сезон {calendar['year']}. С датами {len(ids) - pending}, ждут даты {pending}, "
          f"ссылок на гонки FATRACING {len(fat)}.")
    return calendar["year"], fat


def feed_rows(text):
    # Подписка содержит как целые дни, так и время старта с TZID.
    for block in re.findall(r"BEGIN:VEVENT(.*?)END:VEVENT", re.sub(r"\r?\n[ \t]", "", text), re.S):
        fields = {}
        for line in block.splitlines():
            key, _, value = line.partition(":")
            fields[key.split(";")[0]] = value
        match = re.fullmatch(r"fatracing-event-(\d+)@fatracing\.ru", fields["UID"])
        if not match:
            raise ValueError("В подписке изменился формат UID")
        start = fields["DTSTART"]
        end = fields.get("DTEND", start)
        first = date.fromisoformat(start[:8])
        last = date.fromisoformat(end[:8])
        if last > first and len(end) == 8:
            last -= timedelta(days=1)
        yield match[1], fields["SUMMARY"], first.isoformat(), last.isoformat()


def compare(year, fat):
    with urlopen(FEED, timeout=20) as response:
        text = response.read().decode("utf-8-sig")
    rows = list(feed_rows(text))
    if not rows:
        raise ValueError("Пустой ответ FATRACING. Проверьте источник вручную.")
    seen = set()
    for number, title, start, end in rows:
        if not start.startswith(str(year) + "-"):
            continue
        row = fat.get(number)
        seen.add(number)
        if not row:
            print(f"Новая запись у источника — {start} {title} https://fatracing.ru/events/{number}")
        elif (row["start"], row.get("end", row["start"])) != (start, end):
            print(f"Сверить {row['id']} — в подписке {start}…{end}, на сайте "
                  f"{row['start']}…{row.get('end', row['start'])}.")
    for number in sorted(fat.keys() - seen):
        if fat[number].get("end", fat[number]["start"]) >= date.today().isoformat():
            print(f"Нет в подписке — {fat[number]['id']}. Проверить у организатора.")
    print(f"В подписке за {year} год найдено {len(seen)} записей. Изменений в файлах нет.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--online", action="store_true", help="сверить идентификаторы и даты с FATRACING")
    args = parser.parse_args()
    try:
        result = check()
        if args.online:
            compare(*result)
    except (ValueError, OSError, KeyError, IndexError, TypeError) as error:
        sys.exit(f"Проверка не завершена — {error}")
