import { config } from "dotenv";
import { CohereClientV2, Cohere } from "cohere-ai";

import { encode } from "gpt-tokenizer";
import * as readline from "readline";
import { db } from "../db";
import { memoriesTable } from "../db/schema/memories-schema";

import { generateEmbeddings  } from "./generate-embedings";
import { retrieveMemories } from "./retrieve-memories";
import { BLUE, RESET, GREEN } from "../helpers/color-codes";
import { getToolsMessage } from "../helpers/client-message-mapper";
import { GetMemoryArgs, SaveMemoryArgs } from "./models/memory-args";

config({ path: ".env.local" });

const cohere = new CohereClientV2({
  token: process.env.COHERE_API_KEY
});

async function getSaveMemory(functionName: string, args: GetMemoryArgs | SaveMemoryArgs): Promise<string> {
  let result: string;

  switch (functionName) {
    case "getMemory":
      const { query } = args as GetMemoryArgs;
      const memories = await retrieveMemories(query);
      result = memories.map((m) => m.content).join("\n");
  
      console.log(BLUE + "\nRetrieved memories:" + RESET);
      console.log(BLUE + `args Query: "${query}"` + RESET);
      console.log(BLUE + result + "\n" + RESET);
      break;

    case "saveMemory":
      const { content } = args as SaveMemoryArgs;
      const [embedding] = await generateEmbeddings([content]);
      const tokenCount = encode(content).length;
      await db.insert(memoriesTable).values({
        content: content,
        embedding: embedding,
        tokenCount: tokenCount
      });

      result = "Memory saved successfully.";
      console.log(GREEN + "\nSaved memory:" + RESET);
      console.log(GREEN + content + "\n" + RESET);
      break;

    default: 
      throw new Error(`Unknown function: ${functionName}`);
    }

    return result;
}

async function main() {
  let conversationHistory: Cohere.ChatMessageV2[] = [];

  const memoryTools: Cohere.ToolV2[] = [
    {
      type: "function",
      function: {
        name: "getMemory",
        description: "Use this function to get a memory from your long term memory.",
        parameters: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "The query to search your long term memory."
            }
          },
          required: ["query"]
        }
      }
    },
    {
      type: "function",
      function: {
        name: "saveMemory",
        description: "Use this function to save a memory to your long term memory.",
        parameters: {
          type: "object",
          properties: {
            content: {
              type: "string",
              description: "The content to save to your long term memory."
            }
          },
          required: ["content"]
        }
      }
    }
  ];

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const askQuestion = (query: string): Promise<string> => {
    return new Promise((resolve) => rl.question(query, resolve));
  };

  const handleToolCalls = async (message: Cohere.AssistantMessageResponse) => {
    for (const toolCall of message.toolCalls) {      
      const args = JSON.parse(toolCall.function?.arguments || "{}");

      const result = await getSaveMemory(toolCall.function?.name, args);

      const resultMassage = getToolsMessage(result, toolCall.id);
      conversationHistory.push(resultMassage);
    }
  };

  const systemPrompt = `You are a helpful assistant with access to long-term memory.

You can use the getMemory function to retrieve relevant memories, and the saveMemory function to save new information to your long-term memory.

Use your memories to keep track of information about the user.`;

  conversationHistory.push({ role: "system", content: systemPrompt });

  while (true) {
    const userInput = await askQuestion("You: ");
    if (userInput.toLowerCase() === "exit") break;

    conversationHistory.push({ role: "user", content: userInput });

    try {
      const response = await cohere.chat({
        model: "command-a-03-2025",
        messages: conversationHistory,
        tools: memoryTools
      });

      const message = response.message;

      if (message.toolCalls) {
        conversationHistory.push(message);

        await handleToolCalls(message);

        const finalResponse = await cohere.chat({
          model: "command-a-03-2025",
          messages: conversationHistory
        });

        const finalMessage = finalResponse.message;

        if (finalMessage.content && finalMessage.content.length > 0) {
          const textContent = finalMessage.content.find((c: Cohere.AssistantMessageResponseContentItem) => c.type === "text");

          if (textContent && "text" in textContent) {
            console.log("AI:", textContent.text);

            conversationHistory.push({
              role: "assistant",
              content: finalMessage.content
            });
          }
        }
      } else if (message.content && message.content.length > 0) {
        const textContent = message.content.find((c: Cohere.AssistantMessageResponseContentItem) => c.type === "text");

        if (textContent && "text" in textContent) {
          console.log("AI:", textContent.text);

          conversationHistory.push({
            role: "assistant",
            content: message.content
          });
        }
      }
    } catch (error) {
      console.log('Error ', error, JSON.stringify(conversationHistory));
    }
  }

  rl.close();
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
