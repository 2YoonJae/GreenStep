import type { Api } from '../types';
import type { Session } from '../../data/types';
import { EP } from '../endpoints';
import { blob, http, setAccessToken } from './client';

const keep = (s: Session) => {
  setAccessToken(s.accessToken);
  return s;
};

/** 실제 백엔드(FastAPI) 구현. VITE_API_MODE=http 일 때 사용 */
export const httpApi: Api = {
  mode: 'http',

  auth: {
    loginYouth: (email, password) => http.post<Session>(EP.auth.youthLogin, { email, password }).then(keep),
    loginOrg: (email, password) => http.post<Session>(EP.auth.orgLogin, { email, password }).then(keep),
    loginAdmin: (loginId, password) => http.post<Session>(EP.auth.adminLogin, { loginId, password }).then(keep),
    signupYouth: (input) => http.post<Session>(EP.auth.youthSignup, input).then(keep),
    signupOrg: (input) => http.post<Session>(EP.auth.orgSignup, input).then(keep),
    checkOrgKey: (orgKey) => http.post<{ orgName: string; needsIntro: boolean }>(EP.auth.orgKeyCheck, { orgKey }),
    restore: () =>
      http
        .post<Session>(EP.auth.refresh)
        .then(keep)
        .catch(() => null),
    logout: async () => {
      await http.post<void>(EP.auth.logout).catch(() => undefined);
      setAccessToken(null);
    },
    changePassword: (currentPassword, newPassword) => http.post(EP.me.password, { currentPassword, newPassword }),
    withdraw: async (password) => {
      await http.post<void>(EP.me.withdraw, { password });
      setAccessToken(null);
    },
  },

  saved: {
    list: () => http.get(EP.me.saved),
    add: (id) => http.put(EP.me.savedItem(id)),
    remove: (id) => http.del(EP.me.savedItem(id)),
  },

  activities: {
    list: ({ closingWithinDays, ...q }) => http.get(EP.activities, { ...q, closing: closingWithinDays }),
    get: (id) => http.get(EP.activity(id)),
  },

  applications: {
    mine: () => http.get(EP.me.applications),
    apply: (id, dates) => http.post(EP.applications(id), { dates }),
    cancel: (id) => http.del(EP.applications(id)),
  },

  participations: {
    mine: () => http.get(EP.me.participations),
    submit: (input) => http.post(EP.me.participations, input),
    submitExternal: ({ certificates, ...rest }) => {
      const form = new FormData();
      Object.entries(rest).forEach(([k, v]) => form.append(k, String(v)));
      certificates.forEach((f) => form.append('certificates', f));
      return http.form(EP.me.external, form);
    },
    resubmitExternal: (id, { certificates, ...rest }) => {
      const form = new FormData();
      Object.entries(rest).forEach(([k, v]) => form.append(k, String(v)));
      certificates.forEach((f) => form.append('certificates', f));
      return http.form(EP.me.resubmit(id), form);
    },
  },

  resume: {
    latest: () => http.get(EP.me.resume),
    issue: (input) => http.post(EP.me.resume, input),
    quota: () => http.get(EP.me.resumeQuota),
  },

  me: {
    update: (input) => http.patch(EP.me.profile, input),
  },

  org: {
    me: () => http.get(EP.org.me),
    updateProfile: (input) => http.patch(EP.org.me, input),
    updateMember: (input) => http.patch(EP.org.member, input),
    dashboard: () => http.get(EP.org.dashboard),
    activities: () => http.get(EP.org.activities),
    activity: (id) => http.get(EP.org.activity(id)),
    createActivity: (input) => http.post(EP.org.activities, input),
    updateActivity: (id, input) => http.put(EP.org.activity(id), input),
    setActivityStatus: (id, status) => http.patch(EP.org.activityStatus(id), { status }),
    deleteActivity: (id) => http.del(EP.org.activity(id)),
    participations: (status) => http.get(EP.org.participations, { status }),
    approve: (id) => http.post(EP.org.approve(id)),
    reject: (id, reason) => http.post(EP.org.reject(id), { reason }),
    applicants: () => http.get(EP.org.applicants),
    recordForApplicant: (applicationId, input) => http.post(EP.org.applicantRecord(applicationId), input),
  },

  reports: {
    summary: (year) => http.get(EP.reports.summary, { year }),
    list: () => http.get(EP.reports.list),
    create: (year) => http.post(EP.reports.list, { year }),
    update: (id, patch) => http.patch(EP.reports.item(id), patch),
    markPaid: (id, method) => http.post(EP.reports.pay(id), { method }),
    publish: (id) => http.post(EP.reports.publish(id)),
    newVersion: (id) => http.post(EP.reports.version(id)),
    aiDraft: (id, section, memo) => http.post(EP.reports.aiDraft(id), { section, memo }),
  },

  verify: {
    lookup: (no) => http.get(EP.verify(no)),
  },

  support: {
    notices: () => http.get(EP.notices),
    faqs: () => http.get(EP.faqs),
  },

  stats: {
    platform: () => http.get(EP.stats),
  },

  admin: {
    overview: () => http.get(EP.admin.overview),
    youths: () => http.get(EP.admin.youth),
    youth: (id) => http.get(EP.admin.youthItem(id)),
    setUserStatus: (id, status) => http.patch(EP.admin.userStatus(id), { status }),
    resume: (no) => http.get(EP.admin.resume(no)),
    orgs: () => http.get(EP.admin.orgs),
    org: (id) => http.get(EP.admin.org(id)),
    createOrg: (input) => http.post(EP.admin.orgs, input),
    updateOrg: (id, input) => http.patch(EP.admin.org(id), input),
    reissueKey: (id) => http.post(EP.admin.orgKey(id)),
    removeMember: (id) => http.del(EP.admin.member(id)),
    members: () => http.get(EP.admin.members),
    orgSummary: (id, year) => http.get(EP.admin.orgSummary(id), { year }),
    report: (id) => http.get(EP.admin.report(id)),
    orgApplicants: (id) => http.get(EP.admin.orgApplicants(id)),
    recordForApplicant: (id, input) => http.post(EP.admin.applicantRecord(id), input),
    activities: (status) => http.get(EP.admin.activities, { status }),
    reviewActivity: (id, input) => http.post(EP.admin.activityReview(id), input),
    externalRecords: (status) => http.get(EP.admin.external, { status }),
    reviewRecord: (id, input) => http.post(EP.admin.recordReview(id), input),
    certificate: (id, fileId) => blob(fileId ? EP.admin.certificateFile(id, fileId) : EP.admin.certificate(id)),
    updateYouth: (id, input) => http.patch(EP.admin.youthEdit(id), input),
    updateMember: (id, input) => http.patch(EP.admin.member(id), input),
    deleteUser: (id) => http.del(EP.admin.user(id)),
    createNotice: (input) => http.post(EP.admin.notices, input),
    updateNotice: (id, input) => http.patch(EP.admin.notice(id), input),
    deleteNotice: (id) => http.del(EP.admin.notice(id)),
    createFaq: (input) => http.post(EP.admin.faqs, input),
    updateFaq: (id, input) => http.patch(EP.admin.faq(id), input),
    deleteFaq: (id) => http.del(EP.admin.faq(id)),
  },
};
