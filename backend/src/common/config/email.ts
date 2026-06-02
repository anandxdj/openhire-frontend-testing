import { Resend } from 'resend';

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const FROM = `"${process.env.RESEND_FROM_NAME || 'OpenHire'}" <${process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev'}>`;
const APP_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

/** Sends via Resend, or logs a mock if no API key (dev-friendly). */
const sendEmail = async (to: string, subject: string, html: string) => {
  try {
    if (!resend) {
      console.log(`[Email Mock] To: ${to} | Subject: ${subject}`);
      return;
    }
    const { error } = await resend.emails.send({ from: FROM, to: [to], subject, html });
    if (error) throw new Error(error.message);
  } catch (error: any) {
    console.error(`[Email Error] ${to}:`, error.message);
  }
};

const wrap = (heading: string, body: string, cta?: { label: string; url: string }) => `
  <div style="font-family:sans-serif;max-width:600px;margin:auto;padding:20px;border:1px solid #eee;border-radius:10px;">
    <h2 style="color:#d8ad87;">${heading}</h2>
    ${body}
    ${cta ? `<div style="text-align:center;margin:30px 0;"><a href="${cta.url}" style="background:#d8ad87;color:#fff;padding:12px 24px;text-decoration:none;border-radius:5px;font-weight:bold;">${cta.label}</a></div><p style="word-break:break-all;color:#666;">${cta.url}</p>` : ''}
  </div>`;

export const sendVerificationEmail = (email: string, rawToken: string) =>
  sendEmail(email, 'Verify your email — OpenHire',
    wrap('Welcome to OpenHire', '<p>Confirm your email to finish signing up.</p>',
      { label: 'Verify Email', url: `${APP_URL}/verify-email/${rawToken}` }));

export const sendResetPasswordEmail = (email: string, rawToken: string) =>
  sendEmail(email, 'Reset your password — OpenHire',
    wrap('Password Reset', '<p>Click below to choose a new password. Link expires in 15 minutes.</p>',
      { label: 'Reset Password', url: `${APP_URL}/reset-password/${rawToken}` }));

/** Recruiter teammate invite into a tenant (spec F8). */
export const sendTenantInviteEmail = (email: string, rawToken: string, orgName: string) =>
  sendEmail(email, `You're invited to ${orgName} on OpenHire`,
    wrap(`Join ${orgName}`, `<p>You've been invited to join <b>${orgName}</b> as a recruiter.</p>`,
      { label: 'Accept Invite', url: `${APP_URL}/accept-invite/${rawToken}` }));

/** Candidate interview invite (spec R2). */
export const sendCandidateInviteEmail = (email: string, rawToken: string, jobTitle: string) =>
  sendEmail(email, `Interview invite: ${jobTitle}`,
    wrap('You have an interview', `<p>You've been invited to interview for <b>${jobTitle}</b>.</p>`,
      { label: 'Start Interview', url: `${APP_URL}/interview/start/${rawToken}` }));
