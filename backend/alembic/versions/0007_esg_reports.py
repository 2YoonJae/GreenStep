"""ESG 경영 보고서

- esg_reports : 기관의 연간 ESG 경영 보고서 (연도 · 버전별 한 행)
    · design      : 디자인 A안(Ocean Corporate) / B안(Editorial Mono) / C안(Swiss Grid)
    · status      : DRAFT(작성 중 · 워터마크 미리보기) → PAID(결제 완료, 데모) → PUBLISHED(발행)
    · 본문        : headline(인사말 제목) · greeting(인사말) · signer(기관장 서명) · intro(기관 소개)
                    · highlights(주요 활동과 성과) · plan(내년 계획, 줄마다 "시기 | 내용")
                    본문의 숫자는 자리 표시({총가치} 등)로 쓰고 화면이 집계값으로 채움
    · ai_usage_*  : AI 초안 사용 횟수 (인사말 · 기관 소개, 섹션당 3회)
    · snapshot    : 발행 시점 집계(JSONB, API ReportSnapshot 그대로) — 발행 후 고정
    · confirm_no  : 확인번호 GS-연도-순번-코드 → /verify 진위 조회
  발행 후 수정은 새 버전(새 행). 한 기관 · 한 연도에 발행 전(작성 중·결제 완료) 보고서는 하나만

Revision ID: 0007
Revises: 0006
"""
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE esg_reports (
            report_id         UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
            organization_id   UUID         NOT NULL REFERENCES organizations (organization_id) ON DELETE CASCADE,
            year              INTEGER      NOT NULL CHECK (year BETWEEN 2000 AND 2100),
            version           INTEGER      NOT NULL CHECK (version >= 1),
            design            VARCHAR(1)   NOT NULL DEFAULT 'A' CHECK (design IN ('A', 'B', 'C')),
            status            VARCHAR(20)  NOT NULL DEFAULT 'DRAFT'
                              CHECK (status IN ('DRAFT', 'PAID', 'PUBLISHED')),     -- 작성 중 / 결제 완료 / 발행
            headline          VARCHAR(100) NOT NULL DEFAULT '',
            greeting          TEXT         NOT NULL DEFAULT '',
            signer            VARCHAR(100) NOT NULL DEFAULT '',
            intro             TEXT         NOT NULL DEFAULT '',
            highlights        TEXT         NOT NULL DEFAULT '',
            plan              TEXT         NOT NULL DEFAULT '',
            ai_usage_greeting INTEGER      NOT NULL DEFAULT 0 CHECK (ai_usage_greeting BETWEEN 0 AND 3),
            ai_usage_intro    INTEGER      NOT NULL DEFAULT 0 CHECK (ai_usage_intro BETWEEN 0 AND 3),
            snapshot          JSONB,
            confirm_no        VARCHAR(20)  UNIQUE CHECK (confirm_no ~ '^GS-[0-9]{4}-[0-9]{4}-[0-9A-Z]{4}$'),
            paid_at           TIMESTAMPTZ,
            published_at      TIMESTAMPTZ,
            created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
            updated_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
            UNIQUE (organization_id, year, version),
            -- 발행본에는 스냅샷 · 확인번호 · 발행일이 반드시 있음
            CONSTRAINT esg_reports_published_ck CHECK (
                (status = 'PUBLISHED') = (snapshot IS NOT NULL AND confirm_no IS NOT NULL AND published_at IS NOT NULL)
            )
        )
        """
    )
    # 한 기관 · 한 연도에 발행 전 보고서는 하나만
    op.execute("CREATE UNIQUE INDEX esg_reports_open_uk ON esg_reports (organization_id, year) WHERE status <> 'PUBLISHED'")
    op.execute("CREATE TRIGGER esg_reports_updated_at BEFORE UPDATE ON esg_reports FOR EACH ROW EXECUTE FUNCTION set_updated_at()")


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS esg_reports")
