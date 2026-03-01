import { Cohere } from "cohere-ai";

export function getToolsMessage(result: string, callId: string): Cohere.ChatMessageV2 {
    return {
      role: "tool",
      content: result,
      toolCallId: callId
    };
}

export function getAssistantResponseContent(message: Cohere.AssistantMessageResponse): string {
  const textContent = message.content.find((c: Cohere.AssistantMessageResponseContentItem) => c.type === "text");

  return textContent && "text" in textContent ? textContent.text : JSON.stringify(message.content);
}
