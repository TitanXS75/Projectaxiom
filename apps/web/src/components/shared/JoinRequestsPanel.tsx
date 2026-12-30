import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  GraduationCap,
  BookOpen,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  XCircle,
  AlertCircle,
  Database
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/erp/supabase";
import { AppleLoader } from "../ui/AppleLoader";

export interface JoinRequestRow {
  id: string;
  user_id: string;
  institution_id: string;
  role: "teacher" | "student";
  target_teacher_id: string | null;
  status: "pending" | "approved" | "rejected";
  note: string | null;
  rejection_reason: string | null;
  created_at: string;
  reviewed_at: string | null;
  requester: {
    full_name: string;
    email: string;
    id_number: string | null;
    department: string | null;
  } | null;
  target_teacher: {
    full_name: string;
    department: string | null;
  } | null;
}

interface JoinRequestsPanelProps {
  viewerRole: "admin" | "teacher";
  onPendingCountChange?: (count: number) => void;
}

type StatusFilter = "pending" | "approved" | "rejected" | "all";
type RoleFilter = "all" | "teacher" | "student";

function formatShortDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

export function JoinRequestsPanel({
  viewerRole,
  onPendingCountChange
}: JoinRequestsPanelProps) {
  const [requests, setRequests] = useState<JoinRequestRow[]>([]);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>(
    viewerRole === "teacher" ? "student" : "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [actingId, setActingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    const client = supabase;
    if (!isSupabaseConfigured || !client) {
      setLoading(false);
      setRequests([]);
      onPendingCountChange?.(0);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const { data, error } = await client
        .from("join_requests")
        .select(
          `
          id,
          user_id,
          institution_id,
          role,
          target_teacher_id,
          status,
          note,
          rejection_reason,
          created_at,
          reviewed_at,
          requester:profiles!join_requests_user_id_fkey (
            full_name,
            email,
            id_number,
            department
          ),
          target_teacher:profiles!join_requests_target_teacher_id_fkey (
            full_name,
            department
          )
        `
        )
        .order("created_at", { ascending: false });

      if (error) {
        throw new Error(error.message);
      }

      const rows = (data || []).map((row) => {
        const reqObj = Array.isArray(row.requester) ? row.requester[0] : row.requester;
        const tgtObj = Array.isArray(row.target_teacher)
          ? row.target_teacher[0]
          : row.target_teacher;
        return {
          id: row.id as string,
          user_id: row.user_id as string,
          institution_id: row.institution_id as string,
          role: row.role === "teacher" ? "teacher" : "student",
          target_teacher_id: (row.target_teacher_id as string | null) ?? null,
          status: row.status as "pending" | "approved" | "rejected",
          note: (row.note as string | null) ?? null,
          rejection_reason: (row.rejection_reason as string | null) ?? null,
          created_at: row.created_at as string,
          reviewed_at: (row.reviewed_at as string | null) ?? null,
          requester: reqObj
            ? {
                full_name: reqObj.full_name || "Unnamed Member",
                email: reqObj.email || "",
                id_number: reqObj.id_number || null,
                department: reqObj.department || null
              }
            : null,
          target_teacher: tgtObj
            ? {
                full_name: tgtObj.full_name || "Teacher",
                department: tgtObj.department || null
              }
            : null
        } as JoinRequestRow;
      });

      setRequests(rows);
      const pendingCount = rows.filter((r) => r.status === "pending").length;
      onPendingCountChange?.(pendingCount);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not load join requests."
      );
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleReview = async (
    requestId: string,
    decision: "approved" | "rejected",
    reason?: string
  ) => {
    const client = supabase;
    if (!client) return;
    setActingId(requestId);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const { error } = await client.rpc("review_join_request", {
        p_request_id: requestId,
        p_decision: decision,
        p_rejection_reason: decision === "rejected" ? reason?.trim() || null : null
      });
      if (error) {
        throw new Error(error.message);
      }
      setRejectingId(null);
      setRejectionReason("");
      setFeedbackMsg(
        decision === "approved"
          ? "Request approved. The member has been added to your institution roster."
          : "Request rejected."
      );
      await loadRequests();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not update this request."
      );
    } finally {
      setActingId(null);
    }
  };

  const counts = useMemo(() => {
    const pending = requests.filter((r) => r.status === "pending");
    return {
      pendingTotal: pending.length,
      pendingTeachers: pending.filter((r) => r.role === "teacher").length,
      pendingStudents: pending.filter((r) => r.role === "student").length,
      approvedTotal: requests.filter((r) => r.status === "approved").length,
      rejectedTotal: requests.filter((r) => r.status === "rejected").length
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((req) => {
      if (statusFilter !== "all" && req.status !== statusFilter) return false;
      if (viewerRole === "admin" && roleFilter !== "all" && req.role !== roleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (req.requester?.full_name || "").toLowerCase().includes(q) ||
        (req.requester?.email || "").toLowerCase().includes(q) ||
        (req.requester?.id_number || "").toLowerCase().includes(q) ||
        (req.requester?.department || "").toLowerCase().includes(q) ||
        (req.target_teacher?.full_name || "").toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, roleFilter, searchQuery, viewerRole]);

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto w-full pb-12">
      {/* Header Banner */}
      <div className="apple-card p-6 sm:p-8 rounded-3xl relative overflow-hidden border border-white/10 shadow-2xl">
        <div className="pointer-events-none absolute -right-20 -top-20 w-80 h-80 bg-[#0071e3]/10 blur-[120px] rounded-full" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#ff9f0a]/10 border border-[#ff9f0a]/25 text-[#ff9f0a] text-xs font-semibold mb-3">
              <UserCheck className="h-3.5 w-3.5" />
              <span>
                {viewerRole === "admin"
                  ? "Institution Approval Queue"
                  : "Student Join Approvals"}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {viewerRole === "admin" ? "Join Requests" : "Student Requests"}
            </h1>
            <p className="text-xs sm:text-sm text-[#86868b] mt-1 max-w-2xl leading-relaxed">
              {viewerRole === "admin"
                ? "Review and approve teachers and students requesting to join your institution. Approved members gain access to tenant workspaces and appear in ERP directories automatically."
                : "Review students who selected your profile (or submitted an open request) to join your institution. Requests are also visible to your Institution Admin."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadRequests()}
            disabled={loading || !isSupabaseConfigured}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs font-semibold text-white transition-all cursor-pointer disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh Queue</span>
          </button>
        </div>
      </div>

      {/* Offline / Unconfigured Notice */}
      {!isSupabaseConfigured ? (
        <div className="rounded-3xl bg-[#161618] border border-white/10 p-10 text-center flex flex-col items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-[#ff9f0a]/10 border border-[#ff9f0a]/25 flex items-center justify-center">
            <Database className="h-6 w-6 text-[#ff9f0a]" />
          </div>
          <h2 className="text-base font-semibold text-white">
            Supabase Connection Required
          </h2>
          <p className="text-xs sm:text-sm text-[#86868b] max-w-md">
            Live teacher and student approval queues sync through Supabase Auth and PostgreSQL. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to review real join requests.
          </p>
        </div>
      ) : (
        <>
          {/* Summary KPI Row */}
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${viewerRole === "admin" ? "lg:grid-cols-4" : "lg:grid-cols-3"} gap-4`}>
            <div className="p-5 rounded-3xl bg-[#161618]/90 border border-white/[0.08] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#86868b]">
                  Pending Total
                </p>
                <p className="text-2xl font-bold text-white mt-1 tabular-nums">
                  {counts.pendingTotal}
                </p>
              </div>
              <div className="h-10 w-10 rounded-2xl bg-[#ff9f0a]/15 border border-[#ff9f0a]/25 flex items-center justify-center">
                <Clock className="h-5 w-5 text-[#ff9f0a]" />
              </div>
            </div>

            {viewerRole === "admin" && (
              <div className="p-5 rounded-3xl bg-[#161618]/90 border border-white/[0.08] flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#86868b]">
                    Pending Teachers
                  </p>
                  <p className="text-2xl font-bold text-white mt-1 tabular-nums">
                    {counts.pendingTeachers}
                  </p>
                </div>
                <div className="h-10 w-10 rounded-2xl bg-[#0071e3]/15 border border-[#0071e3]/25 flex items-center justify-center">
                  <BookOpen className="h-5 w-5 text-[#38bdf8]" />
                </div>
              </div>
            )}

            <div className="p-5 rounded-3xl bg-[#161618]/90 border border-white/[0.08] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#86868b]">
                  Approved
                </p>
                <p className="text-2xl font-bold text-white mt-1 tabular-nums">
                  {counts.approvedTotal}
                </p>
              </div>
              <div className="h-10 w-10 rounded-2xl bg-[#30d158]/15 border border-[#30d158]/25 flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5 text-[#30d158]" />
              </div>
            </div>

            <div className="p-5 rounded-3xl bg-[#161618]/90 border border-white/[0.08] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#86868b]">
                  Rejected
                </p>
                <p className="text-2xl font-bold text-white mt-1 tabular-nums">
                  {counts.rejectedTotal}
                </p>
              </div>
              <div className="h-10 w-10 rounded-2xl bg-[#ff453a]/15 border border-[#ff453a]/25 flex items-center justify-center">
                <XCircle className="h-5 w-5 text-[#ff453a]" />
              </div>
            </div>
          </div>

          {/* Alerts */}
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-[#ff453a]/10 border border-[#ff453a]/30 flex items-center gap-2.5 text-xs text-[#ff453a]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {feedbackMsg && (
            <div className="p-3.5 rounded-2xl bg-[#30d158]/10 border border-[#30d158]/30 flex items-center gap-2.5 text-xs text-[#30d158]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{feedbackMsg}</span>
            </div>
          )}

          {/* Filters & Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(["pending", "approved", "rejected", "all"] as StatusFilter[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold capitalize border transition-all cursor-pointer ${
                    statusFilter === st
                      ? "bg-white text-black border-white"
                      : "bg-[#161618] text-[#86868b] border-white/10 hover:text-white hover:border-white/20"
                  }`}
                >
                  {st}
                </button>
              ))}

              {viewerRole === "admin" && (
                <div className="flex items-center gap-1.5 pl-2 sm:border-l sm:border-white/10">
                  {(["all", "teacher", "student"] as RoleFilter[]).map((rf) => (
                    <button
                      key={rf}
                      type="button"
                      onClick={() => setRoleFilter(rf)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-semibold capitalize border transition-all cursor-pointer ${
                        roleFilter === rf
                          ? "bg-[#0071e3]/20 text-[#38bdf8] border-[#0071e3]/40"
                          : "bg-transparent text-[#86868b] border-white/10 hover:text-white"
                      }`}
                    >
                      {rf === "all" ? "All Roles" : `${rf}s`}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="h-4 w-4 text-[#86868b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, email, or ID"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#161618] border border-white/10 text-xs sm:text-sm text-white placeholder-[#86868b] outline-none focus:border-[#0071e3] transition-all"
              />
            </div>
          </div>

          {/* Requests List */}
          {loading ? (
            <div className="rounded-3xl bg-[#161618] border border-white/10 p-12 flex flex-col items-center justify-center gap-3">
              <AppleLoader size="md" />
              <p className="text-xs text-[#86868b]">Loading join requests...</p>
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="rounded-3xl bg-[#161618] border border-dashed border-white/15 p-12 text-center flex flex-col items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-white/[0.05] border border-white/10 flex items-center justify-center">
                <ShieldCheck className="h-6 w-6 text-[#86868b]" />
              </div>
              <h3 className="text-base font-semibold text-white">
                No matching requests
              </h3>
              <p className="text-xs sm:text-sm text-[#86868b] max-w-md">
                {statusFilter === "pending"
                  ? "All caught up. New teacher or student signup requests for your institution will appear here automatically."
                  : "Try switching status or role filters to view other requests."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredRequests.map((req) => {
                const isTeacherReq = req.role === "teacher";
                const isActing = actingId === req.id;
                const isRejectOpen = rejectingId === req.id;

                return (
                  <div
                    key={req.id}
                    className="rounded-3xl bg-[#161618] border border-white/10 p-5 sm:p-6 flex flex-col gap-4 transition-colors hover:border-white/20"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-4 min-w-0">
                        <div
                          className={`h-11 w-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                            isTeacherReq
                              ? "bg-[#ff9f0a]/15 border-[#ff9f0a]/30 text-[#ff9f0a]"
                              : "bg-[#0071e3]/15 border-[#0071e3]/30 text-[#38bdf8]"
                          }`}
                        >
                          {isTeacherReq ? (
                            <BookOpen className="h-5 w-5" />
                          ) : (
                            <GraduationCap className="h-5 w-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-bold text-white truncate">
                              {req.requester?.full_name || "Unnamed Applicant"}
                            </h3>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider border ${
                                isTeacherReq
                                  ? "bg-[#ff9f0a]/15 text-[#ff9f0a] border-[#ff9f0a]/30"
                                  : "bg-[#0071e3]/15 text-[#38bdf8] border-[#0071e3]/30"
                              }`}
                            >
                              {req.role}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider border ${
                                req.status === "approved"
                                  ? "bg-[#30d158]/15 text-[#30d158] border-[#30d158]/30"
                                  : req.status === "rejected"
                                    ? "bg-[#ff453a]/15 text-[#ff453a] border-[#ff453a]/30"
                                    : "bg-white/[0.06] text-[#86868b] border-white/10"
                              }`}
                            >
                              {req.status}
                            </span>
                          </div>
                          <p className="text-xs text-[#86868b] mt-1 break-all">
                            {req.requester?.email || "No email"}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[11px] text-[#86868b]">
                            {req.requester?.id_number && (
                              <span>
                                ID:{" "}
                                <span className="font-mono text-white/80">
                                  {req.requester.id_number}
                                </span>
                              </span>
                            )}
                            {req.requester?.department && (
                              <span>{req.requester.department}</span>
                            )}
                            <span>Requested {formatShortDateTime(req.created_at)}</span>
                            {req.role === "student" && (
                              <span>
                                Routed to:{" "}
                                <span className="text-white/80">
                                  {req.target_teacher?.full_name || "Any joined teacher / Admin"}
                                </span>
                              </span>
                            )}
                          </div>
                          {req.rejection_reason && (
                            <p className="mt-2 text-xs text-[#ff453a]">
                              Rejection reason: {req.rejection_reason}
                            </p>
                          )}
                        </div>
                      </div>

                      {req.status === "pending" && (
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <button
                            type="button"
                            disabled={isActing}
                            onClick={() => void handleReview(req.id, "approved")}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#30d158] hover:bg-[#34e060] text-black text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                          >
                            {isActing ? (
                              <AppleLoader size="sm" />
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>Approve</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isActing}
                            onClick={() => {
                              setRejectingId(isRejectOpen ? null : req.id);
                              setRejectionReason("");
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#ff453a]/10 hover:bg-[#ff453a]/20 border border-[#ff453a]/30 text-[#ff453a] text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {isRejectOpen && req.status === "pending" && (
                      <div className="pt-3 border-t border-white/[0.08] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <input
                          type="text"
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                          placeholder="Optional reason for rejecting this request"
                          className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/10 text-xs text-white placeholder-[#86868b] outline-none focus:border-[#ff453a]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isActing}
                            onClick={() =>
                              void handleReview(req.id, "rejected", rejectionReason)
                            }
                            className="px-4 py-2 rounded-full bg-[#ff453a] hover:bg-[#ff5e54] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Confirm Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingId(null);
                              setRejectionReason("");
                            }}
                            className="px-3.5 py-2 rounded-full bg-white/[0.06] border border-white/10 text-xs font-semibold text-[#86868b] hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
