import { type StrapiApp } from "@strapi/strapi/admin";
import { Book, File } from "@strapi/icons";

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
    ] as const;
    for (const link of links) app.addMenuLink({
      to: link.to, icon: link.icon, intlLabel: { id: `lms.menu.${link.component}`, defaultMessage: link.label },
      permissions: [{ action: link.action, subject: null }],
      Component: async () => ({ default: (await import("./lms/pages"))[link.component] }),
    });
  },
};
