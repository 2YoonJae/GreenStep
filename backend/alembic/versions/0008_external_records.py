"""1365 활동확인서 기록 — 외부 활동 정보를 기록 확장 테이블에 저장

1365 등 외부에서 한 봉사는 우리 공고(activities)가 없어 participations.activity_id 가 NULL.
청년이 확인서와 함께 입력한 활동 정보를 participation_details 에 담는다 (GreenStep 기록은 NULL).

- external_title    : 활동명
- external_org_name : 수요처(기관명)
- external_category : GreenStep 표준 분야 (단가 결정)
- certificate_name  : 첨부한 확인서의 원래 파일명 (화면 표시용). 파일 자체는 evidence_documents
                      (document_type='1365_CERT', private_storage_key = 비공개 저장소 경로)

Revision ID: 0008
Revises: 0007
"""
from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        ALTER TABLE participation_details
            ADD COLUMN external_title    VARCHAR(255),
            ADD COLUMN external_org_name VARCHAR(200),
            ADD COLUMN external_category VARCHAR(100)
                       CHECK (external_category IN ('education', 'care', 'environment', 'health')),
            ADD COLUMN certificate_name  VARCHAR(255)
        """
    )


def downgrade() -> None:
    op.execute(
        """
        ALTER TABLE participation_details
            DROP COLUMN IF EXISTS certificate_name,
            DROP COLUMN IF EXISTS external_category,
            DROP COLUMN IF EXISTS external_org_name,
            DROP COLUMN IF EXISTS external_title
        """
    )
