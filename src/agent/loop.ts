import type { WebClient } from "@slack/web-api";
import { ai } from "../lib/gemini.js";
import { tools, type ToolContext } from "./tools.js";
import { buildSystemPrompt } from "./prompt.js";

// The agent loop needs multi-turn function calling. Gemini 3.x enforces
// thought-signatures on resubmitted function calls (which this SDK version does
// not surface), so the loop runs on 2.5-flash, which does robust tool-calling
// without that requirement. Vision/audio/text single-shots still use 3.5-flash.
const AGENT_MODEL = process.env.GEMINI_AGENT_MODEL ?? "gemini-2.5-flash";

const MAX_ITERATIONS = 6;
const TOTAL_BUDGET_MS = 60_000;
const MAX_TOOL_RESULT_CHARS = 4000;

// Per-thread conversation memory (in-process).
const histories = new Map<string, any[]>();

export interface AgentDeps {
  client: WebClient;
  userId: string;
  channelId?: string;
  actionToken?: string;
  threadKey: string;
  setStatus: (status: string) => Promise<unknown>;
}

const functionDeclarations = tools.map((t) => t.declaration);
const toolByName = new Map(tools.map((t) => [t.declaration.name!, t]));

/**
 * The agent loop: give Gemini the tools, let it decide + chain calls, narrate
 * each action live via setStatus, and return a final grounded answer.
 */
export async function runAgent(userText: string, deps: AgentDeps): Promise<string> {
  const ctx: ToolContext = {
    client: deps.client,
    userId: deps.userId,
    channelId: deps.channelId,
    actionToken: deps.actionToken,
  };

  const contents: any[] = (histories.get(deps.threadKey) ?? []).slice(-20);
  contents.push({ role: "user", parts: [{ text: userText }] });

  const config = {
    tools: [{ functionDeclarations }],
    systemInstruction: buildSystemPrompt(deps.userId),
    temperature: 0.3,
  };

  const start = Date.now();
  let finalText = "";

  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    if (Date.now() - start > TOTAL_BUDGET_MS) {
      console.warn("[agent] time budget exhausted");
      break;
    }

    let response: any;
    try {
      response = await ai.models.generateContent({ model: AGENT_MODEL, contents, config });
    } catch (e) {
      console.error(`[agent] generateContent failed: ${(e as Error).message}`);
      finalText = "Sorry — I hit a problem thinking that through. Please try again in a moment.";
      break;
    }

    const calls = response.functionCalls as { name?: string; args?: Record<string, any> }[] | undefined;
    const modelContent = response.candidates?.[0]?.content;
    if (modelContent) contents.push(modelContent);

    if (!calls || calls.length === 0) {
      finalText = (response.text ?? "").trim();
      break;
    }

    const responseParts: any[] = [];
    for (const call of calls) {
      const tool = call.name ? toolByName.get(call.name) : undefined;
      if (tool) {
        await deps.setStatus(`is ${tool.statusVerb}…`);
      }
      let result: Record<string, unknown>;
      if (!tool) {
        result = { error: `unknown tool: ${call.name}` };
      } else {
        const t0 = Date.now();
        try {
          result = await tool.execute(call.args ?? {}, ctx);
        } catch (e) {
          result = { error: (e as Error).message };
        }
        console.log(
          `[agent] tool=${call.name} args=${JSON.stringify(call.args ?? {}).slice(0, 200)} ms=${Date.now() - t0}`
        );
      }

      let resStr = JSON.stringify(result);
      if (resStr.length > MAX_TOOL_RESULT_CHARS) {
        result = { note: "result truncated", data: resStr.slice(0, MAX_TOOL_RESULT_CHARS) };
      }
      const fr: any = { name: call.name, response: result };
      if ((call as any).id) fr.id = (call as any).id;
      responseParts.push({ functionResponse: fr });
    }

    contents.push({ role: "user", parts: responseParts });
  }

  if (!finalText) {
    finalText =
      "I worked through part of that but couldn't finish composing an answer. Could you rephrase or narrow it down?";
  }

  histories.set(deps.threadKey, contents.slice(-30));
  return finalText;
}
