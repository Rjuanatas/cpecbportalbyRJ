import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const templates = {
  submitted: {
    subject: "CPECB Certification Application Received",
    text: `Dear CpECB Applicant,

We have received your certification application. It is now awaiting review and verification by the Computer Engineering Certification Board.

Please check your CPECB Portal account for updates. If you have questions, please send us a message through your portal account.

Thank you.

CPECB Secretariat

This is an automated message. Please do not reply to this email.`,
  },
  recommended_approval: {
    subject: "CPECB Certification Application Update",
    text: `Dear CpECB Applicant,

Your certification application has been processed.
Please check your CPECB Portal account regularly to see whether your application has been approved. If you have questions, please send us a message through your portal account.

Thank you.

CPECB Secretariat

This is an automated message. Please do not reply to this email.`,
  },
};

type Job = {
  id: number;
  event: keyof typeof templates;
  recipient: string;
  attempts: number;
};

Deno.serve(async (request) => {
  const workerSecret = Deno.env.get("APPLICATION_EMAIL_WORKER_SECRET");
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!workerSecret || request.headers.get("Authorization") !== `Bearer ${workerSecret}`) {
    return new Response(null, { status: 401 });
  }

  const apiKey = Deno.env.get("HOSTINGER_MAIL_API_KEY");
  const mailbox = Deno.env.get("HOSTINGER_APPLICATION_MAILBOX_ID");
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!apiKey || !mailbox || !url || !serviceKey) {
    return new Response("Missing application email configuration", { status: 503 });
  }

  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("claim_application_emails");
  if (error) {
    console.error("Could not claim application email jobs", error.code);
    return new Response(null, { status: 500 });
  }

  const results = await Promise.all((data as Job[]).map(async (job) => {
    let state = "uncertain";
    let reason: string | null = "Unable to confirm acceptance by Hostinger";
    let retryAt: string | undefined;

    try {
      const response = await fetch(
        `https://api.mail.hostinger.com/api/v1/mailboxes/${encodeURIComponent(mailbox)}/send`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            to: [job.recipient],
            displayName: "CPECB Secretariat",
            ...templates[job.event],
          }),
          signal: AbortSignal.timeout(15_000),
        },
      );
      await response.body?.cancel();

      if (response.ok) {
        state = "sent";
        reason = null;
      } else {
        reason = `Hostinger HTTP ${response.status}`;
        if (response.status === 429 && job.attempts < 5) {
          state = "pending";
          retryAt = new Date(Date.now() + 60_000 * 2 ** job.attempts).toISOString();
        } else if (response.status >= 400 && response.status < 500 && response.status !== 408) {
          state = "failed";
        }
      }
    } catch {
      // An interrupted request may already have reached Hostinger.
    }

    const { error: updateError } = await db.from("application_email_outbox").update({
      state,
      failure_reason: reason,
      updated_at: new Date().toISOString(),
      ...(retryAt ? { available_at: retryAt } : {}),
    }).eq("id", job.id).eq("state", "sending");
    if (updateError) {
      console.error("Could not record application email outcome", job.id, updateError.code);
    }
    return Boolean(updateError);
  }));

  return Response.json({ jobs: results.length }, { status: results.some(Boolean) ? 500 : 200 });
});
