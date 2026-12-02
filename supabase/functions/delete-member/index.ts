import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";

    // Client built with the caller's JWT so we can verify their identity and role
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: userData } = await supabase.auth.getUser();
    const callerId = userData?.user?.id;
    if (!callerId) {
      return new Response(
        JSON.stringify({ error: "Not authorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { data: callerProfile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", callerId)
      .maybeSingle();

    if (!callerProfile || callerProfile.role !== "admin") {
      return new Response(
        JSON.stringify({ error: "Not authorized" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { target_user_id } = await req.json();
    if (!target_user_id || typeof target_user_id !== "string") {
      return new Response(
        JSON.stringify({ error: "Missing target_user_id" }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Prevent self-deletion
    if (target_user_id === callerId) {
      return new Response(
        JSON.stringify({ error: "You cannot delete your own account" }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Fetch the target's profile for audit logging before deletion
    const { data: targetProfile } = await supabase
      .from("profiles")
      .select("first_name, last_name, email, certification_number, role, account_type")
      .eq("id", target_user_id)
      .maybeSingle();

    if (!targetProfile) {
      return new Response(
        JSON.stringify({ error: "Member not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (targetProfile.role !== "member") {
      return new Response(
        JSON.stringify({ error: "Can only delete member accounts" }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Step 1: Clear FK references that would block cascade deletion (reviewed_by, changed_by)
    const { error: prepError } = await supabase.rpc("admin_delete_member", {
      target_user_id,
    });
    if (prepError) {
      console.error("admin_delete_member RPC failed:", prepError);
      return new Response(
        JSON.stringify({ error: "Failed to prepare member for deletion" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Step 2: Delete storage objects owned by the member (folder = user id)
    // List and remove all objects under the member's folder in the renewal-documents bucket
    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data: storageList, error: listError } = await serviceClient.storage
      .from("renewal-documents")
      .list(target_user_id, { limit: 1000, offset: 0 });

    if (listError) {
      console.error("Storage list error:", listError);
    } else if (storageList && storageList.length > 0) {
      // Recursively delete subfolders
      for (const entry of storageList) {
        if (!entry.id) {
          // It's a folder — list and delete its contents
          const { data: subList } = await serviceClient.storage
            .from("renewal-documents")
            .list(`${target_user_id}/${entry.name}`, { limit: 1000, offset: 0 });
          if (subList && subList.length > 0) {
            const paths = subList.map((s) => `${target_user_id}/${entry.name}/${s.name}`);
            await serviceClient.storage.from("renewal-documents").remove(paths);
          }
        }
      }
      // Delete top-level files (entries with an id are files)
      const topFiles = storageList.filter((e) => e.id).map((e) => `${target_user_id}/${e.name}`);
      if (topFiles.length > 0) {
        await serviceClient.storage.from("renewal-documents").remove(topFiles);
      }
    }

    // Step 3: Delete the auth.users row. This cascades to profiles (CASCADE),
    // which cascades to renewals (CASCADE), documents (CASCADE),
    // renewal_status_history (CASCADE), and notifications (CASCADE).
    // audit_logs.user_id is SET NULL, preserving audit records.
    const { error: deleteError } = await serviceClient.auth.admin.deleteUser(target_user_id);

    if (deleteError) {
      console.error("Auth admin deleteUser failed:", deleteError);
      return new Response(
        JSON.stringify({ error: "Failed to delete member account" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Step 4: Write audit log entry (user_id is SET NULL since the profile is gone)
    await serviceClient.from("audit_logs").insert({
      user_id: callerId,
      action: "delete_member",
      entity_type: "profile",
      entity_id: target_user_id,
      details: {
        deleted_member_name: `${targetProfile.first_name ?? ""} ${targetProfile.last_name ?? ""}`.trim(),
        deleted_member_email: targetProfile.email,
        deleted_member_cert_number: targetProfile.certification_number,
        deleted_member_account_type: targetProfile.account_type,
      },
    });

    return new Response(
      JSON.stringify({ success: true }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("delete-member failed:", err);
    return new Response(
      JSON.stringify({ error: "Unexpected error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
