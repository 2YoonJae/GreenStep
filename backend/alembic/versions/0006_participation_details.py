"""활동 기록 확장 테이블 (participations 와 1:1)

노션 participations 표에 없지만 기록 제출·기관 승인 화면에 필요한 항목을 분리 저장
(user_profiles · activity_details 와 같은 '확장 1:1 테이블' 방식)

- note          : 청년이 제출할 때 남긴 메모 (기관 승인 화면에 표시)
- submitted_at  : 제출 일시
- reviewed_at   : 기관 처리(승인·반려) 일시
- reviewed_by   : 처리한 기관 담당자 (users.user_id)
- reject_reason : 반려 사유 (청년 화면에 표시)

예전(시드) 기록은 이 행이 없을 수 있음 → API 는 메모 없음 · 제출 시각은 가치 계산 시각으로 대신 표시

Revision ID: 0006
Revises: 0005
"""
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE participation_details (
            participation_id UUID         PRIMARY KEY REFERENCES participations (participation_id) ON DELETE CASCADE,
            note             VARCHAR(500) NOT NULL DEFAULT '',
            submitted_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
            reviewed_at      TIMESTAMPTZ,
            reviewed_by      UUID         REFERENCES users (user_id) ON DELETE SET NULL,
            reject_reason    VARCHAR(500)
        )
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS participation_details")
