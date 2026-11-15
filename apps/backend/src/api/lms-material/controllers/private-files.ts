import { servePrivateFile, type PrivateFileContext } from "../../../lms/media/file-owners";

export default {
  getFile: (ctx: PrivateFileContext) => servePrivateFile(strapi, ctx),
};
