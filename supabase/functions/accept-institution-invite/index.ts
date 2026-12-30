import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  try {
    const payload = (await req.json().catch(() => null)) as {
      token?: string;
      admin_name?: string;
      password?: string;
    } | null;

    const token = (payload?.token ?? "").trim();
    const adminName = (payload?.admin_name ?? "").trim();
    const password = payload?.password ?? "";

    if (!token) {
      return jsonResponse({ error: "Missing invitation token." }, 400);
    }
    if (!adminName) {
      return jsonResponse({ error: "Please enter the institute administrator name." }, 400);
    }
    if (password.length < 8) {
      return jsonResponse({ error: "Password must be at least 8 characters." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Server configuration is incomplete." }, 500);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const tokenHash = await sha256Hex(token);

    const { data: invite, error: inviteErr } = await adminClient
      .from("institution_invites")
      .select(
        "id, institution_id, email, status, expires_at, institutions ( id, name, code, location )"
      )
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (inviteErr) {
      return jsonResponse({ error: inviteErr.message }, 500);
    }
    if (!invite) {
      return jsonResponse({ error: "Invitation not found or invalid link." }, 404);
    }
    if (invite.status === "accepted") {
      return jsonResponse({ error: "This invitation has already been accepted." }, 409);
    }
    if (invite.status !== "pending") {
      return jsonResponse({ error: `This invitation is ${invite.status}.` }, 409);
    }
    if (new Date(invite.expires_at).getTime() < Date.now()) {
      await adminClient
        .from("institution_invites")
        .update({ status: "expired" })
        .eq("id", invite.id);
      return jsonResponse({ error: "This invitation link has expired." }, 410);
    }

    const inviteEmail = invite.email.trim().toLowerCase();

    // Refuse to hijack an existing super_admin or user account
    const { data: existingProfile } = await adminClient
      .from("profiles")
      .select("id, role")
      .eq("email", inviteEmail)
      .maybeSingle();

    if (existingProfile?.role === "super_admin") {
      return jsonResponse(
        { error: "Cannot reassign a platform owner account via institution invite." },
        409
      );
    }

    let userId: string;
    if (existingProfile?.id) {
      userId = existingProfile.id;
      const { error: updateAuthErr } = await adminClient.auth.admin.updateUserById(userId, {
        password,
        email_confirm: true,
        user_metadata: {
          full_name: adminName,
        },
      });
      if (updateAuthErr) {
        return jsonResponse({ error: updateAuthErr.message }, 400);
      }
    } else {
      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email: inviteEmail,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: adminName,
        },
      });
      if (createErr || !created.user) {
        return jsonResponse({ error: createErr?.message || "Could not create admin account." }, 400);
      }
      userId = created.user.id;
    }

    const { error: profileErr } = await adminClient.from("profiles").upsert(
      {
        id: userId,
        email: inviteEmail,
        full_name: adminName,
        role: "admin",
        institution_id: invite.institution_id,
      },
      { onConflict: "id" }
    );

    if (profileErr) {
      return jsonResponse({ error: profileErr.message }, 500);
    }

    const acceptedAt = new Date().toISOString();
    const { error: acceptErr } = await adminClient
      .from("institution_invites")
      .update({ status: "accepted", accepted_at: acceptedAt })
      .eq("id", invite.id)
      .eq("status", "pending");

    if (acceptErr) {
      return jsonResponse({ error: acceptErr.message }, 500);
    }

    const inst = invite.institutions as {
      id: string;
      name: string;
      code: string;
      location?: string | null;
    } | null;

    return jsonResponse({
      accepted: true,
      accepted_at: acceptedAt,
      admin_name: adminName,
      email: inviteEmail,
      institution: inst,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Unexpected server error." },
      500
    );
  }
});
