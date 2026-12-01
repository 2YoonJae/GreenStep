"""고객지원(공지사항·자주 묻는 질문) 테이블 + 1365 확인서 기록의 관리자 확인 정보

- notices : 공지사항 (관리자가 추가·수정·삭제). pinned = 상단 고정, notice_date = 게시일
- faqs    : 자주 묻는 질문 (관리자가 추가·수정·삭제). category 청년/기관/사회적 가치/기타, sort_order 오름차순
  처음 보여 줄 공지·FAQ 몇 개를 함께 넣음
- participation_details : 관리자가 1365 활동확인서를 승인할 때 직접 적는 봉사 종류(verified_work) ·
  활동 장소(verified_place) · 확인 기관(verified_org) → 봉사 이력서 카드에 그대로 표시

Revision ID: 0011
Revises: 0010
"""
from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE notices (
            notice_id   UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
            title       VARCHAR(200) NOT NULL,
            body        TEXT         NOT NULL DEFAULT '',
            pinned      BOOLEAN      NOT NULL DEFAULT false,
            notice_date DATE         NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Seoul')::date,
            created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
            updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
        )
        """
    )
    op.execute("CREATE TRIGGER notices_updated_at BEFORE UPDATE ON notices FOR EACH ROW EXECUTE FUNCTION set_updated_at()")
    op.execute(
        """
        CREATE TABLE faqs (
            faq_id     UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
            category   VARCHAR(20)  NOT NULL CHECK (category IN ('청년', '기관', '사회적 가치', '기타')),
            question   VARCHAR(300) NOT NULL,
            answer     TEXT         NOT NULL DEFAULT '',
            sort_order INTEGER      NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
        )
        """
    )
    op.execute("CREATE TRIGGER faqs_updated_at BEFORE UPDATE ON faqs FOR EACH ROW EXECUTE FUNCTION set_updated_at()")

    # 처음 보여 줄 내용 (web/src/data/seed.ts seedNotices · seedFaqs 와 같은 문구)
    op.execute(
        """
        INSERT INTO notices (title, body, pinned, notice_date) VALUES
        ('GreenStep 서비스 이용 안내', '청년의 봉사활동을 사회적 가치(원)로 환산해 봉사 이력서와 ESG 경영 보고서로 남기는 GreenStep에 오신 것을 환영합니다.
· 사회적 가치는 활동 시간 × 표준 단가 × 기관 가중치로 계산한 추정값이며 금전 지급을 의미하지 않습니다.
· 기관이 승인한 기록과 관리자가 확인한 1365 기록만 봉사 이력서에 반영됩니다.', true, DATE '2026-12-01'),
        ('유료 서비스 가격 안내', '봉사 이력서 발급 1건 3,000원, ESG 경영 보고서 1건 10,000원입니다.
ESG 경영 보고서는 한 번 결제로 발행 후 3번까지 무료로 수정(새 버전)할 수 있고, 그 뒤 수정은 다시 결제합니다.', false, DATE '2026-12-01'),
        ('기관 가중치 신청 · 공고 승인 안내', '기관은 공고를 등록할 때 직무 난이도(+0.2) · 모집 부족(+0.2) · 취약 지역(+0.1) 가산 항목을 사유와 함께 신청합니다.
GreenStep 관리자가 공고를 확인해 승인하면 공고가 게시되고 가중치가 확정됩니다(최대 1.5).', false, DATE '2026-11-28'),
        ('1365 활동확인서 제출 안내', '1365 자원봉사포털에서 한 봉사는 「봉사 이력서 → 활동 기록 제출」에서 활동확인서 사진(JPG·PNG, 5MB 이하)을 첨부해 제출합니다.
GreenStep 관리자가 확인서를 확인한 뒤 봉사 종류·활동 장소·확인 기관을 기록하고 승인하면 봉사 이력서에 반영됩니다.', false, DATE '2026-11-25')
        """
    )
    op.execute(
        """
        INSERT INTO faqs (category, question, answer, sort_order) VALUES
        ('사회적 가치', '사회적 가치는 어떻게 계산하나요?', '활동 시간 × 분야별 표준 단가 × 기관 가중치(1.0~1.5)로 계산합니다. 표준 단가는 2026년 최저임금 10,320원, 돌봄·보육은 아이돌보미 기본 시급 11,120원입니다.', 1),
        ('사회적 가치', '기준이 바뀌면 지난 기록의 가치도 바뀌나요?', '아니요. 단가와 가중치는 기록이 만들어진 시점의 값으로 고정됩니다.', 2),
        ('청년', '봉사 이력서에는 어떤 기록이 들어가나요?', '주최 기관이 승인한 기록과 GreenStep 관리자가 확인한 1365 확인서 기록만 들어갑니다. 발급할 때마다 3,000원이 결제됩니다.', 3),
        ('청년', '1365에서 한 봉사도 등록할 수 있나요?', '「활동 기록 제출」에서 1365 활동확인서 사진(JPG·PNG, 5MB 이하)을 첨부하면 됩니다. 관리자가 확인한 뒤 승인하면 이력서에 반영됩니다.', 4),
        ('청년', '회원 탈퇴는 어떻게 하나요?', '마이페이지 아래쪽 「회원 탈퇴」에서 비밀번호를 확인하면 탈퇴됩니다. 개인정보는 바로 지워집니다.', 5),
        ('기관', '기관 회원가입은 어떻게 하나요?', '먼저 GreenStep에 기관 등록을 문의해 주세요. 관리자가 기관 정보를 등록하고 기관 코드 키를 발급하면, 직원은 그 키와 본인 정보로 가입합니다.', 6),
        ('기관', '가중치를 기관이 직접 정할 수 있나요?', '기관은 공고 등록 때 가산 항목을 사유와 함께 신청하고, GreenStep 관리자가 공고를 승인할 때 최종 가중치를 확정합니다.', 7),
        ('기관', 'ESG 경영 보고서에는 봉사자 개인정보가 들어가나요?', '아니요. 보고서에는 참여 인원수만 표시합니다.', 8),
        ('기타', '발급된 문서가 진짜인지 확인할 수 있나요?', '「고객지원 → 확인번호 조회」에서 문서에 적힌 확인번호를 입력하면 진위를 확인할 수 있습니다.', 9)
        """
    )

    op.execute(
        """
        ALTER TABLE participation_details
            ADD COLUMN verified_work  VARCHAR(200),
            ADD COLUMN verified_place VARCHAR(255),
            ADD COLUMN verified_org   VARCHAR(200)
        """
    )


def downgrade() -> None:
    op.execute("ALTER TABLE participation_details DROP COLUMN IF EXISTS verified_org, DROP COLUMN IF EXISTS verified_place, DROP COLUMN IF EXISTS verified_work")
    op.execute("DROP TABLE IF EXISTS faqs")
    op.execute("DROP TABLE IF EXISTS notices")
