import { defineAgent } from "eve";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

// DeepSeek 官方 API（OpenAI 兼容协议）。模型：deepseek-flash（V4.1 Flash 最新）。
const deepseek = createOpenAICompatible({
  name: "deepseek",
  baseURL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com/v1",
  apiKey: process.env.DEEPSEEK_API_KEY,
  includeUsage: true,
});

export default defineAgent({
  model: deepseek(process.env.DEEPSEEK_MODEL || "deepseek-flash"),
  modelContextWindowTokens: 128_000,
  defaultTools: false,
});
