"""청년 회원 현재 거주 지역 (봉사활동 찾기 「가까운 순」 정렬 기준)

- user_profiles.residence_region : 시·도 (서울 · 경기 … — app/domain.py REGION_CODE 의 키)
- user_profiles.residence_city   : 시·군·구 (예: 성남시, 마포구)
희망 분야(target_field)는 2026-12-02 화면·API 에서 뺐다. 컬럼은 예전 데이터 보존을 위해 남김.

Revision ID: 0014
Revises: 0013
"""
from alembic import op

revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE user_profiles ADD COLUMN residence_region VARCHAR(10) NOT NULL DEFAULT ''")
    op.execute("ALTER TABLE user_profiles ADD COLUMN residence_city VARCHAR(50) NOT NULL DEFAULT ''")


def downgrade() -> None:
    op.execute("ALTER TABLE user_profiles DROP COLUMN IF EXISTS residence_city")
    op.execute("ALTER TABLE user_profiles DROP COLUMN IF EXISTS residence_region")
