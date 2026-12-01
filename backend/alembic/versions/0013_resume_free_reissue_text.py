"""봉사 이력서 무료 재발급 안내 문구 — 결제 1번(3,000원) = 발급 + 재발급 3번 무료

스키마 변경 없음. 0011 이 넣은 공지 「유료 서비스 가격 안내」 본문과 FAQ 「봉사 이력서에는 어떤 기록이 들어가나요?」
답변을 새 요금 규칙으로 바꿈. 관리자가 이미 고친 문구(처음 문구와 다른 경우)는 건드리지 않음.

Revision ID: 0013
Revises: 0012
"""
import sqlalchemy as sa
from alembic import op

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None

OLD_NOTICE = (
    "봉사 이력서 발급 1건 3,000원, ESG 경영 보고서 1건 10,000원입니다.\n"
    "ESG 경영 보고서는 한 번 결제로 발행 후 3번까지 무료로 수정(새 버전)할 수 있고, 그 뒤 수정은 다시 결제합니다."
)
NEW_NOTICE = (
    "봉사 이력서 1건 3,000원, ESG 경영 보고서 1건 10,000원입니다.\n"
    "봉사 이력서는 한 번 결제로 발급한 뒤 3번까지 무료로 재발급할 수 있고, "
    "ESG 경영 보고서는 한 번 결제로 발행한 뒤 3번까지 무료로 수정(새 버전)할 수 있습니다. 그 뒤에는 다시 결제합니다."
)
OLD_FAQ = "주최 기관이 승인한 기록과 GreenStep 관리자가 확인한 1365 확인서 기록만 들어갑니다. 발급할 때마다 3,000원이 결제됩니다."
NEW_FAQ = (
    "주최 기관이 승인한 기록과 GreenStep 관리자가 확인한 1365 확인서 기록만 들어갑니다. "
    "3,000원을 한 번 결제하면 발급하고, 그 뒤 재발급 3번은 무료입니다. 무료 재발급을 다 쓰면 다시 결제합니다."
)


def _swap(old_notice: str, new_notice: str, old_faq: str, new_faq: str) -> None:
    conn = op.get_bind()
    conn.execute(sa.text("UPDATE notices SET body = :new WHERE body = :old"), {"new": new_notice, "old": old_notice})
    conn.execute(sa.text("UPDATE faqs SET answer = :new WHERE answer = :old"), {"new": new_faq, "old": old_faq})


def upgrade() -> None:
    _swap(OLD_NOTICE, NEW_NOTICE, OLD_FAQ, NEW_FAQ)


def downgrade() -> None:
    _swap(NEW_NOTICE, OLD_NOTICE, NEW_FAQ, OLD_FAQ)
