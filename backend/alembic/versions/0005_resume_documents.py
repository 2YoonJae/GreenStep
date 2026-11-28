"""봉사 이력서 발급본

- resume_documents : 청년이 발급한 봉사 이력서. 발급 시점의 집계 결과를 snapshot(JSONB)으로 고정하고
                     확인번호(confirm_no)로 /verify 진위 조회. 다시 발급하면 새 행(새 확인번호)이 생김.
                     total_minutes · total_value_krw 는 조회용 사본 (snapshot 안의 값과 같음)

Revision ID: 0005
Revises: 0004
"""
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE resume_documents (
            resume_id       UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id         UUID          NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
            confirm_no      VARCHAR(20)   NOT NULL UNIQUE
                            CHECK (confirm_no ~ '^GSR-[0-9]{4}-[0-9]{4}-[0-9A-Z]{4}$'),  -- GSR-연도-순번-코드
            total_minutes   INTEGER       NOT NULL CHECK (total_minutes >= 0),
            total_value_krw DECIMAL(15,2) NOT NULL CHECK (total_value_krw >= 0),
            snapshot        JSONB         NOT NULL,                      -- 발급 시점 이력서 내용 (기관 승인 기록만)
            issued_at       TIMESTAMPTZ   NOT NULL DEFAULT now()
        )
        """
    )
    op.execute("CREATE INDEX resume_documents_user_idx ON resume_documents (user_id, issued_at DESC)")


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS resume_documents")
