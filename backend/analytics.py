from collections import Counter
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Query

from .db import database, settings

routes = APIRouter()


@routes.get("/analytics")
def analytics(days: int = Query(30, ge=1, le=366), category: int | None = None):
    with database() as c:
        tz = ZoneInfo(settings(c).get("timezone", "Asia/Shanghai"))
        end = datetime.now(UTC)
        today = end.astimezone(tz).date()
        start = datetime.combine(today - timedelta(days=days - 1), datetime.min.time(), tz)
        trend = {
            str(start.date() + timedelta(days=i)): {"reviews": 0, "wrong": 0, "minutes": 0.0}
            for i in range(days)
        }
        ratings = Counter()
        mastery = {}
        unique = set()
        for row in c.execute(
            "select r.item,r.at,r.rating,coalesce(k.name,'未分类') as cat from reviews r left join content n on r.item=n.id left join category k on n.category=k.id where r.at>=? and (? is null or n.category=?) order by r.id",
            (start.astimezone(UTC).isoformat(), category, category),
        ):
            key = str(datetime.fromisoformat(row["at"]).astimezone(tz).date())
            if key not in trend:
                continue
            rating = row["rating"]
            trend[key]["reviews"] += 1
            trend[key]["wrong"] += int(rating <= 2)
            ratings[rating] += 1
            if row["item"] is not None:
                unique.add(row["item"])
                mastery[row["item"]] = (row["cat"], rating)
        for row in c.execute(
            "select start,stop from timers where stop is null or stop>=?",
            (start.astimezone(UTC).isoformat(),),
        ):
            left = max(start, datetime.fromisoformat(row[0]).astimezone(tz))
            right = min(end, datetime.fromisoformat(row[1]) if row[1] else end).astimezone(tz)
            while left < right:
                midnight = datetime.combine(left.date() + timedelta(days=1), datetime.min.time(), tz)
                stop = min(right, midnight)
                trend[str(left.date())]["minutes"] += (stop.timestamp() - left.timestamp()) / 60
                left = stop
        grouped = {}
        for name, rating in mastery.values():
            counts = grouped.setdefault(name, {"studied": 0, "good": 0})
            counts["studied"] += 1
            counts["good"] += int(rating >= 3)
        totals = dict(
            c.execute(
                "select kind,count(*) from content where (? is null or category=?) group by kind",
                (category, category),
            ).fetchall()
        )
        favorite = c.execute(
            "select count(*) from content where kind='question' and json_extract(meta,'$.favorite')=1 and (? is null or category=?)",
            (category, category),
        ).fetchone()[0]
        tasks = c.execute("select count(*),coalesce(sum(done),0) from tasks").fetchone()
        return {
            "trend": trend,
            "ratings": ratings,
            "categories": grouped,
            "unique": len(unique),
            "totals": totals,
            "favorite": favorite,
            "tasks": list(tasks),
            "timezone": tz.key,
        }
