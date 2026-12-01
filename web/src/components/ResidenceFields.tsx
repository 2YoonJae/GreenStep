import { REGIONS } from '../data/types';

/** 현재 거주 지역 표시 — 「경기 성남시」, 없으면 빈 문자열 */
export const residenceText = (u: { residenceRegion?: string; residenceCity?: string }) =>
  [u.residenceRegion, u.residenceCity].filter(Boolean).join(' ');

/**
 * 현재 거주 지역 입력 (user_profiles.residence_region · residence_city) — 시·도 선택 + 시·군·구 입력.
 * 봉사활동 찾기 「가까운 순」 정렬 기준. 회원가입 · 회원정보 수정 · 관리자 청년 수정에서 같이 씀
 */
export function ResidenceFields({
  idPrefix,
  region,
  city,
  onChange,
  req,
}: {
  idPrefix: string;
  region: string;
  city: string;
  onChange: (patch: { residenceRegion?: string; residenceCity?: string }) => void;
  req?: boolean;
}) {
  return (
    <>
      <div className="field">
        <label htmlFor={`${idPrefix}-region`}>
          현재 거주 지역 (시·도){req && <span className="req">*</span>}
        </label>
        <select id={`${idPrefix}-region`} value={region} onChange={(e) => onChange({ residenceRegion: e.target.value })}>
          <option value="">시·도 선택</option>
          {REGIONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-city`}>
          시·군·구{req && <span className="req">*</span>}
        </label>
        <input id={`${idPrefix}-city`} value={city} maxLength={50} placeholder="예) 성남시, 마포구" onChange={(e) => onChange({ residenceCity: e.target.value })} />
        <p className="help">봉사활동 찾기의 「가까운 순」 정렬에 씁니다.</p>
      </div>
    </>
  );
}
