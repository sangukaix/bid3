from datetime import datetime, timedelta
from math import ceil

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from bids.models import BidNotice
from bids.services.g2b_api import fetch_bid_notices


def parse_date(value):
    if not value:
        return None

    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except (TypeError, ValueError):
        return None


def parse_datetime(date_value, time_value):
    if not date_value:
        return None

    time_value = time_value or "23:59"

    try:
        date_time = datetime.strptime(
            f"{date_value} {time_value}",
            "%Y-%m-%d %H:%M",
        )
    except (TypeError, ValueError):
        return None

    return timezone.make_aware(
        date_time,
        timezone.get_current_timezone(),
    )


def parse_amount(value):
    if not value:
        return None

    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def parse_yes_no(value):
    return value == "Y"


def determine_deadline_status(status, close_at):
    if status == "취소공고":
        return BidNotice.DeadlineStatus.EXPIRED

    if close_at is None:
        return BidNotice.DeadlineStatus.REVIEW

    if close_at <= timezone.now():
        return BidNotice.DeadlineStatus.EXPIRED

    return BidNotice.DeadlineStatus.ACTIVE


def notice_order(value):
    try:
        return int(value or 0)
    except (TypeError, ValueError):
        return 0


def update_latest_notices(latest_notices, items):
    for item in items:
        bid_ntce_no = item.get("bidNtceNo")

        if not bid_ntce_no:
            continue

        previous = latest_notices.get(bid_ntce_no)

        if previous is None or notice_order(item.get("bidNtceOrd")) >= notice_order(previous.get("bidNtceOrd")):
            latest_notices[bid_ntce_no] = item


def build_notice_defaults(item, status, close_at, deadline_status):
    return {
        "title": item.get("bidNtceNm", ""),
        "status": status,
        "business_type": item.get("bsnsDivNm", ""),
        "contract_method": item.get("cntrctCnclsMthdNm", ""),
        "notice_organization": item.get("ntceInsttNm", ""),
        "demand_organization": item.get("dmndInsttNm", ""),
        "notice_date": parse_date(item.get("bidNtceDate")),
        "close_at": close_at,
        "deadline_status": deadline_status,
        "budget_amount": parse_amount(item.get("asignBdgtAmt")),
        "estimated_price": parse_amount(item.get("presmptPrce")),
        "region_limit": parse_yes_no(item.get("rgnLmtYn")),
        "allowed_region": item.get("prtcptPsblRgnNm", ""),
        "industry_limit": parse_yes_no(item.get("indstrytyLmtYn")),
        "allowed_industry": item.get("bidprcPsblIndstrytyNm", ""),
        "source_url": item.get("bidNtceUrl", ""),
        "raw_data": item,
        # 확인 필요 공고도 경고를 붙여 추천하므로 후보 상태를 유지한다.
        "is_active": deadline_status != BidNotice.DeadlineStatus.EXPIRED,
    }


def notice_day_windows(start_at, end_at):
    """The standard API accepts one Korean calendar date per request."""
    while end_at >= start_at:
        midnight = end_at.replace(hour=0, minute=0)
        yield max(start_at, midnight), end_at
        end_at = midnight - timedelta(minutes=1)


class Command(BaseCommand):
    help = "나라장터 입찰공고를 수집합니다."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=30, help="최근 며칠의 공고를 수집할지 지정합니다.")
        parser.add_argument(
            "--max-pages",
            type=int,
            help="시험 실행에서 가져올 최대 페이지 수",
        )

    def handle(self, *args, **options):
        max_pages = options["max_pages"]
        days = options["days"]

        if max_pages is not None and max_pages < 1:
            raise CommandError("--max-pages는 1 이상이어야 합니다.")

        if not 1 <= days <= 30:
            raise CommandError("--days는 1~30이어야 합니다.")
        page_size = 999
        end_at = timezone.localtime().replace(second=0, microsecond=0)
        start_at = end_at - timedelta(days=days)

        self.stdout.write(
            f"나라장터 API 요청: {start_at:%Y-%m-%d %H:%M} ~ "
            f"{end_at:%Y-%m-%d %H:%M}"
        )

        latest_notices = {}
        fetched_count = 0
        pages_fetched = 0
        for day_start, day_end in notice_day_windows(start_at, end_at):
            page_no = 1
            total_pages = 1
            while page_no <= total_pages and (max_pages is None or pages_fetched < max_pages):
                result = fetch_bid_notices(
                    page_no=page_no, num_of_rows=page_size, start_at=day_start, end_at=day_end,
                )["response"]["body"]
                if page_no == 1:
                    total_pages = ceil(int(result.get("totalCount") or 0) / page_size)
                items = result.get("items") or []
                fetched_count += len(items)
                pages_fetched += 1
                update_latest_notices(latest_notices, items)
                page_no += 1
            if max_pages is not None and pages_fetched >= max_pages:
                break

        created_count = updated_count = active_count = review_count = 0
        expired_skipped_count = older_skipped_count = 0

        with transaction.atomic():
            BidNotice.objects.filter(close_at__lte=timezone.now(), is_active=True).update(
                deadline_status=BidNotice.DeadlineStatus.EXPIRED, is_active=False,
            )
            # SQLite 매개변수 한도 안에서 이번 수집 대상만 조회합니다.
            numbers = list(latest_notices)
            for offset in range(0, len(numbers), 500):
                batch = numbers[offset:offset + 500]
                existing = {}
                for number, order in BidNotice.objects.filter(
                    bid_ntce_no__in=batch,
                ).values_list("bid_ntce_no", "bid_ntce_ord"):
                    existing.setdefault(number, set()).add(order)

                changed = []
                superseded = []
                for number in batch:
                    item = latest_notices[number]
                    order = str(item.get("bidNtceOrd") or "000")
                    orders = existing.get(number, set())
                    # 짧은 기간을 다시 조회해도 이미 받은 정정·취소공고를 되돌리지 않습니다.
                    if any(notice_order(old) > notice_order(order) for old in orders):
                        older_skipped_count += 1
                        continue
                    status = item.get("bidNtceSttusNm", "")
                    close_at = parse_datetime(item.get("bidClseDate"), item.get("bidClseTm"))
                    deadline_status = determine_deadline_status(status, close_at)
                    if deadline_status == BidNotice.DeadlineStatus.EXPIRED and not orders:
                        expired_skipped_count += 1
                        continue

                    if orders - {order}:
                        superseded.append(number)
                    defaults = build_notice_defaults(item, status, close_at, deadline_status)
                    changed.append(BidNotice(bid_ntce_no=number, bid_ntce_ord=order, **defaults))
                    if order in orders:
                        updated_count += 1
                    else:
                        created_count += 1
                    if deadline_status == BidNotice.DeadlineStatus.ACTIVE:
                        active_count += 1
                    elif deadline_status == BidNotice.DeadlineStatus.REVIEW:
                        review_count += 1

                if superseded:
                    BidNotice.objects.filter(bid_ntce_no__in=superseded, is_active=True).update(is_active=False)
                if changed:
                    BidNotice.objects.bulk_create(
                        changed, update_conflicts=True,
                        unique_fields=["bid_ntce_no", "bid_ntce_ord"],
                        update_fields=[*defaults, "updated_at"],
                    )

        self.stdout.write(self.style.SUCCESS("입찰공고 수집이 완료됐습니다."))
        self.stdout.write(f"이번에 조회한 페이지: {pages_fetched}페이지")
        self.stdout.write(f"확인한 원본 행: {fetched_count:,}건")
        self.stdout.write(f"최신 공고번호: {len(latest_notices):,}건")
        self.stdout.write(f"유효공고 처리: {active_count:,}건")
        self.stdout.write(f"확인 필요 처리: {review_count:,}건")
        self.stdout.write(f"과거 마감공고 제외: {expired_skipped_count:,}건")
        self.stdout.write(f"기존보다 낮은 차수 제외: {older_skipped_count:,}건")
        self.stdout.write(f"새로 저장: {created_count:,}건")
        self.stdout.write(f"기존 업데이트: {updated_count:,}건")
        self.stdout.write(f"현재 DB 전체: {BidNotice.objects.count():,}건")
