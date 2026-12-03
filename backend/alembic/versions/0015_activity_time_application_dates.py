"""공고 하루 활동 시간 + 신청 날짜 여러 개 (2026-12-03 사용자 지시)

- activity_details.daily_start_time / daily_end_time : 기관이 정한 하루 활동 시간 (예: 14:00~17:00).
  회당 활동 시간(hours_per_session)은 이 시간으로 계산(0.5시간 단위 내림). 1365 수집 공고는 NULL
- application_dates : 청년이 활동 기간 안에서 고른 참여 날짜 (신청 1건 = 날짜 여러 개).
  날짜마다 그 시점 공고 활동 시간을 복사해 둠 → 같은 날 시간이 겹치는 다른 신청은 받지 않음.
  기관은 날짜별로 활동을 확인해 승인/반려 (participations 의 활동일 = activity_date)
- 기존 GreenStep 공고는 10:00 시작 + 회당 시간으로 채움

Revision ID: 0015
Revises: 0014
"""
from alembic import op

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE activity_details ADD COLUMN daily_start_time TIME")
    op.execute("ALTER TABLE activity_details ADD COLUMN daily_end_time TIME")
    op.execute(
        """
        UPDATE activity_details d
           SET daily_start_time = TIME '10:00',
               daily_end_time = TIME '10:00' + make_interval(mins => LEAST(GREATEST((d.hours_per_session * 60)::int, 30), 13 * 60))
          FROM activities a
         WHERE a.activity_id = d.activity_id AND a.source_type = 'GREENSTEP'
        """
    )
    op.execute(
        """
        CREATE TABLE application_dates (
            application_id UUID NOT NULL REFERENCES applications(application_id) ON DELETE CASCADE,
            activity_date  DATE NOT NULL,
            start_time     TIME NOT NULL,
            end_time       TIME NOT NULL,
            created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
            PRIMARY KEY (application_id, activity_date),
            CONSTRAINT application_dates_time_ck CHECK (start_time < end_time)
        )
        """
    )
    op.execute("CREATE INDEX application_dates_date_idx ON application_dates (activity_date)")


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS application_dates")
    op.execute("ALTER TABLE activity_details DROP COLUMN IF EXISTS daily_end_time")
    op.execute("ALTER TABLE activity_details DROP COLUMN IF EXISTS daily_start_time")
