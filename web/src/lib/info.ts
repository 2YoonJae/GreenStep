/** 푸터 이용약관 · 개인정보 안내 문구 (새 창 /popup/info/:kind 에서 표시) */
export const INFO = {
  terms: ['이용약관 안내', '실제 서비스의 이용약관은 신청·검증 절차와 운영 정책을 확정한 뒤 공개할 예정입니다.'],
  privacy: [
    '개인정보 안내',
    '데모 모드에서는 입력한 정보가 이 브라우저(localStorage)에만 저장되고 서버로 전송되지 않습니다. ESG 경영 보고서에는 봉사자 인원수만 표시하며, AI 초안 기능에는 청년 개인정보를 보내지 않습니다. 실제 서비스의 개인정보처리방침은 수집 항목·보유 기간을 확정한 뒤 공개합니다.',
  ],
} as const;

export type InfoKind = keyof typeof INFO;
