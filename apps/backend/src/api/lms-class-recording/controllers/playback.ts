import { servePlayback, type PlaybackContext } from "../../../lms/media/playback";

export default {
  getClassRecording: (ctx: PlaybackContext) => servePlayback(strapi, ctx, "class-recording"),
  getHomeworkVideo: (ctx: PlaybackContext) => servePlayback(strapi, ctx, "homework-video"),
};
