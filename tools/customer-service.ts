import dotenv from "dotenv";
import { eq } from "drizzle-orm";
import { CohereClientV2, Cohere } from "cohere-ai";
import * as readline from "readline";
import { db } from "../db";
import { customersTable } from "../db/schema/customers-schema";
import { RESET, GREEN } from "../helpers/color-codes";
import { getToolsMessage } from "../helpers/client-message-mapper";
import { GetCustomerArgs, UpdateCustomerArgs, IssueRefundArgs, CustomerServiceArgs } from "./models/customer-service-args";
import { AssistantMessageResponseContentItem } from "cohere-ai/api";

dotenv.config({ path: ".env.local" });

const cohere = new CohereClientV2({
  token: process.env.COHERE_API_KEY
});

async function getCustomerFromDB(email: string) {
  return await db.query.customers.findFirst({
    where: eq(customersTable.email, email)
  });
}

async function updateCustomerInDB(oldEmail: string, updates: Partial<typeof customersTable.$inferInsert>) {
  await db.update(customersTable).set(updates).where(eq(customersTable.email, oldEmail));
  return await getCustomerFromDB(updates.email || oldEmail);
}

async function issueRefundInDB(email: string, reason: string) {
  await db.update(customersTable).set({ isRefunded: true, refundReason: reason }).where(eq(customersTable.email, email));
  return await getCustomerFromDB(email);
}

async function getUpdateCustomer(functionName: string, args: CustomerServiceArgs, toolCallId: string): Promise<Cohere.ChatMessageV2> {
  let result: string;

  switch (functionName) {
    case "getCustomer": {
      const { email } = args as GetCustomerArgs;
      console.log(GREEN + `\nGetting customer info for: ${email}` + RESET);

      const customerData = await getCustomerFromDB(email);

      if (customerData) {
        const dataFormated = {...customerData, id: customerData.id.toString()}
        result = JSON.stringify(dataFormated);
        console.log(GREEN + "Customer data:" + RESET);
        console.log(GREEN + result + "\n" + RESET);
      } else {
        result = `Customer with email ${email} not found. Update failed.`;
        console.log(GREEN + result + "\n" + RESET);
      }
      break;
    }

    case "updateCustomer": {
      const updateArgs = args as UpdateCustomerArgs;
      console.log(GREEN + `\nUpdating customer info for: ${updateArgs.oldEmail}` + RESET);

      const updates: Partial<typeof customersTable.$inferInsert> = {};
      if (updateArgs.newEmail) updates.email = updateArgs.newEmail;
      if (updateArgs.name) updates.name = updateArgs.name;
      if (updateArgs.isRefunded !== undefined) updates.isRefunded = updateArgs.isRefunded;
      if (updateArgs.refundReason !== undefined) updates.refundReason = updateArgs.refundReason;

      const updatedCustomer = await updateCustomerInDB(updateArgs.oldEmail, updates);

      if (updatedCustomer) {
        result = `Customer ${updateArgs.oldEmail} updated successfully. New email: ${updatedCustomer.email}`;
        console.log(GREEN + result + "\n" + RESET);
      } else {
        result = `Customer with email ${updateArgs.oldEmail} not found. Update failed.`;
        console.log(GREEN + result + "\n" + RESET);
      }
      break;
    }

    case "issueRefund": {
      const { email, reason } = args as IssueRefundArgs;
      console.log(GREEN + `\nIssuing refund for: ${email}` + RESET);

      const refundedCustomer = await issueRefundInDB(email, reason);

      if (refundedCustomer) {
        result = `Refund issued to ${email}. Reason: ${reason}`;
        console.log(GREEN + result + "\n" + RESET);
      } else {
        result = "Customer not found. Refund could not be issued.";
        console.log(GREEN + result + "\n" + RESET);
      }
      break;
    }

    default:
      throw new Error(`Unknown function: ${functionName}`);
  }

  return getToolsMessage(result, toolCallId);
}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

async function main() {
  let conversationHistory: Cohere.ChatMessageV2[] = [];

  const customerServiceTools: Cohere.ToolV2[] = [
    {
      type: "function",
      function: {
        name: "getCustomer",
        description: "Gets the customer information for a given customer email.",
        parameters: {
          type: "object",
          properties: {
            email: {
              type: "string",
              description: "The customer email."
            }
          },
          required: ["email"]
        }
      }
    },
    {
      type: "function",
      function: {
        name: "updateCustomer",
        description: "Updates the customer's information. At least one field (besides oldEmail) must be provided.",
        parameters: {
          type: "object",
          properties: {
            oldEmail: {
              type: "string",
              description: "The customer's current email address."
            },
            newEmail: {
              type: "string",
              description: "The customer's new email address (optional)."
            },
            name: {
              type: "string",
              description: "The customer's new name (optional)."
            },
            isRefunded: {
              type: "boolean",
              description: "Whether the customer has been refunded (optional)."
            },
            refundReason: {
              type: "string",
              description: "The reason for the refund (optional)."
            }
          },
          required: ["oldEmail"]
        }
      }
    },
    {
      type: "function",
      function: {
        name: "issueRefund",
        description: "Issues a refund to a customer.",
        parameters: {
          type: "object",
          properties: {
            email: {
              type: "string",
              description: "The customer's email address."
            },
            reason: {
              type: "string",
              description: "The reason for the refund."
            }
          },
          required: ["email", "reason"]
        }
      }
    }
  ];

  const askQuestion = (query: string): Promise<string> => {
    return new Promise((resolve) => rl.question(query, resolve));
  };

  const systemPrompt = `You are customer service assistant.
You can use getCustomer, updateCustomer and issueRefund functions to get, update a customer or issue a refund to a customer.`

  conversationHistory.push({ role: "system", content: systemPrompt });

  while (true) {
    const userInput = await askQuestion("You: ");
    if (userInput.toLowerCase() === "exit") break;

    conversationHistory.push({ role: "user", content: userInput });

    try {
      const response = await cohere.chat({
        model: "command-a-03-2025",
        messages: conversationHistory,
        tools: customerServiceTools
      });

      const message = response.message;

      if (message.toolCalls) {
        conversationHistory.push(message);

        const toolCallPromises = message.toolCalls.map(async (toolCall) => {
          const args = JSON.parse(toolCall.function.arguments);
          const functionName = toolCall.function.name;

          return getUpdateCustomer(functionName, args, toolCall.id);
        });

        const toolCallResults = await Promise.all(toolCallPromises);

        conversationHistory.push(...toolCallResults.filter(Boolean));

        const finalResponse = await cohere.chat({
          model: "command-a-03-2025",
          messages: conversationHistory
        });

        const finalMessage = finalResponse.message;

        if (finalMessage.content) {
          const textContent = finalMessage.content.find((c: AssistantMessageResponseContentItem) => c.type === "text");
          console.log("AI: ", textContent && "text" in textContent ? textContent.text : JSON.stringify(finalMessage.content));
          conversationHistory.push({ role: "assistant", content: finalMessage.content });
        }
      } else if (message.content) {
        const textContent = message.content.find((c: AssistantMessageResponseContentItem) => c.type === "text");
        console.log("AI:", textContent && "text" in textContent ? textContent.text : JSON.stringify(message.content));
        conversationHistory.push({ role: "assistant", content: message.content });
      }
    } catch (error) {
      console.log('Error ', error);
    }
  }
  rl.close();
}

main();