import { Link, useSearchParams } from 'react-router-dom';
import { SubPage } from '../components/SubPage';
import { Icon } from '../components/Icon';
import { won } from '../lib/format';
import { BASE_RATE, CARE_RATE } from '../lib/sroi';

/*
 * 서비스 소개 — README.md 와 Notion 기획서 「GreenStep - 사회적 가치 전환 플랫폼」 기준.
 * 탭: 서비스 개요(/about) · 사회적 가치 산정(?tab=sroi) · 이용 가이드(?tab=guide, 예전 고객지원 > 이용 가이드)
 * 노션의 옛 명칭(ESG 이력서·CSR 보고서)은 봉사 이력서·ESG 경영 보고서로, 폐기된 채용 연계는 넣지 않음.
 */

function Heading({ children, desc }: { children: string; desc?: string }) {
  return (
    <div className="mb-5 mt-12 first:mt-0">
      <h2 className="text-[22px] font-bold">{children}</h2>
      {desc && <p className="mt-1 text-body">{desc}</p>}
    </div>
  );
}

function Overview() {
  return (
    <div>
      <div className="panel" style={{ background: 'var(--soft)', borderColor: 'transparent' }}>
        <p className="text-[14px] font-bold text-hover">청년의 실천을, 사회적 가치로</p>
        <p className="mt-2 text-[22px] font-bold leading-snug">
          GreenStep은 청년의 봉사활동을 <span className="text-primary">검증된 사회적 가치(원)</span>로 바꾸는 플랫폼입니다.
        </p>
        <p className="mt-3 leading-relaxed text-body">
          활동을 신청하고, 기록하고, 기관이 승인하면 그 시간이 사회적 가치(SROI)로 환산됩니다. 같은 기록 한 건이 청년에게는 <strong className="text-ink">봉사 이력서</strong>로,
          기관에게는 <strong className="text-ink">ESG 경영 보고서</strong>로 남습니다.
        </p>
      </div>

      <Heading desc="봉사·사회활동, 했지만 증명되지 않습니다.">왜 GreenStep인가요?</Heading>
      <div className="grid grid-cols-2 gap-6">
        <div className="panel">
          <p className="flex items-center gap-2 font-bold"><Icon name="user" />청년</p>
          <p className="mt-2 text-body">활동 ‘시간’만 남고 난이도·기여도는 이력에 반영되지 않습니다. 봉사 경험을 이력서에 설득력 있게 담기 어렵습니다.</p>
        </div>
        <div className="panel">
          <p className="flex items-center gap-2 font-bold"><Icon name="building" />기관</p>
          <p className="mt-2 text-body">기록 승인과 집계를 손으로 처리하고, 봉사 프로그램의 성과를 숫자로 보고할 근거가 부족합니다.</p>
        </div>
      </div>
      <div className="impact mt-6" style={{ marginBottom: 0 }}>
        <div className="impact-grid">
          {[
            ['14.4%', '지난 1년 자원봉사 경험률 (13세 이상, 2025)'],
            ['13.9%', '1365 등록자 대비 활동률 (2025)'],
            ['1조 6,276억 원', '봉사의 경제적 가치 (2025)'],
            ['54.2%', '취업·이직 때 ESG 수준을 고려하는 청년'],
          ].map(([v, l]) => (
            <div className="impact-item" key={l}>
              <strong className="text-[26px]">{v}</strong>
              <p>{l}</p>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-3 text-[13px] text-muted">
        출처: 국가통계포털 사회조사(2021·2023·2025) · 행정안전부 「2026 대한민국 자원봉사 현황」 · 대한상공회의소 청년 350명 조사(2025.08). 참여와 가치는 늘고 있지만 개인 이력으로는 증명되지 않는다는 간극이 GreenStep의 출발점입니다.
      </p>

      <Heading desc="활동 기록을 원화 가치로 환산하고, 기관이 검증합니다.">누가 무엇을 하나요?</Heading>
      <table className="table">
        <thead>
          <tr>
            <th>주체</th>
            <th>하는 일</th>
            <th>받는 것</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>청년</strong> (대학생 · 취업 준비생)</td>
            <td>활동 신청 · 봉사 참여</td>
            <td>봉사 이력서 (A4, 확인번호로 진위 조회)</td>
          </tr>
          <tr>
            <td><strong>GreenStep</strong></td>
            <td>사회적 가치(SROI) 환산 · 기록 관리</td>
            <td>—</td>
          </tr>
          <tr>
            <td><strong>기관</strong> (복지관 · 병원 · NPO 등)</td>
            <td>활동 등록 · 신청자 활동 확인(승인 / 반려)</td>
            <td>창출 사회적 가치 집계 · ESG 경영 보고서</td>
          </tr>
        </tbody>
      </table>
      <div className="mt-4 grid grid-cols-2 gap-6">
        <p className="panel"><strong>사회적 가치(SROI)</strong> = 누구나 비교할 수 있는 공통 단위</p>
        <p className="panel"><strong>기관 승인</strong> = 신뢰의 근거</p>
      </div>

      <Heading desc="시간 확인서가 아니라 ‘가치 증명서’입니다.">무엇이 다른가요?</Heading>
      <table className="table">
        <thead>
          <tr>
            <th>구분</th>
            <th>1365 자원봉사포털</th>
            <th>VMS 사회복지자원봉사인증관리</th>
            <th>GreenStep</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>운영 · 분야</td><td>행정안전부 · 전 분야</td><td>보건복지부 · 사회복지 분야</td><td>청년 사회공헌 · ESG 활동</td></tr>
          <tr><td>기록 단위</td><td>활동 시간</td><td>활동 시간</td><td><strong>시간 + 원화 가치(SROI)</strong></td></tr>
          <tr><td>난이도 반영</td><td>없음</td><td>없음</td><td><strong>가중치 1.0 ~ 1.5</strong></td></tr>
          <tr><td>검증 방식</td><td>수요처 · 센터 실적 등록</td><td>인증센터(시설) 실적 등록</td><td><strong>주최 기관 승인 / 반려</strong></td></tr>
          <tr><td>청년 결과물</td><td>봉사 실적 확인서</td><td>봉사 실적 인증서</td><td><strong>봉사 이력서</strong></td></tr>
          <tr><td>기관 결과물</td><td>봉사자 · 실적 관리</td><td>봉사자 · 실적 관리</td><td><strong>ESG 경영 보고서</strong></td></tr>
        </tbody>
      </table>

      <Heading desc="한 번의 승인으로 청년 이력서와 기관 보고서가 함께 갱신됩니다.">승인된 기록이 만드는 두 개의 문서</Heading>
      <div className="grid grid-cols-2 gap-6">
        <div className="panel">
          <div className="panel-title"><h2>청년 · 봉사 이력서</h2></div>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-body">
            <li>기관이 승인한 기록만 반영</li>
            <li>활동별 시간 · 가중치 · 사회적 가치</li>
            <li>대표 수행 업무 3가지를 청년이 직접 선택</li>
            <li>확인번호 부여 → 「확인번호 조회」에서 진위 확인</li>
          </ul>
        </div>
        <div className="panel">
          <div className="panel-title"><h2>기관 · ESG 경영 보고서</h2></div>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-body">
            <li>창출 사회적 가치 · 봉사 시간 · 참여 청년 수 · 기관 승인률</li>
            <li>월별 추이 · 분야별 · 활동별 성과</li>
            <li>디자인 A·B·C안 중 선택, 발행 시 확인번호 부여</li>
            <li>후원 기업 보고 · 기관 평가 · 홍보 · 내부 운영 계획에 활용</li>
          </ul>
        </div>
      </div>

      <Heading desc="사이트는 맨 위 탭으로 두 포털을 나눕니다.">포털 안내</Heading>
      <table className="table">
        <thead>
          <tr>
            <th>포털</th>
            <th>대상</th>
            <th>메뉴</th>
          </tr>
        </thead>
        <tbody>
          <tr><td><strong>Green청년</strong></td><td>개인(청년) 회원</td><td>서비스 소개 · 봉사활동 찾기 · 봉사 이력서</td></tr>
          <tr><td><strong>Green기관</strong></td><td>기관 담당자</td><td>기관 대시보드 · 활동 관리 · ESG 경영 보고서 (기관 로그인 후)</td></tr>
          <tr><td><strong>공통</strong></td><td>모든 회원</td><td>고객지원(맨 위 로그인 옆) · 마이페이지(회원정보·비밀번호 변경·탈퇴)</td></tr>
        </tbody>
      </table>
    </div>
  );
}

function Sroi() {
  return (
    <div>
      <div className="panel" style={{ background: 'var(--soft)', borderColor: 'transparent' }}>
        <p className="text-[14px] font-bold text-hover">SROI 산정 모델</p>
        <p className="mt-2 text-[22px] font-bold">사회적 가치(원) = 활동 시간(h) × 표준 단가(원/h) × 기관 가중치(1.0 ~ 1.5)</p>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-6">
        <div className="panel">
          <div className="panel-title"><h2>표준 단가 (분야별 · 시간당)</h2></div>
          <table className="table">
            <tbody>
              <tr><td>교육·멘토링 / 생활·환경 / 보건·의료</td><td className="num">{won(BASE_RATE)}원</td></tr>
              <tr><td>돌봄·보육</td><td className="num">{won(CARE_RATE)}원</td></tr>
            </tbody>
          </table>
          <p className="mt-3 text-[13px] text-muted">기본 단가는 2026년 최저임금(고용노동부 고시), 돌봄·보육은 2026년 아이돌보미 기본 시급입니다.</p>
        </div>
        <div className="panel">
          <div className="panel-title"><h2>기관 가중치 (1.0 ~ 1.5)</h2></div>
          <table className="table">
            <tbody>
              <tr><td>기본</td><td className="num">1.0</td></tr>
              <tr><td>직무 난이도 (아동·노인·환자 등을 직접 지원하는 활동)</td><td className="num">+0.2</td></tr>
              <tr><td>모집 부족 (봉사자 모집이 꾸준히 정원에 못 미치는 기관·활동)</td><td className="num">+0.2</td></tr>
              <tr><td>취약 지역 (복지 자원이 부족한 지역의 활동)</td><td className="num">+0.1</td></tr>
            </tbody>
          </table>
          <p className="mt-3 text-[13px] text-muted">조건을 더하되 1.0 ~ 1.5 범위로 제한합니다. 기관이 공고를 등록할 때 가산 항목을 사유와 함께 신청하고, GreenStep 관리자가 공고를 승인할 때 확정합니다.</p>
        </div>
      </div>

      <Heading>계산 예시</Heading>
      <div className="panel">
        <p className="text-body">돌봄 활동 10시간 · 직무 난이도 가중치 적용(1.2)</p>
        <p className="calc-formula" style={{ fontSize: 18, color: 'var(--ink)' }}>
          10 × {won(CARE_RATE)} × 1.2 = <strong>{won(10 * CARE_RATE * 1.2)}원</strong>
        </p>
      </div>

      <Heading desc="가중치는 도움이 더 절실한 곳에 청년이 가도록, 그곳의 가치를 더 높게 쳐 주는 장치입니다.">설계 원칙</Heading>
      <div className="grid grid-cols-2 gap-6">
        <div className="panel">
          <p className="font-bold">스냅샷 고정</p>
          <p className="mt-2 text-body">단가와 가중치는 기록이 만들어진 시점의 값으로 고정합니다. 나중에 기준이 바뀌어도 과거 기록에는 영향이 없습니다.</p>
        </div>
        <div className="panel">
          <p className="font-bold">승인분만 반영</p>
          <p className="mt-2 text-body">기관이 승인한 기록만 봉사 이력서 · 기관 집계 · ESG 경영 보고서에 들어갑니다. 승인 대기·반려 기록은 반영하지 않습니다.</p>
        </div>
      </div>
      <p className="mt-4 text-[13px] text-muted">사회적 가치는 봉사 활동의 기여를 비교하기 위한 추정값이며, 금전 지급을 의미하지 않습니다.</p>
    </div>
  );
}

function Guide() {
  const steps = [
    ['01', '활동 찾고 신청하기', '봉사활동 찾기에서 분야·지역으로 활동을 고르고 신청합니다. 1365 공고는 1365 자원봉사포털 원문에서 신청합니다.', '신청'],
    ['02', '봉사활동 참여하기', '신청한 활동에 참여합니다. 1365 공고 활동은 1365 활동확인서를 「활동 기록 제출」로 올리면 GreenStep 관리자가 확인합니다.', '참여'],
    ['03', '기관 확인·승인', '주최 기관이 청년의 활동일·시간을 확인하고 승인하거나 사유와 함께 반려합니다. 이때 단가와 가중치가 고정됩니다.', '승인 / 반려'],
    ['04', '가치와 이력으로 남기기', '승인된 기록은 바로 봉사 이력서, 기관 집계, ESG 경영 보고서에 반영됩니다.', '반영'],
  ];
  return (
    <div className="flex flex-col gap-8">
      <div className="steps">
        {steps.map(([n, t, d, s]) => (
          <div className="step" key={n}>
            <div className="step-top">
              <span className="step-number">STEP {n}</span>
              <span className="text-[12px] text-muted">{s}</span>
            </div>
            <h3>{t}</h3>
            <p>{d}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-6">
        <div className="panel">
          <div className="panel-title"><h2>청년 회원</h2></div>
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-body">
            <li>회원가입 후 「봉사활동 찾기」에서 활동 신청</li>
            <li>신청한 활동에 참여 → 기관이 활동을 확인·승인</li>
            <li>기관 승인 결과는 「나의 활동 기록」에서 확인</li>
            <li>「이력서 발급」에서 대표 활동 3개를 고르고 결제(3,000원) 후 발급 → PDF 저장</li>
          </ol>
          <div className="mt-5 flex gap-2">
            <Link className="button primary small" to="/signup">청년 회원가입</Link>
            <Link className="button small" to="/activities">봉사활동 찾기</Link>
          </div>
        </div>
        <div className="panel">
          <div className="panel-title"><h2>기관 회원</h2></div>
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-body">
            <li>GreenStep에 기관 등록 문의 → 관리자가 기관 정보를 등록하고 기관 코드 키 발급</li>
            <li>직원은 기관 코드 키와 본인 정보로 회원가입 (같은 기관은 같은 키)</li>
            <li>「활동 관리」에서 공고 등록(가산 항목 신청) → 관리자 승인 후 게시</li>
            <li>「기관 대시보드 → 신청자 봉사 활동 확인」에서 활동일·시간을 적고 승인 / 반려</li>
            <li>「ESG 경영 보고서」에서 디자인을 골라 작성 → 결제(10,000원) → 발행 (발행 후 무료 수정 3회)</li>
          </ol>
          <div className="mt-5 flex gap-2">
            <Link className="button primary small" to="/org/signup">기관 회원가입</Link>
            <Link className="button small" to="/org/login">기관 로그인</Link>
          </div>
        </div>
      </div>
      <p className="text-[14px] text-muted">
        발급된 봉사 이력서와 ESG 경영 보고서의 진위는 <Link className="text-hover underline" to="/verify">확인번호 조회</Link>에서 확인번호로 확인할 수 있습니다.
      </p>
    </div>
  );
}

export default function About() {
  const [params] = useSearchParams();
  const tab = params.get('tab');
  const titles: Record<string, string> = { sroi: '사회적 가치 산정', guide: '이용 가이드' };
  return (
    <SubPage section="about" title={(tab && titles[tab]) || '서비스 개요'} desc="청년의 봉사활동을 사회적 가치로 환산해 봉사 이력서와 ESG 경영 보고서로 남기는 GreenStep을 소개합니다.">
      {tab === 'sroi' ? <Sroi /> : tab === 'guide' ? <Guide /> : <Overview />}
    </SubPage>
  );
}
