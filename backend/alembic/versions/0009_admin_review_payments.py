"""관리자 · 공고 심사 · 기관 직원 정보 · 관심 활동 · 결제

- admin_accounts      : 관리자 계정 (users 행 + 이 표에 있으면 관리자). 로그인 아이디는 users.email 에 그대로(예: admin)
- activities.status   : PENDING(관리자 승인 대기) · REJECTED(반려) 추가 — 기관이 게시를 요청하면 PENDING,
                        관리자가 승인하면 RECRUITING 으로 공개
- activity_details    : weight_note(기관이 쓴 가산 항목 신청 사유) · review_reason(관리자 반려 사유) · reviewed_at
                        가산 항목(weight_difficulty · weight_shortage · weight_vulnerable)은 기관이 신청하고 관리자가 승인 때 확정
- org_members         : 기관 직원 개인정보 phone · department · position (가입 때 입력)
- organization_keys   : 이제 관리자가 기관 정보를 등록하면서 발급 → 키 1개 = 기관 1곳, 직원 여러 명이 같은 키로 가입.
                        (테이블 구조는 그대로. 쓰이지 않은 예전 키는 seed 가 데모 기관에 연결)
- saved_activities    : 청년의 관심 활동 (계정별)
- payments            : 결제 내역 (목업 결제 — 실결제 없음). 봉사 이력서 3,000원 · ESG 경영 보고서 10,000원
- esg_reports.revision: 한 번 결제로 발행 후 무료 수정(새 버전) 몇 번째인지 0~3. 3번을 넘기면 새 버전은 다시 결제

Revision ID: 0009
Revises: 0008
"""
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE admin_accounts (
            user_id    UUID        PRIMARY KEY REFERENCES users (user_id) ON DELETE CASCADE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
        """
    )

    # 키는 이제 발급할 때부터 기관에 연결되고 used_at 은 '처음 가입한 시각' → 둘을 묶던 제약 제거
    op.execute("ALTER TABLE organization_keys DROP CONSTRAINT IF EXISTS organization_keys_used_ck")

    op.execute("ALTER TABLE activities DROP CONSTRAINT IF EXISTS activities_status_check")
    op.execute(
        """
        ALTER TABLE activities ADD CONSTRAINT activities_status_check
            CHECK (status IN ('DRAFT', 'PENDING', 'REJECTED', 'RECRUITING', 'CLOSED', 'CANCELLED'))
        """
    )
    op.execute(
        """
        ALTER TABLE activity_details
            ADD COLUMN weight_note   TEXT         NOT NULL DEFAULT '',
            ADD COLUMN review_reason VARCHAR(500),
            ADD COLUMN reviewed_at   TIMESTAMPTZ
        """
    )

    op.execute(
        """
        ALTER TABLE org_members
            ADD COLUMN phone      VARCHAR(20)  NOT NULL DEFAULT '',
            ADD COLUMN department VARCHAR(100) NOT NULL DEFAULT '',
            ADD COLUMN position   VARCHAR(100) NOT NULL DEFAULT ''
        """
    )

    op.execute(
        """
        CREATE TABLE saved_activities (
            user_id     UUID        NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
            activity_id UUID        NOT NULL REFERENCES activities (activity_id) ON DELETE CASCADE,
            created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
            PRIMARY KEY (user_id, activity_id)
        )
        """
    )

    op.execute(
        """
        CREATE TABLE payments (
            payment_id      UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id         UUID        NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,       -- 결제한 회원
            organization_id UUID        REFERENCES organizations (organization_id) ON DELETE CASCADE, -- 보고서 결제의 기관
            kind            VARCHAR(20) NOT NULL CHECK (kind IN ('RESUME', 'REPORT')),
            target_id       UUID,                                   -- resume_documents.resume_id 또는 esg_reports.report_id
            amount_krw      INTEGER     NOT NULL CHECK (amount_krw >= 0),
            method          VARCHAR(20) NOT NULL CHECK (method IN ('CARD', 'TRANSFER', 'EASY')),
            status          VARCHAR(20) NOT NULL DEFAULT 'PAID' CHECK (status IN ('PAID', 'CANCELLED')),
            paid_at         TIMESTAMPTZ NOT NULL DEFAULT now()
        )
        """
    )
    op.execute("CREATE INDEX payments_user_idx ON payments (user_id)")

    op.execute("ALTER TABLE esg_reports ADD COLUMN revision INTEGER NOT NULL DEFAULT 0 CHECK (revision BETWEEN 0 AND 3)")


def downgrade() -> None:
    op.execute("ALTER TABLE esg_reports DROP COLUMN IF EXISTS revision")
    op.execute("DROP TABLE IF EXISTS payments")
    op.execute("DROP TABLE IF EXISTS saved_activities")
    op.execute("ALTER TABLE org_members DROP COLUMN IF EXISTS position, DROP COLUMN IF EXISTS department, DROP COLUMN IF EXISTS phone")
    op.execute("ALTER TABLE activity_details DROP COLUMN IF EXISTS reviewed_at, DROP COLUMN IF EXISTS review_reason, DROP COLUMN IF EXISTS weight_note")
    op.execute("UPDATE activities SET status = 'DRAFT' WHERE status IN ('PENDING', 'REJECTED')")
    op.execute("ALTER TABLE activities DROP CONSTRAINT IF EXISTS activities_status_check")
    op.execute("ALTER TABLE activities ADD CONSTRAINT activities_status_check CHECK (status IN ('DRAFT', 'RECRUITING', 'CLOSED', 'CANCELLED'))")
    op.execute("DROP TABLE IF EXISTS admin_accounts")
