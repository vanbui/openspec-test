import { lazy, Suspense, useEffect, useState } from "react";
import { useFetchClient, useRBAC, type StrapiApp } from "@strapi/strapi/admin";
import { Book, Calendar, File, PaperPlane } from "@strapi/icons";

const ApprovalPanel = lazy(() => import("./lms/approval-panel"));
const TimetableSessionPanel = lazy(() => import("./lms/timetable/session-panel"));
/** lms-phase-19 item 8: session changes on the LMS Session edit view, for holders of the change action only. */
function SessionPanel(props: import("./lms/timetable/session-panel").SessionPanelProps) {
  const { allowedActions, isLoading } = useRBAC([{ action: "admin::lms.sessions.change", subject: null }]);
  if (props.model !== "api::lms-session.lms-session" || !props.documentId || isLoading || allowedActions.canChange !== true) return null;
  return { title: "Session changes", content: <Suspense fallback={null}><TimetableSessionPanel {...props} /></Suspense> };
}
function EnrolmentPanel(props: import("./lms/approval-panel").ApprovalPanelProps) {
  const { get } = useFetchClient();
  const { allowedActions, isLoading } = useRBAC([{ action: "admin::lms.enrolment.approve", subject: null }]);
  const [enabled, setEnabled] = useState(false);
  const eligible = props.model === "api::lms-enrolment.lms-enrolment" && !!props.documentId
    // PENDING offers approval; APPROVED offers the password-setup resend (lms-enrolment-approval-amendment-1).
    && (props.document?.enrolmentStatus === "PENDING" || props.document?.enrolmentStatus === "APPROVED")
    && !isLoading && allowedActions.canApprove === true;
  useEffect(() => {
    let current = true; setEnabled(false);
    if (eligible) void import("./lms/decisions").then(async ({ parseFeatures, canOffer }) => {
      const response = await get("/lms/features");
      if (current) setEnabled(canOffer(parseFeatures(response.data), "admin::lms.enrolment.approve"));
    }).catch(() => { if (current) setEnabled(false); });
    return () => { current = false; };
  }, [eligible, get]);
  if (!eligible || !enabled) return null;
  return { title: props.document?.enrolmentStatus === "APPROVED" ? "Password setup" : "Enrolment approval",
    content: <Suspense fallback={null}><ApprovalPanel {...props} /></Suspense> };
}

export default {
  register(app: StrapiApp) {
    for (const name of ["math-markdown", "math-markdown-inline"] as const) app.customFields.register({
      name, type: "text", intlLabel: { id: `lms.${name}.label`, defaultMessage: "Math Markdown" },
      intlDescription: { id: `lms.${name}.description`, defaultMessage: "Markdown with mathematical notation" },
      components: { Input: () => import("./lms/math-input") as never },
    });
    const links = [
      { to: "/plugins/lms/online-tests", action: "admin::lms.online-test.author", label: "LMS online tests", component: "OnlineTests", icon: Book },
      { to: "/plugins/lms/offline-exams", action: "admin::lms.offline-exam.import", label: "LMS offline exams", component: "OfflineExams", icon: File },
      { to: "/plugins/lms/test-assignments", action: "admin::lms.test-assignment.manage", label: "LMS test assignments", component: "Assignments", icon: PaperPlane },
      // lms-phase-19 item 8 (decision 2 option A).
      { to: "/plugins/lms/timetable", action: "admin::lms.sessions.generate", label: "LMS timetable", component: "Timetable", icon: Calendar },
    ] as const;
    for (const link of links) app.addMenuLink({
      to: link.to, icon: link.icon, intlLabel: { id: `lms.menu.${link.component}`, defaultMessage: link.label },
      permissions: [{ action: link.action, subject: null }],
      Component: async () => ({ default: (await import("./lms/pages"))[link.component] }),
    });
  },
  bootstrap(app: StrapiApp) {
    const manager = app.getPlugin("content-manager").apis as { addEditViewSidePanel: (panels: ((props: import("./lms/approval-panel").ApprovalPanelProps) => { title: string; content: React.ReactNode } | null)[]) => void };
    manager.addEditViewSidePanel([EnrolmentPanel, SessionPanel as never]);
  },
};
