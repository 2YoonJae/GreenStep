import { useState, type FormEvent } from 'react';
import { api } from '../../api';
import { ORG_TYPE_LABEL } from '../../data/types';
import { SubPage } from '../../components/SubPage';
import { RequireRole } from '../../components/Guards';
import { AccountSecurity } from '../../components/AccountSecurity';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import { errorMessage } from '../../lib/useAsync';
import { bizNo, dateDot } from '../../lib/format';

const ROLE_LABEL = { OWNER: '기관 관리자', MANAGER: '담당자' } as const;

/**
 * 기관 회원 마이페이지 (/org/me) — 기관 대시보드와 별개.
 * 내 정보(이름·연락처·부서·직책) 수정 · 기관 정보(주소·공식 이메일·소개) 수정 · 비밀번호 변경 · 회원 탈퇴
 * 기관명·유형·사업자등록번호는 관리자만 고칠 수 있습니다.
 */
function Body() {
  const { session, setMember, setOrg } = useAuth();
  const notify = useToast();
  const member = session!.member!;
  const org = session!.org!;
  const [me, setMe] = useState({ name: member.name, phone: member.phone ?? '', department: member.department ?? '', position: member.position ?? '' });
  const [info, setInfo] = useState({ address: org.address, contactEmail: org.contactEmail, intro: org.intro });
  const [busy, setBusy] = useState<string | null>(null);

  const saveMe = async (e: FormEvent) => {
    e.preventDefault();
    if (!me.name.trim()) return notify('이름을 입력해 주세요.');
    setBusy('me');
    try {
      setMember(await api.org.updateMember(me));
      notify('내 정보를 저장했습니다.');
    } catch (err) {
      notify(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };
  const saveOrg = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('org');
    try {
      setOrg(await api.org.updateProfile(info));
      notify('기관 정보를 저장했습니다.');
    } catch (err) {
      notify(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="panel flex items-center gap-6">
        <span className="caption-check" style={{ width: 56, height: 56 }}>
          <span className="text-xl font-bold">{member.name.slice(0, 1)}</span>
        </span>
        <div className="flex-1">
          <p className="text-xl font-bold">
            {member.name}님 <span className="st st-blue ml-1 align-middle">{ROLE_LABEL[member.role]}</span>
          </p>
          <p className="text-[15px] text-muted">
            {org.name} · {[member.department, member.position].filter(Boolean).join(' ') || '부서·직책 미입력'} · {member.email}
          </p>
        </div>
        <p className="text-[14px] text-muted">가입일 {dateDot(member.joinedAt)}</p>
      </div>

      <div className="grid gap-6" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
        <section className="panel">
          <div className="panel-title">
            <h2>내 정보</h2>
          </div>
          <form className="flex flex-col gap-4" onSubmit={saveMe} noValidate>
            <div className="field">
              <label htmlFor="m-name">이름<span className="req">*</span></label>
              <input id="m-name" value={me.name} maxLength={100} onChange={(e) => setMe({ ...me, name: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="m-email">이메일 (로그인 ID)</label>
              <input id="m-email" value={member.email} disabled />
            </div>
            <div className="field">
              <label htmlFor="m-phone">연락처</label>
              <input id="m-phone" value={me.phone} maxLength={20} inputMode="tel" onChange={(e) => setMe({ ...me, phone: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="field">
                <label htmlFor="m-dept">부서</label>
                <input id="m-dept" value={me.department} maxLength={100} onChange={(e) => setMe({ ...me, department: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="m-pos">직책</label>
                <input id="m-pos" value={me.position} maxLength={100} onChange={(e) => setMe({ ...me, position: e.target.value })} />
              </div>
            </div>
            <div>
              <button className="button primary" disabled={busy !== null}>{busy === 'me' ? '저장 중…' : '내 정보 저장'}</button>
            </div>
          </form>
        </section>

        <section className="panel">
          <div className="panel-title">
            <h2>기관 정보</h2>
          </div>
          <dl className="detail-list" style={{ marginTop: 0 }}>
            <div><dt>기관명</dt><dd>{org.name}</dd></div>
            <div><dt>기관 유형</dt><dd>{ORG_TYPE_LABEL[org.organizationType]}</dd></div>
            <div><dt>사업자번호</dt><dd>{bizNo(org.businessNo)}</dd></div>
          </dl>
          <form className="mt-4 flex flex-col gap-4" onSubmit={saveOrg} noValidate>
            <div className="field">
              <label htmlFor="o-addr">기관 주소</label>
              <input id="o-addr" value={info.address} maxLength={255} onChange={(e) => setInfo({ ...info, address: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="o-mail">기관 공식 이메일</label>
              <input id="o-mail" type="email" value={info.contactEmail} maxLength={255} onChange={(e) => setInfo({ ...info, contactEmail: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="o-intro">기관 소개</label>
              <textarea id="o-intro" rows={4} value={info.intro} maxLength={1000} onChange={(e) => setInfo({ ...info, intro: e.target.value })} />
              <p className="help">새 ESG 경영 보고서의 표지 기관 소개로 채워집니다.</p>
            </div>
            <div>
              <button className="button primary" disabled={busy !== null}>{busy === 'org' ? '저장 중…' : '기관 정보 저장'}</button>
            </div>
          </form>
          <p className="mt-3 text-[12px] text-muted">기관명 · 유형 · 사업자등록번호를 바꾸려면 GreenStep 관리자에게 문의해 주세요.</p>
        </section>
      </div>

      <AccountSecurity withdrawNote="탈퇴해도 기관과 기관의 공고·보고서는 그대로 남습니다. 탈퇴한 계정으로는 기관 업무를 처리할 수 없습니다." />
    </div>
  );
}

export default function OrgMyPage() {
  return (
    <SubPage section="orgMy" title="마이페이지" desc="내 정보와 기관 정보를 관리하고 비밀번호를 바꿀 수 있습니다.">
      <RequireRole role="ORG">
        <Body />
      </RequireRole>
    </SubPage>
  );
}
