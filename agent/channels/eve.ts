import { eveChannel } from "eve/channels/eve";
import { localDev, none } from "eve/channels/auth";

// 个人书架助手：站点不设登录（公开部署在本人 VPS，Caddy 只反代 /books/agent/*）。
export default eveChannel({
  auth: [localDev(), none()],
  // 连发多条消息时排队成独立 turn：每个问题对应一个回答，不会挤在同一轮里
  turnPolicy: "queue",
});
