"""1365 확인서 기록 — 청년이 적는 활동 장소 + 확인서 여러 장

- participation_details.external_place : 청년이 1365 확인서를 제출하며 적은 활동 장소.
  관리자가 검증하며 고칠 수 있고, 승인하면 verified_place 와 함께 저장 (이력서 [활동장소])
- evidence_documents.original_name : 첨부한 원래 파일명 (화면 표시용 — 저장 경로에는 쓰지 않음).
  확인서는 기록 하나에 여러 장 (evidence_documents 여러 행). 예전 기록은 participation_details.certificate_name

Revision ID: 0012
Revises: 0011
"""
from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE participation_details ADD COLUMN external_place VARCHAR(255)")
    op.execute("ALTER TABLE evidence_documents ADD COLUMN original_name VARCHAR(255)")


def downgrade() -> None:
    op.execute("ALTER TABLE evidence_documents DROP COLUMN IF EXISTS original_name")
    op.execute("ALTER TABLE participation_details DROP COLUMN IF EXISTS external_place")
