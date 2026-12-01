"""공개 공고의 예전 자동 '후보' 가중치 상태 정리

0009 부터 weight_status CANDIDATE 는 '기관이 가산 항목을 신청했고 관리자 승인 전'이라는 뜻.
예전에는 자동 분류 후보도 CANDIDATE 로 저장해, 이미 게시된(모집 중·마감·취소) 공고에 '신청 중'으로 보이던 것을 NONE 으로 정리
(가중치 값은 원래 1.0 이라 바뀌지 않음, 자동 분류 근거 difficulty_reason 은 그대로)

Revision ID: 0010
Revises: 0009
"""
from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        UPDATE activity_details d
           SET weight_status = 'NONE', weight_difficulty = false, weight_shortage = false, weight_vulnerable = false
          FROM activities a
         WHERE a.activity_id = d.activity_id
           AND d.weight_status = 'CANDIDATE'
           AND a.status IN ('RECRUITING', 'CLOSED', 'CANCELLED')
        """
    )


def downgrade() -> None:
    pass  # 데이터 정리 — 되돌리지 않음
